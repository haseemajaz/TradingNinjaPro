import { Component, lazy, Suspense, useMemo, useState, type ComponentType, type ReactNode } from "react";

interface BoundaryProps {
  label: string;
  onRetry: () => void;
  children: ReactNode;
}

interface BoundaryState {
  error?: Error;
}

/**
 * Panel-scoped error boundary (v44 F5).
 *
 * The shell boundary replaces the whole view when anything inside it
 * throws — the right blast radius for a view, the wrong one for a panel.
 * A lazy dashboard panel whose chunk fails to load (a network cut
 * mid-import, a stale deploy) used to take the entire dashboard down with
 * it; now the failure is contained to the panel, named, and retryable in
 * place. The retry must go through LazyPanel below: React.lazy caches a
 * rejected import, so only a fresh lazy() can actually re-attempt it.
 */
export class PanelBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = {};

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[PanelBoundary] ${this.props.label} failed:`, error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <section className="tnp-panel" role="alert">
          <div className="tnp-section-heading">
            <div>
              <span className="tnp-eyebrow">PANEL UNAVAILABLE</span>
              <h2>{this.props.label}</h2>
            </div>
          </div>
          <p>
            This panel could not be loaded — often a brief network interruption while its code was
            being fetched. The rest of your workspace is unaffected, and no account data was changed.
          </p>
          <button onClick={this.props.onRetry}>Retry loading this panel</button>
        </section>
      );
    }
    return this.props.children;
  }
}

interface LazyPanelProps<P extends object> {
  /** Panel name shown if loading fails. */
  label: string;
  /** Suspense fallback shown while the chunk loads (the view's own loading panel). */
  loadingFallback: ReactNode;
  /** Stable module-level import factory, e.g. () => import("./Panel.tsx"). */
  load: () => Promise<{ default: ComponentType<P> }>;
  panelProps: P;
}

/**
 * A lazy panel with a contained failure mode: PanelBoundary for the error,
 * a fresh lazy() per attempt so Retry genuinely re-imports the chunk.
 */
export function LazyPanel<P extends object>({ label, loadingFallback, load, panelProps }: LazyPanelProps<P>) {
  const [attempt, setAttempt] = useState(0);
  const Loaded = useMemo(() => lazy(load), [load, attempt]);
  return (
    <PanelBoundary key={attempt} label={label} onRetry={() => setAttempt((a) => a + 1)}>
      <Suspense fallback={loadingFallback}>
        <Loaded {...panelProps} />
      </Suspense>
    </PanelBoundary>
  );
}
