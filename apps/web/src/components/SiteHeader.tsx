import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router';
import { signOut } from '@/lib/auth-client';
import { ME_KEY, useMe } from '@/lib/hooks';
import { button } from './button-variants';
import { useExitTransition, useModal } from './Dialog';
import {
  CameraIcon,
  CloseIcon,
  HomeIcon,
  LogoutIcon,
  MenuIcon,
  SearchIcon,
  ShieldIcon,
  WalletIcon,
  type Icon,
} from './icons';
import { ThemeToggle } from './ThemeToggle';
import { Wordmark } from './Wordmark';

type NavLink = { to: string; label: string; icon: Icon };

const PUBLIC_LINKS: NavLink[] = [
  { to: '/events', label: 'Find photos', icon: SearchIcon },
  { to: '/pricing', label: 'Pricing', icon: WalletIcon },
  { to: '/privacy', label: 'Privacy', icon: ShieldIcon },
];

const STUDIO_LINKS: NavLink[] = [
  { to: '/studio', label: 'My events', icon: CameraIcon },
  { to: '/events', label: 'Public galleries', icon: SearchIcon },
  { to: '/pricing', label: 'Pricing', icon: WalletIcon },
];

const under = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

/** One sticky 72px header on every page, the same at rest and on scroll. */
export function SiteHeader({ variant = 'public' }: { variant?: 'public' | 'studio' }) {
  const me = useMe();
  const user = me.data ?? null;
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const drawerId = useId();

  const links = user ? STUDIO_LINKS : PUBLIC_LINKS;
  const isActive = (to: string) =>
    to === '/events'
      ? under(location.pathname, '/events') || under(location.pathname, '/e')
      : under(location.pathname, to);

  useEffect(() => setOpen(false), [location.pathname]);

  async function leave() {
    await signOut().catch(() => undefined);
    queryClient.setQueryData(ME_KEY, null);
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] === 'studio' });
    navigate('/', { replace: true });
  }

  return (
    <header className="site-header">
      <div className="page-col site-header__inner">
        <Link
          to={user && variant === 'studio' ? '/studio' : '/'}
          className="site-header__brand"
          aria-label={user && variant === 'studio' ? 'Finishroll, my events' : 'Finishroll, home'}
        >
          <Wordmark />
        </Link>
        <nav className="site-header__links" aria-label="Main">
          {links.map(({ to, label }) => (
            <Link key={to} to={to} className="site-header__link" aria-current={isActive(to) ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="site-header__actions">
          {me.isPending ? null : user ? (
            <>
              {variant === 'studio' ? (
                <span className="site-header__user site-header__hide-sm" title={user.email}>
                  {user.name || user.email}
                </span>
              ) : (
                <Link
                  to="/studio"
                  className={button({ variant: 'primary', size: 'md', pill: true, class: 'site-header__cta' })}
                >
                  Open studio
                </Link>
              )}
              <button
                type="button"
                className="icon-button site-header__hide-sm"
                aria-label="Sign out"
                title="Sign out"
                onClick={() => void leave()}
              >
                <LogoutIcon size={20} />
              </button>
            </>
          ) : (
            <>
              <Link to="/sign-in" className="site-header__link site-header__hide-sm">
                Sign in
              </Link>
              <Link
                to="/sign-up"
                className={button({ variant: 'primary', size: 'md', pill: true, class: 'site-header__cta' })}
              >
                Create a free event
              </Link>
            </>
          )}
          <ThemeToggle />
          <button
            type="button"
            className="icon-button site-header__menu"
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls={open ? drawerId : undefined}
            onClick={() => setOpen(true)}
          >
            <MenuIcon size={22} />
          </button>
        </div>
      </div>
      {open ? (
        <NavDrawer
          id={drawerId}
          links={user ? STUDIO_LINKS : [{ to: '/', label: 'Home', icon: HomeIcon }, ...PUBLIC_LINKS]}
          isActive={(to) => (to === '/' ? location.pathname === '/' : isActive(to))}
          email={user?.email ?? null}
          onSignOut={() => void leave()}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </header>
  );
}

function NavDrawer({
  id,
  links,
  isActive,
  email,
  onSignOut,
  onClose,
}: {
  id: string;
  links: NavLink[];
  isActive: (to: string) => boolean;
  email: string | null;
  onSignOut: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const { state, requestClose } = useExitTransition(onClose);
  useModal(ref, requestClose);

  return createPortal(
    <div
      className="nav-drawer-backdrop"
      data-state={state}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div ref={ref} id={id} className="nav-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="nav-drawer__head">
          <span id={titleId}>
            <span className="sr-only">Menu: </span>
            <Wordmark />
          </span>
          <button type="button" className="icon-button" aria-label="Close menu" onClick={requestClose}>
            <CloseIcon size={22} />
          </button>
        </div>
        <nav aria-label="Menu" className="nav-drawer__links">
          {links.map(({ to, label, icon: LinkIcon }) => (
            <Link
              key={to}
              to={to}
              className="nav-drawer__link"
              aria-current={isActive(to) ? 'page' : undefined}
              onClick={requestClose}
            >
              <LinkIcon size={20} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="nav-drawer__actions">
          {email ? (
            <>
              <p className="nav-drawer__who">Signed in as {email}</p>
              <Link to="/studio" className={button({ variant: 'primary', size: 'lg' })} onClick={requestClose}>
                Open studio
              </Link>
              <button type="button" className={button({ variant: 'outline', size: 'lg' })} onClick={onSignOut}>
                <LogoutIcon size={18} />
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link to="/sign-up" className={button({ variant: 'primary', size: 'lg' })} onClick={requestClose}>
                Create a free event
              </Link>
              <Link to="/sign-in" className={button({ variant: 'outline', size: 'lg' })} onClick={requestClose}>
                Sign in
              </Link>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
