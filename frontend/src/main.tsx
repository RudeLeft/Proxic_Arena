// React entry point — PHASE_01 §1.16, §1.109.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { AuthProvider } from "./AuthContext";
import { ErrorBoundary } from "./ErrorBoundary";
import { AppRoutes } from "./routes";
import { installReportLog } from "./reportLog";
import { installUpdateReload } from "./updateReload";
import { startEarly } from "./early";
import "./styles.css";
import { ensureColourStyles } from "./battlefield/colours";

// Spec 0234 (Decision 102 S2 A) -- the one colour list on every page, so the
// page buttons wear the game's gold by the game's own names.
ensureColourStyles();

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
// development, which is exactly the pressure §1.18's renderer
// lifecycle must survive. Turning it off would hide the leak.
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
