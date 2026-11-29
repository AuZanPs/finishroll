/**
 * Turning an order paid: the one place that writes ledger lines, so a
 * duplicate webhook or a second status check can never pay anyone twice
 * (the status flip is conditional and the ledger has a unique key).
 */
import { and, eq, inArray } from 'drizzle-orm';
import { splitRevenue } from '@finishroll/shared';
import type { Db } from '../db';
import { schema } from '../db';
import type { EventRow, OrderRow } from '../db/schema';
import type { Env } from '../env';
import { newId } from './ids';
import { sendOrderLink } from './mail';

/** The photos an order covers. A bundle resolves by bib, so later tags are included. */
export async function orderPhotoIds(db: Db, order: OrderRow): Promise<string[]> {
  if (order.kind === 'bundle' || order.kind === 'free') {
    const rows = await db
      .select({ id: schema.photos.id })
      .from(schema.photoBibs)
      .innerJoin(schema.photos, eq(schema.photos.id, schema.photoBibs.photoId))
      .where(
        and(
          eq(schema.photoBibs.eventId, order.eventId),
          eq(schema.photoBibs.bib, order.bib),
          eq(schema.photos.hidden, false),
        ),
      );
    return [...new Set(rows.map((r) => r.id))];
  }
  const rows = await db
    .select({ id: schema.orderItems.photoId })
    .from(schema.orderItems)
    .innerJoin(schema.photos, eq(schema.photos.id, schema.orderItems.photoId))
    .where(and(eq(schema.orderItems.orderId, order.id), eq(schema.photos.hidden, false)));
  return rows.map((r) => r.id);
}

export async function markPaid(
  db: Db,
  env: Env,
  order: OrderRow,
  providerRef: string | null,
  origin: string,
): Promise<boolean> {
  const updated = await db
    .update(schema.orders)
    .set({ status: 'paid', paidAt: new Date(), providerRef: providerRef ?? order.providerRef })
    .where(and(eq(schema.orders.id, order.id), inArray(schema.orders.status, ['pending', 'expired', 'failed'])))
    .returning({ id: schema.orders.id });
  if (updated.length === 0) return false; // already paid

  const event = (await db.query.events.findFirst({
    where: eq(schema.events.id, order.eventId),
  })) as EventRow;
  const photoIds = await orderPhotoIds(db, order);
  const shooters = photoIds.length
    ? await db
        .select({ id: schema.photos.id, by: schema.photos.photographerId })
        .from(schema.photos)
        .where(inArray(schema.photos.id, photoIds))
    : [];
  const lines = splitRevenue({
    gross: order.amount,
    platformFeePct: event.platformFeePct,
    photographerSharePct: event.photographerSharePct,
    // The organizer's own uploads count as the organizer's.
    photographers: shooters.map((s) => (s.by && s.by !== event.ownerId ? s.by : null)),
  });
  if (order.amount > 0) {
    await db.batch(
      lines.map((l) =>
        db
          .insert(schema.ledger)
          .values({
            id: newId(),
            orderId: order.id,
            eventId: order.eventId,
            party: l.party,
            userId: l.userId,
            amount: l.amount,
          })
          .onConflictDoNothing(),
      ) as [never, ...never[]],
    );
  }

  await sendOrderLink(env, {
    to: order.email,
    eventName: event.name,
    bib: order.bib,
    url: `${origin}/o/${order.token}`,
    count: photoIds.length,
  });
  return true;
}
