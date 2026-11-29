/**
 * Money is whole rupiah in integers everywhere. IDR has no minor unit in
 * practice, and Midtrans takes `gross_amount` as an integer.
 */

const idr = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

/** `25000` → `Rp 25.000` */
export function formatIdr(amount: number): string {
  return idr.format(Math.round(amount)).replace(/ /g, ' ');
}

export type SplitInput = {
  /** What the runner paid, whole rupiah. */
  gross: number;
  /** The platform's cut, whole percent (0 to 100). */
  platformFeePct: number;
  /** The photographers' share of what is left after the platform fee. */
  photographerSharePct: number;
  /**
   * Who shot each photo in the order, one entry per photo. A bundle is split
   * by photo count, so a photographer with three of five photos takes 3/5 of
   * the photographers' pool. `null` means the organizer shot it.
   */
  photographers: (string | null)[];
};

export type SplitLine =
  | { party: 'platform'; userId: null; amount: number }
  | { party: 'organizer'; userId: null; amount: number }
  | { party: 'photographer'; userId: string; amount: number };

/**
 * Split one paid order into ledger lines that always add up to `gross`.
 * Rounding goes down on every share and the remainder lands with the
 * organizer, so nobody is ever paid a rupiah that was not collected.
 */
export function splitRevenue(input: SplitInput): SplitLine[] {
  const gross = Math.max(0, Math.floor(input.gross));
  const feePct = clampPct(input.platformFeePct);
  const shooterPct = clampPct(input.photographerSharePct);

  const platform = Math.floor((gross * feePct) / 100);
  const net = gross - platform;
  const pool = Math.floor((net * shooterPct) / 100);

  const counts = new Map<string, number>();
  let attributed = 0;
  for (const id of input.photographers) {
    if (!id) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
    attributed += 1;
  }
  const total = input.photographers.length;

  const lines: SplitLine[] = [{ party: 'platform', userId: null, amount: platform }];
  let paidToShooters = 0;
  if (total > 0 && attributed > 0) {
    // Sort for a stable ledger order.
    for (const [userId, n] of [...counts.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      const amount = Math.floor((pool * n) / total);
      if (amount > 0) {
        lines.push({ party: 'photographer', userId, amount });
        paidToShooters += amount;
      }
    }
  }
  lines.push({ party: 'organizer', userId: null, amount: net - paidToShooters });
  return lines;
}

function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.floor(n)));
}
