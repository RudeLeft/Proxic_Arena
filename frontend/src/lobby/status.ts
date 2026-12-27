// Connectivity and service status, as DATA.
//
// PHASE_01 §1.69: "Do not hardcode service-ready indicators. Every
// indicator must reflect an actual backend/runtime check." This module
// is deliberately UI-free so the rules can be tested without a browser
// — the status logic is where the lying would happen, not the pixels.

import { PROTOCOL_VERSION } from "../base/protocol";
import { primedFetch } from "../early/firstReads";

/** §1.70 — the states that must be distinguishable. */
export type ServiceState = "loading" | "ready" | "degraded" | "unavailable" | "version-mismatch";

export interface VersionInfo {
  proxicVersion: string;
  protocolVersion: number;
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
interface SystemStatus {
  server: string;
  database: string;
  forgeRuntime: string;
}

/**
 * Map one backend check to a display state.
 *
 * "unconfigured" is NOT ready: a server can run without a database or a
 * worker set up, and showing them green would be the failure §1.69
 * prohibits, a status display that reports health it never observed.
 */
export function checkState(value: string | undefined): ServiceState {
  switch (value) {
    case "ok":
      return "ready";
    case undefined:
      return "unavailable";
    default:
      // "unconfigured", "missing", "unwritable", anything else the server invents.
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
  const ask = async (path: string): Promise<unknown> => {
    try {
      const r = await fetchFn(path);
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    }
  };
  // Not the health check: since 2026-10-24 that answers only inside
  // the server's container (owner: a stranger is told nothing). The
  // signed-in status is the same checks, and answers 200 when one is
  // failing -- a degraded check is a real answer, not "unreachable".
  const [version, status] = (await Promise.all([
    ask("/api/version"),
    ask("/api/system/status"),
  ])) as [VersionInfo | null, SystemStatus | null];
  const checks: Record<string, string> | null = status && {
    database: status.database,
    forgeWorker: status.forgeRuntime,
  };

  const vState = versionState(version);
  if (vState === "version-mismatch") {
    return {
      server: "version-mismatch",
      database: "version-mismatch",
      forgeRuntime: "version-mismatch",
      version,
      checks: checks ?? {},
    };
  }
  if (checks === null) {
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
    database: checkState(checks["database"]),
    forgeRuntime: checkState(checks["forgeWorker"]),
    version,
    checks,
  };
}
