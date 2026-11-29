import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { PLANS, formatIdr, normalizeBib } from '@finishroll/shared';
import { button } from '@/components/button-variants';
import { BibInput } from '@/components/BibInput';
import {
  CameraIcon,
  CheckIcon,
  FaceIcon,
  FlagIcon,
  LockIcon,
  SearchIcon,
  ShieldIcon,
  TicketIcon,
} from '@/components/icons';
import { ReceiptPaper } from '@/components/ReceiptPaper';
import { api } from '@/lib/api';
import { usePageMeta } from '@/lib/hooks';
import { formatEventDate } from '@/lib/format';

type Tile = { bib: string; land?: boolean; tone: 1 | 2 | 3 | 4; x: string; match?: boolean };

const WALL_LEFT: Tile[][] = [
  [
    { bib: '#1024', tone: 2, x: '40%', match: true },
    { bib: '#0217', land: true, tone: 1, x: '58%' },
  ],
  [
    { bib: '#3301', land: true, tone: 3, x: '30%' },
    { bib: '#0886', tone: 1, x: '52%' },
  ],
];
const WALL_RIGHT: Tile[][] = [
  [
    { bib: '#5120', tone: 1, x: '44%' },
    { bib: '#0042', land: true, tone: 4, x: '62%' },
  ],
  [
    { bib: '#1024', land: true, tone: 2, x: '36%', match: true },
    { bib: '#2719', tone: 3, x: '50%' },
  ],
];
const RIBBON: Tile[] = [
  { bib: '#1024', tone: 2, x: '40%', match: true },
  { bib: '#0217', tone: 1, x: '58%' },
  { bib: '#3301', tone: 3, x: '30%' },
  { bib: '#0042', tone: 4, x: '62%' },
  { bib: '#5120', tone: 1, x: '44%' },
  { bib: '#2719', tone: 3, x: '50%' },
];

function WallTile({ tile }: { tile: Tile }) {
  return (
    <div
      className={`wall-tile${tile.land ? ' wall-tile--land' : ''}${tile.match ? ' wall-tile--match' : ''}`}
      data-tone={tile.tone}
      style={{ ['--x' as string]: tile.x }}
    >
      <span className="wall-tile__tag">{tile.bib}</span>
    </div>
  );
}

const RUNNER_STEPS = [
  { title: 'Pick your event', body: "Open the gallery from the organizer's link, or search for it on Finishroll." },
  { title: 'Type your bib number', body: 'Every photo with that number shows up. No account needed.' },
  {
    title: 'Buy or download',
    body: 'Pick photos one by one or take the "All my photos" bundle. Pay with QRIS, GoPay, ShopeePay or a virtual account.',
  },
];
const ORGANIZER_STEPS = [
  { title: 'Create a free event', body: 'Add the name, date, city and prices. It costs Rp 0 to start.' },
  {
    title: 'Upload your photos',
    body: 'Drop hundreds of JPEGs at once. Bib numbers are read for you, and you can fix any of them.',
  },
  {
    title: 'Get paid your share',
    body: 'Every sale is split between photographers and the organizer automatically. Export a CSV any time.',
  },
];

const FAQ = [
  {
    q: 'Why bib numbers instead of face scanning?',
    a: "A face is biometric data under Indonesia's Personal Data Protection Law (UU PDP), and Komdigi said in October 2025 that face data needs explicit consent. Every runner already wears a printed bib number, so that is all we use. We never scan, store or match anyone's face.",
  },
  {
    q: 'Do runners need an account?',
    a: 'No. Runners type their bib number and, if they buy, an email address. The order link is the proof of purchase and the place to download the photos.',
  },
  {
    q: 'What does it cost organizers?',
    a: 'Rp 0 to start. Finishroll takes 10% of each photo sale. The rest is split between photographers and the organizer, using the share you set.',
  },
  {
    q: "What if a bib can't be read?",
    a: 'A bib hidden by a hand, a jacket or another runner can be missed. In the studio, photographers can type the number themselves or ask Finishroll to read the photo again.',
  },
  {
    q: 'Can I run a free event without selling photos?',
    a: 'Yes. Choose "Free downloads" when you create the event, and runners download full resolution with no watermark.',
  },
  {
    q: "I'm in someone else's photo and want it removed.",
    a: 'Open the photo in the gallery and press "Ask to remove this photo". The organizer reviews every request.',
  },
  {
    q: 'I bought a photo that is not me. Can I get a refund?',
    a: 'Yes. Ask within 7 days from the photo itself ("Ask to remove this photo") or by email, and we refund photos that do not show you.',
  },
];

export function Home() {
  usePageMeta(null);
  const navigate = useNavigate();
  const events = useQuery({ queryKey: ['events', ''], queryFn: () => api.events.list() });
  const [slug, setSlug] = useState('');
  const [bib, setBib] = useState('');
  const [error, setError] = useState<string | null>(null);

  const list = events.data ?? [];
  const selected = slug || list[0]?.slug || '';

  function submit(event: FormEvent) {
    event.preventDefault();
    const clean = normalizeBib(bib);
    if (!clean) {
      setError('Enter your bib number, for example 1024.');
      return;
    }
    setError(null);
    if (!selected) {
      navigate(`/events?bib=${encodeURIComponent(clean)}`);
      return;
    }
    navigate(`/e/${encodeURIComponent(selected)}?bib=${encodeURIComponent(clean)}`);
  }

  return (
    <>
      <section className="home-wrap home-hero" aria-labelledby="home-title">
        <div className="home-wall home-wall--l" aria-hidden="true">
          {WALL_LEFT.map((col, i) => (
            <div key={i} className="home-wall__col">
              {col.map((tile) => (
                <WallTile key={tile.bib + tile.tone} tile={tile} />
              ))}
            </div>
          ))}
        </div>

        <div className="home-ask">
          <p className="home-ask__eyebrow">For small races, fun runs and run clubs</p>
          <h1 id="home-title" className="home-ask__title">
            Your race photos,
            <br />
            found by bib number.
          </h1>
          <p className="home-ask__lede">
            Type your bib number and every photo of you from that event shows up. No face scanning, no
            account.
          </p>

          <form className="bib-search" role="search" aria-label="Find photos by bib number" onSubmit={submit} noValidate>
            <div className="bib-search__part bib-search__part--event">
              <label htmlFor="home-event" className="bib-search__label">
                Event
              </label>
              {list.length > 0 ? (
                <select
                  id="home-event"
                  className="bib-search__control"
                  value={selected}
                  onChange={(e) => setSlug(e.target.value)}
                >
                  {list.map((ev) => (
                    <option key={ev.slug} value={ev.slug}>
                      {ev.name} · {formatEventDate(ev.date, 'short')}
                    </option>
                  ))}
                </select>
              ) : (
                <select id="home-event" className="bib-search__control" disabled value="">
                  <option value="">
                    {events.isPending ? 'Loading events…' : events.isError ? 'Pick on the next page' : 'No public events yet'}
                  </option>
                </select>
              )}
            </div>
            <div className="bib-search__part bib-search__part--bib">
              <label htmlFor="home-bib" className="bib-search__label">
                Bib number
              </label>
              <BibInput
                id="home-bib"
                wrapperClassName="contents"
                className="bib-search__control bib-search__control--bib"
                toggleClassName="bib-search__abc"
                placeholder="e.g. 1024"
                value={bib}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'home-bib-error' : undefined}
                onChange={setBib}
              />
            </div>
            <button type="submit" className="bib-search__submit">
              <SearchIcon size={18} />
              <span>Search</span>
            </button>
          </form>
          {error ? (
            <p id="home-bib-error" className="bib-search__error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="home-hero__actions">
            <Link to="/sign-up" className={button({ variant: 'primary', size: 'xl', pill: true, class: 'home-cta--hero' })}>
              Create a free event
            </Link>
            <Link to="/events" className={button({ variant: 'outline', size: 'xl', pill: true })}>
              Browse events
            </Link>
          </div>
          <p className="home-hero__pay">Pay with QRIS · GoPay · ShopeePay · Virtual account</p>
        </div>

        <div className="home-wall home-wall--r" aria-hidden="true">
          {WALL_RIGHT.map((col, i) => (
            <div key={i} className="home-wall__col">
              {col.map((tile) => (
                <WallTile key={tile.bib + tile.tone} tile={tile} />
              ))}
            </div>
          ))}
        </div>

        <div className="home-ribbon" aria-hidden="true">
          {RIBBON.map((tile) => (
            <WallTile key={tile.bib} tile={tile} />
          ))}
        </div>
      </section>

      <section className="home-band home-band--deep" aria-labelledby="how-heading">
        <div className="home-wrap">
          <h2 id="how-heading" className="home-heading">
            How it works
          </h2>
          <p className="home-sub">From the finish line to your phone's camera roll, in three steps.</p>
          <div className="home-steps">
            <StepsCard who="For runners" icon={<TicketIcon size={20} />} steps={RUNNER_STEPS} />
            <StepsCard who="For organizers and photographers" icon={<CameraIcon size={20} />} steps={ORGANIZER_STEPS} />
          </div>
        </div>
      </section>

      <section className="home-band" aria-labelledby="privacy-heading">
        <div className="home-wrap home-privacy">
          <div>
            <p className="eyebrow">Privacy</p>
            <h2 id="privacy-heading" className="home-heading mt-2">
              No face scanning.
            </h2>
            <p className="home-sub">
              A face is biometric data under Indonesia's Personal Data Protection Law (UU PDP), and
              Komdigi said in October 2025 that face data needs explicit consent. Finishroll doesn't use it at
              all: photos are found only by the number printed on the bib.
            </p>
            <Link to="/privacy" className="link-button mt-3">
              Read the privacy policy
            </Link>
          </div>
          <ul className="home-privacy__points">
            <li>
              <FaceIcon size={22} />
              <div>
                <strong>No face recognition</strong>
                <span>Nobody's face is scanned, stored or matched.</span>
              </div>
            </li>
            <li>
              <SearchIcon size={22} />
              <div>
                <strong>Search by bib only</strong>
                <span>The only thing read from a photo is the bib number, never who the runner is.</span>
              </div>
            </li>
            <li>
              <LockIcon size={22} />
              <div>
                <strong>Watermarked previews</strong>
                <span>Originals open only for buyers, or for everyone at a free-download event.</span>
              </div>
            </li>
            <li>
              <FlagIcon size={22} />
              <div>
                <strong>Removal on request</strong>
                <span>Anyone in a photo can ask the organizer to take it down.</span>
              </div>
            </li>
          </ul>
        </div>
      </section>

      <section className="home-band home-band--deep" aria-labelledby="receipt-heading">
        <div className="home-wrap">
          <h2 id="receipt-heading" className="home-heading text-center">
            Pay once, keep them for good.
          </h2>
          <p className="home-sub mx-auto text-center">
            Every purchase comes with a receipt and a private link, emailed to you. The link is your
            proof of purchase and where you download again any time.
          </p>
          <div className="home-receipt">
            <div className="home-receipt__side">
              <div className="home-receipt__point">
                <strong>The "All my photos" bundle</strong>
                <span>One price for every photo with your bib number at that event.</span>
              </div>
              <div className="home-receipt__point">
                <strong>Local payments</strong>
                <span>QRIS, GoPay, ShopeePay and bank virtual accounts. No credit card needed.</span>
              </div>
            </div>
            <ReceiptPaper
              caption="A sample Finishroll receipt for a photo purchase"
              title="Finishroll receipt"
              meta={['Sample · Kemayoran Fun Run 5K', formatEventDate('2026-02-08', 'weekday'), 'Bib #1024']}
              head={['No', 'Item', 'Rp']}
              lines={[
                { title: 'All my photos', sub: '8 photos', value: '75.000' },
                { title: 'Full resolution', sub: 'no watermark', value: '0' },
              ]}
              totals={[
                { label: 'Total', value: formatIdr(75_000), strong: true },
                { label: 'Paid with', value: 'QRIS' },
                { label: 'Photographer', value: '70% share' },
              ]}
              stamp="Paid"
            />
            <div className="home-receipt__side">
              <div className="home-receipt__point">
                <strong>Automatic revenue split</strong>
                <span>10% to the platform; the rest goes to each photographer for their photos, and to the organizer.</span>
              </div>
              <div className="home-receipt__point">
                <strong>No account</strong>
                <span>Just an email for the receipt. Your order link is your proof and your download page.</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="home-band" aria-labelledby="pricing-heading">
        <div className="home-wrap">
          <h2 id="pricing-heading" className="home-heading">
            Fair pricing for small races
          </h2>
          <p className="home-sub">Starts at Rp 0. Finishroll only earns when your photos sell.</p>
          <PlanGrid />
          <Link to="/pricing" className="link-button mt-4">
            See a worked revenue split
          </Link>
        </div>
      </section>

      <section className="home-band home-band--deep" aria-labelledby="faq-heading">
        <div className="home-wrap">
          <h2 id="faq-heading" className="home-heading">
            Questions people ask
          </h2>
          <div className="faq">
            {FAQ.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p className="faq__body">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="home-band" aria-labelledby="close-heading">
        <div className="home-wrap home-close">
          <ShieldIcon size={28} />
          <h2 id="close-heading" className="home-heading">
            Next race, every runner finds their photos.
          </h2>
          <p className="home-sub mx-auto">
            Set up an event in a few minutes. Share the link in the runners' group chat and let the bib
            numbers do the work.
          </p>
          <div className="home-hero__actions mt-1">
            <Link to="/sign-up" className={button({ variant: 'primary', size: 'xl', pill: true })}>
              Create a free event
            </Link>
            <Link to="/events" className={button({ variant: 'outline', size: 'xl', pill: true })}>
              <SearchIcon size={18} />
              Find your photos
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function StepsCard({
  who,
  icon,
  steps,
}: {
  who: string;
  icon: ReactNode;
  steps: { title: string; body: string }[];
}) {
  return (
    <div className="home-steps__card">
      <h3 className="home-steps__who">
        {icon}
        {who}
      </h3>
      <ol className="home-steps__list">
        {steps.map((step, i) => (
          <li key={step.title}>
            <span className="home-steps__num">{String(i + 1).padStart(2, '0')}</span>
            <div>
              <p className="home-steps__title">{step.title}</p>
              <p className="home-steps__body">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function PlanGrid() {
  return (
    <div className="plans">
      {PLANS.map((plan, i) => (
        <article key={plan.id} className={`plan${i === 0 ? ' plan--lead' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="plan__name">{plan.name}</h3>
            {i === 0 ? <span className="badge badge--ink">Start here</span> : null}
          </div>
          <p className="plan__price">{plan.price}</p>
          <p className="plan__note">{plan.priceNote}</p>
          <p className="plan__summary">{plan.summary}</p>
          <ul className="plan__features">
            {plan.features.map((f) => (
              <li key={f}>
                <CheckIcon size={18} />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <Link
            to="/sign-up"
            className={button({ variant: i === 0 ? 'primary' : 'outline', size: 'lg', block: true })}
          >
            {plan.id === 'club' ? 'Start with your club' : plan.id === 'free' ? 'Set up a free event' : 'Create a free event'}
          </Link>
        </article>
      ))}
    </div>
  );
}
