import { Link } from 'react-router';
import { button } from '@/components/button-variants';
import { usePageMeta } from '@/lib/hooks';

export function NotFound() {
  usePageMeta('Page not found');
  return (
    <div className="page-col">
      <div className="state py-24">
        <p className="mono text-sm text-muted-foreground">404</p>
        <h1 className="page-title">Page not found</h1>
        <p className="state__body">The link may have a typo, or the page is no longer available.</p>
        <div className="state__actions">
          <Link to="/events" className={button({ variant: 'outline' })}>
            Browse events
          </Link>
          <Link to="/" className={button({ variant: 'primary' })}>
            Go to homepage
          </Link>
        </div>
      </div>
    </div>
  );
}
