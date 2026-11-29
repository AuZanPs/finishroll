/**
 * What runners use: no account. Find an event, search a bib, buy, download.
 */
import { and, count, desc, eq, gt, inArray, like, or, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  createOrderSchema,
  normalizeBib,
  removalRequestSchema,
  type BibSearchResult,
  type CheckoutResponse,
  type OrderView,
  type PublicPhoto,
} from '@finishroll/shared';
import { createDb, schema, type Db } from '../db';
import type { EventRow } from '../db/schema';
import type { AppEnv } from '../env';
import { fail, isToken, limit, parseJson, publicOrigin } from '../lib/http';
import { newId, newToken } from '../lib/ids';
import { freeDownload, orderDownload, publicPreview, publicThumb } from '../lib/media';
import { createSnap, getStatus, midtransConfigured, outcome } from '../lib/midtrans';
import { markPaid, orderPhotoIds } from '../lib/orders';
import { publicEvent } from '../lib/views';

/** How long a checkout stays open, here and on the Midtrans page. */
const ORDER_TTL_MINUTES = 60;

const app = new Hono<AppEnv>();

async function publishedEvent(db: Db, slug: string): Promise<EventRow> {
  const event = await db.query.events.findFirst({
    where: and(eq(schema.events.slug, slug), eq(schema.events.status, 'published')),
  });
  if (!event) fail(404, 'event_not_found', "This event doesn't exist or isn't open yet.");
  return event;
}

async function photoCounts(db: Db, eventIds: string[]) {
  if (eventIds.length === 0) return new Map<string, { n: number; cover: string | null }>();
  const rows = await db
    .select({ eventId: schema.photos.eventId, n: count(), cover: sql<string>`min(${schema.photos.id})` })
    .from(schema.photos)
    .where(and(inArray(schema.photos.eventId, eventIds), eq(schema.photos.hidden, false)))
    .groupBy(schema.photos.eventId);
  return new Map(rows.map((r) => [r.eventId, { n: r.n, cover: r.cover }]));
}

app.get('/events', async (c) => {
  await limit(c, 'PUBLIC_LIMIT', 'events');
  const db = createDb(c.env.DB);
  const q = (c.req.query('q') ?? '').trim().slice(0, 60);
  const where = q
    ? and(
        eq(schema.events.status, 'published'),
        or(like(schema.events.name, `%${q}%`), like(schema.events.city, `%${q}%`)),
      )
    : eq(schema.events.status, 'published');
  const rows = await db.query.events.findMany({
    where,
    orderBy: [desc(schema.events.date), desc(schema.events.createdAt)],
    limit: 60,
  });
  const counts = await photoCounts(db, rows.map((r) => r.id));
  return c.json(
    rows.map((e) => {
      const n = counts.get(e.id);
      return publicEvent(e, n?.n ?? 0, e.coverPhotoId ?? n?.cover ?? null);
    }),
  );
});

app.get('/events/:slug', async (c) => {
  const db = createDb(c.env.DB);
  const event = await publishedEvent(db, c.req.param('slug'));
  const n = (await photoCounts(db, [event.id])).get(event.id);
  return c.json(publicEvent(event, n?.n ?? 0, event.coverPhotoId ?? n?.cover ?? null));
});

app.get('/events/:slug/search', async (c) => {
  await limit(c, 'PUBLIC_LIMIT', 'search');
  const db = createDb(c.env.DB);
  const event = await publishedEvent(db, c.req.param('slug'));
  const bib = normalizeBib(c.req.query('bib') ?? '');
  if (!bib) fail(400, 'invalid_bib', "Enter the bib number printed on your race bib.");

  const rows = await db
    .select({ p: schema.photos })
    .from(schema.photoBibs)
    .innerJoin(schema.photos, eq(schema.photos.id, schema.photoBibs.photoId))
    .where(
      and(
        eq(schema.photoBibs.eventId, event.id),
        eq(schema.photoBibs.bib, bib),
        eq(schema.photos.hidden, false),
      ),
    )
    .orderBy(schema.photos.createdAt)
    .limit(300);
  const [pending] = await db
    .select({ n: count() })
    .from(schema.photos)
    .where(and(eq(schema.photos.eventId, event.id), eq(schema.photos.bibStatus, 'pending')));

  const seen = new Set<string>();
  const photos: PublicPhoto[] = [];
  for (const { p } of rows) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    photos.push({
      id: p.id,
      thumbUrl: publicThumb(p.id),
      previewUrl: publicPreview(p.id),
      width: p.width,
      height: p.height,
      downloadUrl: event.mode === 'free' ? freeDownload(p.id) : null,
    });
  }
  const body: BibSearchResult = { bib, photos, stillIndexing: (pending?.n ?? 0) > 0 };
  return c.json(body);
});

app.post('/events/:slug/orders', async (c) => {
  await limit(c, 'PUBLIC_LIMIT', 'orders');
  const db = createDb(c.env.DB);
  const event = await publishedEvent(db, c.req.param('slug'));
  const input = await parseJson(c, createOrderSchema);
  const bib = normalizeBib(input.bib);
  if (!bib) fail(400, 'invalid_bib', "That bib number isn't valid.");
  const origin = publicOrigin(c);
  const id = newId();
  const token = newToken();

  // Free event: the order is only a saved link to the runner's photos.
  if (event.mode === 'free') {
    await db.insert(schema.orders).values({
      id,
      token,
      eventId: event.id,
      email: input.email,
      bib,
      kind: 'free',
      amount: 0,
      status: 'paid',
      provider: 'none',
      paidAt: new Date(),
    });
    const body: CheckoutResponse = { orderId: id, token, amount: 0, redirectUrl: `/o/${token}`, snapToken: null };
    return c.json(body, 201);
  }

  let photoIds: string[] = [];
  let amount: number;
  if (input.bundle) {
    amount = event.bundlePrice;
  } else {
    const wanted = [...new Set(input.photoIds)];
    const found = await db
      .select({ id: schema.photos.id })
      .from(schema.photos)
      .where(
        and(
          eq(schema.photos.eventId, event.id),
          eq(schema.photos.hidden, false),
          inArray(schema.photos.id, wanted),
        ),
      );
    photoIds = found.map((f) => f.id).sort();
    if (photoIds.length !== wanted.length) {
      fail(400, 'invalid_photos', 'Some of these photos are no longer available. Reload the page.');
    }
    amount = photoIds.length * event.pricePerPhoto;
  }
  if (amount <= 0) fail(400, 'invalid_amount', "The organizer hasn't set photo prices yet.");
  const kind = input.bundle ? 'bundle' : 'photos';
  const fingerprint = input.bundle ? `bundle:${bib}` : `photos:${photoIds.join(',')}`;

  const useMidtrans = midtransConfigured(c.env);
  const devPay = !useMidtrans && c.env.ALLOW_DEV_PAYMENTS === 'true';
  if (!useMidtrans && !devPay) fail(503, 'payments_unavailable', "Payments aren't open for this event yet.");

  // Tapping "Bayar" twice, or coming back from the payment page, reuses the
  // open checkout instead of starting a second charge for the same photos.
  const now = new Date();
  const open = await db.query.orders.findFirst({
    where: and(
      eq(schema.orders.eventId, event.id),
      eq(schema.orders.email, input.email),
      eq(schema.orders.status, 'pending'),
      eq(schema.orders.fingerprint, fingerprint),
      eq(schema.orders.amount, amount),
      gt(schema.orders.expiresAt, new Date(now.getTime() + 5 * 60_000)),
    ),
    orderBy: [desc(schema.orders.createdAt)],
  });
  if (open && (open.checkoutUrl || open.provider === 'dev')) {
    const body: CheckoutResponse = {
      orderId: open.id,
      token: open.token,
      amount: open.amount,
      redirectUrl: open.provider === 'dev' ? `/api/dev/pay/${open.token}` : (open.checkoutUrl as string),
      snapToken: null,
    };
    return c.json(body, 200);
  }

  const expiresAt = new Date(now.getTime() + ORDER_TTL_MINUTES * 60_000);
  await db.batch([
    db.insert(schema.orders).values({
      id,
      token,
      eventId: event.id,
      email: input.email,
      bib,
      kind,
      amount,
      fingerprint,
      expiresAt,
      provider: useMidtrans ? 'midtrans' : 'dev',
    }),
    ...photoIds.map((photoId) =>
      db.insert(schema.orderItems).values({ orderId: id, photoId, unitPrice: event.pricePerPhoto }),
    ),
  ]);

  if (devPay) {
    const body: CheckoutResponse = { orderId: id, token, amount, redirectUrl: `/api/dev/pay/${token}`, snapToken: null };
    return c.json(body, 201);
  }

  const snap = await createSnap(c.env, {
    orderId: id,
    amount,
    email: input.email,
    expiryMinutes: ORDER_TTL_MINUTES,
    finishUrl: `${origin}/o/${token}`,
    items: input.bundle
      ? [{ id: 'bundle', price: amount, quantity: 1, name: `All photos, bib ${bib} - ${event.name}` }]
      : [{ id: 'photo', price: event.pricePerPhoto, quantity: photoIds.length, name: `Photo, ${event.name}` }],
  }).catch((err: unknown) => {
    console.error('snap_failed', String(err));
    return null;
  });
  if (!snap) {
    await db.update(schema.orders).set({ status: 'failed' }).where(eq(schema.orders.id, id));
    fail(503, 'payment_provider_error', 'Payments are having trouble. Try again in a few minutes.');
  }
  await db.update(schema.orders).set({ checkoutUrl: snap.redirect_url }).where(eq(schema.orders.id, id));
  const body: CheckoutResponse = { orderId: id, token, amount, redirectUrl: snap.redirect_url, snapToken: snap.token };
  return c.json(body, 201);
});

app.get('/orders/:token', async (c) => {
  await limit(c, 'PUBLIC_LIMIT', 'order');
  const db = createDb(c.env.DB);
  const token = c.req.param('token');
  if (!isToken(token)) fail(404, 'order_not_found', 'Order not found.');
  let order = await db.query.orders.findFirst({ where: eq(schema.orders.token, token) });
  if (!order) fail(404, 'order_not_found', 'Order not found.');

  // Webhooks cannot reach a laptop, and can be late: while pending, ask
  // Midtrans directly (pull), at most once per request.
  if (order.status === 'pending' && order.provider === 'midtrans' && midtransConfigured(c.env)) {
    const status = await getStatus(c.env, order.id).catch(() => null);
    if (status) {
      const result = outcome(status);
      if (result === 'paid' && Number(status.gross_amount) === order.amount) {
        await markPaid(db, c.env, order, null, publicOrigin(c));
      } else if (result === 'expired' || result === 'failed') {
        await db.update(schema.orders).set({ status: result }).where(eq(schema.orders.id, order.id));
      }
      order = (await db.query.orders.findFirst({ where: eq(schema.orders.id, order.id) })) ?? order;
    }
  }

  const event = await db.query.events.findFirst({ where: eq(schema.events.id, order.eventId) });
  if (!event) fail(404, 'event_not_found');
  const ids = await orderPhotoIds(db, order);
  const body: OrderView = {
    token: order.token,
    status: order.status,
    email: order.email,
    bib: order.bib,
    kind: order.kind,
    amount: order.amount,
    createdAt: order.createdAt.toISOString(),
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
    event: { slug: event.slug, name: event.name, date: event.date, city: event.city },
    itemCount: ids.length,
    downloads:
      order.status === 'paid'
        ? ids.map((photoId) => ({
            photoId,
            thumbUrl: publicThumb(photoId),
            downloadUrl: orderDownload(order.token, photoId),
          }))
        : [],
  };
  c.header('cache-control', 'no-store');
  return c.json(body);
});

app.post('/photos/:photoId/removal', async (c) => {
  await limit(c, 'PUBLIC_LIMIT', 'removal');
  const db = createDb(c.env.DB);
  const input = await parseJson(c, removalRequestSchema);
  const photo = await db.query.photos.findFirst({ where: eq(schema.photos.id, c.req.param('photoId')) });
  if (!photo) fail(404, 'photo_not_found', 'Photo not found.');
  await db.insert(schema.removalRequests).values({
    id: newId(),
    photoId: photo.id,
    eventId: photo.eventId,
    email: input.email,
    reason: input.reason,
  });
  return c.json({ ok: true }, 201);
});

export default app;
