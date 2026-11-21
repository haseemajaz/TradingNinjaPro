import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallback: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * Error boundary for the hosted shell views (v40).
 *
 * The terminal core has its own boundary (components/ErrorBoundary) whose
 * default fallback pulls in the terminal's UI kit; importing that component
 * into the shell's entry chunk dragged the whole UI vendor bundle into
 * first load. This shell boundary is deliberately dependency-free — it
 * renders the caller-provided recovery fallback (styled with the shell's
 * own tnp-* classes). Chunk-load failures don't need handling here:
 * main.tsx already intercepts them globally and reloads once.
 */
export class ShellErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[ShellErrorBoundary] Caught error:", error, info.componentStack);
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}
