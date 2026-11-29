import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { StudioEventSummary } from '@finishroll/shared';
import { Button } from '@/components/Button';
import { Dialog, useDialogClose } from '@/components/Dialog';
import { AddIcon, CameraIcon } from '@/components/icons';
import { PageHead } from '@/components/PageHead';
import { EmptyState, ErrorState, InlineError, Skeleton, SkeletonRegion } from '@/components/States';
import { api } from '@/lib/api';
import { formatCount, formatEventDate, formatIdr } from '@/lib/format';
import { useMe, usePageMeta } from '@/lib/hooks';
import { StatusBadge, eventKey } from './common';
import { EventFields, emptyEventForm, useEventForm } from './EventForm';

export function StudioHome() {
  usePageMeta('My events', 'Your race galleries, uploads and sales.');
  const me = useMe();
  const [creating, setCreating] = useState(false);
  const events = useQuery({ queryKey: ['studio', 'events'], queryFn: api.studio.events });

  return (
    <>
      <PageHead
        eyebrow={me.data?.name ? `Studio · ${me.data.name}` : 'Studio'}
        title="My events"
        lede="Events you run, and events where you're on the photo team."
      >
        <Button variant="primary" size="lg" onClick={() => setCreating(true)}>
          <AddIcon size={18} />
          Create an event
        </Button>
      </PageHead>

      {events.isPending ? (
        <SkeletonRegion label="Loading your events">
          <ul className="studio-events">
            {Array.from({ length: 3 }, (_, i) => (
              <li key={i} className="card card--pad">
                <Skeleton className="h-6 w-20" />
                <Skeleton className="mt-4 h-6 w-3/4" />
                <Skeleton className="skeleton--text mt-3 w-1/2" />
                <Skeleton className="mt-6 h-12 w-full" />
              </li>
            ))}
          </ul>
        </SkeletonRegion>
      ) : events.isError ? (
        <ErrorState error={events.error} onRetry={() => void events.refetch()} />
      ) : events.data.length === 0 ? (
        <EmptyState
          icon={<CameraIcon size={22} />}
          title="No events yet"
          body="Create your first event. It's free, and you can upload photos right after. Photographers: ask the organizer to add your email to their team."
        >
          <Button variant="primary" onClick={() => setCreating(true)}>
            <AddIcon size={18} />
            Create an event
          </Button>
        </EmptyState>
      ) : (
        <ul className="studio-events">
          {events.data.map((event) => (
            <li key={event.id}>
              <EventCard event={event} />
            </li>
          ))}
        </ul>
      )}

      {creating ? <CreateEventDialog onClose={() => setCreating(false)} /> : null}
    </>
  );
}

function EventCard({ event }: { event: StudioEventSummary }) {
  return (
    <Link to={`/studio/e/${encodeURIComponent(event.id)}`} className="card card--pad card--link h-full">
      <div className="studio-event__top">
        <StatusBadge status={event.status} />
        <span className="badge">{event.role === 'owner' ? 'Organizer' : 'Photographer'}</span>
      </div>
      <h2 className="studio-event__name">{event.name}</h2>
      <p className="studio-event__meta">
        {formatEventDate(event.date, 'short')} · {event.city} · {event.mode === 'sell' ? 'Selling photos' : 'Free downloads'}
      </p>
      <dl className="studio-event__nums">
        <div>
          <dt>Photos</dt>
          <dd>{formatCount(event.photoCount)}</dd>
        </div>
        <div>
          <dt>Revenue</dt>
          <dd>{formatIdr(event.revenue)}</dd>
        </div>
      </dl>
    </Link>
  );
}

function CreateEventDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Create an event" description="The gallery stays a draft until you publish it." onClose={onClose} wide>
      <CreateEventForm />
    </Dialog>
  );
}

function CreateEventForm() {
  const close = useDialogClose();
  const form = useEventForm(emptyEventForm());
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: api.studio.createEvent,
    onSuccess: (detail) => {
      queryClient.setQueryData(eventKey(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: ['studio', 'events'] });
      navigate(`/studio/e/${encodeURIComponent(detail.id)}?tab=upload`);
    },
  });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        const result = form.check(e);
        if (result.ok) create.mutate(result.data);
      }}
      className="flex flex-col gap-5"
    >
      <EventFields values={form.values} errors={form.errors} onChange={form.setValues} />
      <InlineError error={create.error} />
      <div className="dialog-actions">
        <Button variant="ghost" onClick={close}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" pending={create.isPending}>
          Create event
        </Button>
      </div>
    </form>
  );
}
