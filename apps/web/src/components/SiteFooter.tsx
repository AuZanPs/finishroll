import { Link } from 'react-router';
import { CONTACT_EMAIL } from '@/lib/contact';

const LINKS = [
  { to: '/events', label: 'Find photos' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/sign-up', label: 'Create an event' },
  { to: '/privacy', label: 'Privacy' },
  { to: '/terms', label: 'Terms' },
] as const;

export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="page-col site-footer__inner">
        <div className="site-footer__row">
          <nav aria-label="Footer" className="site-footer__nav">
            {LINKS.map(({ to, label }) => (
              <Link key={to} to={to} className="site-footer__link">
                {label}
              </Link>
            ))}
            <a href={`mailto:${CONTACT_EMAIL}`} className="site-footer__link">
              Contact
            </a>
          </nav>
          <p className="site-footer__note">Your race photos, found by bib number.</p>
        </div>
        <div className="site-footer__bottom">
          <p className="site-footer__meta">&copy; {year} Finishroll. For small races, fun runs and run clubs.</p>
          <p className="site-footer__meta">No face scanning. Photos are found by bib number only.</p>
        </div>
      </div>
    </footer>
  );
}
