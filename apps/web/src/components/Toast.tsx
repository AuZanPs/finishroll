import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

type Tone = 'neutral' | 'error';
type Show = (message: string, tone?: Tone) => void;

const ToastContext = createContext<Show>(() => undefined);

/** One message at a time, announced politely, gone after a few seconds. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ text: string; tone: Tone; key: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback<Show>((text, tone = 'neutral') => {
    setToast({ text, tone, key: Date.now() });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), tone === 'error' ? 5000 : 3200);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" role="status" className="sr-only">
        {toast?.text}
      </div>
      {toast ? (
        <div key={toast.key} className={`toast${toast.tone === 'error' ? ' toast--error' : ''}`} aria-hidden="true">
          {toast.text}
        </div>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
