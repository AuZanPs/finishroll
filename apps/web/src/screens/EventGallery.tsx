import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { normalizeBib, type PublicEvent, type PublicPhoto } from '@finishroll/shared';
import { BibInput } from '@/components/BibInput';
import { Button } from '@/components/Button';
import { button } from '@/components/button-variants';
import { Dialog, useDialogClose } from '@/components/Dialog';
import { TextField } from '@/components/Field';
import {
  CalendarIcon,
  CheckIcon,
  DownloadIcon,
  ImageIcon,
  InfoIcon,
  LocationIcon,
  SearchIcon,
} from '@/components/icons';
import { Lightbox } from '@/components/Lightbox';
import { PhotoTile } from '@/components/PhotoTile';
import {
  EmptyState,
  ErrorState,
  LoadingMark,
  PhotoGridSkeleton,
  Skeleton,
  SkeletonRegion,
  isNotFound,
} from '@/components/States';
import { useToast } from '@/components/Toast';
import { api, errorMessage } from '@/lib/api';
import { downloadAll, photoFilename } from '@/lib/download';
import { formatCount, formatEventDate, formatIdr, plural } from '@/lib/format';
import { usePageMeta } from '@/lib/hooks';
import { EMAIL_RE } from './Auth';

const PAY_METHODS = ['QRIS', 'GoPay', 'ShopeePay', 'Virtual account'] as const;

export function EventGallery() {
  const { slug = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const bib = normalizeBib(params.get('bib') ?? '') ?? '';

  const event = useQuery({
    queryKey: ['event', slug],
    queryFn: () => api.events.get(slug),
    enabled: Boolean(slug),
  });
  usePageMeta(
    event.data ? `Photos from ${event.data.name}` : event.isError ? 'Gallery not found' : 'Race gallery',
    event.data
      ? `Type your bib number to find your photos from ${event.data.name}, ${formatEventDate(event.data.date)} in ${event.data.city}.`
      : undefined,
  );

  if (event.isPending) return <GallerySkeleton />;
  if (event.isError) {
    return (
      <div className="page-col">
        {isNotFound(event.error) ? (
          <EmptyState
            headingLevel={1}
            icon={<SearchIcon size={22} />}
            title="Gallery not found"
            body="The link may be wrong, or the organizer hasn't published this gallery yet."
          >
            <Link to={`/events${bib ? `?bib=${encodeURIComponent(bib)}` : ''}`} className={button({ variant: 'primary' })}>
              Browse events
            </Link>
          </EmptyState>
        ) : (
          <ErrorState error={event.error} onRetry={() => void event.refetch()} headingLevel={1} />
        )}
      </div>
    );
  }

  return (
    <Gallery
      event={event.data}
      bib={bib}
      onBib={(next) =>
        setParams((prev) => {
          const p = new URLSearchParams(prev);
          if (next) p.set('bib', next);
          else p.delete('bib');
          return p;
        })
      }
    />
  );
}

function GallerySkeleton() {
  return (
    <div className="page-col">
      <SkeletonRegion label="Opening the gallery">
        <div className="gallery-head">
          <div className="min-w-0">
            <Skeleton className="skeleton--text w-28" />
            <Skeleton className="mt-3 h-9 w-3/4" />
            <Skeleton className="skeleton--text mt-4 w-2/3" />
            <div className="price-chips">
              <Skeleton className="h-8 w-36" />
              <Skeleton className="h-8 w-44" />
            </div>
          </div>
          <div>
            <Skeleton className="skeleton--text w-32" />
            <Skeleton className="mt-3 h-[52px] w-full" />
          </div>
        </div>
      </SkeletonRegion>
    </div>
  );
}

function Gallery({ event, bib, onBib }: { event: PublicEvent; bib: string; onBib: (bib: string) => void }) {
  const [input, setInput] = useState(bib);
  const [inputError, setInputError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [viewing, setViewing] = useState<number | null>(null);
  const [checkout, setCheckout] = useState<{ bundle: boolean } | null>(null);
  const sell = event.mode === 'sell';
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setInput(bib);
    setSelected(new Set());
    setViewing(null);
  }, [bib]);

  const search = useQuery({
    queryKey: ['search', event.slug, bib],
    queryFn: () => api.events.search(event.slug, bib),
    enabled: Boolean(bib),
    refetchInterval: (query) => (query.state.data?.stillIndexing ? 15_000 : false),
  });
  const photos = useMemo(() => search.data?.photos ?? [], [search.data]);
  const altFor = (i: number) => `Runner photo for bib ${bib}, ${i + 1} of ${photos.length}`;

  function submit(e: FormEvent) {
    e.preventDefault();
    const clean = normalizeBib(input);
    if (!clean) {
      setInputError('A bib number has at least one digit, for example 1024 or F207.');
      inputRef.current?.focus();
      return;
    }
    setInputError(null);
    if (clean === bib) void search.refetch();
    else onBib(clean);
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const announce = !bib
    ? ''
    : search.isPending
      ? `Searching photos for bib ${bib}`
      : search.isError
        ? `The search for bib ${bib} did not finish`
        : `${plural(photos.length, 'photo')} for bib ${bib}`;

  return (
    <div className="page-col">
      <header className="gallery-head">
        <div className="min-w-0">
          <p className="eyebrow">{sell ? 'Race gallery' : 'Race gallery · free downloads'}</p>
          <h1 className="page-title mt-1">{event.name}</h1>
          <p className="gallery-head__meta">
            <span>
              <CalendarIcon size={16} />
              {formatEventDate(event.date)}
            </span>
            <span>
              <LocationIcon size={16} />
              {event.city}
            </span>
            <span>
              <ImageIcon size={16} />
              {event.photoCount > 0 ? `${formatCount(event.photoCount)} photos` : 'No photos yet'}
            </span>
          </p>
          {sell ? (
            <p className="price-chips">
              <span className="price-chip">
                <strong>{formatIdr(event.pricePerPhoto)}</strong> per photo
              </span>
              {event.bundlePrice > 0 ? (
                <span className="price-chip">
                  All my photos <strong>{formatIdr(event.bundlePrice)}</strong>
                </span>
              ) : null}
            </p>
          ) : (
            <p className="price-chips">
              <span className="badge badge--success">Free full-resolution downloads</span>
            </p>
          )}
          {event.description ? <p className="gallery-head__desc">{event.description}</p> : null}
        </div>
        <form onSubmit={submit} noValidate role="search" aria-label="Find photos by bib number">
          <label htmlFor="gallery-bib" className="field__label">
            Your bib number
          </label>
          <div className="bib-form mt-2">
            <BibInput
              ref={inputRef}
              id="gallery-bib"
              value={input}
              onChange={setInput}
              placeholder="e.g. 1024"
              aria-invalid={inputError ? true : undefined}
              aria-describedby={inputError ? 'gallery-bib-error' : undefined}
              autoFocus={!bib && event.photoCount > 0}
            />
            <Button type="submit" variant="primary" size="lg" className="button-search" pending={search.isFetching && Boolean(bib)}>
              {search.isFetching && bib ? null : <SearchIcon size={18} />}
              Search
            </Button>
          </div>
          {inputError ? (
            <p id="gallery-bib-error" className="field__error mt-2" role="alert">
              {inputError}
            </p>
          ) : null}
        </form>
      </header>

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      <section className="gallery-results" aria-busy={search.isFetching || undefined} aria-label="Search results">
        {event.photoCount === 0 && !bib ? (
          <EmptyState
            icon={<ImageIcon size={22} />}
            title="No photos here yet"
            body="The photographers upload after the race. Keep this link and check back later; it won't change."
          />
        ) : !bib ? (
          <EmptyState
            icon={<SearchIcon size={22} />}
            title="Type your bib number"
            body="It's the number printed on the bib you wore. Your photos show up right away, no account needed."
          />
        ) : search.isPending ? (
          <PhotoGridSkeleton label={`Searching photos for bib ${bib}`} />
        ) : search.isError ? (
          <ErrorState error={search.error} onRetry={() => void search.refetch()} />
        ) : photos.length === 0 ? (
          <NoResults bib={bib} stillIndexing={search.data.stillIndexing} noPhotos={event.photoCount === 0} />
        ) : (
          <>
            <div className="gallery-results__head">
              <h2 className="gallery-results__count">
                {plural(photos.length, 'photo')} for <span className="bib-chip bib-chip--match">#{bib}</span>
              </h2>
              {sell ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setSelected(selected.size === photos.length ? new Set() : new Set(photos.map((p) => p.id)))
                  }
                >
                  {selected.size === photos.length ? 'Clear selection' : 'Select all'}
                </Button>
              ) : (
                <DownloadAllButton photos={photos} prefix={`${event.slug}-${bib}`} />
              )}
            </div>
            {search.data.stillIndexing ? <IndexingNote /> : null}
            {sell ? (
              <p className="gallery-results__hint">Tap a photo to select it. Use View to see it larger.</p>
            ) : null}
            <div className="photo-grid">
              {photos.map((photo, index) => {
                const on = selected.has(photo.id);
                return (
                  <PhotoTile
                    key={photo.id}
                    src={photo.thumbUrl}
                    width={photo.width}
                    height={photo.height}
                    alt={altFor(index)}
                    label={sell ? (on ? 'Selected. Press to deselect' : 'Press to select') : 'Press to view'}
                    selectable={sell}
                    selected={on}
                    onActivate={() => (sell ? toggle(photo.id) : setViewing(index))}
                    bar={
                      sell ? (
                        <Button variant="quiet" size="sm" onClick={() => setViewing(index)} aria-label={`View photo ${index + 1}`}>
                          View
                        </Button>
                      ) : photo.downloadUrl ? (
                        <a
                          href={photo.downloadUrl}
                          download={photoFilename(`${event.slug}-${bib}`, index)}
                          className={button({ variant: 'secondary', size: 'sm' })}
                          aria-label={`Download photo ${index + 1}`}
                        >
                          <DownloadIcon size={16} />
                          Download
                        </a>
                      ) : null
                    }
                  />
                );
              })}
            </div>
            {sell ? (
              <BuyBar
                event={event}
                count={selected.size}
                total={photos.length}
                onBuy={() => setCheckout({ bundle: false })}
                onBundle={() => setCheckout({ bundle: true })}
              />
            ) : null}
          </>
        )}
      </section>

      {viewing !== null ? (
        <Lightbox
          photos={photos}
          index={viewing}
          onIndex={setViewing}
          onClose={() => setViewing(null)}
          altFor={(i) => `${altFor(i)}, watermarked preview`}
          actions={(photo) => {
            const p = photo as PublicPhoto;
            if (sell) {
              const on = selected.has(p.id);
              return (
                <Button variant={on ? 'secondary' : 'primary'} onClick={() => toggle(p.id)} aria-pressed={on}>
                  {on ? <CheckIcon size={18} /> : null}
                  {on ? 'Selected' : 'Select this photo'}
                </Button>
              );
            }
            const i = photos.findIndex((x) => x.id === p.id);
            return p.downloadUrl ? (
              <a href={p.downloadUrl} download={photoFilename(`${event.slug}-${bib}`, i)} className={button({ variant: 'secondary' })}>
                <DownloadIcon size={18} />
                Download
              </a>
            ) : null;
          }}
        />
      ) : null}

      {checkout ? (
        <CheckoutDialog
          event={event}
          bib={bib}
          bundle={checkout.bundle}
          photoIds={[...selected]}
          photoCount={photos.length}
          onClose={() => setCheckout(null)}
        />
      ) : null}
    </div>
  );
}

function IndexingNote() {
  return (
    <p className="note mb-4" role="status">
      <InfoIcon size={18} />
      <span>
        <strong>Some photos are still being processed.</strong> We're reading the bib numbers on the latest
        uploads. This page checks again on its own, or come back in a few minutes.
      </span>
    </p>
  );
}

function NoResults({ bib, stillIndexing, noPhotos }: { bib: string; stillIndexing: boolean; noPhotos: boolean }) {
  return (
    <div>
      {stillIndexing ? <IndexingNote /> : null}
      <EmptyState
        icon={<ImageIcon size={22} />}
        title={noPhotos ? 'No photos here yet' : `No photos for bib #${bib} yet`}
        body={
          noPhotos ? (
            "The photographers upload after the race. Keep this link and check back later; it won't change."
          ) : (
            <ul className="gallery-tips">
              <li>Check the number. Leading zeros don't matter.</li>
              <li>If your bib has letters (like F207), type them too.</li>
              <li>Photos may still be uploading or processing. Try again later today or tomorrow.</li>
              <li>A bib hidden by a hand, a jacket or another runner sometimes can't be read.</li>
            </ul>
          )
        }
      />
    </div>
  );
}

function BuyBar({
  event,
  count,
  total,
  onBuy,
  onBundle,
}: {
  event: PublicEvent;
  count: number;
  total: number;
  onBuy: () => void;
  onBundle: () => void;
}) {
  const per = event.pricePerPhoto;
  const bundle = event.bundlePrice;
  const sum = count * per;
  const allSingles = total * per;
  // The bundle is only offered when it beats buying every photo one by one.
  const bundleDeal = bundle > 0 && bundle < allSingles;
  const bundleBeatsSelection = bundleDeal && count > 0 && bundle <= sum;
  const leadBundle = bundleDeal && (count === 0 || bundleBeatsSelection);

  let hint: string;
  if (bundleBeatsSelection) {
    hint =
      sum === bundle
        ? `All ${total} photos cost the same as your selection.`
        : `All ${total} photos cost ${formatIdr(sum - bundle)} less than your selection.`;
  } else if (bundleDeal) {
    hint = `Or get all ${total} for ${formatIdr(bundle)} instead of ${formatIdr(allSingles)}.`;
  } else {
    hint = `${formatIdr(per)} per photo.`;
  }

  return (
    <div className="buy-bar">
      <div className="buy-bar__inner">
        <div className="buy-bar__summary" aria-live="polite">
          <span className="buy-bar__count">
            {count > 0 ? (
              <>
                <strong className="text-highlight">{plural(count, 'photo')}</strong> selected · {formatIdr(sum)}
              </>
            ) : (
              'No photos selected yet'
            )}
          </span>
          <span className={`buy-bar__hint${bundleBeatsSelection ? ' buy-bar__hint--deal' : ''}`}>{hint}</span>
        </div>
        <div className="buy-bar__actions">
          <Button variant={leadBundle ? 'outline' : 'primary'} disabled={count === 0} onClick={onBuy}>
            {count > 0 ? `Buy ${plural(count, 'photo')}` : 'Select photos to buy'}
          </Button>
          {bundleDeal ? (
            <Button variant={leadBundle ? 'primary' : 'outline'} onClick={onBundle}>
              All my photos · {formatIdr(bundle)}
              <span className="buy-bar__save">Save {formatIdr(allSingles - bundle)}</span>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function CheckoutDialog({
  event,
  bib,
  bundle,
  photoIds,
  photoCount,
  onClose,
}: {
  event: PublicEvent;
  bib: string;
  bundle: boolean;
  photoIds: string[];
  photoCount: number;
  onClose: () => void;
}) {
  const count = bundle ? photoCount : photoIds.length;
  const amount = bundle ? event.bundlePrice : photoIds.length * event.pricePerPhoto;
  return (
    <Dialog
      title={bundle ? 'Buy all my photos' : `Buy ${plural(count, 'photo')}`}
      description="Check your order, then pay on the next page."
      onClose={onClose}
    >
      <CheckoutForm event={event} bib={bib} bundle={bundle} photoIds={photoIds} count={count} amount={amount} />
    </Dialog>
  );
}

function CheckoutForm({
  event,
  bib,
  bundle,
  photoIds,
  count,
  amount,
}: {
  event: PublicEvent;
  bib: string;
  bundle: boolean;
  photoIds: string[];
  count: number;
  amount: number;
}) {
  const close = useDialogClose();
  const navigate = useNavigate();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!EMAIL_RE.test(email.trim())) {
      setEmailError('Enter an email you can open. Your receipt and download link go there.');
      return;
    }
    setEmailError(null);
    setError(null);
    setPending(true);
    try {
      const res = await api.events.createOrder(event.slug, {
        email: email.trim().toLowerCase(),
        bib,
        bundle,
        photoIds: bundle ? [] : photoIds,
      });
      const target = new URL(res.redirectUrl, window.location.origin);
      if (target.origin === window.location.origin) {
        navigate(`${target.pathname}${target.search}`);
        return;
      }
      toast('Opening the payment page…');
      window.location.assign(target.href);
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <dl className="checkout-summary">
        <div>
          <dt>Event</dt>
          <dd>{event.name}</dd>
        </div>
        <div>
          <dt>Bib</dt>
          <dd className="mono">#{bib}</dd>
        </div>
        <div>
          <dt>Photos</dt>
          <dd>{bundle ? `All my photos (${count})` : `${count} × ${formatIdr(event.pricePerPhoto)}`}</dd>
        </div>
        <div className="is-total">
          <dt>Total</dt>
          <dd>{formatIdr(amount)}</dd>
        </div>
      </dl>

      <ul className="checkout-gets" aria-label="What you get">
        <li>
          <CheckIcon size={16} />
          <span>Full resolution, no watermark.</span>
        </li>
        <li>
          <CheckIcon size={16} />
          <span>A private download link, emailed to you as soon as the payment goes through.</span>
        </li>
        <li>
          <CheckIcon size={16} />
          <span>Download again any time from that link. No account needed.</span>
        </li>
      </ul>

      <TextField
        label="Email"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={emailError}
        hint="We send the receipt and download link here, and use it for this order only."
        data-autofocus
      />

      <div>
        <p className="field__label">Pay with</p>
        <ul className="pay-methods mt-2">
          {PAY_METHODS.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
        <p className="field__hint mt-2">You choose on the next page, a secure checkout run by Midtrans.</p>
      </div>

      <p className="text-sm text-muted-foreground">
        By continuing you agree to the{' '}
        <Link to="/terms" className="underline underline-offset-3">
          terms
        </Link>{' '}
        and the{' '}
        <Link to="/privacy" className="underline underline-offset-3">
          privacy policy
        </Link>
        . Bought a photo that isn't you? Ask within 7 days for a refund.
      </p>
      {error ? (
        <p className="note note--error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="dialog-actions">
        <Button variant="ghost" onClick={close} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="lg" pending={pending}>
          Continue to payment · {formatIdr(amount)}
        </Button>
      </div>
    </form>
  );
}

function DownloadAllButton({ photos, prefix }: { photos: PublicPhoto[]; prefix: string }) {
  const [progress, setProgress] = useState<{ done: number; failed: number } | null>(null);
  const [running, setRunning] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const files = photos
    .map((p, i) => (p.downloadUrl ? { url: p.downloadUrl, filename: photoFilename(prefix, i) } : null))
    .filter((f): f is { url: string; filename: string } => f !== null);

  useEffect(() => () => abort.current?.abort(), []);

  async function run() {
    abort.current = new AbortController();
    setRunning(true);
    setProgress({ done: 0, failed: 0 });
    await downloadAll(files, (done, failed) => setProgress({ done, failed }), abort.current.signal);
    setRunning(false);
  }

  if (files.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      {progress ? (
        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
          {running ? <LoadingMark size={14} /> : null}
          {running
            ? `Saving ${Math.min(files.length, progress.done + progress.failed + 1)} of ${files.length}…`
            : `${plural(progress.done, 'photo')} saved${progress.failed ? `, ${progress.failed} failed` : ''}.`}
        </span>
      ) : null}
      {running ? (
        <Button variant="outline" size="sm" onClick={() => abort.current?.abort()}>
          Stop
        </Button>
      ) : (
        <Button variant="primary" size="sm" onClick={() => void run()}>
          <DownloadIcon size={16} />
          Download all ({files.length})
        </Button>
      )}
    </div>
  );
}
