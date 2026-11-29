import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { RemovalRequestView, StudioEventDetail } from '@finishroll/shared';
import { Button } from '@/components/Button';
import { ShieldIcon } from '@/components/icons';
import { EmptyState, ErrorState, InlineError, Skeleton, SkeletonRegion } from '@/components/States';
import { useToast } from '@/components/Toast';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { eventKey, photosKey, removalsKey } from './common';

const STATUS: Record<RemovalRequestView['status'], { label: string; cls: string }> = {
  open: { label: 'Needs review', cls: 'badge badge--warning' },
  removed: { label: 'Photo removed', cls: 'badge' },
  kept: { label: 'Kept', cls: 'badge badge--outline' },
};

export function RemovalsTab({ event }: { event: StudioEventDetail }) {
  const key = removalsKey(event.id);
  const queryClient = useQueryClient();
  const toast = useToast();
  const removals = useQuery({ queryKey: key, queryFn: () => api.studio.removals(event.id) });

  const resolve = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'remove' | 'keep' }) => api.studio.resolveRemoval(id, action),
    onSuccess: (_data, { id, action }) => {
      queryClient.setQueryData<RemovalRequestView[]>(key, (list) =>
        list?.map((r) => (r.id === id ? { ...r, status: action === 'remove' ? 'removed' : 'kept' } : r)),
      );
      void queryClient.invalidateQueries({ queryKey: key });
      if (action === 'remove') {
        void queryClient.invalidateQueries({ queryKey: photosKey(event.id) });
        void queryClient.invalidateQueries({ queryKey: eventKey(event.id) });
      }
      toast(action === 'remove' ? 'Photo removed.' : 'Photo kept in the gallery.');
    },
  });

  if (removals.isPending) {
    return (
      <SkeletonRegion label="Loading removal requests">
        <Skeleton className="h-7 w-64" />
        <div className="mt-6 flex flex-col gap-4">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex gap-4">
              <Skeleton className="h-16 w-24 flex-none rounded-none" />
              <div className="flex-1">
                <Skeleton className="skeleton--text w-32" />
                <Skeleton className="skeleton--text mt-3 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      </SkeletonRegion>
    );
  }
  if (removals.isError) return <ErrorState error={removals.error} onRetry={() => void removals.refetch()} />;
  const list = removals.data;
  const open = list.filter((r) => r.status === 'open').length;

  if (list.length === 0) {
    return (
      <EmptyState
        icon={<ShieldIcon size={22} />}
        title="No removal requests"
        body="Anyone in a photo can ask for it to come down from the gallery. Their requests land here."
      />
    );
  }

  return (
    <section aria-labelledby="removals-heading">
      <h2 id="removals-heading" className="section-title">
        {open ? `${open} ${open === 1 ? 'request needs' : 'requests need'} review` : 'All requests reviewed'}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Answer fairly and promptly. Removing a photo deletes the original too.
      </p>
      <div className="mt-3">
        <InlineError error={resolve.error} />
      </div>
      <ul className="mt-2 border-t border-border p-0" style={{ listStyle: 'none' }}>
        {list.map((r) => {
          const s = STATUS[r.status];
          const busy = resolve.isPending && resolve.variables?.id === r.id;
          return (
            <li key={r.id} className="removal-row">
              <img src={r.thumbUrl} alt="The photo this request is about" width={96} height={64} loading="lazy" decoding="async" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={s.cls}>{s.label}</span>
                  <span className="text-[13px] text-muted-foreground">{formatDateTime(r.createdAt)}</span>
                </div>
                <p className="mt-1 truncate text-sm font-semibold">{r.email}</p>
                <p className="mt-1 text-sm text-muted-foreground" style={{ overflowWrap: 'anywhere' }}>
                  {r.reason}
                </p>
              </div>
              {r.status === 'open' ? (
                <div className="removal-row__actions flex flex-wrap gap-2">
                  <Button variant="danger" size="sm" pending={busy && resolve.variables?.action === 'remove'} disabled={busy} onClick={() => resolve.mutate({ id: r.id, action: 'remove' })}>
                    Remove photo
                  </Button>
                  <Button variant="outline" size="sm" pending={busy && resolve.variables?.action === 'keep'} disabled={busy} onClick={() => resolve.mutate({ id: r.id, action: 'keep' })}>
                    Keep it
                  </Button>
                </div>
              ) : (
                <span />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
