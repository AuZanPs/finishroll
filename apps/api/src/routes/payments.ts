/**
 * Midtrans calls /api/payments/midtrans/notify. The signature is checked,
 * then the status is fetched from Midtrans again: the notification body is
 * never trusted for the amount or the outcome.
 */
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { createDb, schema } from '../db';
import type { AppEnv } from '../env';
import { publicOrigin } from '../lib/http';
import { getStatus, outcome, verifyNotification } from '../lib/midtrans';
import { markPaid } from '../lib/orders';

const app = new Hono<AppEnv>();

app.post('/payments/midtrans/notify', async (c) => {
  const raw = await c.req.text();
  if (raw.length > 32_000) return c.json({ error: 'too_large' }, 413);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return c.json({ error: 'invalid_json' }, 400);
  }
  if (!(await verifyNotification(c.env, body))) return c.json({ error: 'bad_signature' }, 401);

  const db = createDb(c.env.DB);
  const order = await db.query.orders.findFirst({ where: eq(schema.orders.id, String(body.order_id)) });
  // Unknown order (another app on the same merchant): acknowledge so Midtrans stops retrying.
  if (!order) return c.json({ ok: true });

  const status = await getStatus(c.env, order.id);
  const result = outcome(status);
  if (result === 'paid') {
    if (Number(status.gross_amount) !== order.amount) {
      console.error('amount_mismatch', order.id, status.gross_amount, order.amount);
      return c.json({ error: 'amount_mismatch' }, 400);
    }
    await markPaid(db, c.env, order, String(body.transaction_id ?? ''), publicOrigin(c));
  } else if ((result === 'expired' || result === 'failed') && order.status === 'pending') {
    await db.update(schema.orders).set({ status: result }).where(eq(schema.orders.id, order.id));
  }
  return c.json({ ok: true });
});

/**
 * Local development only (ALLOW_DEV_PAYMENTS=true and no Midtrans key):
 * the checkout link marks the order paid, so the whole flow runs offline.
 */
app.get('/dev/pay/:token', async (c) => {
  if (c.env.ALLOW_DEV_PAYMENTS !== 'true' || c.env.MIDTRANS_IS_PRODUCTION === 'true') {
    return c.json({ error: 'not_found' }, 404);
  }
  const db = createDb(c.env.DB);
  const order = await db.query.orders.findFirst({ where: eq(schema.orders.token, c.req.param('token')) });
  if (!order || order.provider !== 'dev') return c.json({ error: 'not_found' }, 404);
  await markPaid(db, c.env, order, 'dev', publicOrigin(c));
  return c.redirect(`/o/${order.token}`, 302);
});

export default app;
