import { Component, type ErrorInfo, type ReactNode } from 'react';
import { button } from './button-variants';

type State = { failed: boolean };

/** The last line: if the app itself fails to render, show a plain way back. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="state" style={{ minHeight: '100dvh', justifyContent: 'center' }}>
        <h1 className="page-title">Something went wrong</h1>
        <p className="state__body">Finishroll stopped unexpectedly. Reload the page to try again.</p>
        <div className="state__actions">
          <button type="button" className={button({ variant: 'primary' })} onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      </main>
    );
  }
}
