import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { currentPrimaryKey } from '../storage';
import type { DataStore } from '../storage';
import { downloadBackups } from './Recovery';

interface Props {
  store: DataStore;
  children: ReactNode;
}

/** Last line of defense: a render error shows a recovery screen instead of a blank page. Saved data is never touched here. */
export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Debt Goblin crashed while rendering', error, info.componentStack);
  }

  private currentRaw(): string | null {
    try {
      return localStorage.getItem(currentPrimaryKey(localStorage));
    } catch {
      return null;
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="app fatal-app" role="alert">
        <div className="fatal">
          <h1 className="logo">DEBT GOBLIN</h1>
          <p className="fatal-k">The console flickered and went dark.</p>
          <p>Something went wrong while opening your saved data. Nothing was deleted.</p>
          <p className="small fatal-msg">
            <span className="sr-only">Error: </span>
            {this.state.error.message}
          </p>
          <ol className="fatal-steps small">
            <li>Download saved data first, so you hold a copy whatever happens.</li>
            <li>Try again reloads the page with your data untouched.</li>
            <li>Start fresh keeps every backup in this browser and downloads a copy too.</li>
          </ol>
          <div className="row">
            <button type="button" className="btn" onClick={() => downloadBackups(this.props.store, this.currentRaw())}>
              Download saved data
            </button>
            <button type="button" className="btn alt" onClick={() => location.reload()}>
              Try again
            </button>
            <button
              type="button"
              className="btn alt"
              onClick={() => {
                downloadBackups(this.props.store, this.currentRaw());
                this.props.store.startFresh();
                location.reload();
              }}
            >
              Start fresh (a copy is downloaded and backups are kept)
            </button>
          </div>
        </div>
      </div>
    );
  }
}
