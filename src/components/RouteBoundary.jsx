import { Component } from 'react';

/**
 * Catches a render or chunk-load failure instead of letting the whole tree
 * unmount.
 *
 * Without this, one thrown error anywhere under <Suspense> renders nothing at
 * all — a black page with no message, which is what a stale deploy produced:
 * the browser held a cached index.html whose lazy chunk filenames no longer
 * existed, so the dynamic import for a route rejected on the first navigation
 * into it. Pressing refresh fetched the current index.html and everything
 * worked, which makes the fault look random when it is not.
 *
 * A failed chunk is recoverable and the recovery is a reload, so do it — once
 * per session, recorded in sessionStorage. Reloading on every error would spin
 * forever on a genuine bug, and reloading never would leave a blank page.
 */
const RELOAD_FLAG = 'gp-chunk-reload';

function isChunkLoadError(error) {
  const text = `${error?.name ?? ''} ${error?.message ?? ''}`;
  return /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|error loading dynamically imported module/i
    .test(text);
}

export default class RouteBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    if (!isChunkLoadError(error)) {
      console.error('[route]', error);
      return;
    }
    let alreadyTried = false;
    try {
      alreadyTried = sessionStorage.getItem(RELOAD_FLAG) === '1';
      sessionStorage.setItem(RELOAD_FLAG, '1');
    } catch {
      // Private browsing throws on sessionStorage; one reload is still better
      // than a blank page, and the loop risk is the user's own refresh.
    }
    if (!alreadyTried) location.reload();
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const stale = isChunkLoadError(error);
    return (
      <div className="gp-portal flex items-center justify-center p-6" style={{ minHeight: '60vh' }}>
        <div className="gp-card max-w-md w-full p-6">
          <h1 className="gp-h1" style={{ fontSize: 20 }}>
            {stale ? 'GasPilot has been updated' : 'Something went wrong on this page'}
          </h1>
          <p className="text-sm gp-muted mt-2">
            {stale
              ? 'This tab is running an older version. Reload to pick up the new one — nothing you have saved is affected.'
              : 'Nothing was lost. Reload the page, or go back to your diary and try again.'}
          </p>
          <div className="flex gap-2 mt-5">
            <button className="gp-btn gp-btn-primary" onClick={() => location.reload()}>
              Reload
            </button>
            <a href="/app" className="gp-btn gp-btn-ghost">Back to the diary</a>
          </div>
        </div>
      </div>
    );
  }
}
