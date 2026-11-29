/**
 * Finishroll API — Hono on Cloudflare Workers.
 *
 *   /api/auth/*        Better Auth (email and password)
 *   /api/me            the signed-in organizer or photographer
 *   /api/events/*      public events, bib search, checkout
 *   /api/orders/*      a runner's order and downloads
 *   /api/photos/*      removal requests
 *   /api/studio/*      events, uploads, tagging, sales, team
 *   /api/payments/*    Midtrans notifications
 *   /media/*           photo bytes from R2
 *
 * The queue handler reads bib numbers off new uploads (lib/bib-reader.ts).
 */
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { createDb } from './db';
import type { AppEnv, BibJob, Env } from './env';
import { createAuth } from './lib/auth';
import { handleBibBatch } from './lib/bib-reader';
import { expireStaleOrders } from './lib/housekeeping';
import { fail, limit, requireUser } from './lib/http';
import media from './routes/media';
import payments from './routes/payments';
import publicRoutes from './routes/public';
import studio from './routes/studio';

const app = new Hono<AppEnv>();

app.use('*', secureHeaders({ crossOriginResourcePolicy: 'same-origin' }));

// Session for every API and media request (cheap: one cookie lookup).
app.use('/api/*', async (c, next) => {
  c.set('user', null);
  if (!c.req.path.startsWith('/api/auth/') && !c.req.path.startsWith('/api/payments/')) {
    const auth = createAuth(createDb(c.env.DB), c.env);
    const session = await auth.api.getSession({ headers: c.req.raw.headers }).catch(() => null);
    if (session?.user) c.set('user', { id: session.user.id, name: session.user.name, email: session.user.email });
  }
  await next();
});
app.use('/media/studio/*', async (c, next) => {
  c.set('user', null);
  const auth = createAuth(createDb(c.env.DB), c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers }).catch(() => null);
  if (session?.user) c.set('user', { id: session.user.id, name: session.user.name, email: session.user.email });
  await next();
});

app.on(['GET', 'POST'], '/api/auth/*', async (c) => {
  if (c.req.method === 'POST') await limit(c, 'AUTH_LIMIT', 'auth');
  return createAuth(createDb(c.env.DB), c.env).handler(c.req.raw);
});

app.get('/healthz', (c) => c.text('ok'));
app.get('/api/health', (c) => c.json({ ok: true }));
app.get('/api/me', (c) => {
  const user = requireUser(c);
  return c.json({ id: user.id, name: user.name, email: user.email });
});

app.route('/api', publicRoutes);
app.route('/api', payments);
app.route('/api/studio', studio);
app.route('/media', media);

app.all('/api/*', () => fail(404, 'not_found'));

app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse();
  console.error('unhandled', c.req.method, c.req.path, String(err));
  return c.json({ error: 'server_error', message: 'Something went wrong. Please try again.' }, 500);
});

export default {
  fetch: app.fetch,
  async queue(batch: MessageBatch<BibJob>, env: Env) {
    await handleBibBatch(batch, env);
  },
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      expireStaleOrders(env).then((r) => {
        if (r.checked) console.log('orders_housekeeping', r);
      }),
    );
  },
} satisfies ExportedHandler<Env, BibJob>;

export { app };
