/**
 * The cron run (wrangler.toml [triggers]): settle checkouts that outlived
 * their window. A Midtrans order is asked one last time first, so a late
 * payment is still honoured; anything else past its window expires.
 */
import { and, eq, lt } from 'drizzle-orm';
import { createDb, schema } from '../db';
import type { Env } from '../env';
import { getStatus, midtransConfigured, outcome } from './midtrans';
import { markPaid } from './orders';

export async function expireStaleOrders(env: Env): Promise<{ checked: number; paid: number; expired: number }> {
  const db = createDb(env.DB);
  const stale = await db.query.orders.findMany({
    where: and(eq(schema.orders.status, 'pending'), lt(schema.orders.expiresAt, new Date())),
    limit: 200,
  });
  let paid = 0;
  let expired = 0;
  const origin = env.BETTER_AUTH_URL.replace(/\/+$/, '');
  for (const order of stale) {
    if (order.provider === 'midtrans' && midtransConfigured(env)) {
      const status = await getStatus(env, order.id).catch(() => null);
      if (!status) continue; // Midtrans unreachable: try again next run.
      const result = outcome(status);
      if (result === 'paid' && Number(status.gross_amount) === order.amount) {
        if (await markPaid(db, env, order, null, origin)) paid += 1;
        continue;
      }
      if (result === 'pending') continue; // e.g. a VA still open on Midtrans' side
    }
    await db
      .update(schema.orders)
      .set({ status: 'expired' })
      .where(and(eq(schema.orders.id, order.id), eq(schema.orders.status, 'pending')));
    expired += 1;
  }
  return { checked: stale.length, paid, expired };
}
