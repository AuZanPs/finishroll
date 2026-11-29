/**
 * The studio: organizers run events, photographers upload. Every route
 * needs a session; owner-only routes say so.
 */
import { and, count, countDistinct, desc, eq, inArray, lt, or, sql, sum } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  addMemberSchema,
  createEventSchema,
  DEFAULT_PLATFORM_FEE_PCT,
  normalizeBib,
  parseBibList,
  updateEventSchema,
  updatePhotoSchema,
  type RemovalRequestView,
  type StudioEventDetail,
  type StudioEventSummary,
  type StudioPhotoPage,
  type StudioSales,
} from '@finishroll/shared';
import { z } from 'zod';
import { createDb, schema, type Db } from '../db';
import type { EventRow, PhotoRow } from '../db/schema';
import type { AppEnv, SessionUser } from '../env';
import { linkPendingMemberships, membership, type Membership } from '../lib/access';
import { fail, parseJson, requireUser } from '../lib/http';
import { newId, slugify } from '../lib/ids';
import { sniffFile } from '../lib/image-sniff';
import { keys, studioUrl } from '../lib/media';
import { studioPhoto } from '../lib/views';

const app = new Hono<AppEnv>();

const MAX_ORIGINAL = 25 * 1024 * 1024;
const MAX_PREVIEW = 3 * 1024 * 1024;
const MAX_THUMB = 600 * 1024;
const PAGE = 60;

async function member(db: Db, user: SessionUser, eventId: string): Promise<Membership> {
  const m = await membership(db, user, eventId);
  if (!m) fail(404, 'event_not_found', 'Event not found.');
  return m;
}

function owner(m: Membership): void {
  if (m.role !== 'owner') fail(403, 'owner_only', "Only the event's organizer can do this.");
}

async function paidRevenue(db: Db, eventIds: string[]) {
  if (eventIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ eventId: schema.orders.eventId, total: sum(schema.orders.amount) })
    .from(schema.orders)
    .where(and(inArray(schema.orders.eventId, eventIds), eq(schema.orders.status, 'paid')))
    .groupBy(schema.orders.eventId);
  return new Map(rows.map((r) => [r.eventId, Number(r.total ?? 0)]));
}

async function detail(db: Db, user: SessionUser, m: Membership): Promise<StudioEventDetail> {
  const e = m.event;
  const [photoStats] = await db
    .select({
      photos: count(),
      pending: sql<number>`sum(case when ${schema.photos.bibStatus} = 'pending' then 1 else 0 end)`,
    })
    .from(schema.photos)
    .where(eq(schema.photos.eventId, e.id));
  const [tagged] = await db
    .select({ n: countDistinct(schema.photoBibs.photoId), bibs: countDistinct(schema.photoBibs.bib) })
    .from(schema.photoBibs)
    .where(eq(schema.photoBibs.eventId, e.id));
  const [orderStats] = await db
    .select({ n: count(), total: sum(schema.orders.amount) })
    .from(schema.orders)
    .where(and(eq(schema.orders.eventId, e.id), eq(schema.orders.status, 'paid')));
  const [mine] = await db
    .select({ total: sum(schema.ledger.amount) })
    .from(schema.ledger)
    .where(
      and(
        eq(schema.ledger.eventId, e.id),
        m.role === 'owner'
          ? eq(schema.ledger.party, 'organizer')
          : and(eq(schema.ledger.party, 'photographer'), eq(schema.ledger.userId, user.id)),
      ),
    );
  const members = await db
    .select({
      email: schema.eventMembers.email,
      role: schema.eventMembers.role,
      name: schema.users.name,
      userId: schema.eventMembers.userId,
    })
    .from(schema.eventMembers)
    .leftJoin(schema.users, eq(schema.users.id, schema.eventMembers.userId))
    .where(eq(schema.eventMembers.eventId, e.id))
    .orderBy(schema.eventMembers.createdAt);

  const photos = photoStats?.photos ?? 0;
  const pending = Number(photoStats?.pending ?? 0);
  const taggedN = tagged?.n ?? 0;
  return {
    id: e.id,
    slug: e.slug,
    name: e.name,
    date: e.date,
    city: e.city,
    mode: e.mode,
    status: e.status,
    role: m.role,
    photoCount: photos,
    revenue: Number(orderStats?.total ?? 0),
    description: e.description,
    pricePerPhoto: e.pricePerPhoto,
    bundlePrice: e.bundlePrice,
    photographerSharePct: e.photographerSharePct,
    platformFeePct: e.platformFeePct,
    stats: {
      photos,
      tagged: taggedN,
      pending,
      untagged: Math.max(0, photos - taggedN - pending),
      bibs: tagged?.bibs ?? 0,
      orders: orderStats?.n ?? 0,
      revenue: Number(orderStats?.total ?? 0),
      myEarnings: Number(mine?.total ?? 0),
    },
    members: members.map((r) => ({
      email: r.email,
      role: r.role,
      name: r.name ?? null,
      joined: Boolean(r.userId),
    })),
  };
}

// ─── events ───────────────────────────────────────────────────────────────

app.get('/events', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  await linkPendingMemberships(db, user);
  const rows = await db
    .select({ e: schema.events, role: schema.eventMembers.role })
    .from(schema.eventMembers)
    .innerJoin(schema.events, eq(schema.events.id, schema.eventMembers.eventId))
    .where(or(eq(schema.eventMembers.userId, user.id), eq(schema.eventMembers.email, user.email.toLowerCase())))
    .orderBy(desc(schema.events.date));
  const byId = new Map<string, { e: EventRow; role: 'owner' | 'photographer' }>();
  for (const r of rows) {
    const role = r.e.ownerId === user.id ? 'owner' : r.role;
    if (!byId.has(r.e.id) || role === 'owner') byId.set(r.e.id, { e: r.e, role });
  }
  const ids = [...byId.keys()];
  const photoCounts = ids.length
    ? await db
        .select({ eventId: schema.photos.eventId, n: count() })
        .from(schema.photos)
        .where(inArray(schema.photos.eventId, ids))
        .groupBy(schema.photos.eventId)
    : [];
  const pc = new Map(photoCounts.map((r) => [r.eventId, r.n]));
  const revenue = await paidRevenue(db, ids);
  const out: StudioEventSummary[] = [...byId.values()].map(({ e, role }) => ({
    id: e.id,
    slug: e.slug,
    name: e.name,
    date: e.date,
    city: e.city,
    mode: e.mode,
    status: e.status,
    role,
    photoCount: pc.get(e.id) ?? 0,
    revenue: revenue.get(e.id) ?? 0,
  }));
  return c.json(out);
});

app.post('/events', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const input = await parseJson(c, createEventSchema);
  const base = slugify(`${input.name} ${input.date.slice(0, 4)}`) || 'event';
  const taken = await db.query.events.findFirst({ where: eq(schema.events.slug, base) });
  const slug = taken ? `${base}-${newId().slice(0, 4)}` : base;
  const id = newId();
  const fee = Number(c.env.PLATFORM_FEE_PCT ?? DEFAULT_PLATFORM_FEE_PCT);
  await db.batch([
    db.insert(schema.events).values({
      id,
      slug,
      ownerId: user.id,
      name: input.name,
      date: input.date,
      city: input.city,
      mode: input.mode,
      pricePerPhoto: input.pricePerPhoto,
      bundlePrice: input.bundlePrice,
      photographerSharePct: input.photographerSharePct,
      platformFeePct: Number.isFinite(fee) ? fee : DEFAULT_PLATFORM_FEE_PCT,
    }),
    db
      .insert(schema.eventMembers)
      .values({ eventId: id, email: user.email.toLowerCase(), userId: user.id, role: 'owner' }),
  ]);
  return c.json(await detail(db, user, await member(db, user, id)), 201);
});

app.get('/events/:id', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  return c.json(await detail(db, user, await member(db, user, c.req.param('id'))));
});

app.patch('/events/:id', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const m = await member(db, user, c.req.param('id'));
  owner(m);
  const input = await parseJson(c, updateEventSchema);
  await db
    .update(schema.events)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(schema.events.id, m.event.id));
  return c.json(await detail(db, user, await member(db, user, m.event.id)));
});

app.post('/events/:id/members', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const m = await member(db, user, c.req.param('id'));
  owner(m);
  const { email } = await parseJson(c, addMemberSchema);
  const existing = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  await db
    .insert(schema.eventMembers)
    .values({ eventId: m.event.id, email, userId: existing?.id ?? null, role: 'photographer' })
    .onConflictDoNothing();
  return c.json(await detail(db, user, m), 201);
});

app.delete('/events/:id/members/:email', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const m = await member(db, user, c.req.param('id'));
  owner(m);
  const email = decodeURIComponent(c.req.param('email')).toLowerCase();
  await db
    .delete(schema.eventMembers)
    .where(
      and(
        eq(schema.eventMembers.eventId, m.event.id),
        eq(schema.eventMembers.email, email),
        eq(schema.eventMembers.role, 'photographer'),
      ),
    );
  return c.json(await detail(db, user, m));
});

// ─── photos ───────────────────────────────────────────────────────────────

async function withBibs(db: Db, rows: { p: PhotoRow; by: string | null }[]) {
  const ids = rows.map((r) => r.p.id);
  const bibRows = ids.length
    ? await db
        .select({ photoId: schema.photoBibs.photoId, bib: schema.photoBibs.bib })
        .from(schema.photoBibs)
        .where(inArray(schema.photoBibs.photoId, ids))
    : [];
  const bibs = new Map<string, string[]>();
  for (const b of bibRows) bibs.set(b.photoId, [...(bibs.get(b.photoId) ?? []), b.bib]);
  return rows.map((r) => studioPhoto(r.p, bibs.get(r.p.id) ?? [], r.by));
}

async function onePhoto(db: Db, id: string) {
  const [row] = await db
    .select({ p: schema.photos, by: schema.users.name })
    .from(schema.photos)
    .leftJoin(schema.users, eq(schema.users.id, schema.photos.photographerId))
    .where(eq(schema.photos.id, id));
  if (!row) fail(404, 'photo_not_found', 'Photo not found.');
  return row;
}

app.get('/events/:id/photos', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const m = await member(db, user, c.req.param('id'));
  const filter = c.req.query('filter') ?? 'all';
  const bib = normalizeBib(c.req.query('bib') ?? '');
  const cursor = c.req.query('cursor');

  const conds = [eq(schema.photos.eventId, m.event.id)];
  if (filter === 'hidden') conds.push(eq(schema.photos.hidden, true));
  if (filter === 'untagged') {
    conds.push(
      sql`not exists (select 1 from ${schema.photoBibs} where ${schema.photoBibs.photoId} = ${schema.photos.id})`,
    );
  }
  if (bib) {
    conds.push(
      sql`exists (select 1 from ${schema.photoBibs} where ${schema.photoBibs.photoId} = ${schema.photos.id} and ${schema.photoBibs.bib} = ${bib})`,
    );
  }
  if (cursor) {
    const [ms, id] = cursor.split('_');
    const at = new Date(Number(ms));
    if (id && Number.isFinite(at.getTime())) {
      conds.push(
        or(lt(schema.photos.createdAt, at), and(eq(schema.photos.createdAt, at), lt(schema.photos.id, id)))!,
      );
    }
  }
  const rows = await db
    .select({ p: schema.photos, by: schema.users.name })
    .from(schema.photos)
    .leftJoin(schema.users, eq(schema.users.id, schema.photos.photographerId))
    .where(and(...conds))
    .orderBy(desc(schema.photos.createdAt), desc(schema.photos.id))
    .limit(PAGE + 1);
  const page = rows.slice(0, PAGE);
  const last = page[page.length - 1];
  const body: StudioPhotoPage = {
    photos: await withBibs(db, page),
    nextCursor: rows.length > PAGE && last ? `${last.p.createdAt.getTime()}_${last.p.id}` : null,
  };
  return c.json(body);
});

const uploadFields = z.object({
  width: z.coerce.number().int().min(1).max(20000),
  height: z.coerce.number().int().min(1).max(20000),
  bibs: z.string().max(400).optional().default(''),
});

function asFile(v: unknown): File | null {
  return v instanceof File ? v : null;
}

app.post('/events/:id/photos', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const m = await member(db, user, c.req.param('id'));
  if (m.event.status === 'archived') fail(409, 'event_archived', 'This event is archived.');

  const form = await c.req.formData().catch(() => null);
  if (!form) fail(400, 'invalid_upload', "The upload couldn't be read.");
  const original = asFile(form.get('original'));
  const preview = asFile(form.get('preview'));
  const thumb = asFile(form.get('thumb'));
  if (!original || !preview || !thumb) fail(400, 'invalid_upload', 'The photo files are incomplete.');
  if (original.size > MAX_ORIGINAL) fail(413, 'too_large', 'Photos can be up to 25 MB.');
  if (preview.size > MAX_PREVIEW || thumb.size > MAX_THUMB) fail(413, 'too_large', 'The preview is too large.');
  const [originalType, previewType, thumbType] = await Promise.all([
    sniffFile(original),
    sniffFile(preview),
    sniffFile(thumb),
  ]);
  if (!originalType) fail(415, 'unsupported_type', 'Use a JPEG, PNG or WebP file.');
  if (previewType !== 'image/jpeg' || thumbType !== 'image/jpeg') {
    fail(415, 'unsupported_type', 'Previews must be JPEG.');
  }
  const fields = uploadFields.safeParse({
    width: form.get('width'),
    height: form.get('height'),
    bibs: form.get('bibs') ?? undefined,
  });
  if (!fields.success) fail(400, 'invalid_upload', "The photo dimensions aren't valid.");

  const id = newId();
  const k = keys(m.event.id, id);
  const meta = (type: string) => ({ httpMetadata: { contentType: type } });
  await Promise.all([
    c.env.PHOTOS.put(k.original, original.stream(), meta(originalType)),
    c.env.PHOTOS.put(k.preview, preview.stream(), meta('image/jpeg')),
    c.env.PHOTOS.put(k.thumb, thumb.stream(), meta('image/jpeg')),
  ]);

  const manual = parseBibList(fields.data.bibs);
  await db.batch([
    db.insert(schema.photos).values({
      id,
      eventId: m.event.id,
      photographerId: user.id,
      originalKey: k.original,
      previewKey: k.preview,
      thumbKey: k.thumb,
      width: fields.data.width,
      height: fields.data.height,
      bytes: original.size,
      bibStatus: manual.length ? 'manual' : 'pending',
    }),
    ...manual.map((bib) =>
      db.insert(schema.photoBibs).values({ photoId: id, eventId: m.event.id, bib, source: 'manual' }),
    ),
    ...(m.event.coverPhotoId
      ? []
      : [db.update(schema.events).set({ coverPhotoId: id }).where(eq(schema.events.id, m.event.id))]),
  ]);
  if (!manual.length) {
    await c.env.BIB_QUEUE.send({ photoId: id }).catch((err: unknown) => {
      console.error('bib_enqueue_failed', id, String(err));
    });
  }
  const row = await onePhoto(db, id);
  const [view] = await withBibs(db, [row]);
  return c.json(view, 201);
});

async function photoAccess(db: Db, user: SessionUser, photoId: string) {
  const row = await onePhoto(db, photoId);
  const m = await member(db, user, row.p.eventId);
  const canEdit = m.role === 'owner' || row.p.photographerId === user.id;
  if (!canEdit) fail(403, 'not_your_photo', 'You can only change photos you uploaded.');
  return { row, m };
}

app.patch('/photos/:photoId', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const { row } = await photoAccess(db, user, c.req.param('photoId'));
  const input = await parseJson(c, updatePhotoSchema);
  const writes = [];
  if (input.bibs) {
    const bibs = parseBibList(input.bibs.join(','));
    writes.push(
      db.delete(schema.photoBibs).where(eq(schema.photoBibs.photoId, row.p.id)),
      ...bibs.map((bib) =>
        db.insert(schema.photoBibs).values({ photoId: row.p.id, eventId: row.p.eventId, bib, source: 'manual' }),
      ),
      db.update(schema.photos).set({ bibStatus: 'manual' }).where(eq(schema.photos.id, row.p.id)),
    );
  }
  if (input.hidden !== undefined) {
    writes.push(db.update(schema.photos).set({ hidden: input.hidden }).where(eq(schema.photos.id, row.p.id)));
  }
  if (writes.length) await db.batch(writes as [never, ...never[]]);
  const [view] = await withBibs(db, [await onePhoto(db, row.p.id)]);
  return c.json(view);
});

app.post('/photos/:photoId/reread', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const { row } = await photoAccess(db, user, c.req.param('photoId'));
  await db.update(schema.photos).set({ bibStatus: 'pending' }).where(eq(schema.photos.id, row.p.id));
  await c.env.BIB_QUEUE.send({ photoId: row.p.id });
  const [view] = await withBibs(db, [await onePhoto(db, row.p.id)]);
  return c.json(view);
});

app.delete('/photos/:photoId', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const { row } = await photoAccess(db, user, c.req.param('photoId'));
  // A photo someone paid for stays downloadable for them: hide it instead.
  const [sold] = await db
    .select({ n: count() })
    .from(schema.orderItems)
    .innerJoin(schema.orders, eq(schema.orders.id, schema.orderItems.orderId))
    .where(and(eq(schema.orderItems.photoId, row.p.id), eq(schema.orders.status, 'paid')));
  const [bundled] = await db
    .select({ n: count() })
    .from(schema.orders)
    .innerJoin(
      schema.photoBibs,
      and(eq(schema.photoBibs.eventId, schema.orders.eventId), eq(schema.photoBibs.bib, schema.orders.bib)),
    )
    .where(
      and(
        eq(schema.photoBibs.photoId, row.p.id),
        eq(schema.orders.status, 'paid'),
        inArray(schema.orders.kind, ['bundle', 'free']),
      ),
    );
  if ((sold?.n ?? 0) + (bundled?.n ?? 0) > 0) fail(409, 'photo_sold', 'Someone has bought this photo. Hide it instead, so the buyer can still download it.');
  await db.delete(schema.photos).where(eq(schema.photos.id, row.p.id));
  await c.env.PHOTOS.delete([row.p.originalKey, row.p.previewKey, row.p.thumbKey]);
  return c.json({ ok: true });
});

// ─── money ────────────────────────────────────────────────────────────────

async function salesFor(db: Db, eventId: string): Promise<StudioSales> {
  const orders = await db
    .select()
    .from(schema.orders)
    .where(eq(schema.orders.eventId, eventId))
    .orderBy(desc(schema.orders.createdAt))
    .limit(300);
  const lines = await db
    .select({ party: schema.ledger.party, userId: schema.ledger.userId, total: sum(schema.ledger.amount) })
    .from(schema.ledger)
    .where(eq(schema.ledger.eventId, eventId))
    .groupBy(schema.ledger.party, schema.ledger.userId);
  const shooterIds = lines.filter((l) => l.party === 'photographer' && l.userId).map((l) => l.userId as string);
  const people = shooterIds.length
    ? await db
        .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email })
        .from(schema.users)
        .where(inArray(schema.users.id, shooterIds))
    : [];
  const who = new Map(people.map((p) => [p.id, p]));
  const total = (party: string) =>
    lines.filter((l) => l.party === party).reduce((s, l) => s + Number(l.total ?? 0), 0);
  return {
    orders: orders.map((o) => ({
      id: o.id,
      email: o.email,
      bib: o.bib,
      kind: o.kind,
      amount: o.amount,
      status: o.status,
      createdAt: o.createdAt.toISOString(),
    })),
    totals: {
      gross: total('platform') + total('organizer') + total('photographer'),
      platform: total('platform'),
      organizer: total('organizer'),
      photographers: lines
        .filter((l) => l.party === 'photographer' && l.userId)
        .map((l) => ({
          userId: l.userId as string,
          name: who.get(l.userId as string)?.name ?? 'Photographer',
          email: who.get(l.userId as string)?.email ?? '',
          amount: Number(l.total ?? 0),
        }))
        .sort((a, b) => b.amount - a.amount),
    },
  };
}

app.get('/events/:id/sales', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const m = await member(db, user, c.req.param('id'));
  owner(m);
  return c.json(await salesFor(db, m.event.id));
});

const csvCell = (v: string | number) => {
  const s = String(v);
  // Quote everything and neutralise formula injection in spreadsheet apps.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

app.get('/events/:id/payouts.csv', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const m = await member(db, user, c.req.param('id'));
  owner(m);
  const s = await salesFor(db, m.event.id);
  const rows: (string | number)[][] = [
    ['recipient', 'email', 'role', 'amount_idr'],
    ...s.totals.photographers.map((p) => [p.name, p.email, 'photographer', p.amount]),
    ['Organizer', user.email, 'organizer', s.totals.organizer],
    ['Finishroll', '', 'platform fee', s.totals.platform],
    ['Total', '', '', s.totals.gross],
  ];
  const csv = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  return new Response(`﻿${csv}\r\n`, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="payouts-${m.event.slug}.csv"`,
      'cache-control': 'private, no-store',
    },
  });
});

// ─── removal requests ─────────────────────────────────────────────────────

app.get('/events/:id/removals', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const m = await member(db, user, c.req.param('id'));
  owner(m);
  const rows = await db
    .select()
    .from(schema.removalRequests)
    .where(eq(schema.removalRequests.eventId, m.event.id))
    .orderBy(desc(schema.removalRequests.createdAt))
    .limit(200);
  const out: RemovalRequestView[] = rows.map((r) => ({
    id: r.id,
    photoId: r.photoId,
    thumbUrl: studioUrl(r.photoId, 'thumb'),
    email: r.email,
    reason: r.reason,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
  }));
  return c.json(out);
});

const removalAction = z.object({ action: z.enum(['remove', 'keep']) });

app.post('/removals/:id', async (c) => {
  const user = requireUser(c);
  const db = createDb(c.env.DB);
  const req = await db.query.removalRequests.findFirst({ where: eq(schema.removalRequests.id, c.req.param('id')) });
  if (!req) fail(404, 'request_not_found', 'Request not found.');
  owner(await member(db, user, req.eventId));
  const { action } = await parseJson(c, removalAction);
  await db.batch([
    db
      .update(schema.removalRequests)
      .set({ status: action === 'remove' ? 'removed' : 'kept' })
      .where(eq(schema.removalRequests.id, req.id)),
    ...(action === 'remove'
      ? [db.update(schema.photos).set({ hidden: true }).where(eq(schema.photos.id, req.photoId))]
      : []),
  ]);
  return c.json({ ok: true });
});

export default app;
