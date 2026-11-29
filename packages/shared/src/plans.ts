/**
 * What Finishroll charges organizers. Shown on the pricing page and used by the
 * API when it writes the platform's ledger line.
 */
export type PlanId = 'sell' | 'club' | 'free';

export type Plan = {
  id: PlanId;
  name: string;
  price: string;
  priceNote: string;
  feePct: number;
  summary: string;
  features: string[];
};

export const PLANS: Plan[] = [
  {
    id: 'sell',
    name: 'Sell photos',
    price: 'Rp 0',
    priceNote: 'per event',
    feePct: 10,
    summary: 'For small races and freelance photographers. Pay only when a photo sells.',
    features: [
      '10% platform fee per sale',
      'Runners find photos by bib number, no face scanning',
      'QRIS, GoPay, ShopeePay and virtual accounts',
      'Automatic revenue split for every photographer',
      '"All my photos" bundle for runners',
    ],
  },
  {
    id: 'club',
    name: 'Run club',
    price: 'Rp 149.000',
    priceNote: 'per month',
    feePct: 5,
    summary: 'For clubs with weekly runs and a regular photographer.',
    features: [
      'Platform fee drops to 5%',
      'Unlimited events every month',
      "A gallery with your club's name and logo",
      'Payout reports as CSV',
    ],
  },
  {
    id: 'free',
    name: 'Free for runners',
    price: 'Rp 1.500',
    priceNote: 'per runner',
    feePct: 0,
    summary: 'The organizer pays and every runner downloads for free. Made for sponsors.',
    features: [
      'Minimum Rp 750.000 per event',
      'Full-resolution downloads with no watermark',
      'No account needed for runners',
      'Download report for sponsors',
    ],
  },
];

export const DEFAULT_PLATFORM_FEE_PCT = 10;
