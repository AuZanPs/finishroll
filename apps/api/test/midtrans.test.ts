import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env';
import { sha512Hex } from '../src/lib/crypto';
import { newToken, slugify } from '../src/lib/ids';
import { outcome, verifyNotification } from '../src/lib/midtrans';

const env = { MIDTRANS_SERVER_KEY: 'SB-Mid-server-test' } as Env;

describe('midtrans', () => {
  it('accepts a correctly signed notification and rejects a forged one', async () => {
    const body = { order_id: 'ord1', status_code: '200', gross_amount: '75000.00' };
    const signature_key = await sha512Hex(`ord1200${body.gross_amount}${env.MIDTRANS_SERVER_KEY}`);
    expect(await verifyNotification(env, { ...body, signature_key })).toBe(true);
    expect(await verifyNotification(env, { ...body, gross_amount: '1.00', signature_key })).toBe(false);
    expect(await verifyNotification({} as Env, { ...body, signature_key })).toBe(false);
  });

  it('maps statuses', () => {
    expect(outcome({ order_id: 'a', transaction_status: 'settlement' })).toBe('paid');
    expect(outcome({ order_id: 'a', transaction_status: 'capture', fraud_status: 'accept' })).toBe('paid');
    expect(outcome({ order_id: 'a', transaction_status: 'capture', fraud_status: 'challenge' })).toBe('pending');
    expect(outcome({ order_id: 'a', transaction_status: 'pending' })).toBe('pending');
    expect(outcome({ order_id: 'a', transaction_status: 'expire' })).toBe('expired');
    expect(outcome({ order_id: 'a', transaction_status: 'deny' })).toBe('failed');
  });
});

describe('ids', () => {
  it('slugifies event names', () => {
    expect(slugify('Fun Run Kemang 5K 2026')).toBe('fun-run-kemang-5k-2026');
    expect(slugify('  Lari Pagi — Bogor!! ')).toBe('lari-pagi-bogor');
  });
  it('makes url-safe tokens', () => {
    const t = newToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(newToken()).not.toBe(t);
  });
});
