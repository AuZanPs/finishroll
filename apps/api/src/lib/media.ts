/**
 * R2 layout and the URLs the web app uses. Originals never get a public
 * URL: they stream through /media/o/:token/:photoId after a paid order, or
 * /media/free/:photoId on a free event.
 */
import type { PhotoRow } from '../db/schema';
import type { Env } from '../env';

export const keys = (eventId: string, photoId: string) => ({
  original: `o/${eventId}/${photoId}.jpg`,
  preview: `p/${eventId}/${photoId}.jpg`,
  thumb: `t/${eventId}/${photoId}.jpg`,
});

export const publicThumb = (id: string) => `/media/p/${id}/thumb`;
export const publicPreview = (id: string) => `/media/p/${id}/preview`;
export const studioUrl = (id: string, size: 'thumb' | 'preview' | 'original') =>
  `/media/studio/${id}/${size}`;
export const orderDownload = (token: string, id: string) => `/media/o/${token}/${id}`;
export const freeDownload = (id: string) => `/media/free/${id}`;

export async function streamObject(
  env: Env,
  key: string,
  opts: { cache: 'public' | 'private'; filename?: string },
): Promise<Response> {
  const obj = await env.PHOTOS.get(key);
  if (!obj) return new Response('Not found', { status: 404 });
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('etag', obj.httpEtag);
  if (!headers.has('content-type')) headers.set('content-type', 'image/jpeg');
  headers.set(
    'cache-control',
    opts.cache === 'public' ? 'public, max-age=86400, immutable' : 'private, no-store',
  );
  headers.set('x-content-type-options', 'nosniff');
  if (opts.filename) headers.set('content-disposition', `attachment; filename="${opts.filename}"`);
  return new Response(obj.body, { headers });
}

export const downloadName = (eventSlug: string, photo: Pick<PhotoRow, 'id'>) =>
  `finishroll-${eventSlug}-${photo.id.slice(0, 8)}.jpg`;
