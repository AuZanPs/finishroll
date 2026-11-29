/**
 * Better Auth, built per request (Workers keep no state between requests).
 * Email and password only; organizers and photographers sign in, runners
 * never need an account.
 */
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Db } from '../db';
import { schema } from '../db';
import type { Env } from '../env';
import { loggableLink, mailConfigured, sendMail } from './mail';

export function createAuth(db: Db, env: Env) {
  const secure = env.BETTER_AUTH_URL.startsWith('https://');
  if (secure && (env.BETTER_AUTH_SECRET ?? '').length < 32) {
    throw new Error('BETTER_AUTH_SECRET must be at least 32 characters on an https deployment.');
  }
  const trustedOrigins = env.CORS_ORIGINS
    ? env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
    : [env.BETTER_AUTH_URL];

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
      },
    }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    basePath: '/api/auth',
    trustedOrigins,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user, url }) => {
        if (!mailConfigured(env)) console.log('password_reset_link', { to: user.email, url: loggableLink(url) });
        await sendMail(env, {
          to: user.email,
          subject: 'Reset your Finishroll password',
          text: [
            'Hi,',
            '',
            'Someone asked to reset the password for your Finishroll account.',
            'This link works once and expires in an hour:',
            '',
            url,
            '',
            "If this wasn't you, ignore this email. Your password stays the same.",
            '',
            'Finishroll',
          ].join('\n'),
        });
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 14,
      updateAge: 60 * 60 * 24,
    },
    advanced: {
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
      defaultCookieAttributes: { sameSite: 'lax', secure, httpOnly: true },
    },
  });
}
