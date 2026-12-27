// The Admin page's Server and Checks panel (spec 0139, review #7).

import { useEffect, useState } from "react";
import { counted } from "../base/words";
import { INITIAL_SNAPSHOT, fetchStatus, type ServiceState, type Snapshot } from "../lobby/status";
import { upText, versionParts, workerText, type ServerState } from "./serverState";
import { toneClass, type Tone } from "./tone";

/** A check's state in words, and its tone. */
const CHECK_WORDS: Record<ServiceState, [string, Tone]> = {
  loading: ["Checking…", "plain"],
  ready: ["Ready", "ok"],
  degraded: ["Not configured", "warn"],
  unavailable: ["Unavailable", "bad"],
  "version-mismatch": ["Version mismatch", "bad"],
};

const LIVE_WORDS: Record<string, [string, Tone]> = {
  open: ["Ready", "ok"],
  connecting: ["Connecting…", "plain"],
  reconnecting: ["Reconnecting…", "warn"],
  ended: ["Disconnected", "bad"],
};

/**
 * The Server section's rows: the version and the server's checks
 * (`fetchStatus`, GET /api/version and /api/system/status), read once when the
 * section opens, never on a timer; the live connection is the page's own
 * (the lobby's), and the server's state and uptime come with the overview.
 */
export function ServerPanel({
  server,
  failed,
  keepDays,
  live,
}: {
  server: ServerState | null;
  /** Spec 0240 — the overview (where [server] comes from) could not be read. */
  failed: boolean;
  keepDays: number | null;
  live: string;
}) {
  const [snap, setSnap] = useState<Snapshot>(INITIAL_SNAPSHOT);

  useEffect(() => {
    let gone = false;
    void fetchStatus().then((s) => {
      if (!gone) setSnap(s);
    });
    return () => {
      gone = true;
    };
  }, []);

  const version = snap.version;
  const build = version?.buildId ? ` · build ${version.buildId.slice(0, 7)}` : "";
  const parts = server ? versionParts(server.version) : null;
  const [serverWord, serverTone] = CHECK_WORDS[snap.server];
  const [dbWord, dbTone] = CHECK_WORDS[snap.database];
  const [liveWord, liveTone] = LIVE_WORDS[live] ?? ["Unknown", "plain"];
  const engineTone: Tone = server
    ? server.forgeWorker === "ok"
      ? "ok"
      : "bad"
    : CHECK_WORDS[snap.forgeRuntime][1];
  const engineWord = server ? workerText(server) : CHECK_WORDS[snap.forgeRuntime][0];

  // Spec 0240: "Reading…" only while it is being read; then what is not known is "—".
  const unread = failed ? "—" : "Reading…";
  const unchecked = snap.server === "loading" ? "Reading…" : "—";
  const rows: { key: string; value: string; state?: [string, Tone] }[] = [
    {
      key: "Version",
      value: version ? `${version.proxicVersion}${build}` : (parts?.full ?? unchecked),
    },
    {
      key: "Server",
      value: server ? `Up ${upText(server.uptimeSeconds).slice(3)}` : unread,
      state: [serverWord, serverTone],
    },
    {
      key: "Database",
      value: server?.database ?? unread,
      state: [dbWord, dbTone],
    },
    { key: "Live connection", value: "Lobby and games", state: [liveWord, liveTone] },
    {
      key: "Rules engine",
      value: version?.javaVersion ? `Java ${version.javaVersion}` : unchecked,
      state: [engineWord, engineTone],
    },
  ];

  return (
    <section className="pa-admin-panel">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Server and Checks</h2>
      </div>
      <dl className="pa-admin-checks">
        {rows.map((row) => (
          <div key={row.key} className="pa-admin-check">
            <dt>{row.key}</dt>
            <dd>{row.value}</dd>
            <dd className="pa-admin-check-state">
              {row.state && <span className={toneClass(row.state[1])}>{row.state[0]}</span>}
            </dd>
          </div>
        ))}
        {keepDays !== null && (
          <div className="pa-admin-check">
            <dt>Game records kept</dt>
            <dd>{counted(keepDays, "day")}</dd>
            <dd className="pa-admin-check-state" />
          </div>
        )}
      </dl>
    </section>
  );
}
