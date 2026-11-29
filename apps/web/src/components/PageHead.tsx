import type { ReactNode } from 'react';

/** The page's one h1, a quieter line under it, and actions at its end. */
export function PageHead({
  title,
  lede,
  eyebrow,
  children,
  className = '',
}: {
  title: ReactNode;
  lede?: ReactNode;
  eyebrow?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`page-head ${className}`.trim()}>
      <div className="page-head__text">
        {eyebrow ? <p className="eyebrow mb-1">{eyebrow}</p> : null}
        <h1 className="page-title">{title}</h1>
        {lede ? <p className="page-lede">{lede}</p> : null}
      </div>
      {children ? <div className="page-head__actions">{children}</div> : null}
    </header>
  );
}
