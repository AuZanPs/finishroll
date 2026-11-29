/**
 * Photo bytes out of R2. Watermarked thumbs and previews are public for a
 * published event; an original needs a paid order, a free event, or a
 * studio member.
 */
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { createDb, schema, type Db } from '../db';
import type { AppEnv } from '../env';
import { membership } from '../lib/access';
import { isToken } from '../lib/http';
import { downloadName, streamObject } from '../lib/media';
import { orderPhotoIds } from '../lib/orders';

const app = new Hono<AppEnv>();

async function photoWithEvent(db: Db, id: string) {
  const [row] = await db
    .select({ p: schema.photos, e: schema.events })
    .from(schema.photos)
    .innerJoin(schema.events, eq(schema.events.id, schema.photos.eventId))
    .where(eq(schema.photos.id, id));
  return row ?? null;
}

const notFound = () => new Response('Not found', { status: 404 });

app.get('/p/:photoId/:size{thumb|preview}', async (c) => {
  const db = createDb(c.env.DB);
  const row = await photoWithEvent(db, c.req.param('photoId'));
  if (!row || row.p.hidden || row.e.status !== 'published') return notFound();
  const key = c.req.param('size') === 'thumb' ? row.p.thumbKey : row.p.previewKey;
  return streamObject(c.env, key, { cache: 'public' });
});

app.get('/free/:photoId', async (c) => {
  const db = createDb(c.env.DB);
  const row = await photoWithEvent(db, c.req.param('photoId'));
  if (!row || row.p.hidden || row.e.status !== 'published' || row.e.mode !== 'free') return notFound();
  return streamObject(c.env, row.p.originalKey, { cache: 'private', filename: downloadName(row.e.slug, row.p) });
});

app.get('/o/:token/:photoId', async (c) => {
  if (!isToken(c.req.param('token'))) return notFound();
  const db = createDb(c.env.DB);
  const order = await db.query.orders.findFirst({
    where: and(eq(schema.orders.token, c.req.param('token')), eq(schema.orders.status, 'paid')),
  });
  if (!order) return notFound();
  const photoId = c.req.param('photoId');
  const covered = await orderPhotoIds(db, order);
  if (!covered.includes(photoId)) return notFound();
  const row = await photoWithEvent(db, photoId);
  if (!row) return notFound();
  return streamObject(c.env, row.p.originalKey, { cache: 'private', filename: downloadName(row.e.slug, row.p) });
});

app.get('/studio/:photoId/:size{thumb|preview|original}', async (c) => {
  const user = c.get('user');
  if (!user) return new Response('Unauthorized', { status: 401 });
  const db = createDb(c.env.DB);
  const row = await photoWithEvent(db, c.req.param('photoId'));
  if (!row || !(await membership(db, user, row.e.id))) return notFound();
  const size = c.req.param('size');
  const key = size === 'thumb' ? row.p.thumbKey : size === 'preview' ? row.p.previewKey : row.p.originalKey;
  return streamObject(c.env, key, {
    cache: 'private',
    ...(size === 'original' ? { filename: downloadName(row.e.slug, row.p) } : {}),
  });
});

export default app;
