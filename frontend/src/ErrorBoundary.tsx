// Error boundary — PHASE_01 §1.109 ("Add error boundary").
//
// Without one, a render error in any component unmounts the entire
// React tree and the user gets a WHITE PAGE. There is no message, no
// stack, nothing in the UI to report — just a blank browser window,
// which is the least diagnosable failure a web application has.
//
// This is deliberately a class component: as of React 19 there is no
// hook equivalent, and `componentDidCatch` is the only way to catch a
// descendant's render error.

import { Component, type ErrorInfo, type ReactNode } from "react";
import { looksLikeUpdate, reloadForUpdate } from "./updateReload";
import logo from "./assets/logo-840.webp";
import "./shell/base.css";

interface Props {
  children: ReactNode;
  /** Shown instead of the default panel, for a scoped boundary. */
  fallback?: (error: Error, reset: () => void) => ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    // The browser console is the only log this tier has. A boundary
    // that swallows the error silently trades a white page for a
    // wrong page, which is worse — at least the white page was
    // obviously broken.
    console.error("render error:", error, info.componentStack);
    // A part of the page an update replaced: reload once for the new one.
    if (looksLikeUpdate(error)) reloadForUpdate();
  }

  private reset = () => this.setState({ error: null });

  override render() {
    const { error } = this.state;
    if (error === null) return this.props.children;
    if (this.props.fallback) return this.props.fallback(error, this.reset);

    // Owner 2026-11-06: a player is told what happened in general words,
    // never the error itself or how the server is run (the page had shown
    // the raw message and "check ... docker compose logs arena-server").
    // The details are in the browser console (above) for whoever runs it.
    return (
      <main className="pa-signin pa-signin-steady">
        <div className="pa-signin-column">
          <h1 className="pa-signin-logo">
            <img src={logo} alt="Proxic Arena" width={420} height={140} />
          </h1>
          <section className="pa-signin-form" aria-labelledby="page-failed">
            <h2 id="page-failed" className="pa-page-title pa-signin-title">
              Something went wrong
            </h2>
            <p className="pa-join-sub">
              This can happen when Proxic Arena is updated while the page is open. Reloading usually
              fixes it. Your decks and games are kept.
            </p>
            <div className="pa-signin-buttons">
              <button
                type="button"
                className="pa-btn pa-btn-main pa-btn-wide"
                onClick={() => window.location.reload()}
              >
                Reload the page
              </button>
              <button type="button" className="pa-btn pa-btn-wide" onClick={this.reset}>
                Try again
              </button>
            </div>
          </section>
        </div>
      </main>
    );
  }
}
