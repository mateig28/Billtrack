import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** A page file that no longer exists on the server: a new version was published while this tab was open. */
const STALE_CHUNK = /dynamically imported module|importing a module script failed|loading chunk|unable to preload/i;

interface Props {
  children: ReactNode;
  /** Changing this (the path) clears the error, so navigating away always recovers. */
  resetKey: string;
}

interface State {
  error: Error | null;
  resetKey: string;
}

/** Catches a crashing page so the rest of the app (and its navigation) stays usable. */
export class RouteError extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  static getDerivedStateFromProps(props: Props, state: State) {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Page crashed:', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const stale = STALE_CHUNK.test(error.message);
    return (
      <div role="alert" className="mx-auto flex w-full max-w-md flex-col items-center gap-3 rounded-lg border border-dashed border-border-strong px-6 py-10 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-brand-tint text-brand-soft">
          {stale ? <RefreshCw className="size-5.5" strokeWidth={1.75} aria-hidden="true" /> : <TriangleAlert className="size-5.5" strokeWidth={1.75} aria-hidden="true" />}
        </span>
        <h2 className="font-display-tight text-xl text-text">{stale ? 'Vireo just got an update' : 'This page tripped over itself'}</h2>
        <p className="text-sm leading-relaxed text-text-2">
          {stale ? 'Reload to get the new version. Your money and your data are right where you left them.' : 'Your data is safe. Reload and it should behave.'}
        </p>
        <Button className="mt-2" onClick={() => window.location.reload()}>
          <RefreshCw aria-hidden="true" /> Reload
        </Button>
      </div>
    );
  }
}
