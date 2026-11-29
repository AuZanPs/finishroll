/**
 * Who may do what in the studio. Membership is by email so an organizer can
 * add a photographer before they sign up; the first visit links the user id.
 */
import { and, eq, isNull } from 'drizzle-orm';
import type { Db } from '../db';
import { schema } from '../db';
import type { EventRow } from '../db/schema';
import type { SessionUser } from '../env';

export type Membership = { event: EventRow; role: 'owner' | 'photographer' };

export async function linkPendingMemberships(db: Db, user: SessionUser): Promise<void> {
  await db
    .update(schema.eventMembers)
    .set({ userId: user.id })
    .where(and(eq(schema.eventMembers.email, user.email.toLowerCase()), isNull(schema.eventMembers.userId)));
}

export async function membership(
  db: Db,
  user: SessionUser,
  eventId: string,
): Promise<Membership | null> {
  const event = await db.query.events.findFirst({ where: eq(schema.events.id, eventId) });
  if (!event) return null;
  if (event.ownerId === user.id) return { event, role: 'owner' };
  const row = await db.query.eventMembers.findFirst({
    where: and(
      eq(schema.eventMembers.eventId, eventId),
      eq(schema.eventMembers.email, user.email.toLowerCase()),
    ),
  });
  if (!row) return null;
  return { event, role: row.role };
}
