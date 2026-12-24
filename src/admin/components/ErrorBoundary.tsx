import React from 'react';
import { TYPOGRAPHY_CLASSES } from '../../designTokens';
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

function subscribeToConnection(refresh: () => void) {
  window.addEventListener('online', refresh);
  window.addEventListener('offline', refresh);
  return () => {
    window.removeEventListener('online', refresh);
    window.removeEventListener('offline', refresh);
  };
}

function PageRecovery({ pageLoadFailed }: { pageLoadFailed: boolean }) {
  const offline = React.useSyncExternalStore(subscribeToConnection, () => navigator.onLine === false, () => false);
  const [retrying, setRetrying] = React.useState(false);
  const message = offline
    ? 'You’re offline. Reconnect to reload this page.'
    : pageLoadFailed
      ? 'This page didn’t load. Check your connection.'
      : 'Reload this page to try again.';

  async function retry() {
    setRetrying(true);
    try {
      await recoverAndReload();
    } finally {
      setRetrying(false);
    }
  }

  return (
    <div className="page-bleed h-dvh max-h-full min-h-0 bg-tea-bg pb-nav text-tea-text">
      <div className="flex h-full flex-col overflow-y-auto px-4">
        <div className="m-auto w-full max-w-md shrink-0 break-words rounded-md border border-tea-border bg-tea-surface p-3 text-center md:p-6">
          <div role="alert" data-testid={pageLoadFailed ? 'page-load-error' : 'page-error'}>
            <h2 className={`${TYPOGRAPHY_CLASSES.h3} text-balance`}>Something went wrong</h2>
            <p className={`${TYPOGRAPHY_CLASSES.bodyLight} mt-1 text-balance text-tea-text-sec`}>
              {message}
            </p>
          </div>
          <button
            type="button"
            disabled={offline || retrying}
            onClick={retry}
            className="btn-primary btn-words mt-3 h-auto max-w-full whitespace-normal leading-tight"
          >
            {retrying ? 'Reloading…' : 'Reload page'}
          </button>
        </div>
      </div>
    </div>
  );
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
      return <PageRecovery pageLoadFailed={isChunkLoadError(this.state.error)} />;
    }

    return this.props.children;
  }
}
