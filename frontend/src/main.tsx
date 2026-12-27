// React entry point — PHASE_01 §1.16, §1.109.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { AuthProvider } from "./account/AuthContext";
import { ErrorBoundary } from "./shell/ErrorBoundary";
import { AppRoutes } from "./shell/routes";
import { installReportLog } from "./report/reportLog";
import { installUpdateReload } from "./shell/updateReload";
import { startEarly } from "./early/early";
import "./styles.css";

// Spec 0039 — the page's own log, for a report: from the first moment.
installReportLog();
// A page open across an update reloads itself, once (owner 2026-11-06).
installUpdateReload();

// P11-E5 — with a session hint, this page's code, data and lobby
// connection start now, beside "who am I", not one after another.
startEarly(location.pathname, { who: true });

const host = document.getElementById("root");
if (!host) {
  // Failing loudly beats a blank page that looks like a render bug.
  throw new Error("index.html is missing #root");
}

// Order matters. The boundary sits OUTSIDE the router so that a
// render error anywhere, including in routing itself, still produces
// a page with a message instead of a white screen.
//
// StrictMode is deliberate: it double-mounts every effect in
// development, so an effect that does not clean up after itself shows.
createRoot(host).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        {/* Inside the router, because RequireAuth answers a stranger
            with the router's Navigate to /login (§3.67). */}
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);
