import { useQuery } from '@tanstack/react-query';
import type { StudioEventDetail } from '@finishroll/shared';
import { button } from '@/components/button-variants';
import { DownloadIcon, ReceiptIcon } from '@/components/icons';
import { EmptyState, ErrorState, Skeleton, SkeletonRegion } from '@/components/States';
import { api } from '@/lib/api';
import { formatDateTime, formatIdr } from '@/lib/format';
import { OrderStatusBadge, salesKey } from './common';

const KIND: Record<'photos' | 'bundle' | 'free', string> = {
  photos: 'Selected photos',
  bundle: 'All my photos',
  free: 'Free download',
};

function SalesSkeleton() {
  return (
    <SkeletonRegion label="Loading sales">
      <Skeleton className="h-7 w-40" />
      <div className="stats mt-4">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i}>
            <Skeleton className="h-7 w-28" />
            <Skeleton className="skeleton--text mt-2 w-20" />
          </div>
        ))}
      </div>
      <Skeleton className="mt-10 h-7 w-32" />
      <div className="mt-4 flex flex-col gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    </SkeletonRegion>
  );
}

export function SalesTab({ event }: { event: StudioEventDetail }) {
  const sales = useQuery({ queryKey: salesKey(event.id), queryFn: () => api.studio.sales(event.id) });

  if (sales.isPending) return <SalesSkeleton />;
  if (sales.isError) return <ErrorState error={sales.error} onRetry={() => void sales.refetch()} />;
  const { totals, orders } = sales.data;

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="totals-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="totals-heading" className="section-title">
            Revenue split
          </h2>
          <a href={api.studio.payoutsCsvUrl(event.id)} download className={button({ variant: 'outline' })}>
            <DownloadIcon size={18} />
            Download payout CSV
          </a>
        </div>
        <div className="stats mt-4">
          <div className="stat">
            <p className="stat__value">{formatIdr(totals.gross)}</p>
            <p className="stat__label">Gross</p>
          </div>
          <div className="stat">
            <p className="stat__value">{formatIdr(totals.platform)}</p>
            <p className="stat__label">Platform ({event.platformFeePct}%)</p>
          </div>
          <div className="stat">
            <p className="stat__value">{formatIdr(totals.organizer)}</p>
            <p className="stat__label">Organizer</p>
          </div>
        </div>
        {totals.photographers.length > 0 ? (
          <div className="table-wrap table-wrap--stack mt-6">
            <table className="table">
              <caption className="sr-only">Share per photographer</caption>
              <thead>
                <tr>
                  <th scope="col">Photographer</th>
                  <th scope="col">Email</th>
                  <th scope="col" className="num">
                    Share ({event.photographerSharePct}%)
                  </th>
                </tr>
              </thead>
              <tbody>
                {totals.photographers.map((p) => (
                  <tr key={p.userId}>
                    <td data-label="Photographer" className="font-semibold">
                      {p.name}
                    </td>
                    <td data-label="Email">{p.email}</td>
                    <td data-label="Share" className="num">
                      {formatIdr(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="orders-heading">
        <h2 id="orders-heading" className="section-title">
          Orders
        </h2>
        {orders.length === 0 ? (
          <EmptyState
            icon={<ReceiptIcon size={22} />}
            title="No orders yet"
            body={
              event.status === 'published'
                ? 'Orders show up here as soon as runners buy photos. Share the gallery link to get them started.'
                : 'Orders show up here once the gallery is published and runners start buying.'
            }
          />
        ) : (
          <div className="table-wrap table-wrap--stack mt-4">
            <table className="table">
              <caption className="sr-only">Orders</caption>
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Bib</th>
                  <th scope="col">Email</th>
                  <th scope="col">Bought</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="num">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td data-label="Time" className="nowrap">
                      {formatDateTime(o.createdAt)}
                    </td>
                    <td data-label="Bib">
                      <span className="bib-chip">#{o.bib}</span>
                    </td>
                    <td data-label="Email">{o.email}</td>
                    <td data-label="Bought">{KIND[o.kind]}</td>
                    <td data-label="Status">
                      <OrderStatusBadge status={o.status} />
                    </td>
                    <td data-label="Amount" className="num">
                      {formatIdr(o.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
