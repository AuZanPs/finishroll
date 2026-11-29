import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { StudioEventDetail } from '@finishroll/shared';
import { Button } from '@/components/Button';
import { ArchiveIcon } from '@/components/icons';
import { InlineError } from '@/components/States';
import { useToast } from '@/components/Toast';
import { api } from '@/lib/api';
import { eventKey } from './common';
import { EventFields, useEventForm, type EventFormValues } from './EventForm';

function toForm(event: StudioEventDetail): EventFormValues {
  return {
    name: event.name,
    date: event.date.slice(0, 10),
    city: event.city,
    mode: event.mode,
    pricePerPhoto: String(event.pricePerPhoto),
    bundlePrice: String(event.bundlePrice),
    photographerSharePct: String(event.photographerSharePct),
    description: event.description ?? '',
  };
}

export function SettingsTab({ event }: { event: StudioEventDetail }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const form = useEventForm(toForm(event));
  const [confirmArchive, setConfirmArchive] = useState(false);
  const archived = event.status === 'archived';

  const onDetail = (detail: StudioEventDetail) => {
    queryClient.setQueryData(eventKey(event.id), detail);
    void queryClient.invalidateQueries({ queryKey: ['studio', 'events'] });
  };

  const save = useMutation({
    mutationFn: (input: Parameters<typeof api.studio.updateEvent>[1]) => api.studio.updateEvent(event.id, input),
    onSuccess: (detail) => {
      onDetail(detail);
      form.setValues(toForm(detail));
      toast('Changes saved.');
    },
  });
  const status = useMutation({
    mutationFn: (next: 'archived' | 'draft') => api.studio.updateEvent(event.id, { status: next }),
    onSuccess: (detail) => {
      onDetail(detail);
      setConfirmArchive(false);
      toast(detail.status === 'archived' ? 'Event archived.' : 'Event is back as a draft.');
    },
  });

  return (
    <div className="flex max-w-[760px] flex-col gap-10">
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          const result = form.check(e);
          if (result.ok) save.mutate({ ...result.data, description: form.values.description.trim() });
        }}
        aria-labelledby="settings-heading"
      >
        <h2 id="settings-heading" className="section-title">
          Event details
        </h2>
        <EventFields values={form.values} errors={form.errors} onChange={form.setValues} withDescription />
        <p className="text-sm text-muted-foreground">
          The platform fee for this event is {event.platformFeePct}%. Price changes apply to new orders
          only.
        </p>
        <InlineError error={save.error} />
        <div>
          <Button type="submit" variant="primary" pending={save.isPending}>
            Save changes
          </Button>
        </div>
      </form>

      <section className="card card--pad" aria-labelledby="archive-heading">
        <h2 id="archive-heading" className="section-title">
          {archived ? 'Turn the event back on' : 'Archive this event'}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {archived
            ? 'The event comes back as a draft. Publish it again from Overview to reopen the gallery.'
            : 'The gallery goes offline and takes no new orders. Paid orders can still be downloaded from their links.'}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {archived ? (
            <Button variant="outline" onClick={() => status.mutate('draft')} pending={status.isPending}>
              Turn back on
            </Button>
          ) : confirmArchive ? (
            <>
              <Button variant="danger" onClick={() => status.mutate('archived')} pending={status.isPending}>
                Archive event
              </Button>
              <Button variant="ghost" onClick={() => setConfirmArchive(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setConfirmArchive(true)}>
              <ArchiveIcon size={18} />
              Archive event
            </Button>
          )}
        </div>
        <div className="mt-3">
          <InlineError error={status.error} />
        </div>
      </section>
    </div>
  );
}
