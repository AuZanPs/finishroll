#!/usr/bin/env node
/**
 * End-to-end check against a running `wrangler dev` (pnpm -F @finishroll/api dev),
 * with ALLOW_DEV_PAYMENTS=true and BETTER_AUTH_URL pointing at BASE.
 *
 *   node scripts/smoke.mjs                 # http://localhost:8787
 *   BASE=http://localhost:5173 node scripts/smoke.mjs
 *   node scripts/smoke.mjs --keep          # leave the demo event published
 *
 * Walks the whole product: an organizer signs up, creates and publishes an
 * event, adds a photographer who uploads, a runner searches by bib, buys the
 * bundle, pays, and downloads; then the ledger and the access rules.
 */
import { readFile } from 'node:fs/promises';

const BASE = (process.env.BASE ?? 'http://localhost:8787').replace(/\/+$/, '');
const KEEP = process.argv.includes('--keep');
const run = Date.now().toString(36);
const fixtures = new URL('./fixtures/', import.meta.url);

let failures = 0;
function check(label, ok, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failures += 1;
}

function client() {
  const jar = new Map();
  async function call(path, init = {}) {
    const headers = new Headers(init.headers);
    headers.set('origin', BASE);
    if (jar.size) headers.set('cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
    if (init.json !== undefined) {
      headers.set('content-type', 'application/json');
      init.body = JSON.stringify(init.json);
    }
    const res = await fetch(BASE + path, { ...init, headers, redirect: 'manual' });
    for (const line of res.headers.getSetCookie?.() ?? []) {
      const [pair] = line.split(';');
      const i = pair.indexOf('=');
      jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const type = res.headers.get('content-type') ?? '';
    const body = type.includes('json') ? await res.json() : await res.arrayBuffer();
    return { status: res.status, body, headers: res.headers };
  }
  return call;
}

async function upload(call, eventId, bibs) {
  const form = new FormData();
  for (const [field, file] of [
    ['original', 'original.jpg'],
    ['preview', 'preview.jpg'],
    ['thumb', 'thumb.jpg'],
  ]) {
    form.set(field, new Blob([await readFile(new URL(file, fixtures))], { type: 'image/jpeg' }), file);
  }
  form.set('width', '2400');
  form.set('height', '1600');
  if (bibs) form.set('bibs', bibs);
  return call(`/api/studio/events/${eventId}/photos`, { method: 'POST', body: form });
}

const organizer = client();
const photographer = client();
const runner = client();
const orgEmail = `organizer-${run}@example.com`;
const shooterEmail = `shooter-${run}@example.com`;

let r = await organizer('/api/auth/sign-up/email', {
  method: 'POST',
  json: { name: 'Rina Penyelenggara', email: orgEmail, password: 'finishroll-smoke-1' },
});
check('organizer signs up', r.status === 200, r.status);
r = await organizer('/api/me');
check('session works', r.status === 200 && r.body.email === orgEmail);

r = await organizer('/api/studio/events', {
  method: 'POST',
  json: { name: `Fun Run Smoke ${run}`, date: '2026-12-07', city: 'Jakarta', pricePerPhoto: 25000, bundlePrice: 75000, photographerSharePct: 70 },
});
check('creates event', r.status === 201, JSON.stringify(r.body));
const event = r.body;

r = await organizer(`/api/studio/events/${event.id}/members`, { method: 'POST', json: { email: shooterEmail } });
check('adds photographer before they sign up', r.status === 201 && r.body.members.some((m) => m.email === shooterEmail && !m.joined));
await photographer('/api/auth/sign-up/email', {
  method: 'POST',
  json: { name: 'Budi Fotografer', email: shooterEmail, password: 'finishroll-smoke-2' },
});
r = await photographer('/api/studio/events');
check('photographer sees the event', r.status === 200 && r.body.some((e) => e.id === event.id && e.role === 'photographer'));

r = await upload(photographer, event.id, '1024, 0389');
check('photographer uploads with bibs', r.status === 201 && r.body.bibs.join() === '389,1024', JSON.stringify(r.body));
const shot = r.body;
r = await upload(organizer, event.id, '1024');
check('organizer uploads', r.status === 201);

const bad = new FormData();
bad.set('original', new Blob(['<svg/>'], { type: 'image/jpeg' }), 'x.jpg');
bad.set('preview', new Blob(['<svg/>'], { type: 'image/jpeg' }), 'x.jpg');
bad.set('thumb', new Blob(['<svg/>'], { type: 'image/jpeg' }), 'x.jpg');
bad.set('width', '10');
bad.set('height', '10');
r = await organizer(`/api/studio/events/${event.id}/photos`, { method: 'POST', body: bad });
check('rejects a non-image named .jpg', r.status === 415, r.status);

r = await runner(`/api/events/${event.slug}/search?bib=1024`);
check('draft event is not public', r.status === 404);
r = await photographer(`/api/studio/events/${event.id}`, { method: 'PATCH', json: { status: 'published' } });
check('photographer cannot publish', r.status === 403);
r = await organizer(`/api/studio/events/${event.id}`, { method: 'PATCH', json: { status: 'published' } });
check('organizer publishes without resetting prices', r.status === 200 && r.body.pricePerPhoto === 25000 && r.body.status === 'published');

r = await runner(`/api/events/${event.slug}/search?bib=01024`);
check('runner finds both photos by bib (leading zero ignored)', r.status === 200 && r.body.photos.length === 2);
r = await runner(`/media/p/${shot.id}/thumb`);
check('watermarked thumb is public', r.status === 200);
r = await runner(`/media/studio/${shot.id}/original`);
check('original is not public', r.status === 401);

r = await runner(`/api/events/${event.slug}/orders`, { method: 'POST', json: { email: 'pelari@example.com', bib: '1024', bundle: true } });
check('runner starts a bundle checkout', r.status === 201 && r.body.amount === 75000, JSON.stringify(r.body));
const order = r.body;
r = await runner(`/api/events/${event.slug}/orders`, { method: 'POST', json: { email: 'pelari@example.com', bib: '1024', bundle: true } });
check('a second tap reuses the open checkout', r.status === 200 && r.body.token === order.token);
r = await runner(`/media/o/${order.token}/${shot.id}`);
check('no download before paying', r.status === 404);

r = await runner(order.redirectUrl);
check('pays (dev payment)', r.status === 302);
r = await runner(order.redirectUrl);
check('paying twice is harmless', r.status === 302);
r = await runner(`/api/orders/${order.token}`);
check('order is paid with 2 downloads', r.body.status === 'paid' && r.body.downloads.length === 2);
r = await runner(`/media/o/${order.token}/${shot.id}`);
check('downloads the original', r.status === 200 && r.headers.get('content-disposition')?.includes('attachment'));

r = await organizer(`/api/studio/events/${event.id}/sales`);
const t = r.body.totals;
check(
  'ledger: 7.500 platform, 23.625 photographer, 43.875 organizer',
  t.gross === 75000 && t.platform === 7500 && t.organizer === 43875 && t.photographers[0]?.amount === 23625,
  JSON.stringify(t),
);
r = await photographer(`/api/studio/events/${event.id}/sales`);
check('photographer cannot read sales', r.status === 403);
r = await photographer(`/api/studio/events/${event.id}`);
check('photographer sees own earnings', r.body.stats.myEarnings === 23625);

r = await organizer(`/api/studio/photos/${shot.id}`, { method: 'DELETE' });
check('a sold photo cannot be deleted', r.status === 409);
r = await runner(`/api/photos/${shot.id}/removal`, { method: 'POST', json: { email: 'pelari@example.com', reason: 'Tolong hapus foto saya' } });
check('anyone can ask for removal', r.status === 201);
r = await organizer(`/api/studio/events/${event.id}/removals`);
const removal = r.body[0];
r = await organizer(`/api/studio/removals/${removal.id}`, { method: 'POST', json: { action: 'remove' } });
r = await runner(`/media/p/${shot.id}/thumb`);
check('removed photo disappears from the gallery', r.status === 404);
r = await runner(`/media/o/${order.token}/${shot.id}`);
check('and from downloads', r.status === 404);

r = await runner('/api/orders/not-a-real-token');
check('bad order token is a 404', r.status === 404);
r = await runner('/api/payments/midtrans/notify', { method: 'POST', json: { order_id: order.orderId, status_code: '200', gross_amount: '75000.00', signature_key: 'x' } });
check('forged payment notification is refused', r.status === 401);

if (!KEEP) {
  await organizer(`/api/studio/events/${event.id}`, { method: 'PATCH', json: { status: 'archived' } });
}
console.log(`\n${failures ? `${failures} check(s) failed` : 'all checks passed'}  ${KEEP ? `${BASE.replace(':8787', ':5173')}/e/${event.slug}` : ''}`);
process.exit(failures ? 1 : 0);
