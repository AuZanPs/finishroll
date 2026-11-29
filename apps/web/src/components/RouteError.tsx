import { Link, isRouteErrorResponse, useRouteError } from 'react-router';
import { usePageMeta } from '@/lib/hooks';
import { button } from './button-variants';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

/**
 * A route that throws while rendering or loading lands here, inside the
 * normal shell. A screen that fails to download (a new deploy replaced its
 * file) gets a reload, which fetches the current one.
 */
export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  usePageMeta(notFound ? 'Page not found' : 'Something went wrong');
  return (
    <div className="shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="page-col">
        <div className="state py-24">
          <h1 className="page-title">{notFound ? 'Page not found' : 'Something went wrong'}</h1>
          <p className="state__body">
            {notFound
              ? 'The link may have a typo, or the page no longer exists.'
              : 'This page stopped halfway. Reload it, or head back to the homepage.'}
          </p>
          <div className="state__actions">
            <button type="button" className={button({ variant: 'outline' })} onClick={() => window.location.reload()}>
              Reload
            </button>
            <Link to="/" className={button({ variant: 'primary' })}>
              Go to homepage
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
