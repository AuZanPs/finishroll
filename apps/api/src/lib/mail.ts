/**
 * Order links by mail, through Cloudflare Email Service. Sends only when
 * EMAIL_FROM is set; otherwise logs, so local development needs nothing.
 */
import type { Env } from '../env';

export const mailConfigured = (env: Pick<Env, 'EMAIL' | 'EMAIL_FROM'>) => Boolean(env.EMAIL && env.EMAIL_FROM);

/** Links carry sign-in or download tokens, so only local dev links are ever written to the logs. */
export function loggableLink(url: string): string {
  try {
    const host = new URL(url).hostname;
    if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost')) return url;
  } catch {
    // Fall through to the redacted form.
  }
  return '[redacted]';
}

/** Plain-text mail. Logs instead of sending when no sender is configured. */
export async function sendMail(
  env: Pick<Env, 'EMAIL' | 'EMAIL_FROM'>,
  input: { to: string; subject: string; text: string },
): Promise<void> {
  if (!env.EMAIL || !env.EMAIL_FROM) {
    console.log('mail_skipped', { to: input.to, subject: input.subject });
    return;
  }
  try {
    await env.EMAIL.send({ from: env.EMAIL_FROM, to: input.to, subject: input.subject, text: input.text } as never);
  } catch (err) {
    console.error('mail_failed', String(err));
  }
}

export async function sendOrderLink(
  env: Env,
  input: { to: string; eventName: string; bib: string; url: string; count: number },
): Promise<void> {
  const subject = `Your photos from ${input.eventName} are ready`;
  const text = [
    `Hi,`,
    ``,
    `We've received your payment for bib ${input.bib} at ${input.eventName}.`,
    `${input.count} ${input.count === 1 ? 'photo is' : 'photos are'} ready to download at full resolution, without a watermark:`,
    ``,
    input.url,
    ``,
    `Keep this link. Anyone who has it can download the photos.`,
    ``,
    `Finishroll`,
  ].join('\n');

  if (!mailConfigured(env)) console.log('order_link', { to: input.to, url: loggableLink(input.url) });
  // A mail failure never blocks the order: the order page shows the downloads.
  await sendMail(env, { to: input.to, subject, text });
}
