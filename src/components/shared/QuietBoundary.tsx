import { Component, type ReactNode } from 'react';

/**
 * For a part the page can live without (search, background sync): if its own
 * file fails to download or it throws, it draws nothing and the page carries
 * on, instead of the whole site falling to "Something went wrong".
 */
export class QuietBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('A background part failed and was left out:', error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
