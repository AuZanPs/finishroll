import { useQuery } from '@tanstack/react-query';
import { Suspense, lazy, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import type { StudioEventDetail } from '@finishroll/shared';
import { button } from '@/components/button-variants';
import { ArrowUpRightIcon, ChevronLeftIcon } from '@/components/icons';
import { Segmented, type SegmentOption } from '@/components/Segmented';
import { EmptyState, ErrorState, Skeleton, SkeletonRegion, isNotFound } from '@/components/States';
import { api } from '@/lib/api';
import { formatEventDate } from '@/lib/format';
import { usePageMeta } from '@/lib/hooks';
import { StatusBadge, eventKey, removalsKey, type WorkspaceTab as Tab } from './common';
import { OverviewTab } from './OverviewTab';

// Each tab's code loads when the tab is first opened.
const UploadTab = lazy(() => import('./UploadTab').then((m) => ({ default: m.UploadTab })));
const PhotosTab = lazy(() => import('./PhotosTab').then((m) => ({ default: m.PhotosTab })));
const SalesTab = lazy(() => import('./SalesTab').then((m) => ({ default: m.SalesTab })));
const TeamTab = lazy(() => import('./TeamTab').then((m) => ({ default: m.TeamTab })));
const SettingsTab = lazy(() => import('./SettingsTab').then((m) => ({ default: m.SettingsTab })));
const RemovalsTab = lazy(() => import('./RemovalsTab').then((m) => ({ default: m.RemovalsTab })));

const ALL_TABS: { value: Tab; label: string; owner: boolean }[] = [
  { value: 'overview', label: 'Overview', owner: false },
  { value: 'upload', label: 'Upload', owner: false },
  { value: 'photos', label: 'Photos', owner: false },
  { value: 'sales', label: 'Sales', owner: true },
  { value: 'team', label: 'Team', owner: true },
  { value: 'settings', label: 'Settings', owner: true },
  { value: 'removals', label: 'Removal requests', owner: true },
];

export function EventWorkspace() {
  const { id = '' } = useParams();
  const detail = useQuery({ queryKey: eventKey(id), queryFn: () => api.studio.event(id), enabled: Boolean(id) });
  usePageMeta(detail.data ? `${detail.data.name} · Studio` : 'Studio');

  if (detail.isPending) return <WorkspaceSkeleton />;
  if (detail.isError) {
    if (isNotFound(detail.error)) {
      return (
        <EmptyState
          headingLevel={1}
          title="Event not found"
          body="This event doesn't exist, or you aren't on its team yet."
        >
          <Link to="/studio" className={button({ variant: 'primary' })}>
            Back to my events
          </Link>
        </EmptyState>
      );
    }
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} headingLevel={1} />;
  }
  return <Workspace event={detail.data} />;
}

function WorkspaceSkeleton() {
  return (
    <SkeletonRegion label="Opening the event">
      <div className="workspace-head">
        <div className="w-full max-w-xl">
          <Skeleton className="skeleton--text w-24" />
          <Skeleton className="mt-3 h-9 w-3/4" />
          <Skeleton className="skeleton--text mt-3 w-2/3" />
        </div>
      </div>
      <Skeleton className="h-11 w-full max-w-[560px] rounded-xl" />
      <TabSkeleton />
    </SkeletonRegion>
  );
}

function TabSkeleton() {
  return (
    <div className="workspace-panel" aria-hidden="true">
      <div className="stats">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i}>
            <Skeleton className="h-7 w-20" />
            <Skeleton className="skeleton--text mt-2 w-24" />
          </div>
        ))}
      </div>
      <div className="panel-grid mt-8">
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    </div>
  );
}

function Workspace({ event }: { event: StudioEventDetail }) {
  const [params, setParams] = useSearchParams();
  const owner = event.role === 'owner';
  const tabs = ALL_TABS.filter((t) => owner || !t.owner);
  const requested = params.get('tab');
  const tab: Tab = tabs.find((t) => t.value === requested)?.value ?? 'overview';

  const removals = useQuery({
    queryKey: removalsKey(event.id),
    queryFn: () => api.studio.removals(event.id),
    enabled: owner,
    staleTime: 60_000,
  });
  const openRemovals = removals.data?.filter((r) => r.status === 'open').length ?? 0;

  const options: SegmentOption<Tab>[] = tabs.map((t) => ({
    value: t.value,
    label: t.label,
    count: t.value === 'removals' ? openRemovals : undefined,
  }));

  function choose(next: Tab) {
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        p.set('tab', next);
        return p;
      },
      { replace: true },
    );
  }

  return (
    <>
      <div className="workspace-head">
        <div className="min-w-0">
          <Link to="/studio" className="workspace-back">
            <ChevronLeftIcon size={18} />
            My events
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="page-title">{event.name}</h1>
            <StatusBadge status={event.status} />
          </div>
          <p className="mt-1 text-muted-foreground">
            {formatEventDate(event.date)} · {event.city} · {event.mode === 'sell' ? 'Selling photos' : 'Free downloads'} ·{' '}
            {owner ? "You're the organizer" : "You're a photographer"}
          </p>
        </div>
        {event.status === 'published' ? (
          <a href={`/e/${encodeURIComponent(event.slug)}`} target="_blank" rel="noopener" className={button({ variant: 'outline' })}>
            Open public gallery
            <ArrowUpRightIcon size={16} />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : null}
      </div>

      <div className="workspace-tabs">
        <Segmented label="Event sections" options={options} value={tab} onChange={choose} idPrefix="ws" />
      </div>

      <section id="ws-panel" role="tabpanel" aria-labelledby={`ws-tab-${tab}`} className="workspace-panel" tabIndex={-1}>
        {/* Stays mounted once opened, so uploads keep running on other tabs. */}
        <UploadSlot active={tab === 'upload'} event={event} onGo={choose} />
        <Suspense fallback={<TabSkeleton />}>
          {tab === 'overview' ? <OverviewTab event={event} onGo={choose} /> : null}
          {tab === 'photos' ? <PhotosTab event={event} /> : null}
          {tab === 'sales' && owner ? <SalesTab event={event} /> : null}
          {tab === 'team' && owner ? <TeamTab event={event} /> : null}
          {tab === 'settings' && owner ? <SettingsTab event={event} /> : null}
          {tab === 'removals' && owner ? <RemovalsTab event={event} /> : null}
        </Suspense>
      </section>
    </>
  );
}


/** Mount the upload tab on first visit, then keep it (and its queue) alive. */
function UploadSlot({ active, event, onGo }: { active: boolean; event: StudioEventDetail; onGo: (tab: Tab) => void }) {
  const [opened, setOpened] = useState(active);
  if (active && !opened) setOpened(true);
  if (!opened) return null;
  return (
    <div hidden={!active}>
      <Suspense fallback={<TabSkeleton />}>
        <UploadTab event={event} onGo={onGo} />
      </Suspense>
    </div>
  );
}
