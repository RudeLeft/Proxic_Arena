// The Admin page — PHASE_07 §7.67, Amendment 9, over the Admin API;
// spec 0010 (owner 2026-10-24): five tiles, and one list at a time.
// Spec 0139 (owner 2026-12-03): the full width (up to 1,800 px), a title row
// with the server's health on the right, and the sections down the left in
// four titled groups (People, Play, Help, Server) in place of the tab row;
// Status's rows folded into "Server and Checks".
//
// Showing this page only to administrators is the courtesy; the server
// refusing every admin route to anybody else is the protection (§7.62,
// §3.19). A player who types /admin is sent to the Lobby (AdminOnly.tsx),
// and the API answers 403 whatever they try.
//
// Owner decision 15 is visible here on purpose: no password is asked
// for again before these actions. A browser left signed in as an
// administrator can change accounts; that was decided, not missed.

import { counted } from "../base/words";
import { arrowKeys } from "../ui/arrowKeys";
import { LoadFailed } from "../ui/LoadState";
import { Notice } from "../ui/Notice";
import { ReportsPanel, fetchReports } from "./AdminReports";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { useAuth } from "../account/AuthContext";
import { fetchAccounts } from "./accounts";
import type { AdminOutcome } from "./adminAction";
import { fetchAdminMatches } from "./games";
import { fetchInvites } from "./invites";
import { fetchOverview, overviewNumbers } from "./overview";
import { fetchAdminRooms } from "./rooms";
import { fetchSignIns } from "./signIns";
import { AccountsPanel } from "./AdminAccounts";
import { GamesPanel } from "./AdminGames";
import { HealthWord, serverHealthy } from "./AdminHealth";
import { RoomsPanel } from "./AdminRooms";
import { ServerPanel } from "./AdminServer";
import { SignInsPanel } from "./AdminSignIns";
import { CardsPanel, PicturesPanel } from "./AdminCards";
import { alertWords, usePictureAlert } from "./pictureCopy";
import { useCardListAlert } from "./cardList";
import { DiscordPanel } from "./AdminDiscord";
import { EmailPanel } from "./AdminEmail";
import { BeltRecordsPanel } from "./AdminRecords";
import { UpdateWaitingPanel } from "./AdminUpdate";
import { useLobbyConnection } from "../shell/LobbyConnection";
import { ADMIN_TAB_LISTS, type AdminList } from "../early/earlyPages";
import { forgetKept, keptFor, readAhead, supersede, useKept } from "../early/kept";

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
      // Spec 0268 (Canvas 73 q1 A) — Arena's card list and its picture copy.
      { id: "cards", label: "Cards and Pictures" },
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
};

export default function AdminPage() {
  const { state } = useAuth();
  const me = state.status === "authenticated" ? state.user : null;
  const user = me?.role === "ADMIN" ? me.userId : null;
  const { lobby } = useLobbyConnection();
  // Spec 0268 / 0270 -- the card list's check, or the picture copy's floor.
  const cardsAlert = alertWords(useCardListAlert(user !== null), usePictureAlert(user !== null));
  const [message, setMessage] = useState<Message>(null);
  const [now, setNow] = useState(() => Date.now());
  // The open section lives in the address, so a reload or a link lands there.
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab");
  const tab: TabId = TABS.some((t) => t.id === asked) ? (asked as TabId) : "accounts";

  // P11-E7 — the open section's lists and the numbers; nothing else is read
  // until they are in (`readAhead`, below).
  const needs = new Set<AdminList>(ADMIN_TAB_LISTS[tab]);
  const keyIf = (list: AdminList) => (needs.has(list) ? KEY[list] : null);
  const accountsData = useKept(user, keyIf("accounts"), fetchAccounts);
  const roomsData = useKept(user, keyIf("rooms"), fetchAdminRooms);
  const matchesData = useKept(user, keyIf("matches"), fetchAdminMatches);
  const reportsData = useKept(user, keyIf("reports"), fetchReports);
  const signInsData = useKept(user, keyIf("signIns"), fetchSignIns);
  const overviewData = useKept(user, KEY.overview, fetchOverview);
  const overview = overviewData.value;
  const accounts = accountsData.value ?? null;
  const rooms = roomsData.value ?? null;
  const matches = matchesData.value ?? null;
  const reports = reportsData.value ?? null;
  const signIns = signInsData.value ?? null;
  const server = overview?.server ?? null;

  const lists = [accountsData, roomsData, matchesData, reportsData, signInsData];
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
  const opened = [...needs].every((list) => keptFor(user, KEY[list]) !== undefined) && !!overview;
  useEffect(() => {
    if (!user || !opened) return;
    for (const list of Object.keys(READ) as AdminList[])
      if (keptFor(user, KEY[list]) === undefined) void readAhead(user, KEY[list], READ[list]);
  }, [user, opened]);

  const openKeys = useRef(new Set<string>());
  openKeys.current = new Set([KEY.overview, ...[...needs].map((list) => KEY[list])]);

  /**
   * After an action: every other section's kept list is forgotten (an action
   * can change any of them: closing a room ends its game) and is read afresh,
   * and the open section's list and the numbers are read again now.
   */
  const changed = useCallback(async () => {
    forgetKept((key) => pageKeys.includes(key) && !openKeys.current.has(key));
    await refresh();
  }, [refresh]);

  /**
   * Run one admin action, re-read, and say how it went. Reads already under
   * way are dropped (they may have started before the action), and the lists
   * are read again before the outcome is said, so the page never shows what
   * was there before the action as if it were now.
   */
  const run = useCallback(
    async (what: () => Promise<AdminOutcome>, done: (detail: string) => string) => {
      supersede(pageKeys);
      const outcome = await what();
      await changed();
      setMessage(
        outcome.ok ? { ok: true, text: done(outcome.value) } : { ok: false, text: outcome.message },
      );
      return outcome.ok;
    },
    [changed],
  );

  if (!me) return null;
  // The route sends anybody else to the Lobby (AdminOnly.tsx).
  if (me.role !== "ADMIN") return null;

  const numbers = overviewNumbers(
    overview,
    lobby.presence.length,
    lobby.presence.filter((p) => p.awaySince).length,
  );
  const started = Math.max(0, numbers.gamesToday - numbers.didNotStart);
  // Spec 0240: a number nobody has overview yet is "—", never 0.
  const unread = overview === undefined;
  const NONE = { value: "—", sub: "\u00a0" };
  // Spec 0139: plainer words ("4 games, and 15 that never started").
  const tiles: { key: string; value: number | string; sub: string }[] = [
    {
      key: "Online now",
      value: numbers.online,
      sub: numbers.away ? `${numbers.away} away` : "Nobody away",
      // You are on the list yourself: an empty one has not arrived yet.
      ...(numbers.online === 0 ? NONE : {}),
    },
    {
      key: "Accounts",
      value: numbers.active,
      sub: numbers.disabled ? `${numbers.disabled} disabled` : "None disabled",
      ...(unread ? NONE : {}),
    },
    {
      key: "Rooms in use",
      value: numbers.rooms,
      sub: numbers.playing ? `${counted(numbers.playing, "game")} running` : "No games running",
      ...(unread ? NONE : {}),
    },
    {
      key: "Games today",
      value: started,
      sub: numbers.didNotStart
        ? `and ${numbers.didNotStart} that never started`
        : started
          ? "Every one started"
          : "None yet",
      ...(unread ? NONE : {}),
    },
    {
      key: "Sign-ins today",
      value: numbers.signedIn,
      sub: numbers.failed ? `${numbers.failed} failed` : "None failed",
      ...(unread ? NONE : {}),
    },
  ];
  const invitesWaiting = overview?.invitesWaiting ?? 0;
  // Spec 0139: the counts beside each section; anything waiting for you in gold.
  const counts: Record<TabId, { text: string; gold?: boolean }> = {
    accounts:
      invitesWaiting > 0
        ? { text: `${counted(invitesWaiting, "invite")} waiting`, gold: true }
        : { text: overview ? String(numbers.active) : "" },
    "sign-ins": { text: overview ? counted(overview.signInNames, "name") : "" },
    rooms: { text: overview ? String(numbers.rooms) : "" },
    games: { text: overview ? String(overview.gamesStarted ?? overview.games) : "" },
    records: { text: "" },
    reports: { text: overview ? String(overview.reports) : "" },
    server: { text: "" },
    cards: { text: "" },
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
          <Notice {...message} className="pa-admin-message">
            <button type="button" className="pa-btn pa-btn-sm" onClick={() => setMessage(null)}>
              Dismiss
            </button>
          </Notice>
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
          <nav className="pa-admin-side" onKeyDown={arrowKeys("down")}>
            {GROUPS.map((group) => (
              <div key={group.label} className="pa-admin-side-group">
                <div className="pa-group pa-admin-side-label">{group.label}</div>
                <div className="pa-admin-side-tabs">
                  {group.tabs.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`pa-admin-tab${tab === t.id ? " pa-admin-tab-on" : ""}`}
                      onClick={() => choose(t.id)}
                    >
                      <span className="pa-admin-tab-name">{t.label}</span>
                      {/* Spec 0039 — new reports, in red, from every section. */}
                      {t.id === "reports" && (overview?.newReports ?? 0) > 0 ? (
                        <span className="pa-admin-tab-new">{overview!.newReports} new</span>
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
                        <span className="pa-admin-tab-alert" />
                      )}
                      {/* Spec 0268 / 0270 — the card list check failed three days running, or the picture copy stopped on the floor. */}
                      {t.id === "cards" && cardsAlert && (
                        <span className="pa-admin-tab-alert" title={cardsAlert} />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </nav>

          <div className="pa-admin-content">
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
            {tab === "email" && <EmailPanel />}
            {tab === "cards" && (
              <>
                <CardsPanel />
                <PicturesPanel />
              </>
            )}
            {tab === "records" && (
              <BeltRecordsPanel
                accounts={accounts}
                failed={accountsData.failed}
                refresh={refresh}
                onChanged={() => void changed()}
              />
            )}
            {tab === "server" && (
              <div className="pa-admin-server-grid">
                <div className="pa-admin-stack">
                  <ServerPanel
                    server={server}
                    failed={overviewData.failed}
                    keepDays={overview?.keepDays ?? null}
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
