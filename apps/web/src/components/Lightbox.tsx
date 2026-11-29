import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { removalRequestSchema } from '@finishroll/shared';
import { api, errorMessage } from '@/lib/api';
import { Button } from './Button';
import { useModal } from './Dialog';
import { TextAreaField, TextField } from './Field';
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, FlagIcon } from './icons';

export type LightboxPhoto = { id: string; previewUrl: string; width: number; height: number };

/**
 * Full-screen viewer for watermarked previews. Arrow keys and a sideways
 * swipe move between photos, Escape closes. Every photo carries a removal
 * request form for anyone in it.
 */
export function Lightbox({
  photos,
  index,
  onIndex,
  onClose,
  actions,
  altFor,
  allowRemoval = true,
}: {
  photos: LightboxPhoto[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  actions?: (photo: LightboxPhoto) => ReactNode;
  /** The image's alt text for a position, counted from 0. */
  altFor: (index: number) => string;
  allowRemoval?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [removalFor, setRemovalFor] = useState<string | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const photo = photos[index];
  const count = photos.length;

  // Escape closes the open form first, then the viewer.
  useModal(ref, () => (removalFor ? setRemovalFor(null) : onClose()));

  const step = (by: number) => {
    if (count > 1) onIndex((index + by + count) % count);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      if (event.key === 'ArrowRight') step(1);
      if (event.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Warm the cache for the neighbours, so the next swipe is instant.
  useEffect(() => {
    for (const near of [photos[(index + 1) % count], photos[(index - 1 + count) % count]]) {
      if (near && near.id !== photo?.id) {
        const img = new Image();
        img.decoding = 'async';
        img.src = near.previewUrl;
      }
    }
  }, [index, count, photos, photo?.id]);

  if (!photo) return null;

  return createPortal(
    <div ref={ref} className="lightbox" role="dialog" aria-modal="true" aria-label="Photo preview" tabIndex={-1}>
      <div className="lightbox__top">
        <span className="lightbox__count" aria-live="polite">
          Photo {index + 1} of {count}
        </span>
        <button type="button" className="icon-button" aria-label="Close preview" onClick={onClose}>
          <CloseIcon size={22} />
        </button>
      </div>
      <div
        className="lightbox__stage"
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse') swipe.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          const start = swipe.current;
          swipe.current = null;
          if (!start) return;
          const dx = e.clientX - start.x;
          const dy = e.clientY - start.y;
          if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
        }}
        onPointerCancel={() => {
          swipe.current = null;
        }}
      >
        {count > 1 ? (
          <button
            type="button"
            className="icon-button lightbox__nav lightbox__nav--prev"
            aria-label="Previous photo"
            onClick={() => step(-1)}
          >
            <ChevronLeftIcon size={26} />
          </button>
        ) : null}
        <img
          key={photo.id}
          className="lightbox__img"
          src={photo.previewUrl}
          alt={altFor(index)}
          width={photo.width || undefined}
          height={photo.height || undefined}
          decoding="async"
          draggable={false}
        />
        {count > 1 ? (
          <button
            type="button"
            className="icon-button lightbox__nav lightbox__nav--next"
            aria-label="Next photo"
            onClick={() => step(1)}
          >
            <ChevronRightIcon size={26} />
          </button>
        ) : null}
      </div>
      {removalFor === photo.id ? <RemovalForm photoId={photo.id} onDone={() => setRemovalFor(null)} /> : null}
      <div className="lightbox__bottom">
        {allowRemoval ? (
          <button
            type="button"
            className="lightbox__link"
            aria-expanded={removalFor === photo.id}
            onClick={() => setRemovalFor(removalFor === photo.id ? null : photo.id)}
          >
            <FlagIcon size={16} className="mr-2" />
            Ask to remove this photo
          </button>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap gap-2">{actions?.(photo)}</div>
      </div>
    </div>,
    document.body,
  );
}

function RemovalForm({ photoId, onDone }: { photoId: string; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = removalRequestSchema.safeParse({ email, reason });
    if (!parsed.success) {
      const emailIssue = parsed.error.issues.some((i) => i.path[0] === 'email');
      setError(emailIssue ? 'Enter an email address we can reply to.' : 'Tell us why in a few words (at least 3 characters).');
      return;
    }
    setPending(true);
    setError(null);
    try {
      await api.photos.requestRemoval(photoId, parsed.data);
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <div className="lightbox__panel" role="status">
        <p className="font-semibold">Request sent.</p>
        <p className="mt-1 text-sm text-muted-foreground">
          The organizer will review this photo. It stays visible while they do.
        </p>
        <Button variant="outline" size="sm" className="mt-3" onClick={onDone}>
          Close
        </Button>
      </div>
    );
  }

  return (
    <form className="lightbox__panel flex flex-col gap-3" onSubmit={submit} noValidate aria-label="Ask to remove this photo">
      <p className="font-semibold">Ask to remove this photo</p>
      <p className="text-sm text-muted-foreground">
        Are you in this photo and don't want it shown, or did you buy a photo that isn't you? Send a
        request to the organizer.
      </p>
      <TextField
        label="Your email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        data-autofocus
      />
      <TextAreaField
        label="Reason"
        required
        maxLength={500}
        rows={3}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="For example: I'm not in this race but I'm in the shot"
      />
      {error ? (
        <p className="field__error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="dialog-actions">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" pending={pending}>
          Send request
        </Button>
      </div>
    </form>
  );
}
