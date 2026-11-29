import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { StudioEventDetail } from '@finishroll/shared';
import { Button } from '@/components/Button';
import { CopyIcon, InfoIcon, UploadIcon } from '@/components/icons';
import { InlineError } from '@/components/States';
import { useToast } from '@/components/Toast';
import { api } from '@/lib/api';
import { formatCount, formatEventDate, formatIdr } from '@/lib/format';
import { useCopy } from '@/lib/hooks';
import { eventKey, type WorkspaceTab } from './common';

export function OverviewTab({ event, onGo }: { event: StudioEventDetail; onGo: (tab: WorkspaceTab) => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { copied, copy } = useCopy();
  const owner = event.role === 'owner';
  const published = event.status === 'published';
  const archived = event.status === 'archived';
  const url = `${window.location.origin}/e/${event.slug}`;
  const s = event.stats;

  const publish = useMutation({
    mutationFn: (status: 'published' | 'draft') => api.studio.updateEvent(event.id, { status }),
    onSuccess: (detail) => {
      queryClient.setQueryData(eventKey(event.id), detail);
      void queryClient.invalidateQueries({ queryKey: ['studio', 'events'] });
      toast(detail.status === 'published' ? 'The gallery is live.' : 'The gallery is a draft again.');
    },
  });

  const stats: { label: string; value: string }[] = [
    { label: 'Photos', value: formatCount(s.photos) },
    { label: 'With a bib', value: formatCount(s.tagged) },
    { label: 'Being read', value: formatCount(s.pending) },
    { label: 'No bib yet', value: formatCount(s.untagged) },
    { label: 'Unique bibs', value: formatCount(s.bibs) },
    { label: 'Paid orders', value: formatCount(s.orders) },
    ...(owner ? [{ label: 'Gross revenue', value: formatIdr(s.revenue) }] : []),
    { label: owner ? 'Your share' : 'Your earnings', value: formatIdr(s.myEarnings) },
  ];

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="stats-heading">
        <h2 id="stats-heading" className="sr-only">
          Event numbers
        </h2>
        <div className="stats">
          {stats.map((stat) => (
            <div key={stat.label} className="stat">
              <p className="stat__value">{stat.value}</p>
              <p className="stat__label">{stat.label}</p>
            </div>
          ))}
        </div>
        {s.photos === 0 ? (
          <div className="note note--split mt-4">
            <InfoIcon size={18} />
            <span>No photos yet. Start on the Upload tab.</span>
            <div className="note__actions">
              <Button variant="primary" size="sm" onClick={() => onGo('upload')}>
                <UploadIcon size={16} />
                Upload photos
              </Button>
            </div>
          </div>
        ) : s.untagged > 0 ? (
          <div className="note note--split note--warning mt-4">
            <InfoIcon size={18} />
            <span>
              {formatCount(s.untagged)} {s.untagged === 1 ? "photo has" : 'photos have'} no bib number yet, so
              runners can't find {s.untagged === 1 ? 'it' : 'them'}.
            </span>
            <div className="note__actions">
              <Button variant="outline" size="sm" onClick={() => onGo('photos')}>
                Review photos
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      <div className="panel-grid">
        <section className="card card--pad" aria-labelledby="publish-heading">
          <div className="toggle-row">
            <div>
              <h2 id="publish-heading" className="section-title">
                Publish the gallery
              </h2>
              <p id="publish-desc" className="mt-1 text-sm text-muted-foreground">
                {archived
                  ? 'This event is archived. Turn it back on from the Settings tab.'
                  : published
                    ? 'Runners can search for photos by bib number now.'
                    : 'Still a draft. Only your team can see the photos.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={published}
              aria-labelledby="publish-heading"
              aria-describedby="publish-desc"
              disabled={!owner || archived || publish.isPending}
              onClick={() => publish.mutate(published ? 'draft' : 'published')}
            />
          </div>
          {!owner ? <p className="mt-3 text-sm text-muted-foreground">Only the organizer can change this.</p> : null}
          <div className="mt-3">
            <InlineError error={publish.error} />
          </div>
        </section>

        <section className="card card--pad" aria-labelledby="link-heading">
          <h2 id="link-heading" className="section-title">
            Gallery link
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {published
              ? "Share it in the runners' group chat or the event's Instagram bio."
              : 'The link works once the gallery is published.'}
          </p>
          <div className="order-link">
            <code title={url}>{url}</code>
            <Button variant="secondary" size="sm" onClick={() => void copy(url)}>
              <CopyIcon size={16} />
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <span className="sr-only" aria-live="polite">
            {copied ? 'Link copied' : ''}
          </span>
        </section>
      </div>

      <section className="share-card print-card" aria-labelledby="share-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="share-heading" className="section-title">
              A card for the finish line
            </h2>
            <p className="no-print mt-1 text-sm text-muted-foreground">
              Print it and put it up at the finish or the medal table. Runners open the link and type their bib
              number.
            </p>
          </div>
          <Button variant="outline" size="sm" className="no-print" onClick={() => window.print()}>
            Print card
          </Button>
        </div>
        <p className="mt-5 text-lg font-semibold">Photos from {event.name}</p>
        <p className="text-sm text-muted-foreground">
          {formatEventDate(event.date)} · {event.city}
        </p>
        <span className="share-card__url">{url.replace(/^https?:\/\//, '')}</span>
        <p className="mt-3 text-sm text-muted-foreground">
          Open the link, type your bib number, and your photos appear. No face scanning.
        </p>
      </section>
    </div>
  );
}
