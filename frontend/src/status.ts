// Connectivity and service status, as DATA.
//
// PHASE_01 §1.69: "Do not hardcode service-ready indicators. Every
// indicator must reflect an actual backend/runtime check." This module
// is deliberately UI-free so the rules can be tested without a browser
// — the status logic is where the lying would happen, not the pixels.

import { PROTOCOL_VERSION } from "./protocol";
import { primedFetch } from "./early";

/** §1.70 — the states that must be distinguishable. */
export type ServiceState = "loading" | "ready" | "degraded" | "unavailable" | "version-mismatch";

export interface VersionInfo {
  proxicVersion: string;
  protocolVersion: number;
  /**
   * The rules engine's version: sent to an administrator only (spec
   * 0114); absent for a player.
   */
  forgeCommit?: string;
  forgeRelease?: string;
  javaVersion?: string;
  buildId: string | null;
}

/**
 * Whether the server now runs a different build from the one this page
 * was loaded against. Only when BOTH are known: a server that reports no
 * build id (an older one, or a development run) is not "newer".
 */
export function isNewBuild(loadedWith: string | null, now: string | null): boolean {
  return loadedWith !== null && now !== null && loadedWith !== now;
}

/** The server's tag for a build id (HttpEfficiency.kt `buildTag`): SHA-256, the first 16 hex. */
export async function buildTagOf(buildId: string | null): Promise<string | null> {
  if (buildId === null) return null;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(buildId));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

/** `GET /api/system/status` -- signed-in, the server's own checks. */
export interface SystemStatus {
  server: string;
  database: string;
  forgeRuntime: string;
}

/**
 * Map one backend check to a display state.
 *
 * "unconfigured" is NOT ready. During Phase 1 the database and worker
 * are legitimately unconfigured, and showing them green would be the
 * precise failure §1.69 prohibits — a status display that reports
 * health it never observed.
 */
export function checkState(value: string | undefined): ServiceState {
  switch (value) {
    case "ok":
      return "ready";
    case undefined:
      return "unavailable";
    case "unconfigured":
      return "degraded";
    default:
      // "missing", "unwritable", anything else the server invents.
      return "degraded";
  }
}

/**
 * Decide the overall state from a version response.
 *
 * A protocol mismatch is its own state, not a generic failure: the
 * server is reachable and healthy, the client simply cannot speak to
 * it, and telling the user "unavailable" would send them debugging the
 * wrong thing.
 */
export function versionState(v: VersionInfo | null): ServiceState {
  if (v === null) return "unavailable";
  if (v.protocolVersion !== PROTOCOL_VERSION) return "version-mismatch";
  return "ready";
}

export interface Snapshot {
  server: ServiceState;
  database: ServiceState;
  forgeRuntime: ServiceState;
  version: VersionInfo | null;
  /**
   * The raw backend check values, kept so the UI can say what the
   * server actually said.
   *
   * Without this every non-ok state collapsed to one label: an
   * UNREACHABLE or INCOMPATIBLE Forge worker displayed as "Not
   * configured", which sends an operator to set a variable that is
   * already set. The backend distinguishes seven worker states
   * (ForgeWorker.state, HealthChecks.forgeWorkerState) for a reason;
   * throwing them away at the display layer is the
   * same class of dishonesty as a false green.
   */
  checks: Record<string, string>;
}

export const INITIAL_SNAPSHOT: Snapshot = {
  server: "loading",
  database: "loading",
  forgeRuntime: "loading",
  version: null,
  checks: {},
};

/** Fetch the server's checks + version. Never throws; failure is a state. */
export async function fetchStatus(fetchFn: typeof fetch = primedFetch): Promise<Snapshot> {
  let version: VersionInfo | null = null;
  let readiness: { checks: Record<string, string> } | null = null;

  try {
    const r = await fetchFn("/api/version");
    if (r.ok) version = (await r.json()) as VersionInfo;
  } catch {
    version = null;
  }
  try {
    // Not the health check: since 2026-10-24 that answers only inside
    // the server's container (owner: a stranger is told nothing). The
    // signed-in status is the same checks, and answers 200 when one is
    // failing -- a degraded check is a real answer, not "unreachable".
    const r = await fetchFn("/api/system/status");
    if (r.ok) {
      const status = (await r.json()) as SystemStatus;
      readiness = { checks: { database: status.database, forgeWorker: status.forgeRuntime } };
    }
  } catch {
    readiness = null;
  }

  const vState = versionState(version);
  if (vState === "version-mismatch") {
    return {
      server: "version-mismatch",
      database: "version-mismatch",
      forgeRuntime: "version-mismatch",
      version,
      checks: readiness?.checks ?? {},
    };
  }
  if (readiness === null) {
    return {
      server: "unavailable",
      database: "unavailable",
      forgeRuntime: "unavailable",
      version,
      checks: {},
    };
  }
  return {
    server: "ready",
    database: checkState(readiness.checks["database"]),
    forgeRuntime: checkState(readiness.checks["forgeWorker"]),
    version,
    checks: readiness.checks,
  };
}
