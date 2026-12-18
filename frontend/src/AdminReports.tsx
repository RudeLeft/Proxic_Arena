// Admin › Reports — spec 0039.
//
// Players' reports of problems and their ideas: the list, one report with
// its answers, picture and logs, its status and a private note, the zip
// to hand to Claude, and Delete. Administrators only (the game record in a
// report holds both players' hidden cards).

import { gameDateTime } from "./dates";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { arrowKeys } from "./arrowKeys";
import { LoadFailed, NotLoaded } from "./LoadState";
import { apiFetch } from "./auth";
import { primedFetch } from "./early";
import "./report.css";

export interface ReportListItem {
  number: number;
  kind: "PROBLEM" | "IDEA";
  status: string;
  summary: string;
  /** Spec 0154 — who sent it, and their email where the username was. */
  displayName: string;
  email?: string | null;
  createdAt: string;
  where: string;
  attached: string[];
}

export interface ReportsList {
  reports: ReportListItem[];
  newCount: number;
  /** Spec 0148 — "Email new reports", as the server keeps it. */
  emailNew?: boolean;
}

/** Spec 0148 — switch "Email new reports"; the server's answer, or null when it failed. */
export async function setReportEmails(on: boolean): Promise<boolean | null> {
  try {
    const response = await apiFetch("/api/admin/report-emails", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ on }),
    });
    if (!response.ok) return null;
    return ((await response.json()) as { on: boolean }).on;
  } catch {
    return null;
  }
}

interface ReportDetail {
  number: number;
  kind: "PROBLEM" | "IDEA";
  status: string;
  summary: string;
  displayName: string;
  email?: string | null;
  createdAt: string;
  answers: Record<string, string | string[]>;
  context: Record<string, string>;
  matchId: string | null;
  adminNote: string;
  files: { name: string; bytes: number }[];
}

export const STATUS_WORDS: Record<string, string> = {
  NEW: "New",
  SEEN: "Seen",
  FIXED: "Fixed",
  WONT_FIX: "Won’t fix",
  PLANNED: "Planned",
};

export async function fetchReports(
  fetchFn: typeof fetch = primedFetch,
): Promise<ReportsList | null> {
  try {
    const response = await apiFetch("/api/admin/reports", {}, fetchFn);
    return response.ok ? ((await response.json()) as ReportsList) : null;
  } catch {
    return null;
  }
}

const ANSWER_LABELS: [string, string][] = [
  ["where", "Where"],
  ["part", "Part of the game"],
  ["cards", "Cards"],
  ["happened", "What happened"],
  ["expected", "Expected"],
  ["impact", "How much"],
  ["before", "Before?"],
  ["when", "When"],
  ["about", "About"],
  ["title", "The idea"],
  ["want", "What they would like"],
  ["helps", "What it would help with"],
  ["matters", "How much it would matter"],
];

const FILTERS = [
  { id: "all", label: "Everything" },
  { id: "PROBLEM", label: "Problems" },
  { id: "IDEA", label: "Ideas" },
  { id: "NEW", label: "New" },
  { id: "open", label: "Not fixed yet" },
] as const;

/** Spec 0232 -- "Dec 6, 2:31 AM", the game's one style. */
function when(at: string): string {
  return gameDateTime(at);
}

/** Spec 0148 — what "Email new reports" does. */
const EMAIL_HELP =
  "Each new report is emailed in full to every administrator with an email address, through the Email account in Server. At most 10 an hour, then one email saying how many more came in.";

export function ReportsPanel({
  list,
  failed,
  open,
  onOpen,
  refresh,
}: {
  list: ReportsList | null;
  failed: boolean;
  /** The report on screen, or null for the list. */
  open: number | null;
  onOpen: (number: number | null) => void;
  refresh: () => Promise<void>;
}) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  // Spec 0148 — the switch shows what was clicked until the server's list says so too.
  const [emailClicked, setEmailClicked] = useState<boolean | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailProblem, setEmailProblem] = useState<string | null>(null);
  const emailId = useId();
  if (open !== null) {
    return <ReportView number={open} onBack={() => onOpen(null)} refresh={refresh} />;
  }
  const emailOn = emailClicked ?? list?.emailNew ?? true;
  const switchEmails = async (on: boolean) => {
    setEmailBusy(true);
    setEmailProblem(null);
    setEmailClicked(on);
    const answer = await setReportEmails(on);
    if (answer === null) {
      setEmailClicked(null);
      setEmailProblem("The switch could not be saved. Try again.");
    } else {
      await refresh();
      setEmailClicked(null);
    }
    setEmailBusy(false);
  };
  const all = list?.reports ?? [];
  const shown = all.filter((r) =>
    filter === "all"
      ? true
      : filter === "NEW"
        ? r.status === "NEW"
        : filter === "open"
          ? r.status !== "FIXED" && r.status !== "WONT_FIX"
          : r.kind === filter,
  );
  return (
    <section className="pa-admin-panel" aria-labelledby="reports-heading">
      <div className="pa-panel-head">
        <h2 id="reports-heading" className="pa-panel-title">
          Reports
        </h2>
        {/* Spec 0140: the panel's title stands alone, so what the switch does is its tip.
            Shown once the list says how it is set, so it never flips on load. */}
        {list !== null && (
          <div className="pa-panel-actions">
            <label className="pa-sound-switch pa-admin-switch" htmlFor={emailId} title={EMAIL_HELP}>
              <span className="pa-admin-switch-words">Email new reports</span>
              <input
                id={emailId}
                type="checkbox"
                role="switch"
                aria-description={EMAIL_HELP}
                checked={emailOn}
                disabled={emailBusy}
                onChange={(event) => void switchEmails(event.target.checked)}
              />
            </label>
          </div>
        )}
      </div>
      {emailProblem && (
        <p className="pa-notice pa-notice-bad" role="alert">
          <span aria-hidden="true" className="pa-notice-mark" />
          <span className="pa-notice-text">{emailProblem}</span>
        </p>
      )}
      <div className="pa-reports-filters" role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <button
            type="button"
            key={f.id}
            aria-pressed={filter === f.id}
            className={filter === f.id ? "pa-report-pill pa-report-pill-on" : "pa-report-pill"}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>
      {list === null && (
        <NotLoaded
          loading="Loading the reports…"
          failed={failed}
          failure="The reports could not be loaded."
          onRetry={refresh}
        />
      )}
      {list !== null && shown.length === 0 && <p className="pa-group-empty">No reports here.</p>}
      <ul className="pa-reports">
        {shown.map((r) => (
          <li key={r.number}>
            <button
              type="button"
              className={`pa-reports-row${r.status === "NEW" ? " pa-reports-new" : ""}`}
              onClick={() => onOpen(r.number)}
            >
              <span className="pa-reports-number">#{r.number}</span>
              <span className={`pa-reports-kind pa-reports-kind-${r.kind.toLowerCase()}`}>
                {r.kind === "PROBLEM" ? "Problem" : "Idea"}
              </span>
              <span className={`pa-reports-status pa-reports-status-${r.status.toLowerCase()}`}>
                {STATUS_WORDS[r.status] ?? r.status}
              </span>
              <span className="pa-reports-summary">{r.summary}</span>
              <span className="pa-reports-meta">{r.displayName}</span>
              <span className="pa-reports-meta">{r.where}</span>
              <span className="pa-reports-meta">{when(r.createdAt)}</span>
              <span className="pa-reports-meta">
                {r.attached.length
                  ? r.attached
                      .map((a) => (a === "record" ? "Record" : a === "log" ? "Log" : "Picture"))
                      .join(" · ")
                  : "none"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const LOG_TABS = [
  { id: "browser-log.jsonl", label: "Their screen" },
  { id: "game-record.jsonl.gz", label: "The game record" },
  { id: "server-log.txt", label: "The server" },
  { id: "engine-errors.txt", label: "Engine errors" },
] as const;
const LOG_SHOWN = 300;

/**
 * A log file as lines to read: the page's log made readable, the record
 * unzipped. Null when it could not be read (spec 0240: never as "Empty.").
 */
async function logLines(number: number, name: string): Promise<string[] | null> {
  let text: string;
  try {
    const response = await apiFetch(`/api/admin/reports/${number}/files/${name}`);
    if (!response.ok) return null;
    if (name.endsWith(".gz") && typeof DecompressionStream !== "undefined" && response.body) {
      text = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).text();
    } else {
      text = await response.text();
    }
  } catch {
    return null;
  }
  const raw = text.split("\n").filter(Boolean);
  if (name !== "browser-log.jsonl") return raw;
  return raw.map((line) => {
    try {
      const l = JSON.parse(line) as { t: number; kind: string; text: string };
      const at = new Date(l.t).toLocaleTimeString([], { hour12: false });
      return `${at}  ${l.kind.padEnd(10)}  ${l.text}`;
    } catch {
      return line;
    }
  });
}

function ReportView({
  number,
  onBack,
  refresh,
}: {
  number: number;
  onBack: () => void;
  refresh: () => Promise<void>;
}) {
  const [report, setReport] = useState<ReportDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [note, setNote] = useState("");
  const [logTab, setLogTab] = useState<string>("browser-log.jsonl");
  /** Spec 0240 — the report was not read: the server did not answer, or could not say. */
  const [failed, setFailed] = useState(false);
  /** The log read last and its tab, so one tab's lines are never shown under another. */
  const [log, setLog] = useState<{ tab: string; lines: string[] | null } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const deleteButton = useRef<HTMLButtonElement | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    let body: ReportDetail;
    try {
      const response = await apiFetch(`/api/admin/reports/${number}`);
      if (response.status === 404) {
        setMissing(true);
        return;
      }
      if (!response.ok) {
        setFailed(true);
        return;
      }
      body = (await response.json()) as ReportDetail;
    } catch {
      setFailed(true);
      return;
    }
    setFailed(false);
    setReport(body);
    setNote(body.adminNote);
    setLogTab((current) =>
      body.files.some((f) => f.name === current)
        ? current
        : (LOG_TABS.find((t) => body.files.some((f) => f.name === t.id))?.id ?? current),
    );
  }, [number]);
  useEffect(() => {
    void load();
  }, [load]);
  // Opening a new report marks it Seen.
  useEffect(() => {
    if (report?.status === "NEW") void save({ status: "SEEN" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report?.number]);
  useEffect(() => {
    if (!report || !report.files.some((f) => f.name === logTab)) return undefined;
    let alive = true;
    void logLines(number, logTab).then((got) => {
      if (alive) setLog({ tab: logTab, lines: got });
    });
    return () => {
      alive = false;
    };
  }, [report, logTab, number]);

  const save = async (change: { status?: string; adminNote?: string }) => {
    const response = await apiFetch(`/api/admin/reports/${number}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(change),
    }).catch(() => null);
    if (response?.ok) {
      setReport((await response.json()) as ReportDetail);
      if (change.adminNote !== undefined) setMessage("Note saved.");
      await refresh();
    } else {
      setMessage("That could not be saved. Try again.");
    }
  };
  const remove = async () => {
    const response = await apiFetch(`/api/admin/reports/${number}`, {
      method: "DELETE",
    }).catch(() => null);
    if (response?.ok) {
      await refresh();
      onBack();
    } else setMessage("That could not be deleted. Try again.");
  };

  if (missing) {
    return (
      <section className="pa-admin-panel pa-report-view">
        <button type="button" className="pa-report-link" onClick={onBack}>
          ‹ All reports
        </button>
        <p className="pa-group-empty">That report is gone.</p>
      </section>
    );
  }
  if (!report && failed) {
    return (
      <section className="pa-admin-panel pa-report-view">
        <button type="button" className="pa-report-link" onClick={onBack}>
          ‹ All reports
        </button>
        <LoadFailed text="The report could not be loaded." onRetry={load} />
      </section>
    );
  }
  if (!report) return <p className="pa-group-empty">Reading the report…</p>;
  const has = (name: string) => report.files.some((f) => f.name === name);
  const shot = ["screen.jpg", "screen.png"].find(has) ?? null;
  const readLog = log?.tab === logTab ? log : null;
  const lines = readLog?.lines ?? null;
  const shownLines = lines ? lines.slice(-LOG_SHOWN) : null;
  return (
    <section className="pa-admin-panel pa-report-view" aria-labelledby="report-heading">
      <button type="button" className="pa-report-link" onClick={onBack}>
        ‹ All reports
      </button>
      <div className="pa-report-view-head">
        <div className="pa-report-view-title">
          <span>
            <span className={`pa-reports-kind pa-reports-kind-${report.kind.toLowerCase()}`}>
              {report.kind === "PROBLEM" ? "Problem" : "Idea"}
            </span>{" "}
            #{report.number}
          </span>
          <h2 id="report-heading">{report.summary}</h2>
          <span className="pa-report-note">
            From <b>{report.displayName}</b>
            {report.email ? ` (${report.email})` : ""} · {when(report.createdAt)}
            {report.context["version"] ? ` · Proxic ${report.context["version"]}` : ""}
            {report.context["browser"] ? ` · ${report.context["browser"]}` : ""}
            {report.context["screen"] ? ` · ${report.context["screen"]}` : ""}
          </span>
        </div>
        <label className="pa-report-field">
          <span>Status</span>
          <select value={report.status} onChange={(e) => void save({ status: e.target.value })}>
            {Object.entries(STATUS_WORDS).map(([id, words]) => (
              <option key={id} value={id}>
                {words}
              </option>
            ))}
          </select>
        </label>
        <a
          className="pa-btn pa-btn-second pa-report-download"
          href={`/api/admin/reports/${number}/zip`}
        >
          Download (.zip)
        </a>
        {confirming ? (
          <span className="pa-report-confirm" role="alert">
            Delete #{number} and its files?{" "}
            <button type="button" className="pa-btn pa-btn-danger" onClick={() => void remove()}>
              Delete
            </button>{" "}
            {/* Spec 0240: the question takes the keyboard, on its "no". */}
            <button
              type="button"
              className="pa-btn pa-btn-sm"
              autoFocus
              onClick={() => {
                setConfirming(false);
                requestAnimationFrame(() => deleteButton.current?.focus());
              }}
            >
              Keep
            </button>
          </span>
        ) : (
          <button
            ref={deleteButton}
            type="button"
            className="pa-btn pa-btn-danger"
            onClick={() => setConfirming(true)}
          >
            Delete
          </button>
        )}
      </div>
      {message && (
        <p className="pa-report-note" role="status">
          {message}
        </p>
      )}
      <div className="pa-report-view-grid">
        <dl className="pa-report-answers">
          {ANSWER_LABELS.filter(([key]) => report.answers[key]).map(([key, label]) => {
            const value = report.answers[key]!;
            return (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{Array.isArray(value) ? value.join(", ") : value}</dd>
              </div>
            );
          })}
          {report.context["turn"] && (
            <div>
              <dt>The moment</dt>
              <dd>
                {report.context["game"]} · turn {report.context["turn"]} · {report.context["whose"]}{" "}
                · {report.context["step"]}
              </dd>
            </div>
          )}
          <div>
            <dt>Your note</dt>
            <dd>
              <textarea
                rows={2}
                value={note}
                placeholder="Only admins see this"
                onChange={(e) => setNote(e.target.value)}
              />
              <button
                type="button"
                className="pa-btn pa-btn-sm"
                disabled={note === report.adminNote}
                onClick={() => void save({ adminNote: note })}
              >
                Save note
              </button>
            </dd>
          </div>
        </dl>
        {/* Spec 0086, Amendment 2 -- the screen now comes as a JPEG (screen.jpg). */}
        {shot ? (
          <a href={`/api/admin/reports/${number}/files/${shot}`} target="_blank" rel="noreferrer">
            <img
              className="pa-report-shot"
              src={`/api/admin/reports/${number}/files/${shot}`}
              alt="Their screen when they pressed Report"
            />
          </a>
        ) : (
          <p className="pa-group-empty">No picture.</p>
        )}
      </div>
      {LOG_TABS.some((t) => has(t.id)) && (
        <div className="pa-report-logs">
          <div className="pa-report-logtabs" role="tablist" onKeyDown={arrowKeys("across")}>
            {LOG_TABS.filter((t) => has(t.id)).map((t) => (
              <button
                type="button"
                role="tab"
                key={t.id}
                aria-selected={logTab === t.id}
                onClick={() => setLogTab(t.id)}
              >
                {t.label}
              </button>
            ))}
            <span className="pa-report-note">
              {lines
                ? lines.length > LOG_SHOWN
                  ? `${lines.length} lines · showing the last ${LOG_SHOWN}`
                  : `${lines.length} lines`
                : ""}
            </span>
          </div>
          {readLog && !lines ? (
            <LoadFailed
              text="The log could not be loaded."
              onRetry={async () => {
                const tab = logTab;
                const got = await logLines(number, tab);
                // Not over another tab's log, opened meanwhile.
                setLog((now) => (now?.tab === tab ? { tab, lines: got } : now));
              }}
            />
          ) : (
            <pre className="pa-report-log">
              {shownLines ? shownLines.join("\n") || "Empty." : "Reading…"}
            </pre>
          )}
        </div>
      )}
    </section>
  );
}
