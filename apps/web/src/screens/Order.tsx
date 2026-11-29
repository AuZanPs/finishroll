import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { OrderStatus, OrderView } from '@finishroll/shared';
import { Button } from '@/components/Button';
import { button } from '@/components/button-variants';
import { AlertIcon, CheckCircleIcon, CopyIcon, DownloadIcon, InfoIcon, MailIcon } from '@/components/icons';
import { ReceiptPaper } from '@/components/ReceiptPaper';
import { EmptyState, ErrorState, LoadingMark, Skeleton, SkeletonRegion, isNotFound } from '@/components/States';
import { downloadAll, photoFilename } from '@/lib/download';
import { api } from '@/lib/api';
import { formatDateTime, formatEventDate, formatIdr, plural } from '@/lib/format';
import { useCopy, usePageMeta } from '@/lib/hooks';

const POLL_MS = 3_000;
const POLL_FOR_MS = 5 * 60_000;

const STAMP: Record<OrderStatus, string> = {
  paid: 'Paid',
  pending: 'Awaiting payment',
  expired: 'Expired',
  failed: 'Failed',
};

export function Order() {
  const { token = '' } = useParams();
  const startedAt = useRef(Date.now());
  const [timedOut, setTimedOut] = useState(false);

  const order = useQuery({
    queryKey: ['order', token],
    queryFn: () => api.orders.get(token),
    enabled: Boolean(token),
    refetchInterval: (query) => {
      if (query.state.data?.status !== 'pending') return false;
      if (Date.now() - startedAt.current > POLL_FOR_MS) return false;
      return POLL_MS;
    },
    refetchIntervalInBackground: false,
  });
  usePageMeta(
    order.data?.status === 'paid' ? 'Your photos are ready' : 'Your order',
    'Your Finishroll receipt and private download link.',
  );

  const pending = order.data?.status === 'pending';
  useEffect(() => {
    if (!pending) return;
    const left = POLL_FOR_MS - (Date.now() - startedAt.current);
    const id = window.setTimeout(() => setTimedOut(true), Math.max(0, left));
    return () => window.clearTimeout(id);
  }, [pending]);

  if (order.isPending) return <OrderSkeleton />;
  if (order.isError) {
    return (
      <div className="page-col">
        {isNotFound(order.error) ? (
          <EmptyState
            headingLevel={1}
            title="Order not found"
            body="Check the link from your email. A complete order link has a long code after /o/."
          >
            <Link to="/events" className={button({ variant: 'primary' })}>
              Find your photos
            </Link>
          </EmptyState>
        ) : (
          <ErrorState error={order.error} onRetry={() => void order.refetch()} headingLevel={1} />
        )}
      </div>
    );
  }

  return (
    <OrderBody
      order={order.data}
      timedOut={timedOut}
      checking={order.isFetching}
      onCheck={() => {
        startedAt.current = Date.now();
        setTimedOut(false);
        void order.refetch();
      }}
    />
  );
}

function OrderSkeleton() {
  return (
    <div className="page-col">
      <SkeletonRegion label="Opening your order">
        <div className="order-layout">
          <Skeleton className="mx-auto h-[520px] w-full max-w-[380px] rounded-none" />
          <div>
            <Skeleton className="skeleton--text w-40" />
            <Skeleton className="mt-4 h-9 w-3/4" />
            <Skeleton className="skeleton--text mt-4 w-full max-w-md" />
            <Skeleton className="mt-10 h-6 w-32" />
            <Skeleton className="mt-4 h-12 w-full" />
          </div>
        </div>
      </SkeletonRegion>
    </div>
  );
}

function kindLabel(order: OrderView): string {
  if (order.kind === 'bundle') return 'All my photos';
  if (order.kind === 'free') return 'Free download';
  return 'Selected photos';
}

function galleryHref(order: OrderView) {
  return `/e/${encodeURIComponent(order.event.slug)}?bib=${encodeURIComponent(order.bib)}`;
}

function OrderBody({
  order,
  timedOut,
  onCheck,
  checking,
}: {
  order: OrderView;
  timedOut: boolean;
  onCheck: () => void;
  checking: boolean;
}) {
  const { copied, copy } = useCopy();
  const link = `${window.location.origin}/o/${order.token}`;
  const paid = order.status === 'paid';

  return (
    <div className="page-col">
      <div className="order-layout">
        <ReceiptPaper
          print={paid}
          caption={`Finishroll receipt for ${order.event.name}, ${STAMP[order.status].toLowerCase()}`}
          title="Finishroll receipt"
          meta={[
            order.event.name,
            `${formatEventDate(order.event.date)} · ${order.event.city}`,
            `Bib #${order.bib}`,
            formatDateTime(order.createdAt),
          ]}
          head={['No', 'Item', 'Rp']}
          lines={[
            {
              title: kindLabel(order),
              sub: plural(order.itemCount, 'photo'),
              value: order.amount ? formatIdr(order.amount).replace(/^Rp\s?/, '') : '0',
            },
          ]}
          totals={[
            { label: 'Total', value: formatIdr(order.amount), strong: true },
            { label: 'Email', value: order.email },
            ...(order.paidAt ? [{ label: 'Paid', value: formatDateTime(order.paidAt) }] : []),
          ]}
          stamp={STAMP[order.status]}
          stampSoft={!paid}
        />

        <div className="min-w-0">
          <StatusBlock order={order} timedOut={timedOut} onCheck={onCheck} checking={checking} />

          {order.status === 'expired' || order.status === 'failed' ? null : (
            <section className="mt-8" aria-labelledby="proof-heading">
              <h2 id="proof-heading" className="section-title">
                Keep this link
              </h2>
              <p className="mt-2 text-muted-foreground">
                This link is your proof of purchase and the place to download your photos again, any time.
                {paid ? ' We also emailed it to ' : ' Once paid, we email it to '}
                <strong className="text-foreground">{order.email}</strong>. Anyone with the link can download
                the photos, so keep it to yourself.
              </p>
              <div className="order-link">
                <code title={link}>{link}</code>
                <Button variant="secondary" size="sm" onClick={() => void copy(link)}>
                  <CopyIcon size={16} />
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
              <span className="sr-only" aria-live="polite">
                {copied ? 'Link copied' : ''}
              </span>
            </section>
          )}

          {paid ? <Downloads order={order} /> : null}
        </div>
      </div>
    </div>
  );
}

function StatusBlock({
  order,
  timedOut,
  onCheck,
  checking,
}: {
  order: OrderView;
  timedOut: boolean;
  onCheck: () => void;
  checking: boolean;
}) {
  if (order.status === 'paid') {
    return (
      <div>
        <p className="order-status text-success">
          <CheckCircleIcon size={22} />
          Payment received
        </p>
        <h1 className="page-title mt-2">Your photos are ready</h1>
        <p className="page-lede">Full resolution, no watermark.</p>
      </div>
    );
  }
  if (order.status === 'pending') {
    return (
      <div>
        <p className="order-status" aria-live="polite">
          {timedOut ? <InfoIcon size={20} /> : <LoadingMark size={18} />}
          {timedOut ? 'Still waiting for the payment' : 'Waiting for the payment to confirm…'}
        </p>
        <h1 className="page-title mt-2">Finish your payment</h1>
        <p className="page-lede">
          {timedOut
            ? "We've stopped checking on our own. If you've paid, check again. Bank transfers can take a few minutes to confirm."
            : 'This page checks every few seconds. As soon as the payment confirms, your downloads appear here.'}
        </p>
        <div className="order-actions">
          {timedOut ? (
            <Button variant="primary" onClick={onCheck} pending={checking}>
              Check again
            </Button>
          ) : null}
          <Link to={galleryHref(order)} className={button({ variant: 'outline' })}>
            Back to the gallery
          </Link>
        </div>
        <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
          <MailIcon size={16} className="mt-0.5 flex-none" />
          <span>If the payment window expires before you pay, start a new order from the gallery.</span>
        </p>
      </div>
    );
  }
  return (
    <div>
      <p className="order-status text-error">
        <AlertIcon size={20} />
        {order.status === 'expired' ? 'The payment window closed' : 'The payment did not go through'}
      </p>
      <h1 className="page-title mt-2">This order can't be paid anymore</h1>
      <p className="page-lede">
        No money was taken for this order. Your photos are still in the gallery, so you can start a new order
        in a minute.
      </p>
      <div className="order-actions">
        <Link to={galleryHref(order)} className={button({ variant: 'primary', size: 'lg' })}>
          Start a new order
        </Link>
      </div>
    </div>
  );
}

function Downloads({ order }: { order: OrderView }) {
  const [progress, setProgress] = useState<{ done: number; failed: number } | null>(null);
  const [running, setRunning] = useState(false);
  const prefix = `${order.event.slug}-${order.bib}`;
  const files = order.downloads.map((d, i) => ({ url: d.downloadUrl, filename: photoFilename(prefix, i) }));
  const n = order.downloads.length;

  async function run() {
    setRunning(true);
    setProgress({ done: 0, failed: 0 });
    await downloadAll(files, (done, failed) => setProgress({ done, failed }));
    setRunning(false);
  }

  return (
    <section className="mt-10" aria-labelledby="downloads-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="downloads-heading" className="section-title">
          {plural(n, 'photo')}
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          {progress ? (
            <span className="text-sm text-muted-foreground" aria-live="polite">
              {running
                ? `Saving ${Math.min(files.length, progress.done + progress.failed + 1)} of ${files.length}…`
                : `${plural(progress.done, 'photo')} saved${progress.failed ? `, ${progress.failed} failed. Try those again one by one below.` : '.'}`}
            </span>
          ) : null}
          <Button variant="primary" onClick={() => void run()} pending={running} disabled={files.length === 0}>
            {running ? null : <DownloadIcon size={18} />}
            Download all
          </Button>
        </div>
      </div>
      {n === 0 ? (
        <p className="note mt-4" role="status">
          <InfoIcon size={18} />
          <span>Your photos are being prepared. Reload this page in a moment.</span>
        </p>
      ) : (
        <div className="photo-grid mt-4">
          {order.downloads.map((d, i) => (
            <figure key={d.photoId} className="photo-tile">
              <a
                href={d.downloadUrl}
                download={photoFilename(prefix, i)}
                className="photo-tile__frame"
                aria-label={`Download photo ${i + 1} of ${n}, bib ${order.bib}`}
              >
                <img
                  className="photo-tile__img"
                  data-loaded="true"
                  src={d.thumbUrl}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
              </a>
              <figcaption className="photo-tile__bar">
                <a
                  href={d.downloadUrl}
                  download={photoFilename(prefix, i)}
                  className={button({ variant: 'secondary', size: 'sm' })}
                  aria-label={`Download photo ${i + 1}`}
                >
                  <DownloadIcon size={16} />
                  Download
                </a>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}
