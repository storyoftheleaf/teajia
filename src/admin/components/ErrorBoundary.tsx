import React from 'react';
import { recoverAndReload } from '../../lib/recoverFromChunkError';
import { isChunkLoadError, reloadIntoNewerBuild } from '../../lib/versionCheck';

const RELOAD_WAIT_MS = 6_000;

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  /** A stale-build failure being swapped for the new build; nothing to show yet. */
  reloading: boolean;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null, reloading: false };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error, reloading: isChunkLoadError(error) };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Application error:', error, errorInfo);
    // A deploy replaced the files this page was built against. Load the new
    // build quietly; only if that is not possible does the screen below show.
    if (isChunkLoadError(error)) {
      void reloadIntoNewerBuild().then((reloaded) => {
        if (!reloaded) this.setState({ reloading: false });
      });
      // A reload that has not left the page in a few seconds is not coming:
      // show the screen with its button rather than an empty page.
      window.setTimeout(() => this.setState({ reloading: false }), RELOAD_WAIT_MS);
    }
  }

  render() {
    if (this.state.hasError && this.state.reloading) {
      return <div className="page-bleed min-h-screen bg-tea-bg" aria-busy="true" />;
    }
    if (this.state.hasError) {
      return (
        <div className="page-bleed flex min-h-screen bg-tea-bg text-tea-text items-center justify-center p-6">
          <div className="bg-tea-surface border border-tea-border p-8 rounded-xl max-w-md w-full shadow-2xl text-center">
            <h2 className="text-xl font-serif text-tea-text mb-2">Something went wrong</h2>
            <p className="text-tea-text-sec text-sm mb-6">
              {this.state.error?.message || 'An unexpected error occurred.'}
            </p>
            <button
              onClick={() => { void recoverAndReload(); }}
              className="btn-primary btn-primary-lg"
            >
              Reload application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
