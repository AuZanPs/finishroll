import { Link } from 'react-router';
import { DEFAULT_PLATFORM_FEE_PCT, formatIdr, splitRevenue } from '@finishroll/shared';
import { button } from '@/components/button-variants';
import { PageHead } from '@/components/PageHead';
import { usePageMeta } from '@/lib/hooks';
import { PlanGrid } from './Home';

const BUNDLE = 75_000;
const SHARE = 70;

const FAQ = [
  {
    q: 'Is there a setup fee or a contract?',
    a: 'No. Creating an event is free and you can archive it any time. On the Sell photos plan you only pay the platform fee when a photo sells.',
  },
  {
    q: 'How do runners pay?',
    a: 'QRIS, GoPay, ShopeePay or a bank virtual account, on a secure checkout run by Midtrans. Runners get a receipt and a private download link by email.',
  },
  {
    q: 'What about refunds?',
    a: 'A runner who bought a photo that isn\'t them can ask within 7 days and is refunded for those photos. Refunded sales come out of that order\'s split.',
  },
  {
    q: 'Can I see who earned what?',
    a: 'Yes. The studio shows the split for every paid order and exports it as CSV, per photographer.',
  },
];

export function Pricing() {
  usePageMeta(
    'Pricing',
    'Rp 0 to start. Finishroll takes 10% of each photo sale; the rest is split between photographers and the organizer automatically.',
  );
  // Three photos in the bundle, all shot by one photographer.
  const lines = splitRevenue({
    gross: BUNDLE,
    platformFeePct: DEFAULT_PLATFORM_FEE_PCT,
    photographerSharePct: SHARE,
    photographers: ['photographer', 'photographer', 'photographer'],
  });
  const platform = lines.find((l) => l.party === 'platform')?.amount ?? 0;
  const photographer = lines.filter((l) => l.party === 'photographer').reduce((sum, l) => sum + l.amount, 0);
  const organizer = lines.find((l) => l.party === 'organizer')?.amount ?? 0;

  return (
    <div className="home-wrap">
      <PageHead
        title="Pricing"
        lede="Rp 0 to start. Finishroll only earns when a photo sells, and the rest is split with your team automatically."
      />

      <PlanGrid />

      <section className="mt-16" aria-labelledby="fee-heading">
        <h2 id="fee-heading" className="section-title">
          A worked revenue split
        </h2>
        <p className="mt-2 max-w-[60ch] text-muted-foreground">
          A runner buys the "All my photos" bundle for {formatIdr(BUNDLE)}. All three photos were shot by one
          photographer, and the photographer share for this event is {SHARE}%.
        </p>
        <dl className="fee-example mt-6">
          <div className="fee-example__row">
            <dt>Paid by the runner</dt>
            <dd>{formatIdr(BUNDLE)}</dd>
          </div>
          <div className="fee-example__row">
            <dt>Finishroll platform fee ({DEFAULT_PLATFORM_FEE_PCT}%)</dt>
            <dd>{formatIdr(platform)}</dd>
          </div>
          <div className="fee-example__row">
            <dt>Photographer ({SHARE}% of the rest)</dt>
            <dd>{formatIdr(photographer)}</dd>
          </div>
          <div className="fee-example__row fee-example__row--total">
            <dt>Organizer (what remains)</dt>
            <dd>{formatIdr(organizer)}</dd>
          </div>
        </dl>
        <p className="mt-4 max-w-[60ch] text-sm text-muted-foreground">
          When a bundle holds photos from several photographers, their share is divided by how many photos each
          one shot. Every share rounds down and the leftover rupiah go to the organizer, so nobody is ever paid
          more than was collected.
        </p>
      </section>

      <section className="mt-16" aria-labelledby="pricing-faq-heading">
        <h2 id="pricing-faq-heading" className="section-title">
          Pricing questions
        </h2>
        <div className="faq">
          {FAQ.map((item) => (
            <details key={item.q}>
              <summary>{item.q}</summary>
              <p className="faq__body">{item.a}</p>
            </details>
          ))}
        </div>
        <Link to="/sign-up" className={button({ variant: 'primary', size: 'lg', class: 'mt-8' })}>
          Create a free event
        </Link>
      </section>
    </div>
  );
}
