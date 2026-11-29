import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ZodType } from 'zod';
import type { AppEnv, SessionUser } from '../env';

export function fail(status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 429 | 503, error: string, message?: string): never {
  throw new HTTPException(status, {
    res: Response.json({ error, ...(message ? { message } : {}) }, { status }),
  });
}

export function requireUser(c: Context<AppEnv>): SessionUser {
  const user = c.get('user');
  if (!user) fail(401, 'unauthorized', 'Sign in to open the studio.');
  return user;
}

export async function parseJson<T>(c: Context<AppEnv>, schema: ZodType<T>): Promise<T> {
  const body = await c.req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    fail(400, 'invalid_input', first?.message ?? 'Some details are not valid.');
  }
  return parsed.data;
}

/** The public origin links are built from (the web app's origin). */
export const publicOrigin = (c: Context<AppEnv>) =>
  (c.env.BETTER_AUTH_URL || new URL(c.req.url).origin).replace(/\/+$/, '');

export async function limit(c: Context<AppEnv>, which: 'PUBLIC_LIMIT' | 'AUTH_LIMIT', scope: string) {
  const binding = c.env[which];
  if (!binding) return;
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const { success } = await binding.limit({ key: `${scope}:${ip}` });
  if (!success) fail(429, 'rate_limited', 'Too many requests. Try again in a moment.');
}

/** Order tokens are 32 URL-safe characters (lib/ids.ts newToken). */
export const isToken = (v: string) => /^[A-Za-z0-9_-]{32}$/.test(v);
