// The server's health on the Admin page's title row.

import { upText, versionParts, workerText, type ServerState } from "./serverState";

export function serverHealthy(server: ServerState): boolean {
  return server.database.startsWith("PostgreSQL") && server.forgeWorker === "ok";
}

/**
 * Spec 0139 — the server's health on the title row; the long build id only in
 * the tooltip. Spec 0145 (11): three chips, "Healthy" with a green dot (amber
 * while the rules engine is not checked yet, red for any other problem, in
 * the same words as before), "Version 1.82.1" and "Up 1 hour".
 */
export function HealthWord({ server, failed }: { server: ServerState | null; failed: boolean }) {
  // Spec 0240: the line above the numbers says so, with Try again.
  if (!server && failed) return null;
  if (!server) return <span className="pa-status-word pa-admin-health">Reading the server…</span>;
  const version = versionParts(server.version);
  const healthy = serverHealthy(server);
  const database = server.database.startsWith("PostgreSQL");
  const words = healthy
    ? "Healthy"
    : !database
      ? "Database problem"
      : `Rules engine: ${workerText(server)}`;
  const tone = healthy ? "ok" : database && server.forgeWorker === "unprobed" ? "warn" : "bad";
  return (
    <span className="pa-admin-health" title={`Version ${version.full}`}>
      <span className={`pa-admin-chip pa-admin-chip-${tone}`} data-testid="health-state">
        <span className="pa-admin-chip-dot" />
        <span className="pa-admin-chip-value">{words}</span>
      </span>
      <span className="pa-admin-chip">
        <span className="pa-admin-chip-label">Version</span>{" "}
        <span className="pa-admin-chip-value">{version.number}</span>
      </span>
      <span className="pa-admin-chip">
        <span className="pa-admin-chip-label">Up</span>{" "}
        <span className="pa-admin-chip-value">{upText(server.uptimeSeconds).slice(3)}</span>
      </span>
    </span>
  );
}
