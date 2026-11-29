import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from './icons';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let locks = 0;
let savedOverflow = '';
let savedPadding = '';

/** Lock page scroll without the page jumping sideways when the scrollbar goes. */
function lockScroll() {
  if (locks === 0) {
    const gap = window.innerWidth - document.documentElement.clientWidth;
    savedOverflow = document.body.style.overflow;
    savedPadding = document.body.style.paddingRight;
    document.body.style.overflow = 'hidden';
    if (gap > 0) document.body.style.paddingRight = `${gap}px`;
  }
  locks += 1;
}
function unlockScroll() {
  locks = Math.max(0, locks - 1);
  if (locks === 0) {
    document.body.style.overflow = savedOverflow;
    document.body.style.paddingRight = savedPadding;
  }
}

/** Keep Tab inside `root`, close on Escape, lock the page scroll, restore focus on close. */
export function useModal(root: RefObject<HTMLElement | null>, onClose: () => void, open = true) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = root.current;
    const first =
      node?.querySelector<HTMLElement>('[data-autofocus]') ?? node?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? node)?.focus();
    lockScroll();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || !root.current) return;
      const items = [...root.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (!firstItem || !lastItem) {
        event.preventDefault();
        return;
      }
      if (!root.current.contains(document.activeElement)) {
        event.preventDefault();
        firstItem.focus();
      } else if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      unlockScroll();
      if (previous?.isConnected) previous.focus();
    };
  }, [open, root]);
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Close after the exit animation: sets `data-state="closed"`, then calls
 * `onClose` when the animation ends (at once under reduced motion).
 */
export function useExitTransition(onClose: () => void, ms = 240) {
  const [closing, setClosing] = useState(false);
  const done = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const requestClose = useCallback(() => {
    if (done.current) return;
    done.current = true;
    if (reducedMotion()) {
      closeRef.current();
      return;
    }
    setClosing(true);
    timer.current = window.setTimeout(() => closeRef.current(), ms);
  }, [ms]);
  return { state: closing ? 'closed' : 'open', requestClose } as const;
}

const CloseContext = createContext<() => void>(() => undefined);

/** Inside a Dialog: close it with its exit animation (a Cancel button). */
export function useDialogClose() {
  return useContext(CloseContext);
}

/**
 * A held card on desktop and a bottom sheet with a grip on phones. Focus is
 * trapped inside and returns to the control that opened it.
 */
export function Dialog({
  title,
  description,
  onClose,
  children,
  footer,
  wide = false,
}: {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  const { state, requestClose } = useExitTransition(onClose);
  useModal(ref, requestClose);

  return createPortal(
    <div
      className="dialog-backdrop"
      data-state={state}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        data-state={state}
        className={`dialog${wide ? ' dialog--wide' : ''}`}
      >
        <span className="dialog__grip" aria-hidden="true" />
        <div className="dialog__head">
          <div className="min-w-0">
            <h2 id={titleId} className="dialog__title">
              {title}
            </h2>
            {description ? (
              <p id={descId} className="dialog__desc">
                {description}
              </p>
            ) : null}
          </div>
          <button type="button" className="icon-button" aria-label="Close" onClick={requestClose}>
            <CloseIcon size={20} />
          </button>
        </div>
        <CloseContext.Provider value={requestClose}>
          <div className="dialog__body">{children}</div>
          {footer ? <div className="dialog__foot">{footer}</div> : null}
        </CloseContext.Provider>
      </div>
    </div>,
    document.body,
  );
}
