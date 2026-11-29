import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import type { StudioEventDetail } from '@finishroll/shared';
import { Button } from '@/components/Button';
import { TextField } from '@/components/Field';
import { AddIcon } from '@/components/icons';
import { InlineError } from '@/components/States';
import { useToast } from '@/components/Toast';
import { api } from '@/lib/api';
import { eventKey } from './common';

import { EMAIL_RE } from '../Auth';

export function TeamTab({ event }: { event: StudioEventDetail }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  const onDetail = (detail: StudioEventDetail) => queryClient.setQueryData(eventKey(event.id), detail);

  const add = useMutation({
    mutationFn: (value: string) => api.studio.addMember(event.id, value),
    onSuccess: (detail, value) => {
      onDetail(detail);
      setEmail('');
      toast(`${value} was added to the team.`);
    },
  });
  const remove = useMutation({
    mutationFn: (value: string) => api.studio.removeMember(event.id, value),
    onSuccess: (detail, value) => {
      onDetail(detail);
      setConfirming(null);
      toast(`${value} was removed from the team.`);
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!EMAIL_RE.test(value)) {
      setEmailError("That email address doesn't look right.");
      return;
    }
    if (event.members.some((m) => m.email.toLowerCase() === value)) {
      setEmailError('This email is already on the team.');
      return;
    }
    setEmailError(null);
    add.mutate(value);
  }

  return (
    <div className="panel-grid">
      <section aria-labelledby="members-heading">
        <h2 id="members-heading" className="section-title">
          Team
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Photographers can upload and tidy photos. Their share is counted from the photos they upload.
        </p>
        <ul className="rows mt-4">
          {event.members.map((m) => (
            <li key={m.email}>
              <div className="min-w-0 flex-1 basis-48">
                <p className="truncate font-semibold" title={m.name ?? m.email}>
                  {m.name ?? m.email}
                </p>
                {m.name ? (
                  <p className="truncate text-sm text-muted-foreground" title={m.email}>
                    {m.email}
                  </p>
                ) : null}
              </div>
              <span className="badge">{m.role === 'owner' ? 'Organizer' : 'Photographer'}</span>
              {!m.joined ? <span className="badge badge--outline">Not signed up yet</span> : null}
              {m.role !== 'owner' ? (
                confirming === m.email ? (
                  <span className="flex gap-2">
                    <Button variant="danger" size="sm" onClick={() => remove.mutate(m.email)} pending={remove.isPending}>
                      Remove
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}>
                      Cancel
                    </Button>
                  </span>
                ) : (
                  <Button variant="quiet" size="sm" onClick={() => setConfirming(m.email)} aria-label={`Remove ${m.email}`}>
                    Remove
                  </Button>
                )
              ) : null}
            </li>
          ))}
        </ul>
        <div className="mt-3">
          <InlineError error={remove.error} />
        </div>
      </section>

      <section className="card card--pad self-start" aria-labelledby="add-heading">
        <h2 id="add-heading" className="section-title">
          Add a photographer
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter their email. If they don't have an account yet, they join as soon as they sign up with that
          same email.
        </p>
        <form className="mt-4 flex flex-col gap-3" onSubmit={submit} noValidate>
          <TextField
            label="Photographer's email"
            type="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={emailError}
          />
          <InlineError error={add.error} />
          <Button type="submit" variant="primary" pending={add.isPending}>
            <AddIcon size={18} />
            Add to team
          </Button>
        </form>
      </section>
    </div>
  );
}
