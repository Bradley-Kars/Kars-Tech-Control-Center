import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Page-level error boundary. Prevents a single crashed page (e.g. Network /
 * System reading null data) from taking down the whole app shell — the
 * sidebar, top bar and navigation stay alive.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.error('Page error boundary caught:', error, info.componentStack);
  }

  reset = (): void => this.setState({ error: null });

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 text-center px-6">
          <div style={{ fontSize: '40px', lineHeight: 1 }}>⚠</div>
          <h2 className="text-[var(--kts-text-primary)] font-[var(--kts-font-heading)] font-semibold" style={{ fontSize: 'var(--kts-font-size-xl)' }}>
            This page hit an error
          </h2>
          <p className="text-[var(--kts-text-secondary)] max-w-md" style={{ fontSize: 'var(--kts-font-size-sm)', lineHeight: 1.6 }}>
            {this.state.error.message || 'Something went wrong while rendering this page. The rest of the app is still running.'}
          </p>
          <div className="flex items-center gap-2 mt-1">
            <button
              onClick={this.reset}
              className="btn btn-primary"
              style={{ padding: '8px 16px', fontSize: '13px' }}
            >
              Try again
            </button>
            <a
              href="/dashboard"
              className="btn btn-ghost"
              style={{ padding: '8px 16px', fontSize: '13px' }}
            >
              Go to Dashboard
            </a>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
