/**
 * Midtrans Snap over fetch: one checkout per order, and the status API that
 * every notification is re-checked against before an order turns paid.
 * Sandbox unless MIDTRANS_IS_PRODUCTION is "true".
 */
import type { Env } from '../env';
import { sha512Hex, timingSafeEqual } from './crypto';

const live = (env: Env) => env.MIDTRANS_IS_PRODUCTION === 'true';
const snapBase = (env: Env) =>
  live(env) ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com';
const coreBase = (env: Env) =>
  live(env) ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';

export const midtransConfigured = (env: Env) => Boolean(env.MIDTRANS_SERVER_KEY);

async function call<T>(env: Env, url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Basic ${btoa(`${env.MIDTRANS_SERVER_KEY}:`)}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => null)) as T | null;
  if (!res.ok || json === null) throw new Error(`midtrans_${res.status}`);
  return json;
}

export function createSnap(
  env: Env,
  input: {
    orderId: string;
    amount: number;
    items: { id: string; price: number; quantity: number; name: string }[];
    email: string;
    finishUrl: string;
    expiryMinutes: number;
  },
) {
  return call<{ token: string; redirect_url: string }>(
    env,
    `${snapBase(env)}/snap/v1/transactions`,
    'POST',
    {
      transaction_details: { order_id: input.orderId, gross_amount: input.amount },
      item_details: input.items.map((i) => ({ ...i, name: i.name.slice(0, 50) })),
      customer_details: { email: input.email },
      // QRIS and e-wallets first: what runners pay with at a race.
      enabled_payments: [
        'other_qris',
        'gopay',
        'shopeepay',
        'bca_va',
        'bni_va',
        'bri_va',
        'permata_va',
        'other_va',
        'credit_card',
      ],
      credit_card: { secure: true },
      expiry: { unit: 'minutes', duration: input.expiryMinutes },
      callbacks: { finish: input.finishUrl },
    },
  );
}

export type MidtransStatus = {
  order_id: string;
  transaction_status?: string;
  fraud_status?: string;
  gross_amount?: string;
  status_code?: string;
};

export function getStatus(env: Env, orderId: string) {
  return call<MidtransStatus>(
    env,
    `${coreBase(env)}/v2/${encodeURIComponent(orderId)}/status`,
    'GET',
  );
}

/** `signature_key` = SHA-512(order_id + status_code + gross_amount + server key). */
export async function verifyNotification(
  env: Env,
  body: Record<string, unknown>,
): Promise<boolean> {
  const { order_id, status_code, gross_amount, signature_key } = body;
  if (
    typeof order_id !== 'string' ||
    typeof status_code !== 'string' ||
    typeof gross_amount !== 'string' ||
    typeof signature_key !== 'string' ||
    !env.MIDTRANS_SERVER_KEY
  ) {
    return false;
  }
  const expected = await sha512Hex(`${order_id}${status_code}${gross_amount}${env.MIDTRANS_SERVER_KEY}`);
  return timingSafeEqual(signature_key.toLowerCase(), expected);
}

/** What a Midtrans status means for our order. */
export function outcome(s: MidtransStatus): 'paid' | 'pending' | 'failed' | 'expired' {
  const t = s.transaction_status;
  if (t === 'settlement') return 'paid';
  if (t === 'capture') return s.fraud_status === 'accept' || !s.fraud_status ? 'paid' : 'pending';
  if (t === 'expire') return 'expired';
  if (t === 'deny' || t === 'cancel' || t === 'failure') return 'failed';
  return 'pending';
}
