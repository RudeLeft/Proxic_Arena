// The Admin page — PHASE_07 §7.67, Amendment 9, over the Admin API;
// spec 0010 (owner 2026-10-24): five tiles, and one list at a time.
// Spec 0139 (owner 2026-12-03): the full width (up to 1,800 px), a title row
// with the server's health on the right, and the sections down the left in
// four titled groups (People, Play, Help, Server) in place of the tab row;
// Status's rows and the board-drawing check folded into "Server and Checks".
//
// Showing this page only to administrators is the courtesy; the server
// refusing every admin route to anybody else is the protection (§7.62,
// §3.19). A player who types /admin gets a page that says so, and an
// API that answers 403 whatever they try.
//
// Owner decision 15 is visible here on purpose: no password is asked
// for again before these actions. A browser left signed in as an
// administrator can change accounts; that was decided, not missed.

import { gameDateTime, gameTime } from "./dates";
import { arrowKeys } from "./arrowKeys";
import { LoadFailed, NotLoaded } from "./LoadState";
import { AdminOnlyNotice } from "./AdminOnly";
import { ReportsPanel, fetchReports } from "./AdminReports";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "./AuthContext";
import {
  closesText,
  blockerWords,
  fetchAccounts,
  switchBlockers,
  fetchAdminMatches,
  fetchAdminRooms,
  fetchComputers,
  fetchSignIns,
  forceClose,
  forceClosedText,
  gameResult,
  idleText,
  lastSeenText,
  lastedText,
  fetchInvites,
  fetchOverview,
  overviewNumbers,
  recordUrl,
  sendPasswordReset,
  setAccountEmail,
  setDisplayName,
  setRole,
  setStatus,
  signInsByPerson,
  signOutEverywhere,
  sizeText,
  upText,
  versionParts,
  workerText,
  type AdminAccount,
  type AdminMatches,
  type AdminOutcome,
  type AdminRoom,
  type ServerState,
  type SignInEvent,
} from "./admin";
import { ComputersPanel } from "./AdminComputers";
import { DiscordPanel } from "./AdminDiscord";
import { EmailPanel } from "./AdminEmail";
import { BeltRecordsPanel } from "./AdminRecords";
import { Invitations } from "./AdminInvites";
import { UpdateWaitingPanel } from "./AdminUpdate";
import { ICON, avatarOf, presenceOf, roomStatus, statusOf } from "./lobbyView";
import { Avatar } from "./avatars";
import { CheckRule, CheckedInput, MAX_DISPLAY_NAME, displayNameOk } from "./fieldChecks";
import { useLobbyConnection } from "./shell/LobbyConnection";
import { ADMIN_TAB_LISTS, type AdminList } from "./earlyPages";
import { forgetKept, keptFor, readAhead, supersede, useKept, type KeptData } from "./kept";
import { INITIAL_SNAPSHOT, fetchStatus, type ServiceState, type Snapshot } from "./status";
import type { BoardCheck } from "./boardCheck";

/** How often the open section's list and the numbers re-read themselves, while the page is seen. */
const REFRESH_MS = 30_000;

type Message = { ok: boolean; text: string } | null;

/**
 * Spec 0139 — the sections, in four titled groups down the left. The ids are
 * the addresses' `?tab=` as before, so links and reloads land where they did.
 */
const GROUPS = [
  {
    label: "People",
    tabs: [
      { id: "accounts", label: "Accounts" },
      { id: "sign-ins", label: "Sign-Ins" },
      // Spec 0027 — every computer linked to the Deck Builder.
      { id: "computers", label: "Computers" },
    ],
  },
  {
    label: "Play",
    tabs: [
      { id: "rooms", label: "Rooms" },
      { id: "games", label: "Games" },
      // Spec 0048 — the Belt, Reset the Belt, and the purge.
      { id: "records", label: "Belt and Records" },
    ],
  },
  // Spec 0039 — players' reports of problems and their ideas.
  { label: "Help", tabs: [{ id: "reports", label: "Reports" }] },
  {
    label: "Server",
    tabs: [
      { id: "server", label: "Server and Checks" },
      // Spec 0014 amendment 1 — the account invitations are emailed from.
      { id: "email", label: "Email Account" },
    ],
  },
] as const;
type TabId = (typeof GROUPS)[number]["tabs"][number]["id"];
const TABS: readonly { id: TabId; label: string }[] = GROUPS.flatMap(
  (group): readonly { id: TabId; label: string }[] => group.tabs,
);

// P11-E7 — each list is kept for the tab (kept.ts) under its own key, read
// when its section is open, and drawn from what was kept until the read lands.
const KEY: Record<AdminList | "overview", string> = {
  accounts: "admin/accounts",
  invites: "admin/invites",
  rooms: "admin/rooms",
  matches: "admin/matches",
  reports: "admin/reports",
  signIns: "admin/sign-ins",
  computers: "admin/computers",
  overview: "admin/overview",
};
/** The keys the page reads itself (the invitations' list is Invitations' own). */
const pageKeys = Object.values(KEY).filter((key) => key !== KEY.invites);
const READ: Record<AdminList, () => Promise<unknown>> = {
  accounts: () => fetchAccounts(),
  invites: () => fetchInvites(),
  rooms: () => fetchAdminRooms(),
  matches: () => fetchAdminMatches(),
  reports: () => fetchReports(),
  signIns: () => fetchSignIns(),
  computers: () => fetchComputers(),
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default function AdminPage() {
  const { state } = useAuth();
  const me = state.status === "authenticated" ? state.user : null;
  const user = me?.role === "ADMIN" ? me.userId : null;
  const { lobby } = useLobbyConnection();
  const [message, setMessage] = useState<Message>(null);
  const [now, setNow] = useState(() => Date.now());
  // The open section lives in the address, so a reload or a link lands there.
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab");
  const tab: TabId = TABS.some((t) => t.id === asked) ? (asked as TabId) : "accounts";
  const tabsId = useId();

  // P11-E7 — the open section's lists and the numbers; nothing else is read
  // until they are in (`readAhead`, below).
  const needs = new Set<AdminList>(ADMIN_TAB_LISTS[tab]);
  const keyIf = (list: AdminList) => (needs.has(list) ? KEY[list] : null);
  const accountsData = useKept(user, keyIf("accounts"), fetchAccounts);
  const roomsData = useKept(user, keyIf("rooms"), fetchAdminRooms);
  const matchesData = useKept(user, keyIf("matches"), fetchAdminMatches);
  const reportsData = useKept(user, keyIf("reports"), fetchReports);
  const signInsData = useKept(user, keyIf("signIns"), fetchSignIns);
  const computersData = useKept(user, keyIf("computers"), fetchComputers);
  const overviewData = useKept(user, KEY.overview, fetchOverview);
  const counted = overviewData.value;
  const accounts = accountsData.value ?? null;
  const rooms = roomsData.value ?? null;
  const matches = matchesData.value ?? null;
  const reports = reportsData.value ?? null;
  const signIns = signInsData.value ?? null;
  const computers = computersData.value ?? null;
  const server = counted?.server ?? null;

  const lists = [accountsData, roomsData, matchesData, reportsData, signInsData, computersData];
  const latest = useRef({ lists, overviewData });
  latest.current = { lists, overviewData };
  /** Read the open section's lists and the numbers again; resolves when they are in. */
  const refresh = useCallback(async () => {
    const { lists: open, overviewData: numbers } = latest.current;
    await Promise.all([...open.map((d) => d.refresh()), numbers.refresh()]);
    setNow(Date.now());
  }, []);

  // Read again every REFRESH_MS while the page is seen; nothing while its
  // browser tab is hidden, and once on coming back if a read was missed.
  const lastRead = useRef(Date.now());
  useEffect(() => {
    const again = () => {
      lastRead.current = Date.now();
      void refresh();
    };
    const timer = window.setInterval(() => {
      if (!document.hidden) again();
    }, REFRESH_MS);
    const shown = () => {
      if (!document.hidden && Date.now() - lastRead.current >= REFRESH_MS) again();
    };
    document.addEventListener("visibilitychange", shown);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", shown);
    };
  }, [refresh]);

  // Once the open section's lists and the numbers are in, the other sections'
  // lists are read ahead (those not kept), so a click shows its list at once.
  const opened = [...needs].every((list) => keptFor(user, KEY[list]) !== undefined) && !!counted;
  useEffect(() => {
    if (!user || !opened) return;
    for (const list of Object.keys(READ) as AdminList[])
      if (keptFor(user, KEY[list]) === undefined) void readAhead(user, KEY[list], READ[list]);
  }, [user, opened]);

  const openKeys = useRef(new Set<string>());
  openKeys.current = new Set([KEY.overview, ...[...needs].map((list) => KEY[list])]);

  /**
   * Run one admin action, re-read, and say how it went. Reads already under
   * way are dropped (they may have started before the action); the open
   * section's list and the numbers are read again before the outcome is
   * said, so the list never shows what was there before the action as if it
   * were now. Every other section's kept list is forgotten (an action can
   * change any of them: closing a room ends its game) and is read afresh
   * when opened.
   */
  const run = useCallback(
    async (what: () => Promise<AdminOutcome>, done: (detail: string) => string) => {
      supersede(pageKeys);
      const outcome = await what();
      forgetKept((key) => pageKeys.includes(key) && !openKeys.current.has(key));
      await refresh();
      setMessage(
        outcome.ok
          ? { ok: true, text: done(outcome.detail) }
          : { ok: false, text: outcome.message },
      );
      return outcome.ok;
    },
    [refresh],
  );

  if (!me) return null;
  if (me.role !== "ADMIN") return <AdminOnlyNotice title="Admin" />;

  const byList: Partial<Record<AdminList, KeptData<unknown>>> = {
    accounts: accountsData,
    rooms: roomsData,
    matches: matchesData,
    reports: reportsData,
    signIns: signInsData,
    computers: computersData,
  };
  const waiting = (d: KeptData<unknown> | undefined) => !!d && d.value === undefined && !d.failed;
  const busy = [...needs].some((list) => waiting(byList[list])) || waiting(overviewData);
  const numbers = overviewNumbers(
    counted,
    lobby.presence.length,
    lobby.presence.filter((p) => p.awaySince).length,
  );
  const started = Math.max(0, numbers.gamesToday - numbers.didNotStart);
  // Spec 0240: a number nobody has counted yet is "—", never 0.
  const unread = counted === undefined;
  const NONE = { value: "—", sub: "\u00a0" };
  // Spec 0139: plainer words ("4 games, and 15 that never started").
  const tiles: { key: string; value: number | string; sub: string }[] = [
    {
      key: "Online now",
      value: numbers.online,
      sub: numbers.away ? `${numbers.away} away` : "nobody away",
      // You are on the list yourself: an empty one has not arrived yet.
      ...(numbers.online === 0 ? NONE : {}),
    },
    {
      key: "Accounts",
      value: numbers.active,
      sub: numbers.disabled ? `${numbers.disabled} disabled` : "none disabled",
      ...(unread ? NONE : {}),
    },
    {
      key: "Rooms in use",
      value: numbers.rooms,
      sub: numbers.playing ? `${plural(numbers.playing, "game")} running` : "no games running",
      ...(unread ? NONE : {}),
    },
    {
      key: "Games today",
      value: started,
      sub: numbers.didNotStart
        ? `and ${numbers.didNotStart} that never started`
        : started
          ? "every one started"
          : "none yet",
      ...(unread ? NONE : {}),
    },
    {
      key: "Sign-ins today",
      value: numbers.signedIn,
      sub: numbers.failed ? `${numbers.failed} failed` : "none failed",
      ...(unread ? NONE : {}),
    },
  ];
  const invitesWaiting = counted?.invitesWaiting ?? 0;
  // Spec 0139: the counts beside each section; anything waiting for you in gold.
  const counts: Record<TabId, { text: string; gold?: boolean }> = {
    accounts:
      invitesWaiting > 0
        ? { text: `${plural(invitesWaiting, "invite")} waiting`, gold: true }
        : { text: counted ? String(numbers.active) : "" },
    "sign-ins": { text: counted ? plural(counted.signInNames, "name") : "" },
    computers: { text: counted ? String(counted.computers) : "" },
    rooms: { text: counted ? String(numbers.rooms) : "" },
    games: { text: counted ? String(counted.gamesStarted ?? counted.games) : "" },
    records: { text: "" },
    reports: { text: counted ? String(counted.reports) : "" },
    server: { text: "" },
    email: { text: "" },
  };
  const choose = (next: TabId) =>
    setParams(next === "accounts" ? {} : { tab: next }, { replace: true });

  return (
    <main className="pa-main pa-frame pa-admin">
      <div className="pa-admin-wrap">
        <header className="pa-page-head">
          <div>
            <h1 className="pa-page-title">Admin</h1>
          </div>
          {/* Spec 0139: the server's health, seen from every section. */}
          <div className="pa-page-actions">
            <HealthWord server={server} failed={overviewData.failed} />
          </div>
        </header>

        {message && (
          <div
            className={`pa-notice ${message.ok ? "pa-notice-ok" : "pa-notice-bad"} pa-admin-message`}
            role={message.ok ? "status" : "alert"}
          >
            <span aria-hidden="true" className="pa-notice-mark" />
            <span className="pa-notice-text">{message.text}</span>
            <button type="button" className="pa-btn pa-btn-sm" onClick={() => setMessage(null)}>
              Dismiss
            </button>
          </div>
        )}

        {overviewData.failed && (
          <LoadFailed
            text="The server's state and these numbers could not be loaded."
            onRetry={refresh}
          />
        )}
        <dl className="pa-admin-tiles">
          {tiles.map((tile) => (
            <div key={tile.key} className="pa-admin-tile">
              <dt>{tile.key}</dt>
              <dd>
                <span className="pa-admin-tile-value">{tile.value}</span>
                <span className="pa-admin-tile-sub">{tile.sub}</span>
              </dd>
            </div>
          ))}
        </dl>

        <div className="pa-admin-layout">
          <nav className="pa-admin-side" aria-label="Admin sections" onKeyDown={arrowKeys("down")}>
            {GROUPS.map((group) => (
              <div key={group.label} className="pa-admin-side-group">
                <div className="pa-group pa-admin-side-label" id={`${tabsId}-${group.label}`}>
                  {group.label}
                </div>
                <div
                  role="tablist"
                  aria-orientation="vertical"
                  aria-labelledby={`${tabsId}-${group.label}`}
                >
                  {group.tabs.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      id={`${tabsId}-${t.id}`}
                      aria-selected={tab === t.id}
                      aria-controls={`${tabsId}-panel`}
                      className="pa-admin-tab"
                      onClick={() => choose(t.id)}
                    >
                      <span className="pa-admin-tab-name">{t.label}</span>
                      {/* Spec 0039 — new reports, in red, from every section. */}
                      {t.id === "reports" && (counted?.newReports ?? 0) > 0 ? (
                        <span className="pa-admin-tab-new">{counted!.newReports} new</span>
                      ) : (
                        counts[t.id].text && (
                          <span
                            className={`pa-admin-tab-count${counts[t.id].gold ? " pa-admin-tab-gold" : ""}`}
                          >
                            {counts[t.id].text}
                          </span>
                        )
                      )}
                      {/* A problem shows from every section (spec 0020). */}
                      {t.id === "server" && server && !serverHealthy(server) && (
                        <span
                          className="pa-admin-tab-alert"
                          role="img"
                          aria-label="Server problem"
                        />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </nav>

          {/* P11-E7: busy while the open section's own list is first being read
              (nothing kept yet); a kept list is shown, not busy. */}
          <div
            role="tabpanel"
            id={`${tabsId}-panel`}
            className="pa-admin-content"
            aria-labelledby={`${tabsId}-${tab}`}
            aria-busy={busy}
          >
            {tab === "accounts" && (
              <AccountsPanel
                accounts={accounts}
                failed={accountsData.failed}
                refresh={refresh}
                me={me.userId}
                now={now}
                run={run}
              />
            )}
            {tab === "rooms" && (
              <RoomsPanel
                rooms={rooms}
                failed={roomsData.failed}
                refresh={refresh}
                now={now}
                run={run}
              />
            )}
            {tab === "games" && (
              <GamesPanel matches={matches} failed={matchesData.failed} refresh={refresh} />
            )}
            {tab === "reports" && (
              <ReportsPanel
                list={reports}
                failed={reportsData.failed}
                open={params.get("report") ? Number(params.get("report")) : null}
                onOpen={(n) =>
                  setParams(
                    n === null ? { tab: "reports" } : { tab: "reports", report: String(n) },
                    {
                      replace: false,
                    },
                  )
                }
                refresh={refresh}
              />
            )}
            {tab === "sign-ins" && (
              <SignInsPanel events={signIns} failed={signInsData.failed} refresh={refresh} />
            )}
            {tab === "computers" && (
              <ComputersPanel
                computers={computers}
                failed={computersData.failed}
                refresh={refresh}
                only={params.get("player")}
                showAll={() => choose("computers")}
                now={now}
                run={run}
              />
            )}
            {tab === "email" && <EmailPanel />}
            {tab === "records" && (
              <BeltRecordsPanel
                accounts={accounts}
                failed={accountsData.failed}
                refresh={refresh}
                onChanged={() => void refresh()}
              />
            )}
            {tab === "server" && (
              <div className="pa-admin-server-grid">
                <div className="pa-admin-stack">
                  <ServerPanel
                    server={server}
                    failed={overviewData.failed}
                    keepDays={counted?.keepDays ?? null}
                    live={lobby.connection}
                  />
                  {/* Spec 0155 Amendment 1 — the Discord box; its badge is the Discord line. */}
                  <DiscordPanel />
                </div>
                {/* Spec 0056, 0139 (review #13) — hold new games before an update. */}
                <UpdateWaitingPanel />
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

type Run = (
  what: () => Promise<AdminOutcome>,
  done: (detail: string) => string,
) => Promise<boolean>;

function serverHealthy(server: ServerState): boolean {
  return server.database.startsWith("PostgreSQL") && server.forgeWorker === "ok";
}

/**
 * Spec 0139 — the server's health on the title row; the long build id only in
 * the tooltip. Spec 0145 (11): three chips, "Healthy" with a green dot (amber
 * while the rules engine is not checked yet, red for any other problem, in
 * the same words as before), "Version 1.82.1" and "Up 1 hour".
 */
function HealthWord({ server, failed }: { server: ServerState | null; failed: boolean }) {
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
        <span className="pa-admin-chip-dot" aria-hidden="true" />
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

// --- accounts ---------------------------------------------------------------------

/** Spec 0240 — what a section needs to say its list is loading, or could not be loaded. */
interface Loading {
  failed: boolean;
  refresh: () => Promise<void>;
}

/** Spec 0139 — "Find a player": by display name or email address. */
function matchesFind(account: AdminAccount, find: string): boolean {
  const q = find.trim().toLowerCase();
  if (!q) return true;
  return [account.displayName, account.email ?? ""].some((s) => s.toLowerCase().includes(q));
}

/**
 * Spec 0154 decision 2 — the accounts to fix before everyone signs in with
 * their email: no email, an email another account has, or a display name
 * another account has. Fixed with each row's own Manage menu; the switch
 * happens on the server the moment the list is empty. The list comes with
 * the accounts, so a fix takes its line away when they are read again. Not
 * shown once switched.
 */
function BeforeEmailSignIn({ accounts }: { accounts: AdminAccount[] | null }) {
  const blockers = switchBlockers(accounts);
  if (blockers.length === 0) return null;
  return (
    <section className="pa-admin-panel pa-admin-switch" aria-labelledby="switch-heading">
      <div className="pa-panel-head">
        <h2 id="switch-heading" className="pa-panel-title">
          Before Email Sign-In
        </h2>
      </div>
      <p className="pa-admin-switch-lead">
        Everyone will sign in with their email. Fix these accounts first: each needs an email of its
        own and a display name of its own. Use Manage on the account&apos;s row. Sign-in switches by
        itself once this list is empty; until then, everyone signs in as they do now.
      </p>
      <ul className="pa-admin-switch-list">
        {blockers.map((blocker) => (
          <li key={`${blocker.userId}-${blocker.reason}`} className="pa-admin-switch-item">
            <span className="pa-admin-switch-name">{blocker.displayName}</span>
            <span className="pa-admin-account-email">{blocker.email ?? "No email"}</span>
            {blocker.status !== "ACTIVE" && <span className="pa-tag">Disabled</span>}
            <span className="pa-admin-switch-why">{blockerWords(blocker)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AccountsPanel({
  accounts,
  failed,
  refresh,
  me,
  now,
  run,
}: Loading & {
  accounts: AdminAccount[] | null;
  me: string;
  now: number;
  run: Run;
}) {
  const [creating, setCreating] = useState(false);
  const [find, setFind] = useState("");
  const findId = useId();
  const all = accounts ?? [];
  const active = all.filter((a) => a.status === "ACTIVE");
  const disabled = all.filter((a) => a.status !== "ACTIVE");
  const activeShown = active.filter((a) => matchesFind(a, find));
  const disabledShown = disabled.filter((a) => matchesFind(a, find));
  return (
    <div className="pa-admin-stack">
      <BeforeEmailSignIn accounts={accounts} />
      <section className="pa-admin-panel" aria-labelledby="accounts-heading">
        <div className="pa-panel-head">
          <h2 id="accounts-heading" className="pa-panel-title">
            Accounts
          </h2>
          <div className="pa-panel-actions">
            <label className="pa-visually-hidden" htmlFor={findId}>
              Find a player
            </label>
            <input
              id={findId}
              className="pa-input pa-admin-find"
              type="search"
              autoComplete="off"
              placeholder="Find a player…"
              value={find}
              onChange={(event) => setFind(event.target.value)}
            />
            {/* Spec 0014 — accounts by invitation: the person chooses a display
              name and password; the invited email is what they sign in with. */}
            <button
              type="button"
              className="pa-btn pa-btn-sm pa-btn-main"
              onClick={() => setCreating(true)}
            >
              + Invite
            </button>
          </div>
        </div>
        <div className="pa-admin-table-head" aria-hidden="true">
          <span>Player</span>
          <span>Role</span>
          <span>Status</span>
          <span>Last seen</span>
          <span>Sessions</span>
          <span>Computers</span>
          <span>Actions</span>
        </div>
        {accounts === null && (
          <NotLoaded
            loading="Loading accounts…"
            failed={failed}
            failure="The accounts could not be loaded."
            onRetry={refresh}
          />
        )}
        <ul className="pa-admin-account-list">
          {activeShown.map((account) => (
            <AccountRow key={account.userId} account={account} me={me} now={now} run={run} />
          ))}
        </ul>
        {accounts !== null && find.trim() && activeShown.length + disabledShown.length === 0 && (
          <p className="pa-group-empty">Nobody here is called that.</p>
        )}
        {/* Spec 0139: disabled accounts are always listed, greyed, under their own label. */}
        {disabledShown.length > 0 && (
          <>
            <div className="pa-group pa-admin-disabled-label">{`Disabled · ${disabled.length}`}</div>
            <ul className="pa-admin-account-list pa-admin-account-list-off">
              {disabledShown.map((account) => (
                <AccountRow key={account.userId} account={account} me={me} now={now} run={run} />
              ))}
            </ul>
          </>
        )}
      </section>
      {/* Spec 0014 — its own panel under the accounts. */}
      <section className="pa-admin-panel">
        <Invitations now={now} open={creating} onClosed={() => setCreating(false)} />
      </section>
    </div>
  );
}

function sessionsText(count: number): string {
  return count === 1 ? "1 session" : `${count} sessions`;
}

function computersText(count: number): string {
  return count === 1 ? "1 computer" : `${count} computers`;
}

/** Spec 0145 (10) — the Manage menu's small line icons (24-unit, drawn in the text's color). */
const MENU_ICONS = {
  pen: "M4 20h4L19 9l-4-4L4 16z",
  mail: "M3 5h18v14H3zM3 7l9 6 9-6",
  key: "M11 12l9-9M17 6l3 3M8 11a4 4 0 1 0 0 8a4 4 0 1 0 0-8",
  computer: "M3 4h18v12H3zM8 20h8M12 16v4",
  out: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  crown: "M3 8l4 4 5-6 5 6 4-4-2 11H5z",
  stop: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M6 6l12 12",
  person: "M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4 21c0-4 4-6 8-6s8 2 8 6",
} as const;

function MenuIcon({ name }: { name: keyof typeof MENU_ICONS }) {
  return (
    <svg className="pa-admin-menu-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={MENU_ICONS[name]} />
    </svg>
  );
}

/** Spec 0145 (10) — a group's small title in the Manage menu. */
function MenuGroup({ id, title }: { id: string; title: string }) {
  return (
    <div id={id} className="pa-admin-menu-group" role="presentation">
      {title}
    </div>
  );
}

function AccountRow({
  account,
  me,
  now,
  run,
}: {
  account: AdminAccount;
  me: string;
  now: number;
  run: Run;
}) {
  const { lobby } = useLobbyConnection();
  const [, setParams] = useSearchParams();
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [emailDraft, setEmailDraft] = useState("");
  const [renaming, setRenaming] = useState(false);
  const emailId = useId();
  const menuId = useId();
  const email = account.email ?? null;
  const computers = account.computers ?? 0;
  const menuRef = useRef<HTMLDivElement | null>(null);
  const manageRef = useRef<HTMLButtonElement | null>(null);
  const name = account.displayName;
  const on = account.status === "ACTIVE";
  const admin = account.role === "ADMIN";
  const presence = statusOf(lobby, account.userId, now);
  const lastSeen = lastSeenText(account, presence, now);
  const avatar = avatarOf(lobby, account.userId);

  useEffect(() => {
    if (!menuOpen) return;
    const away = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [menuOpen]);

  // Spec 0240: an open menu has the keyboard (arrow keys, Escape), and
  // closing it gives the keyboard back to Manage.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const manage = manageRef.current;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
    return () => {
      const at = document.activeElement;
      if (at === null || at === document.body) manage?.focus();
    };
  }, [menuOpen]);

  const act = (what: () => Promise<AdminOutcome>, done: (detail: string) => string) => {
    setMenuOpen(false);
    void run(what, done);
  };

  const submitEmail = async (event: FormEvent) => {
    event.preventDefault();
    const ok = await run(
      () => setAccountEmail(account.userId, emailDraft),
      () => `${name}'s email address is saved.`,
    );
    if (ok) setEditingEmail(false);
  };

  return (
    <li className={`pa-admin-account${on ? "" : " pa-admin-account-off"}`}>
      <div className="pa-admin-account-line">
        <span className="pa-admin-account-who">
          <Avatar avatar={avatar} size={ICON} {...presenceOf(lobby, account.userId, name, now)} />
          <span className="pa-admin-account-text">
            <span className={`pa-admin-account-name${on ? "" : " pa-player-offline"}`}>
              {name}
              {account.userId === me && <span className="pa-admin-username"> (you)</span>}
            </span>
            {/* Spec 0026: where a password reset goes; spec 0154: what they sign in with. */}
            <span
              className={`pa-admin-account-email${email ? "" : " pa-admin-account-email-none"}`}
            >
              {email ?? "No email"}
            </span>
          </span>
        </span>
        {/* A table cell each on a wide screen; one wrapped line on a phone. */}
        <span className="pa-admin-account-facts">
          {/* Spec 0139 (review #12): the role a flat tag, the state a dot and a word. */}
          <span>
            <span className={`pa-tag${admin ? " pa-tag-gold" : ""}`}>
              {admin ? "Admin" : "Player"}
            </span>
          </span>
          <span>
            <span className={`pa-status-word ${on ? "pa-status-word-ok" : ""}`}>
              {on ? "Active" : "Disabled"}
            </span>
          </span>
          <span className="pa-admin-account-meta">{lastSeen}</span>
          <span className="pa-admin-account-meta">
            <span className="pa-number" aria-label={sessionsText(account.sessions)}>
              {account.sessions}
            </span>
          </span>
          {/* Spec 0027 — computers linked to the Deck Builder; spec 0145 (9):
              their own column, a grey 0 when none. */}
          <span className="pa-admin-account-meta">
            <span
              className={`pa-number pa-admin-account-computers${computers === 0 ? " pa-admin-zero" : ""}`}
              aria-label={computersText(computers)}
            >
              {computers}
            </span>
          </span>
        </span>
        <div
          className="pa-admin-manage"
          ref={menuRef}
          onKeyDown={(event) => {
            if (event.key === "Escape") setMenuOpen(false);
          }}
        >
          <button
            ref={manageRef}
            type="button"
            className="pa-btn pa-btn-sm"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`Manage ${name}`}
            onClick={() => setMenuOpen((open) => !open)}
          >
            Manage ▾
          </button>
          {menuOpen && (
            <div
              className="pa-admin-menu"
              role="menu"
              aria-label={`Manage ${name}`}
              onKeyDown={arrowKeys("down")}
            >
              {/* Spec 0145 (10): grouped, each item with a small icon and no
                  "…"; the actions and their confirmations are unchanged. */}
              <div role="group" aria-labelledby={`${menuId}-profile`}>
                <MenuGroup id={`${menuId}-profile`} title="Profile" />
                {/* Spec 0041 Amendment 3 (owner 2026-11-04) — the display name;
                    the email they sign in with is the next item. */}
                <button
                  type="button"
                  role="menuitem"
                  aria-label={`Change ${name}'s display name`}
                  onClick={() => {
                    setMenuOpen(false);
                    setEditingEmail(false);
                    setRenaming(true);
                  }}
                >
                  <MenuIcon name="pen" />
                  <span className="pa-admin-menu-text">Change display name</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  aria-label={
                    email ? `Change ${name}'s email address` : `Add an email address for ${name}`
                  }
                  onClick={() => {
                    setMenuOpen(false);
                    setRenaming(false);
                    setEmailDraft(email ?? "");
                    setEditingEmail(true);
                  }}
                >
                  <MenuIcon name="mail" />
                  <span className="pa-admin-menu-text">
                    {email ? "Change email address" : "Add email address"}
                  </span>
                </button>
              </div>
              <div className="pa-admin-menu-sep" role="separator" />
              <div role="group" aria-labelledby={`${menuId}-signin`}>
                <MenuGroup id={`${menuId}-signin`} title="Sign-in" />
                {/* Spec 0026: Arena emails the player a link and they choose
                    their own password; nobody here sees it. The server says
                    why when it can't send (no address, no email account). */}
                <button
                  type="button"
                  role="menuitem"
                  aria-label={`Send ${name} a password reset`}
                  onClick={() =>
                    act(
                      () => sendPasswordReset(account.userId),
                      () =>
                        `A reset link was sent to ${name}. ${name} chooses a new password from the link.`,
                    )
                  }
                >
                  <MenuIcon name="key" />
                  <span className="pa-admin-menu-text">Send password reset</span>
                  <span className="pa-admin-menu-hint">Email</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  aria-label={`See the computers ${name} has linked`}
                  onClick={() => {
                    setMenuOpen(false);
                    setParams({ tab: "computers", player: account.userId }, { replace: true });
                  }}
                >
                  <MenuIcon name="computer" />
                  <span className="pa-admin-menu-text">Linked computers</span>
                  <span className="pa-admin-menu-hint pa-number">{computers}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  aria-label={`Sign ${name} out everywhere`}
                  disabled={account.sessions === 0}
                  onClick={() =>
                    act(
                      () => signOutEverywhere(account.userId),
                      () => `${name} is signed out everywhere.`,
                    )
                  }
                >
                  <MenuIcon name="out" />
                  <span className="pa-admin-menu-text">Sign out everywhere</span>
                </button>
              </div>
              <div className="pa-admin-menu-sep" role="separator" />
              <div role="group" aria-labelledby={`${menuId}-role`}>
                <MenuGroup id={`${menuId}-role`} title="Role" />
                {/* §7.67, owner decision 16: the last active administrator
                    is not offered Make player or Disable; the server refuses
                    either way. */}
                {admin && account.lastAdmin ? (
                  <button type="button" role="menuitem" disabled>
                    <MenuIcon name="stop" />
                    <span className="pa-admin-menu-text">
                      The last administrator can't be made a player or switched off
                    </span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      aria-label={admin ? `Make ${name} a player` : `Make ${name} an administrator`}
                      onClick={() =>
                        act(
                          () => setRole(account.userId, admin ? "PLAYER" : "ADMIN"),
                          () =>
                            admin ? `${name} is now a player.` : `${name} is now an administrator.`,
                        )
                      }
                    >
                      <MenuIcon name={admin ? "person" : "crown"} />
                      <span className="pa-admin-menu-text">
                        {admin ? "Make player" : "Make admin"}
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={on ? "pa-admin-menu-warn" : undefined}
                      aria-label={on ? `Disable ${name}` : `Enable ${name}`}
                      onClick={() =>
                        act(
                          () => setStatus(account.userId, on ? "DISABLED" : "ACTIVE"),
                          () =>
                            on
                              ? `${name} is disabled and signed out everywhere.`
                              : `${name} can sign in again.`,
                        )
                      }
                    >
                      <MenuIcon name={on ? "stop" : "person"} />
                      <span className="pa-admin-menu-text">
                        {on ? "Disable account" : "Enable"}
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      {renaming && (
        <RenameForm account={account} me={me} run={run} onDone={() => setRenaming(false)} />
      )}
      {editingEmail && (
        <form
          className="pa-form pa-form-inline pa-admin-password"
          onSubmit={(e) => void submitEmail(e)}
        >
          <label className="pa-visually-hidden" htmlFor={emailId}>
            Email address for {name}
          </label>
          <input
            id={emailId}
            className="pa-input"
            type="email"
            autoComplete="off"
            placeholder={`Email address for ${name}`}
            value={emailDraft}
            onChange={(event) => setEmailDraft(event.target.value)}
            required
          />
          <button type="submit" className="pa-btn">
            Save
          </button>
          <button type="button" className="pa-btn" onClick={() => setEditingEmail(false)}>
            Cancel
          </button>
          <p className="pa-help">
            Password resets for {name} go here.{email ? " The old address is told it changed." : ""}
          </p>
        </form>
      )}
    </li>
  );
}

/**
 * Spec 0041 Amendment 3 — rename a player, in the same small form as an
 * email address (owner 2026-11-04, canvas choice A): the sign-up rule,
 * checked as you type. The player is told once, by the server.
 */
function RenameForm({
  account,
  me,
  run,
  onDone,
}: {
  account: AdminAccount;
  me: string;
  run: Run;
  onDone: () => void;
}) {
  const { state, setUser } = useAuth();
  const [draft, setDraft] = useState(account.displayName);
  const fieldId = useId();
  const ruleId = useId();
  const ok = displayNameOk(draft);
  const name = account.displayName;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const to = draft.trim();
    const done = await run(
      () => setDisplayName(account.userId, to),
      () => `${name} is now ${to}.`,
    );
    if (!done) return;
    // Your own row: the header follows at once (nobody else is told).
    if (account.userId === me && state.status === "authenticated") {
      setUser({ ...state.user, displayName: to });
    }
    onDone();
  };

  return (
    <form
      className="pa-form pa-form-inline pa-admin-password"
      onSubmit={(event) => void submit(event)}
    >
      <label className="pa-visually-hidden" htmlFor={fieldId}>
        Display name for {name}
      </label>
      <CheckedInput
        id={fieldId}
        ok={ok}
        aria-describedby={ruleId}
        autoComplete="off"
        maxLength={MAX_DISPLAY_NAME}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        required
      />
      <button type="submit" className="pa-btn" disabled={!ok}>
        Save
      </button>
      <button type="button" className="pa-btn" onClick={onDone}>
        Cancel
      </button>
      <CheckRule id={ruleId} ok={ok}>
        Required, up to {MAX_DISPLAY_NAME} characters
      </CheckRule>
      <p className="pa-help">
        Shown to everyone in the lobby, games and the Hall. No one else may have it.
      </p>
    </form>
  );
}

// --- server and checks (spec 0139, review #7) ---------------------------------------

type Tone = "ok" | "warn" | "bad" | "plain";

const toneClass = (tone: Tone) =>
  tone === "plain" ? "pa-status-word" : `pa-status-word pa-status-word-${tone}`;

/** A check's state as /status says it (App.tsx), and its tone. */
const CHECK_WORDS: Record<ServiceState, [string, Tone]> = {
  loading: ["Checking…", "plain"],
  ready: ["Ready", "ok"],
  degraded: ["Not configured", "warn"],
  unavailable: ["Unavailable", "bad"],
  disconnected: ["Disconnected", "bad"],
  "version-mismatch": ["Version mismatch", "bad"],
};

const LIVE_WORDS: Record<string, [string, Tone]> = {
  open: ["Ready", "ok"],
  connecting: ["Connecting…", "plain"],
  reconnecting: ["Reconnecting…", "warn"],
  ended: ["Disconnected", "bad"],
};

/**
 * The Status page's rows, in the Server section: what /status reads
 * (`fetchStatus`: the version and the server's checks), read once when the
 * section opens, never on a timer; the live connection is the page's own
 * (the lobby's), and the server's state and uptime come with the overview.
 * The board-drawing check loads only on "Run check" (a dynamic import), so
 * PixiJS never loads into Admin before then (P11-E7).
 */
function ServerPanel({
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
  const [snap, setSnap] = useState<Omit<Snapshot, "websocket">>(INITIAL_SNAPSHOT);
  const [board, setBoard] = useState<BoardCheck | "running" | null>(null);
  const host = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let gone = false;
    void fetchStatus().then((s) => {
      if (!gone) setSnap(s);
    });
    return () => {
      gone = true;
    };
  }, []);

  const runCheck = async () => {
    setBoard("running");
    const { runBoardCheck } = await import("./boardCheck");
    const at = host.current;
    setBoard(at ? await runBoardCheck(at) : "unavailable");
  };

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
    <section className="pa-admin-panel" aria-labelledby="server-heading">
      <div className="pa-panel-head">
        <h2 id="server-heading" className="pa-panel-title">
          Server and Checks
        </h2>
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
        <div className="pa-admin-check">
          <dt>Board drawing</dt>
          <dd className="pa-admin-check-note">Checks this browser can draw the game board</dd>
          <dd className="pa-admin-check-state">
            {board === null && (
              <button type="button" className="pa-btn pa-btn-sm" onClick={() => void runCheck()}>
                Run check
              </button>
            )}
            {board === "running" && <span className="pa-status-word">Checking…</span>}
            {board === "ready" && <span className={toneClass("ok")}>Ready</span>}
            {board === "unavailable" && <span className={toneClass("bad")}>Unavailable</span>}
          </dd>
        </div>
        {keepDays !== null && (
          <div className="pa-admin-check">
            <dt>Game records kept</dt>
            <dd>{plural(keepDays, "day")}</dd>
            <dd className="pa-admin-check-state" />
          </div>
        )}
      </dl>
      {/* Where the check draws its one frame; taken down at once. */}
      <div ref={host} className="pa-admin-board-host" aria-hidden="true" />
    </section>
  );
}

// --- rooms ------------------------------------------------------------------------

function RoomsPanel({
  rooms: list,
  failed,
  refresh,
  now,
  run,
}: Loading & { rooms: AdminRoom[] | null; now: number; run: Run }) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const rooms = list ?? [];
  const heading = useRef<HTMLHeadingElement | null>(null);
  return (
    <section className="pa-admin-panel" aria-labelledby="admin-rooms-heading">
      <div className="pa-panel-head">
        <h2 id="admin-rooms-heading" className="pa-panel-title" ref={heading} tabIndex={-1}>
          Rooms
        </h2>
      </div>
      {list === null && (
        <NotLoaded
          loading="Loading the rooms…"
          failed={failed}
          failure="The rooms could not be loaded."
          onRetry={refresh}
        />
      )}
      {list?.length === 0 && <p className="pa-group-empty">No rooms are open.</p>}
      <ul className="pa-admin-rooms">
        {rooms.length > 0 && (
          // Spec 0019 (12) — named columns, as Accounts has.
          <li className="pa-admin-list-head pa-admin-room" aria-hidden="true">
            <span>Room</span>
            <span>Players</span>
            <span>Status</span>
            <span>Idle</span>
            <span>Actions</span>
          </li>
        )}
        {rooms.map(({ room, lastActivityAt }) => {
          const playing = room.status === "IN_MATCH";
          const words = roomStatus(room);
          return (
            <li key={room.roomId} className="pa-admin-room">
              <span className="pa-admin-room-name">{room.name}</span>
              <span className="pa-admin-room-who">
                {room.seats.map((seat) => seat.displayName).join(" vs ") || "Nobody seated"}
              </span>
              {/* Spec 0139 (review #12): a dot and a word, never boxed like a button. */}
              <span
                className={`pa-admin-room-state ${toneClass(
                  playing ? "ok" : words === "Waiting for a player" ? "plain" : "warn",
                )}`}
              >
                {words}
              </span>
              <span className="pa-admin-account-meta">
                {idleText(lastActivityAt, now)}
                {/* Spec 0054 — when an idle room closes on its own. */}
                {room.clearsAt && ` · ${closesText(now, room.clearsAt)}`}
              </span>
              {confirming === room.roomId ? (
                <span className="pa-admin-confirm" role="alert">
                  <span>
                    Close {room.name}?{playing ? " The match ends with no winner." : ""}
                  </span>
                  <button
                    type="button"
                    className="pa-btn pa-btn-sm pa-btn-danger"
                    onClick={() => {
                      setConfirming(null);
                      // Spec 0240: the row is going; the focus goes to the section's title.
                      heading.current?.focus();
                      void run(
                        () => forceClose(room.roomId),
                        () => forceClosedText(room.name, playing),
                      );
                    }}
                  >
                    Close it
                  </button>
                  <button
                    type="button"
                    className="pa-btn pa-btn-sm"
                    // Spec 0240: the question takes the keyboard, on its "no",
                    // and gives it back to Force close.
                    autoFocus
                    onClick={(event) => {
                      const row = event.currentTarget.closest("li");
                      setConfirming(null);
                      requestAnimationFrame(() =>
                        row?.querySelector<HTMLElement>(".pa-btn-danger")?.focus(),
                      );
                    }}
                  >
                    Keep
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="pa-btn pa-btn-sm pa-btn-danger"
                  aria-label={`Force close ${room.name}`}
                  onClick={() => setConfirming(room.roomId)}
                >
                  Force close
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// --- games ------------------------------------------------------------------------

/** The newest matches shown before "Show all". */
const RECORD_LINES = 10;

/** Spec 0232 -- "Dec 17, 7:47 PM", the game's one style. */
const when = (at: string) => gameDateTime(at);

/**
 * PHASE_07 §7.56 — each recent match's game record, to download. It holds
 * both players' hidden cards, which is why only this page offers it.
 * Spec 0139 (review #14): games that never started are hidden by default (the
 * list already read is filtered; nothing is read again), a Lasted column, and
 * a concession in the result.
 */
function GamesPanel({ matches, failed, refresh }: Loading & { matches: AdminMatches | null }) {
  const [all, setAll] = useState(false);
  const [hideUnstarted, setHideUnstarted] = useState(true);
  const switchId = useId();
  const every = matches?.matches ?? [];
  const kept = hideUnstarted ? every.filter((m) => m.status !== "FAILED_STARTUP") : every;
  const list = all ? kept : kept.slice(0, RECORD_LINES);
  return (
    <section className="pa-admin-panel" aria-labelledby="records-heading">
      <div className="pa-panel-head">
        <h2 id="records-heading" className="pa-panel-title">
          Games
        </h2>
        <div className="pa-panel-actions">
          <label className="pa-sound-switch pa-admin-switch" htmlFor={switchId}>
            <span className="pa-admin-switch-words">Hide games that never started</span>
            <input
              id={switchId}
              type="checkbox"
              role="switch"
              checked={hideUnstarted}
              onChange={(event) => setHideUnstarted(event.target.checked)}
            />
          </label>
        </div>
      </div>
      {matches === null && (
        <NotLoaded
          loading="Loading the games…"
          failed={failed}
          failure="The games could not be loaded."
          onRetry={refresh}
        />
      )}
      {matches !== null && list.length === 0 && (
        <p className="pa-group-empty">
          {every.length === 0 ? "No matches yet." : "No game here started."}
        </p>
      )}
      <ul className="pa-admin-records">
        {list.length > 0 && (
          // Spec 0019 (12) — named columns, as Accounts has.
          <li className="pa-admin-list-head pa-admin-record" aria-hidden="true">
            <span>Players</span>
            <span>Result</span>
            <span>Lasted</span>
            <span>Ended</span>
            <span>Record</span>
          </li>
        )}
        {list.map((m) => {
          const outcome = gameResult(m);
          const lasted = lastedText(m);
          return (
            <li key={m.matchId} className="pa-admin-record">
              <span className="pa-admin-record-who">{m.players || "Nobody"}</span>
              <span
                className={`pa-admin-outcome ${toneClass(outcome.tone)}`}
                title={outcome.code ?? undefined}
              >
                {outcome.text}
                {m.failureDetail && (
                  // Spec 0172 (Decision 33) — what the worker recorded: the
                  // engine question, the card, turn, step and stack.
                  <span className="pa-admin-failure-detail">{m.failureDetail}</span>
                )}
              </span>
              <span className="pa-admin-account-meta">{lasted || "—"}</span>
              <span className="pa-admin-account-meta">
                {m.endedAt ? when(m.endedAt) : `started ${when(m.createdAt)}`}
              </span>
              {m.recordBytes !== null ? (
                <a className="pa-btn pa-btn-sm" href={recordUrl(m.matchId)} download>
                  Download record · {sizeText(m.recordBytes)}
                </a>
              ) : (
                <span className="pa-admin-account-meta">No record kept</span>
              )}
            </li>
          );
        })}
      </ul>
      {!all && kept.length > RECORD_LINES && (
        <p className="pa-admin-more">
          <button type="button" className="pa-btn pa-btn-sm" onClick={() => setAll(true)}>
            Show all {kept.length}
          </button>
        </p>
      )}
    </section>
  );
}

// --- sign-ins ---------------------------------------------------------------------

const KIND_WORDS: Record<SignInEvent["kind"], string> = {
  SIGNED_IN: "Signed in",
  FAILED: "Failed",
  THROTTLED: "Made to wait",
};

/** Spec 0232 -- "7:47 PM". */
const clock = (at: string) => gameTime(at);

/**
 * Grouped by the name tried (spec 0010); a click shows that name's attempts.
 * Spec 0139 (review #19): the account's own name; what was typed, in grey,
 * only when no account matches.
 */
function SignInsPanel({ events, failed, refresh }: Loading & { events: SignInEvent[] | null }) {
  const [open, setOpen] = useState<string | null>(null);
  const people = signInsByPerson(events ?? []);
  return (
    <section className="pa-admin-panel" aria-labelledby="signins-heading">
      <div className="pa-panel-head">
        <h2 id="signins-heading" className="pa-panel-title">
          Sign-Ins
        </h2>
      </div>
      {events === null && (
        <NotLoaded
          loading="Loading the sign-ins…"
          failed={failed}
          failure="The sign-ins could not be loaded."
          onRetry={refresh}
        />
      )}
      {events !== null && people.length === 0 && (
        <p className="pa-group-empty">Nobody has tried to sign in today.</p>
      )}
      <ul className="pa-admin-signins">
        {people.length > 0 && (
          // Spec 0019 (12) — named columns, as Accounts has.
          <li className="pa-admin-list-head pa-admin-signin-line" aria-hidden="true">
            <span>Name</span>
            <span>Result</span>
            <span>Details</span>
            <span>Last attempt</span>
            <span>Address</span>
          </li>
        )}
        {people.map((person) => {
          // Red only for a name that never got in; a typo now and then on a
          // real account is said in the line, in red, not as its result.
          const trouble = person.signedIn === 0;
          const parts = [
            person.signedIn
              ? `${person.signedIn} sign-in${person.signedIn === 1 ? "" : "s"}`
              : null,
          ].filter(Boolean);
          const bad = [
            person.failed ? `${person.failed} failed` : null,
            person.throttled ? `${person.throttled} made to wait (too many tries)` : null,
          ].filter(Boolean);
          const expanded = open === person.email;
          const result = trouble
            ? KIND_WORDS[person.failed ? "FAILED" : "THROTTLED"]
            : KIND_WORDS.SIGNED_IN;
          return (
            <li
              key={person.email}
              className={`pa-admin-signin${trouble ? " pa-admin-signin-trouble" : ""}`}
            >
              <button
                type="button"
                className="pa-admin-signin-line"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : person.email)}
              >
                <span className="pa-admin-signin-who">
                  {person.known && person.displayName ? (
                    person.displayName
                  ) : person.known ? (
                    person.email
                  ) : (
                    <span className="pa-admin-signin-typed">
                      typed “{person.email}” · no such account
                    </span>
                  )}
                </span>
                <span>
                  <span className={toneClass(trouble ? "bad" : "ok")}>{result}</span>
                </span>
                <span className="pa-admin-signin-detail">
                  {parts.join(" · ")}
                  {parts.length > 0 && bad.length > 0 && " · "}
                  {bad.length > 0 && <span className="pa-admin-signin-bad">{bad.join(" · ")}</span>}
                </span>
                <span className="pa-admin-account-meta">{clock(person.last)}</span>
                <span className="pa-admin-account-meta">
                  {person.addresses.length === 1
                    ? person.addresses[0]
                    : person.addresses.length === 0
                      ? "address unknown"
                      : `${person.addresses.length} addresses`}
                </span>
              </button>
              {expanded && (
                <ul className="pa-admin-signin-attempts">
                  {person.lines.map((line) => (
                    <li key={`${line.at}-${line.kind}-${line.address ?? ""}`}>
                      <span>{clock(line.at)}</span>
                      <span>{KIND_WORDS[line.kind]}</span>
                      <span>{line.count > 1 ? `${line.count} attempts` : ""}</span>
                      <span>{line.address ?? "address unknown"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
