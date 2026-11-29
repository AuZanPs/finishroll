import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { normalizeBib, type PublicEvent } from '@finishroll/shared';
import { CalendarIcon, ImageIcon, LocationIcon, SearchIcon } from '@/components/icons';
import { PageHead } from '@/components/PageHead';
import { EmptyState, ErrorState, Skeleton, SkeletonRegion } from '@/components/States';
import { api } from '@/lib/api';
import { formatCount, formatEventDate, formatIdr, plural } from '@/lib/format';
import { useDebounced, usePageMeta } from '@/lib/hooks';

export function Events() {
  usePageMeta('Find your race photos', 'Pick your race and type your bib number to see every photo of you.');
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const bib = normalizeBib(params.get('bib') ?? '') ?? '';
  const debounced = useDebounced(q.trim(), 250);

  useEffect(() => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (debounced) next.set('q', debounced);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  }, [debounced, setParams]);

  const events = useQuery({
    queryKey: ['events', debounced],
    queryFn: () => api.events.list(debounced),
    placeholderData: (prev) => prev,
  });

  return (
    <div className="home-wrap">
      <PageHead
        title="Find your race photos"
        lede={
          bib ? (
            <>
              Pick your race to see the photos for bib <span className="bib-chip bib-chip--match">#{bib}</span>.
            </>
          ) : (
            'Pick your race, then type your bib number.'
          )
        }
      />

      <div className="relative max-w-[560px]">
        <label htmlFor="event-q" className="sr-only">
          Search by event name or city
        </label>
        <SearchIcon
          size={18}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
        />
        <input
          id="event-q"
          type="search"
          className="input pl-11"
          placeholder="Search by event name or city"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          enterKeyHint="search"
          autoComplete="off"
        />
      </div>

      <p className="sr-only" aria-live="polite">
        {events.data && !events.isFetching ? `${plural(events.data.length, 'event')} found` : ''}
      </p>

      <div className="mt-8" aria-busy={events.isFetching || undefined}>
        {events.isPending ? (
          <SkeletonRegion label="Loading events">
            <div className="event-grid">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="card card--pad">
                  <Skeleton className="skeleton--text w-32" />
                  <Skeleton className="mt-4 h-6 w-3/4" />
                  <Skeleton className="skeleton--text mt-4 w-1/2" />
                  <Skeleton className="skeleton--text mt-6 w-2/5" />
                </div>
              ))}
            </div>
          </SkeletonRegion>
        ) : events.isError ? (
          <ErrorState error={events.error} onRetry={() => void events.refetch()} />
        ) : events.data.length === 0 ? (
          <EmptyState
            icon={<SearchIcon size={22} />}
            title={debounced ? `No events match "${debounced}"` : 'No public events yet'}
            body={
              debounced
                ? 'Try another name, or just the city. Events show up here once the organizer publishes the gallery.'
                : 'Events show up here once the organizer publishes the gallery. Ask your race for the gallery link.'
            }
          >
            {debounced ? (
              <button type="button" className="link-button" onClick={() => setQ('')}>
                Clear search
              </button>
            ) : null}
          </EmptyState>
        ) : (
          <ul className="event-grid">
            {events.data.map((event) => (
              <li key={event.id}>
                <EventCard event={event} bib={bib} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function EventCard({ event, bib }: { event: PublicEvent; bib: string }) {
  const href = `/e/${encodeURIComponent(event.slug)}${bib ? `?bib=${encodeURIComponent(bib)}` : ''}`;
  return (
    <Link to={href} className="card card--pad card--link event-card">
      <p className="event-card__date">
        <CalendarIcon size={16} />
        {formatEventDate(event.date)}
      </p>
      <h2 className="event-card__name">{event.name}</h2>
      <p className="event-card__meta">
        <span>
          <LocationIcon size={16} />
          {event.city}
        </span>
        <span>
          <ImageIcon size={16} />
          {event.photoCount > 0 ? `${formatCount(event.photoCount)} photos` : 'Photos coming soon'}
        </span>
      </p>
      <p className="event-card__price">
        {event.mode === 'free' ? (
          <span className="badge badge--success">Free downloads</span>
        ) : (
          <span>
            <strong>{formatIdr(event.pricePerPhoto)}</strong> per photo · all yours{' '}
            <strong>{formatIdr(event.bundlePrice)}</strong>
          </span>
        )}
      </p>
    </Link>
  );
}
