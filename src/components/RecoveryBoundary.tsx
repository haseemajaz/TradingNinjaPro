import { Component, type ReactNode } from "react";

interface Props {
  label: string;
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * Containment for the recovery screen's lazy components (v46 F1).
 *
 * The blocked/busy recovery screen renders outside ShellErrorBoundary,
 * and its backup controls and read-only mirror are lazy chunks in bare
 * Suspense. main.tsx's global interceptor reloads once on chunk errors,
 * but that is event plumbing with a 10-second loop guard — a second
 * failure inside the window, on the one screen that exists for when
 * things have already gone wrong, had nothing local to land on. This
 * boundary is deliberately dependency-free (like ShellErrorBoundary):
 * its fallback is static text plus a reload button, so the fallback
 * itself can never fail to load.
 */
export class RecoveryBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error(`[RecoveryBoundary] ${this.props.label} failed:`, error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert">
          <p>{this.props.label} could not be loaded. Your local account is stored separately and has not been changed.</p>
          <button onClick={() => window.location.reload()}>Reload this tab</button>
        </div>
      );
    }
    return this.props.children;
  }
}
