import type { ComponentProps, ReactNode } from 'react';
import { ApiError, errorMessage, isOffline } from '@/lib/api';
import { useOnline } from '@/lib/hooks';
import { Button } from './Button';
import { AlertIcon, OfflineIcon } from './icons';
import { LoadingMark } from './LoadingMark';

export { LoadingMark };

/** A block that holds the final shape while data loads. */
export function Skeleton({ className = '', ...rest }: ComponentProps<'div'>) {
  return <div aria-hidden="true" {...rest} className={`skeleton ${className}`.trim()} />;
}

/** Announces a skeleton region to assistive tech while it stands in for content. */
export function SkeletonRegion({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** A grid of photo-shaped skeletons. */
export function PhotoGridSkeleton({ count = 8, label = 'Loading photos' }: { count?: number; label?: string }) {
  return (
    <SkeletonRegion label={label}>
      <div className="photo-grid">
        {Array.from({ length: count }, (_, i) => (
          <div key={i}>
            <Skeleton className="skeleton--photo" />
            <Skeleton className="skeleton--text mt-2 w-16" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** For the rare wait with no shape to hold: the mark, centred. */
export function LoadingState({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="loading-pane" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      <LoadingMark size={32} />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  children,
  headingLevel = 2,
}: {
  icon?: ReactNode;
  title: string;
  body?: ReactNode;
  children?: ReactNode;
  headingLevel?: 1 | 2;
}) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <div className="state">
      {icon ? <span className="state__icon">{icon}</span> : null}
      <Heading className={headingLevel === 1 ? 'page-title' : 'state__title'}>{title}</Heading>
      {body ? <div className="state__body">{body}</div> : null}
      {children ? <div className="state__actions">{children}</div> : null}
    </div>
  );
}

/** Calm, specific and actionable; offline gets its own words. */
export function ErrorState({
  error,
  title,
  onRetry,
  headingLevel = 2,
}: {
  error: unknown;
  title?: string;
  onRetry?: () => void;
  headingLevel?: 1 | 2;
}) {
  const offline = isOffline(error);
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <div className="state" role="alert">
      <span className="state__icon">{offline ? <OfflineIcon size={22} /> : <AlertIcon size={22} />}</span>
      <Heading className={headingLevel === 1 ? 'page-title' : 'state__title'}>
        {offline ? "You're offline" : (title ?? "This didn't load")}
      </Heading>
      <p className="state__body">
        {offline
          ? 'Check your connection. This page tries again on its own once you are back online.'
          : errorMessage(error)}
      </p>
      {onRetry ? (
        <div className="state__actions">
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function InlineError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p className="note note--error" role="alert">
      <AlertIcon size={18} />
      <span>{errorMessage(error)}</span>
    </p>
  );
}

/** One quiet line above the page while the browser is offline. */
export function OfflineNote() {
  const online = useOnline();
  if (online) return null;
  return (
    <p className="offline-note" role="status">
      <OfflineIcon size={16} />
      You're offline. Pages and uploads pick up again when the connection comes back.
    </p>
  );
}

export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 403);
}
