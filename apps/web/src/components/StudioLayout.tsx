import { Navigate, Outlet, useLocation } from 'react-router';
import { useMe } from '@/lib/hooks';
import { SiteHeader } from './SiteHeader';
import { ErrorState, OfflineNote, Skeleton, SkeletonRegion } from './States';

function StudioSkeleton() {
  return (
    <SkeletonRegion label="Opening studio">
      <div className="page-head">
        <div className="w-full max-w-md">
          <Skeleton className="skeleton--text w-24" />
          <Skeleton className="mt-3 h-8 w-2/3" />
          <Skeleton className="skeleton--text mt-3 w-full" />
        </div>
      </div>
      <div className="studio-events">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="card card--pad">
            <Skeleton className="h-6 w-20" />
            <Skeleton className="mt-4 h-6 w-3/4" />
            <Skeleton className="skeleton--text mt-3 w-1/2" />
            <Skeleton className="mt-6 h-12 w-full" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** Signed-in only: a signed-out visitor (or a session that ends) goes to /sign-in and back. */
export function StudioLayout() {
  const me = useMe();
  const location = useLocation();

  if (!me.isPending && !me.isError && !me.data) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/sign-in?next=${next}`} replace />;
  }

  return (
    <div className="shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <SiteHeader variant="studio" />
      <OfflineNote />
      <main id="main" tabIndex={-1} className="page-col pb-16">
        {me.isPending ? (
          <StudioSkeleton />
        ) : me.isError ? (
          <ErrorState error={me.error} onRetry={() => void me.refetch()} headingLevel={1} />
        ) : (
          <Outlet />
        )}
      </main>
    </div>
  );
}
