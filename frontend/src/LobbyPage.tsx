// The Lobby — PHASE_07 §7.64, Amendments 9 and 11, over Phase 5 and 6.
//
// Spec 0006 (owner 2026-10-24): players on the left, your room as the
// main area with the other rooms under it, chat on the right; stacked on
// a phone. While you are in a match, Phase 6's match view
// takes the whole window instead (the game screen, PHASE_07 §7.60),
// and the lobby comes back when the game ends.
//
// Two rules from Phase 5 still shape every handler. The page does not
// predict (§5.73): it sends a request and draws the room the server
// sends back. And what it shows about other people is the safe list
// (§5.141): names, seats, readiness — the room list carries no deck at
// all, and your own deck is the only one ever named.
//
// Spec 0016 (owner 2026-10-26): every room is a card anybody can read (seats, who a seat is
// held for, where it stands), and a free seat can be asked for — Ask to
// join — as well as offered. The notices are cards, top right of every
// page (spec 0050, the Shell).

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Ask } from "./Ask";
import { Link, useNavigate } from "react-router";
import { useAuth } from "./AuthContext";
import { gameStarting } from "./early";
import { useLobbyConnection } from "./shell/LobbyConnection";
import { EMPTY_LIBRARY, listDecks, type DeckLibrary } from "./decks";
import { DECKS_KEY, useKept, type KeptData } from "./kept";
import {
  cancelPreparation,
  closeRoom,
  closesIn,
  keepRoomOpen,
  createRoom,
  fetchCurrentMatch,
  fetchCurrentRoom,
  fetchMatchSetupId,
  launchMatch,
  leaveRoom,
  prepareMatch,
  removeMember,
  selectDeck,
  setReady,
  type DirectoryRoom,
  type DirectorySeat,
  type LobbyState,
  type RoomFailure,
  type RoomResult,
  type RoomView,
  updateClosesText,
  updateReason,
} from "./lobby";
import {
  avatarOf,
  closesSoon,
  updateClosesFirst,
  ICON,
  SEAT_AVATAR,
  holdsBelt,
  lastHere,
  presenceOf,
  playerRows,
  rankOf,
  resultWords,
  roomAction,
  roomLine,
  roomStatus,
  sortRooms,
  type PlayerRow,
} from "./lobbyView";
import { Avatar } from "./avatars";
import { DeckIcon, iconOf } from "./deckIcons";
import { ChatPanel } from "./LobbyChat";
import { JoinVoice, LobbyVoice, OwnRoomVoice, useOwnVoice } from "./LobbyVoice";
import { tableVoiceUrl, voiceOn } from "./voice";
import { BeltMark } from "./BeltMark";
import { remindHolder, shortDate } from "./hall";
import { capital, capitalNumber, numberWord, timesWord } from "./words";
import { LoadFailed } from "./LoadState";
import { usePageWindow } from "./pageWindow";
import { useMinute } from "./useMinute";
import { Hourglass } from "./Hourglass";

/** Straight after Invite the pointer is still on the button; Withdraw waits this long. */
const SETTLE_MS = 2200;

/**
 * Spec 0259 item 7: a room name's most letters, the server's
 * `RoomNames.MAX_LENGTH`: 17 W's stay on one line in every Players row at
 * 1920 x 1080 in Chrome, Edge and Firefox (was 40).
 */
const ROOM_NAME_MAX = 17;

/** The deck list as `useKept` reads it. */
type DecksRead = Pick<KeptData<DeckLibrary>, "value" | "failed" | "refresh">;

export default function LobbyPage() {
  const { state: auth } = useAuth();
  const me = auth.status === "authenticated" ? auth.user : null;

  // The live connection is the shell's (§7.62): it outlives this page,
  // so presence and invitations reach a player on any page.
  const { lobby, setLobby, send } = useLobbyConnection();
  // Spec 0013 — a game is its own page: as soon as there is one, go there.
  const navigate = useNavigate();
  const inGame = lobby.match !== null;
  useEffect(() => {
    if (inGame) void navigate("/game");
  }, [inGame, navigate]);
  // P11-E8 — the deck list is kept for the tab (the Deck Depot's library,
  // the same answer), drawn at once and read again on every visit. The room
  // and the match you are in are never kept: they are asked afresh below,
  // and the lobby's rooms come from its connection, kept up to date by it.
  const decks = useKept(me?.userId ?? null, DECKS_KEY, listDecks);
  const library: DeckLibrary = decks.value ?? EMPTY_LIBRARY;
  const decksAgain = useRef(decks.refresh);
  decksAgain.current = decks.refresh;
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState(false);
  const [needRoomFor, setNeedRoomFor] = useState<PlayerRow | null>(null);
  // Owner 2026-10-22: removing a player asks first -- a misclick otherwise
  // throws a friend out of the room.
  const [removing, setRemoving] = useState<string | null>(null);
  const [roomName, setRoomName] = useState("");
  const nameId = useId();

  // §5.119 — a refresh lands you back in the room, and §6.114 back in
  // the match. Asked over HTTP as well as awaited on the socket,
  // because the socket only tells you once.
  useEffect(() => {
    let cancelled = false;
    void fetchCurrentRoom().then((room) => {
      if (cancelled || !room) return;
      setLobby((previous) =>
        previous.room && previous.room.revision >= room.revision ? previous : { ...previous, room },
      );
    });
    void fetchCurrentMatch().then((match) => {
      if (cancelled || !match) return;
      setLobby((previous) => (previous.match ? previous : { ...previous, match }));
    });
    return () => {
      cancelled = true;
    };
  }, [setLobby]);

  // A deck chosen in this room was renamed (P7-AA): the room already says
  // the new name; the deck list catches up, once per new name.
  const chosen = lobby.room?.members.find((m) => m.userId === me?.userId);
  const chosenName = chosen?.selectedDeckName ?? null;
  const listed = [...library.mine, ...library.sharedWithMe].find(
    (d) => d.deckId === chosen?.selectedDeckId,
  );
  const listStale = !!listed && !!chosenName && listed.displayName !== chosenName;
  useEffect(() => {
    if (!listStale) return;
    void decksAgain.current();
  }, [listStale, chosenName]);

  /**
   * A refusal is said as a notice card, top right (spec 0016, 9; spec
   * 0050 made the top bar's notices cards). A new request
   * clears the last refusal, never news about a match.
   */
  const refused = useCallback(
    (failure: RoomFailure | null) =>
      setLobby((previous) => ({
        ...previous,
        notice: failure
          ? { kind: "error", errorCode: failure.errorCode, detail: failure.detail }
          : previous.notice?.kind === "error" && !previous.notice.aboutMatch
            ? null
            : previous.notice,
      })),
    [setLobby],
  );

  /** One place where every room call reports its refusal (§5.73: adopt, never predict). */
  const run = useCallback(
    async (call: () => Promise<RoomResult>) => {
      setBusy(true);
      refused(null);
      const result = await call();
      setBusy(false);
      if (result.ok) {
        setLobby((previous) => ({
          ...previous,
          room: result.room,
          setupProblem: null,
          notice: null,
        }));
      } else {
        refused(result.failure);
      }
      return result;
    },
    [setLobby, refused],
  );

  /**
   * Leaving and closing: the room is no longer YOURS, whatever the
   * server's answer says about it (it describes the room as the others
   * now see it). Reported by the owner, who had to refresh to get out.
   */
  const runLeaving = useCallback(
    async (call: () => Promise<RoomResult>) => {
      setBusy(true);
      refused(null);
      const result = await call();
      setBusy(false);
      // NOT_FOUND is out too: the server no longer has you in that
      // room (it closed, or you were removed while this page was not
      // told). It used to show "No such endpoint." and keep the room
      // on screen, with no way out but a reload (owner, 2026-10-21).
      if (result.ok || result.failure.errorCode === "NOT_FOUND") {
        setLobby((previous) => ({
          ...previous,
          room: null,
          left: previous.room
            ? {
                roomId: previous.room.roomId,
                revision: Math.max(previous.room.revision, result.ok ? result.room.revision : 0),
              }
            : previous.left,
          setupProblem: null,
          notice: null,
          match: null,
        }));
      } else {
        refused(result.failure);
      }
    },
    [setLobby, refused],
  );

  const room = lobby.room;

  /**
   * §7.64 — Start match is ONE button. The server still freezes and
   * validates (prepare) and then claims (launch), as Phases 5 and 6
   * require; the player sees one step and is told what the wait is
   * for. If the launch is refused, the preparation is undone so the
   * room is editable again rather than stuck locked.
   */
  const startMatch = useCallback(async () => {
    if (!room) return;
    // P11-E6: nothing more fetched ahead while the server starts the game
    // (it would share a slow link with the start's own requests).
    gameStarting();
    setStarting(true);
    refused(null);
    if (room.status !== "READY_FOR_MATCH") {
      const prepared = await prepareMatch(room.roomId, room.revision);
      if (!prepared.ok) {
        setStarting(false);
        refused(prepared.failure);
        return;
      }
      setLobby((previous) => ({ ...previous, room: prepared.room }));
    }
    const setupId = await fetchMatchSetupId(room.roomId);
    const launched = setupId ? await launchMatch(setupId) : null;
    setStarting(false);
    if (launched?.ok) {
      setLobby((previous) => ({ ...previous, match: launched.match, notice: null }));
      return;
    }
    refused(
      launched
        ? launched.failure
        : { errorCode: "NOT_STARTED", detail: "The game could not be started. Try again." },
    );
    const reopened = await cancelPreparation(room.roomId);
    if (reopened.ok) setLobby((previous) => ({ ...previous, room: reopened.room }));
  }, [room, setLobby, refused]);

  const invite = useCallback(
    (row: PlayerRow) => {
      if (row.control.kind !== "invite") return;
      if (row.control.needsRoom) {
        setNeedRoomFor(row);
        return;
      }
      send({ type: "INVITE", userId: row.user.userId });
    },
    [send],
  );

  /** "Open a room" from the need-a-room box: open one, then send the invitation it was for. */
  const openRoomAndInvite = useCallback(async () => {
    const row = needRoomFor;
    setNeedRoomFor(null);
    const result = await run(() => createRoom());
    if (result.ok && row) send({ type: "INVITE", userId: row.user.userId });
  }, [needRoomFor, run, send]);

  if (!me) return null;

  const openRoom = (event: FormEvent) => {
    event.preventDefault();
    const name = roomName;
    setRoomName("");
    void run(() => createRoom(fetch, name));
  };

  // Amendment 9 -- rooms are opened on demand, and may be named. Spec 0159:
  // the form sits in the Open Rooms title row (it was beside "Lobby"),
  // hidden while you are in a room, as before.
  const openRoomForm = room ? null : (
    <form className="pa-panel-actions pa-open-room" onSubmit={openRoom}>
      <label className="pa-visually-hidden" htmlFor={nameId}>
        Room name (optional)
      </label>
      <input
        id={nameId}
        className="pa-input"
        value={roomName}
        // Spec 0259 item 7: what fits one line in the Players box (RoomNames.MAX_LENGTH).
        maxLength={ROOM_NAME_MAX}
        placeholder="Room name (optional)"
        autoComplete="off"
        onChange={(event) => setRoomName(event.target.value)}
      />
      <button
        type="submit"
        className="pa-btn pa-btn-main pa-btn-sm"
        // Spec 0146 — no room opens while an update is coming (the server
        // refuses too). Spec 0153 — the reason is the page's Update notice,
        // top right, not a line here.
        disabled={busy || lobby.updateWaiting}
      >
        Open a room
      </button>
    </form>
  );

  return (
    <main className="pa-main pa-frame pa-lobby">
      {/* Behind a game the lobby is out of reach -- of the mouse already, and
          now of the keyboard and screen readers too (2026-10-24 review). The
          game has its own chat. */}
      <div className="pa-lobby-page" hidden={!!lobby.match}>
        {/* Spec 0133 (1) -- one title row. Spec 0140 (1): the title
            stands alone -- no count line under it. Spec 0159: Open a room
            moved into the Open Rooms title row, so "Lobby" is alone. */}
        <header className="pa-page-head pa-lobby-head">
          <div>
            <h1 className="pa-page-title">Lobby</h1>
          </div>
        </header>
        <div className="pa-lobby-layout">
          <PlayersPanel
            lobby={lobby}
            me={me.userId}
            onInvite={invite}
            onWithdraw={() => send({ type: "INVITE_WITHDRAW" })}
          />
          <RoomsColumn
            lobby={lobby}
            me={me.userId}
            library={library}
            decksRead={decks}
            busy={busy}
            starting={starting}
            openRoomForm={openRoomForm}
            onAccept={(roomId) => send({ type: "INVITE_ACCEPT", roomId })}
            onDecline={() => send({ type: "INVITE_DECLINE" })}
            onAsk={(roomId) => send({ type: "JOIN_ASK", roomId })}
            onCancelAsk={() => send({ type: "JOIN_CANCEL" })}
            onAnswerAsk={(yes) => send({ type: yes ? "JOIN_ACCEPT" : "JOIN_DECLINE" })}
            onSelectDeck={(deckId) => {
              if (room) void run(() => selectDeck(room.roomId, deckId, room.revision));
            }}
            onReady={(ready) => {
              if (room) void run(() => setReady(room.roomId, ready, room.revision));
            }}
            onStart={() => void startMatch()}
            onCancelStart={() => {
              if (room) void run(() => cancelPreparation(room.roomId));
            }}
            onRemove={(userId) => setRemoving(userId)}
            onClose={() => {
              if (room) void runLeaving(() => closeRoom(room.roomId));
            }}
            onLeave={() => {
              if (room) void runLeaving(() => leaveRoom(room.roomId));
            }}
            onKeepOpen={() => {
              if (room) void run(() => keepRoomOpen(room.roomId));
            }}
          />
          {/* Spec 0155 -- the Voice Chat box above Chat, when Discord is set up. */}
          <div className={`pa-lobby-side${voiceOn(lobby.voice) ? " pa-lobby-side-voice" : ""}`}>
            <LobbyVoice voice={lobby.voice} />
            <ChatPanel
              lobby={lobby}
              me={me?.userId ?? null}
              onSay={(text) => send({ type: "CHAT", text })}
              onReact={(lineId, emoji, on) => send({ type: "REACT", lineId, emoji, on })}
              onEdit={(lineId, text) => send({ type: "CHAT_EDIT", lineId, text })}
              onDelete={(lineId) => send({ type: "CHAT_DELETE", lineId })}
            />
          </div>
        </div>
      </div>

      {removing && room && (
        <Dialog
          label="Remove a player"
          title={`Remove ${room.members.find((m) => m.userId === removing)?.displayName ?? "this player"} from the room?`}
          sub="They go back to the lobby and their seat opens. You can invite them again."
          primary="Remove"
          onPrimary={() => {
            const userId = removing;
            setRemoving(null);
            void run(() => removeMember(room.roomId, userId, room.revision));
          }}
          risky
          secondary="Keep them"
          onSecondary={() => setRemoving(null)}
          onDismiss={() => setRemoving(null)}
        />
      )}

      {needRoomFor && (
        <Dialog
          label="No room yet"
          title="You need a room before you can invite anyone"
          sub={`Open a room and the invitation to ${needRoomFor.user.displayName} will be for that one.`}
          primary="Open a room"
          onPrimary={() => void openRoomAndInvite()}
          secondary="Cancel"
          onSecondary={() => setNeedRoomFor(null)}
        />
      )}
    </main>
  );
}

// --- players ------------------------------------------------------------------

function PlayersPanel({
  lobby,
  me,
  onInvite,
  onWithdraw,
}: {
  lobby: LobbyState;
  me: string;
  onInvite: (row: PlayerRow) => void;
  onWithdraw: () => void;
}) {
  // Spec 0009: "Away 7 min" counts on by itself.
  const now = useMinute();
  const rows = useMemo(() => playerRows(lobby, me, now), [lobby, me, now]);
  // Spec 0133 (2) -- you, marked "(you)", in your place among the others online.
  const you = useMemo<PlayerRow | null>(() => {
    const user =
      lobby.players.find((p) => p.userId === me) ?? lobby.presence.find((p) => p.userId === me);
    if (!user) return null;
    const room = lobby.room;
    return {
      user,
      online: true,
      where: room ? `In ${room.name}` : "In the lobby",
      tone: "plain",
      control: { kind: "none" },
    };
  }, [lobby.players, lobby.presence, lobby.room, me]);
  const online = [...rows.filter((row) => row.online), ...(you ? [you] : [])].sort((a, b) =>
    a.user.displayName.localeCompare(b.user.displayName),
  );
  const offline = rows.filter((row) => !row.online);
  // The account list always holds you, so an empty one has not come yet.
  const loaded = lobby.players.length > 0;
  const outgoingTo = lobby.outgoing?.to.userId ?? null;

  // Straight after Invite the pointer is still on the button, so
  // offering to undo it at once reads as a mistake: it settles first.
  const [settled, setSettled] = useState<string | null>(null);
  useEffect(() => {
    if (!outgoingTo) return undefined;
    const timer = window.setTimeout(() => setSettled(outgoingTo), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [outgoingTo]);

  const line = (row: PlayerRow) => {
    const isYou = row.user.userId === me;
    return (
      <li
        key={row.user.userId}
        className={`pa-player-row${row.online ? "" : " pa-player-row-off"}${isYou ? " pa-player-row-you" : ""}`}
        title={row.control.kind === "blocked" && !row.control.word ? row.control.why : undefined}
      >
        <span className={row.online ? "pa-player-face" : "pa-player-face pa-player-face-off"}>
          <Avatar
            avatar={row.user.avatar}
            size={ICON}
            rank={rankOf(lobby, row.user.userId)}
            {...presenceOf(lobby, row.user.userId, row.user.displayName, now)}
          />
        </span>
        <span className="pa-player-text">
          <span className={`pa-player-name${row.online ? "" : " pa-player-offline"}`}>
            {row.user.displayName}
            {holdsBelt(lobby, row.user.userId) && <BeltMark />}
            {isYou && <span className="pa-player-you"> (you)</span>}
          </span>
          <span className="pa-player-where">
            <span className={`pa-where-${row.tone}`}>
              {row.online ? row.where : lastHere(lobby, row.user.userId, now)}
            </span>
          </span>
        </span>
        <InviteButton
          row={row}
          settled={settled === row.user.userId}
          onInvite={() => onInvite(row)}
          onWithdraw={onWithdraw}
        />
      </li>
    );
  };

  return (
    <section className="pa-panel pa-lobby-players" aria-labelledby="players-heading">
      <div className="pa-panel-head">
        <h2 id="players-heading" className="pa-panel-title">
          Players
        </h2>
      </div>
      {/* Spec 0133 (2) -- two titled groups, always open: nothing to fold. */}
      <div className="pa-player-groups">
        <h3 className="pa-group" id="players-online">
          Online <span className="pa-group-n">{online.length}</span>
        </h3>
        <ul className="pa-player-list" aria-labelledby="players-online">
          {/* Not before the first list has come: "nobody" was a lie for the
              moment a refresh takes (owner 2026-10-24). */}
          {loaded && rows.length === 0 && (
            <li className="pa-group-empty">Nobody else has an account yet.</li>
          )}
          {loaded && rows.length > 0 && rows.every((row) => !row.online) && (
            <li className="pa-group-empty">Nobody else is online right now.</li>
          )}
          {online.map(line)}
        </ul>
        {offline.length > 0 && (
          <>
            <h3 className="pa-group pa-group-later" id="players-offline">
              Offline <span className="pa-group-n">{offline.length}</span>
            </h3>
            <ul className="pa-player-list pa-player-list-offline" aria-labelledby="players-offline">
              {offline.map(line)}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

function InviteButton({
  row,
  settled,
  onInvite,
  onWithdraw,
}: {
  row: PlayerRow;
  settled: boolean;
  onInvite: () => void;
  onWithdraw: () => void;
}) {
  const name = row.user.displayName;
  switch (row.control.kind) {
    case "none":
      return null;
    case "invite":
      return (
        <button
          type="button"
          className="pa-btn pa-btn-sm pa-btn-second pa-invite"
          aria-label={`Invite ${name}`}
          onClick={onInvite}
        >
          Invite
        </button>
      );
    case "invited":
      // Says what it is at rest and, once settled, what pressing it
      // does under the pointer: Withdraw.
      return (
        <button
          type="button"
          className={`pa-btn pa-btn-sm pa-btn-second pa-invite pa-invite-out${settled ? " pa-invite-withdraw" : ""}`}
          aria-label={settled ? `Withdraw the invitation to ${name}` : `${name} has been invited`}
          onClick={() => {
            if (settled) onWithdraw();
          }}
        >
          <span className="pa-at-rest">Invited</span>
          <span className="pa-on-hover">Withdraw</span>
        </button>
      );
    case "blocked":
      // Spec 0133 (review #3) -- a word, not a faded button: "In a room",
      // "In a game". A reason of your own (no free seat) shows nothing here;
      // the row's tooltip says it.
      return row.control.word ? (
        <span className="pa-player-word" title={row.control.why}>
          {row.control.word}
        </span>
      ) : null;
  }
}

// --- rooms ------------------------------------------------------------------------

function RoomsColumn({
  lobby,
  me,
  library,
  decksRead,
  busy,
  starting,
  openRoomForm,
  onAccept,
  onDecline,
  onAsk,
  onCancelAsk,
  onAnswerAsk,
  onSelectDeck,
  onReady,
  onStart,
  onCancelStart,
  onRemove,
  onClose,
  onLeave,
  onKeepOpen,
}: {
  lobby: LobbyState;
  me: string;
  library: DeckLibrary;
  /** Spec 0240 — how the deck list's own read went: none is said only of a list that came. */
  decksRead: DecksRead;
  busy: boolean;
  starting: boolean;
  /** Spec 0159 -- the room-name box and OPEN A ROOM, for the Open Rooms title row; null in a room. */
  openRoomForm: ReactNode;
  onAccept: (roomId: string) => void;
  onDecline: () => void;
  onAsk: (roomId: string) => void;
  onCancelAsk: () => void;
  onAnswerAsk: (yes: boolean) => void;
  onSelectDeck: (deckId: string | null) => void;
  onReady: (ready: boolean) => void;
  onStart: () => void;
  onCancelStart: () => void;
  onRemove: (userId: string) => void;
  onClose: () => void;
  onLeave: () => void;
  /** Spec 0054 — Keep it open, from the warning. */
  onKeepOpen: () => void;
}) {
  // Re-read the clock each minute so "Closes in" stays honest.
  const now = useMinute();

  const mine = lobby.room;
  const others = sortRooms(
    lobby.rooms.filter((room) => room.roomId !== mine?.roomId),
    lobby,
  );
  // Spec 0133 (4) -- games being played have their own panel.
  const open = others.filter((room) => room.status !== "IN_MATCH");
  const games = others.filter((room) => room.status === "IN_MATCH");
  // UI-004 -- the invitation is always answerable on the Lobby, where the
  // pop-up no longer shows: if its room is not on the list yet, its card is
  // drawn from the invitation itself.
  const invitation = lobby.invitation;
  const unlisted = invitation && !open.some((room) => room.roomId === invitation.roomId);
  // Your own room is drawn from the room the server sent YOU, which is
  // always at least as fresh as the list; the list only adds when it closes.
  const listedMine = mine
    ? (lobby.rooms.find((r) => r.roomId === mine.roomId) ?? asListed(mine))
    : null;

  // Spec 0048 — the holder, one day or less before the Belt is due (spec 0142; it was two).
  const defendBy = lobby.standings?.beltDefendBy ?? null;
  const remind = holdsBelt(lobby, me) && remindHolder(defendBy, now);

  return (
    <div className="pa-lobby-main">
      {remind && defendBy && (
        <p className="pa-belt-remind" role="status" data-testid="belt-remind">
          <BeltMark />
          Defend your belt by {shortDate(defendBy)}: finish a game, or it passes on.
        </p>
      )}
      {mine && listedMine && (
        <YourRoom
          room={mine}
          listed={listedMine}
          lobby={lobby}
          me={me}
          now={now}
          library={library}
          decksRead={decksRead}
          busy={busy}
          starting={starting}
          onSelectDeck={onSelectDeck}
          onReady={onReady}
          onStart={onStart}
          onCancelStart={onCancelStart}
          onAnswerAsk={onAnswerAsk}
          onRemove={onRemove}
          onClose={onClose}
          onLeave={onLeave}
          onKeepOpen={onKeepOpen}
        />
      )}

      <section className="pa-panel pa-other-rooms" aria-labelledby="rooms-heading">
        <div className="pa-panel-head">
          <h2 id="rooms-heading" className="pa-panel-title">
            Open Rooms
          </h2>
          {openRoomForm}
        </div>
        {open.length === 0 && !unlisted ? (
          // Not before the lists have come (the account list always holds
          // you): "no rooms" was a lie for the moment a refresh takes.
          lobby.players.length > 0 && (
            <p className="pa-group-empty">
              {mine ? "No other rooms are open." : "No rooms are open yet."}
            </p>
          )
        ) : (
          <div className="pa-room-list">
            {unlisted && invitation && (
              <InvitationCard
                roomId={invitation.roomId}
                roomName={invitation.roomName}
                from={invitation.from.displayName}
                onAccept={onAccept}
                onDecline={onDecline}
              />
            )}
            {open.map((room) => (
              <RoomCard
                key={room.roomId}
                room={room}
                lobby={lobby}
                me={me}
                now={now}
                onAccept={onAccept}
                onDecline={onDecline}
                onAsk={onAsk}
                onCancelAsk={onCancelAsk}
              />
            ))}
          </div>
        )}
      </section>

      <section className="pa-panel pa-games" aria-labelledby="games-heading">
        <div className="pa-panel-head">
          <h2 id="games-heading" className="pa-panel-title">
            Games Being Played
          </h2>
        </div>
        {games.length === 0 ? (
          lobby.players.length > 0 && <p className="pa-group-empty">Nobody is playing right now.</p>
        ) : (
          <div className="pa-game-list">
            {games.map((room) => (
              <GameRow key={room.roomId} room={room} lobby={lobby} me={me} />
            ))}
          </div>
        )}
      </section>

      <AroundTheArena lobby={lobby} />
    </div>
  );
}

/** Your own room in the list's shape, for the moment before the list catches up. */
function asListed(room: RoomView): DirectoryRoom {
  return {
    roomId: room.roomId,
    name: room.name,
    hostUserId: room.hostUserId,
    status: room.status,
    desiredPlayerCount: room.desiredPlayerCount,
    seats: room.members.map((m) => ({
      seatNumber: m.seatNumber,
      userId: m.userId,
      displayName: m.displayName,
      ready: m.ready,
      isHost: m.isHost,
    })),
    clearsAt: null,
    held: null,
  };
}

/** The gold top of an invitation's card, and its Accept and Decline (spec 0133, 3). */
function InvitationTop({
  headingId,
  roomId,
  roomName,
  line,
  onAccept,
  onDecline,
}: {
  headingId: string;
  roomId: string;
  roomName: string;
  line: string;
  onAccept: (roomId: string) => void;
  onDecline: () => void;
}) {
  return (
    <>
      <div className="pa-room-head">
        <span className="pa-tag pa-tag-gold pa-room-invite-tag">Invitation for you</span>
        <h3 id={headingId} className="pa-name pa-name-lg pa-room-name">
          {roomName}
        </h3>
        <span className="pa-room-sub pa-room-invite-line">{line}</span>
      </div>
      <span className="pa-room-action">
        <button type="button" className="pa-btn" onClick={onDecline}>
          Decline
        </button>
        <button type="button" className="pa-btn pa-btn-main" onClick={() => onAccept(roomId)}>
          Accept
        </button>
      </span>
    </>
  );
}

/** UI-004 -- an invitation whose room the list does not have yet: still answerable. */
function InvitationCard({
  roomId,
  roomName,
  from,
  onAccept,
  onDecline,
}: {
  roomId: string;
  roomName: string;
  from: string;
  onAccept: (roomId: string) => void;
  onDecline: () => void;
}) {
  const headingId = useId();
  return (
    <article className="pa-room pa-room-card pa-room-invited" aria-labelledby={headingId}>
      <InvitationTop
        headingId={headingId}
        roomId={roomId}
        roomName={roomName}
        line={`${from} invited you · your seat is held for you`}
        onAccept={onAccept}
        onDecline={onDecline}
      />
    </article>
  );
}

/** What a seat on somebody's room card is doing: "Host · choosing a deck". */
function seatLine(seat: DirectorySeat): string {
  const doing = seat.ready ? "deck chosen" : "choosing a deck";
  return seat.isHost ? `Host · ${doing}` : capital(doing);
}

/**
 * Somebody else's room — spec 0016 R1-R3: its seats as anybody may see
 * them, where it stands, and what you can do about it. Spec 0133 (3): a
 * card with its name in the card-title face; the invitation for you on top,
 * in gold, with Accept and Decline.
 */
export function RoomCard({
  room,
  lobby,
  me,
  now,
  onAccept,
  onDecline,
  onAsk,
  onCancelAsk,
}: {
  room: DirectoryRoom;
  lobby: LobbyState;
  me: string;
  now: number;
  onAccept: (roomId: string) => void;
  onDecline: () => void;
  onAsk: (roomId: string) => void;
  onCancelAsk: () => void;
}) {
  const headingId = useId();
  // Spec 0240: the update's closing time when it comes first, and none while the game starts.
  const closes =
    room.status === "READY_FOR_MATCH"
      ? null
      : closesSoon(updateClosesFirst(room) ? room.updateClosesAt : room.clearsAt, now);
  const line = roomLine(room);
  const action = roomAction(room, lobby, me);
  const host = room.seats.find((seat) => seat.isHost)?.displayName ?? "The host";
  const open = Array.from({ length: Math.max(0, room.desiredPlayerCount - room.seats.length) });

  return (
    <article
      className={`pa-room pa-room-card${action.kind === "invited" ? " pa-room-invited" : ""}`}
      aria-labelledby={headingId}
    >
      {action.kind === "invited" ? (
        <InvitationTop
          headingId={headingId}
          roomId={room.roomId}
          roomName={room.name}
          line={`${host} invited you · your seat is held for you${closes ? ` · ${closes.charAt(0).toLowerCase()}${closes.slice(1)}` : ""}`}
          onAccept={onAccept}
          onDecline={onDecline}
        />
      ) : (
        <>
          <div className="pa-room-head">
            <h3 id={headingId} className="pa-name pa-name-lg pa-room-name">
              {room.name}
            </h3>
            <span className="pa-room-sub">
              <span className={`pa-room-line pa-room-line-${line.tone}`}>
                <span aria-hidden="true" className="pa-room-line-dot" />
                {line.text}
              </span>
              {closes && <span className="pa-room-closes">{closes}</span>}
            </span>
          </div>
          <span className="pa-room-action">
            {/* Spec 0155 -- the table's own Discord voice channel. */}
            <JoinVoice
              url={tableVoiceUrl(lobby, room.roomId)}
              label={`Join Room Voice Chat for ${room.name}`}
            />
            {action.kind === "asked" && (
              <>
                <span className="pa-room-note">Asked to join</span>
                <button type="button" className="pa-btn" onClick={onCancelAsk}>
                  Cancel
                </button>
              </>
            )}
            {action.kind === "ask" && (
              <button
                type="button"
                className="pa-btn pa-btn-second"
                onClick={() => onAsk(room.roomId)}
              >
                Ask to join
              </button>
            )}
          </span>
        </>
      )}
      <div className="pa-room-seats">
        {room.seats.map((seat) => (
          <span key={seat.userId} className="pa-room-seat">
            <Avatar
              avatar={avatarOf(lobby, seat.userId)}
              size={ICON}
              rank={rankOf(lobby, seat.userId)}
            />
            <span className="pa-room-seat-name">
              <span className="pa-name-line">
                {seat.displayName}
                {holdsBelt(lobby, seat.userId) && <BeltMark />}
                {seat.ready && <span className="pa-room-seat-ready"> ✓</span>}
              </span>
              <small>{seatLine(seat)}</small>
            </span>
          </span>
        ))}
        {open.map((_, index) =>
          index === 0 && room.held ? (
            <span key="held" className="pa-room-seat pa-room-seat-held">
              <Avatar avatar={avatarOf(lobby, room.held.userId)} size={ICON} />
              <span className="pa-room-seat-name">
                {room.held.displayName}
                <small>
                  {room.held.asked
                    ? "Asked to join"
                    : room.held.userId === me
                      ? "Held for you"
                      : `Held for ${room.held.displayName}`}
                </small>
              </span>
            </span>
          ) : (
            <span key={`open-${index}`} className="pa-room-seat pa-room-seat-open">
              <span aria-hidden="true" className="pa-room-seat-empty">
                +
              </span>
              <span className="pa-room-seat-name">Open seat</span>
            </span>
          ),
        )}
      </div>
    </article>
  );
}

/**
 * Spec 0133 (4) -- a game being played, in its own panel: the room's name,
 * who is playing, Live and Spectate (spec 0047; spec 0067: a greyed
 * "Starting…" while they load and choose their hands, so the row does not shift).
 */
export function GameRow({
  room,
  lobby,
  me,
}: {
  room: DirectoryRoom;
  lobby: LobbyState;
  me: string;
}) {
  const headingId = useId();
  const players = room.seats.map((seat) => seat.displayName);
  const mine = room.seats.some((seat) => seat.userId === me);
  return (
    <article className="pa-game-row" aria-labelledby={headingId}>
      <span className="pa-game-faces">
        {room.seats.map((seat) => (
          <Avatar
            key={seat.userId}
            avatar={avatarOf(lobby, seat.userId)}
            size={ICON}
            rank={rankOf(lobby, seat.userId)}
          />
        ))}
      </span>
      <span className="pa-game-text">
        <h3 id={headingId} className="pa-name pa-game-name">
          {room.name}
        </h3>
        <span className="pa-game-who">
          {players.map((name, index) => (
            <span key={`${name}-${index}`}>
              {index > 0 && <span className="pa-game-vs"> vs </span>}
              {name}
              {holdsBelt(lobby, room.seats[index]?.userId) && <BeltMark />}
            </span>
          ))}
        </span>
      </span>
      {/* Spec 0155 -- the table's own Discord voice channel. */}
      <JoinVoice
        url={tableVoiceUrl(lobby, room.roomId)}
        className="pa-game-voice"
        label={`Join Room Voice Chat for ${room.name}`}
      />
      {!mine &&
        (room.spectatable ? (
          <>
            <span className="pa-live">
              <i aria-hidden="true" />
              Live
            </span>
            <Link
              className="pa-btn pa-btn-sm pa-room-watch"
              to={`/watch/${room.roomId}`}
              aria-label={`Spectate ${room.name}, live`}
            >
              Spectate
            </Link>
          </>
        ) : (
          <button
            type="button"
            className="pa-btn pa-btn-sm pa-room-watch pa-room-starting"
            disabled
          >
            Starting…
          </button>
        ))}
    </article>
  );
}

/**
 * Spec 0133 (5) -- "Around the Arena": the Belt holder, their defences and
 * defend-by date, and the last three finished games, all from STANDINGS
 * (no read of its own, P11-E10), with faces only of players already on the
 * page (P11-E2). A quiet way to the Hall.
 */
function AroundTheArena({ lobby }: { lobby: LobbyState }) {
  const standings = lobby.standings;
  const holder = standings?.belt ?? null;
  const nameOf = (userId: string) =>
    lobby.players.find((p) => p.userId === userId)?.displayName ??
    lobby.presence.find((p) => p.userId === userId)?.displayName ??
    null;
  const holderName = holder ? nameOf(holder) : null;
  const defences = standings?.beltDefences ?? 0;
  const defendBy = standings?.beltDefendBy ?? null;
  const results = standings?.results ?? [];
  return (
    <section className="pa-panel pa-around" aria-labelledby="around-heading">
      <div className="pa-panel-head">
        <h2 id="around-heading" className="pa-panel-title">
          Around the Arena
        </h2>
        {/* Spec 0140 (3) -- a link styled as a second button, no arrow;
            spec 0157 -- named as the top menu names the Hall, on one line. */}
        <span className="pa-panel-actions">
          <Link className="pa-btn pa-btn-sm pa-btn-second pa-btn-hall" to="/hall">
            Open Hall of Champions
          </Link>
        </span>
      </div>
      <div className="pa-around-body">
        <div className="pa-around-belt">
          {holder && holderName ? (
            <>
              <Avatar
                avatar={avatarOf(lobby, holder)}
                size={SEAT_AVATAR}
                rank={rankOf(lobby, holder)}
              />
              <div>
                <div className="pa-around-label">Belt holder</div>
                <div className="pa-name pa-name-lg pa-around-holder">
                  {holderName}
                  <BeltMark />
                </div>
                <div className="pa-around-sub">
                  {defences === 0 ? "Not defended yet" : `Defended ${timesWord(defences)}`}
                  {defendBy ? ` · defend by ${shortDate(defendBy)}` : ""}
                </div>
              </div>
            </>
          ) : (
            <div>
              <div className="pa-around-label">Belt holder</div>
              <div className="pa-around-sub">Nobody holds the Belt yet.</div>
            </div>
          )}
        </div>
        <div className="pa-around-latest">
          <div className="pa-around-label">Latest games</div>
          {results.length === 0 ? (
            <div className="pa-around-sub">No games have finished yet.</div>
          ) : (
            <ul className="pa-around-results">
              {results.map((result, index) => {
                const words = resultWords(result, nameOf);
                return (
                  <li
                    key={`${result.winner}-${result.loser}-${index}`}
                    className="pa-around-result"
                  >
                    <span
                      className={`pa-around-mark${result.draw ? " pa-around-mark-draw" : ""}`}
                      aria-hidden="true"
                    >
                      {result.draw ? "D" : "W"}
                    </span>
                    <span>
                      <b>{words.first}</b> {words.rest}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

/** The room you are in: who is seated, the three steps, and what your role may do. */
function YourRoom({
  room,
  listed,
  lobby,
  me,
  now,
  library,
  decksRead,
  busy,
  starting,
  onSelectDeck,
  onReady,
  onStart,
  onCancelStart,
  onAnswerAsk,
  onRemove,
  onClose,
  onLeave,
  onKeepOpen,
}: {
  room: RoomView;
  listed: DirectoryRoom;
  lobby: LobbyState;
  me: string;
  now: number;
  library: DeckLibrary;
  /** Spec 0240 — how the deck list's own read went: none is said only of a list that came. */
  decksRead: DecksRead;
  busy: boolean;
  starting: boolean;
  onSelectDeck: (deckId: string | null) => void;
  onReady: (ready: boolean) => void;
  onStart: () => void;
  onCancelStart: () => void;
  onAnswerAsk: (yes: boolean) => void;
  onRemove: (userId: string) => void;
  onClose: () => void;
  onLeave: () => void;
  /** Spec 0054 — Keep it open, from the warning. */
  onKeepOpen: () => void;
}) {
  const headingId = useId();
  const deckId = useId();
  // Spec 0244: Close room asks about the guest who would be sent away; the
  // guest leaving puts the question away.
  const [closing, setClosing] = useState<string | null>(null);
  const closeButton = useRef<HTMLButtonElement | null>(null);
  // Spec 0156 -- your own table's voice: the bot moves you in after your click, when it can.
  const voice = useOwnVoice(lobby, room.roomId, room.name);
  const myMember = room.members.find((m) => m.userId === me) ?? null;
  const iHost = room.hostUserId === me;
  const preparing = room.status === "READY_FOR_MATCH";
  const playing = room.status === "IN_MATCH";
  const guest = room.members.find((m) => !m.isHost) ?? null;
  const other = room.members.find((m) => m.userId !== me) ?? null;
  // A room left prepared but not started (a tab that died between the
  // two steps) starts from here too: Start match then only launches.
  // Spec 0056 — and not while an update waits: the room says why.
  const updating = updateReason(lobby, room);
  const canStart = iHost && room.everyoneReady && !busy && !starting && !updating;
  const decks = [
    ...library.mine.map((deck) => ({ deck, shared: false })),
    ...library.sharedWithMe.map((deck) => ({ deck, shared: true })),
  ];
  const chosen = decks.find(({ deck }) => deck.deckId === myMember?.selectedDeckId)?.deck ?? null;
  const invited = lobby.outgoing?.roomId === room.roomId ? lobby.outgoing.to : null;
  const askedBy = iHost && lobby.askedBy?.roomId === room.roomId ? lobby.askedBy.from : null;
  // Spec 0054 — minutes left once the warning time has come; null before.
  const warning =
    !playing && listed.warnsAt && listed.clearsAt && now >= Date.parse(listed.warnsAt)
      ? closesIn(listed.clearsAt, now)
      : null;
  const full = room.members.length >= room.desiredPlayerCount;
  const deckDone = !!myMember?.selectedDeckId;
  const readyDone = !!myMember?.ready;
  // The room's status from the room the server sent YOU (always the
  // freshest), in the list's shape.
  const status = roomStatus({ ...asListed(room), clearsAt: listed.clearsAt });

  // Spec 0016 (4) — the Start button says what it is waiting for.
  // What you can do yourself comes first.
  const waitingFor = updating
    ? "Waiting for the update"
    : !full
      ? "Waiting for a second player"
      : !readyDone
        ? "Waiting for you to be ready"
        : other && !other.ready
          ? `Waiting for ${other.displayName} to be ready`
          : "Waiting for the host";
  // Spec 0019 — the other player sees the check too, from the moment Start is pressed.
  const checking = preparing || starting || lobby.checking === room.roomId;
  // Spec 0240 — one closing time, the first to come: the update's, said with its
  // reason, or the room's own. None while the game is starting.
  const updateFirst = !!updating && updateClosesFirst(listed);
  const updateCloses =
    updateFirst && !checking ? updateClosesText(listed.updateClosesAt, now) : null;
  const closes = updateFirst || checking ? null : closesSoon(listed.clearsAt, now);

  return (
    <article className="pa-panel pa-room pa-room-mine" aria-labelledby={headingId}>
      {/* Spec 0133 (6) -- the gold hero panel at the top of the middle column;
          how it works is unchanged. */}
      <div className="pa-panel-head pa-room-top">
        <span className="pa-tag pa-tag-gold pa-room-yours">Your room</span>
        <h2 id={headingId} className="pa-panel-title pa-room-title">
          {room.name}
        </h2>
        <span
          className={`pa-status-word ${playing || checking ? "pa-status-word-warn" : "pa-status-word-ok"}`}
        >
          {status}
        </span>
        {closes && <span className="pa-room-closes">{closes}</span>}
        {/* Spec 0155 -- your table's own Discord voice channel; spec 0156 -- moved in on the click. */}
        <OwnRoomVoice
          voice={voice}
          className="pa-room-voice"
          label={`${voice.inVoice ? "In voice" : "Join Room Voice Chat"} for ${room.name}`}
        />
        {/* The seat count, for screen readers and the tests: the seats say it to the eye. */}
        <span
          className="pa-room-taken pa-visually-hidden"
          data-taken={`${room.members.length}/${room.desiredPlayerCount}`}
        >
          {capitalNumber(room.members.length)} of {numberWord(room.desiredPlayerCount)} seats taken
        </span>
      </div>
      {/* Spec 0156 -- where you are in voice, to you alone, once your Discord is linked. */}
      {(voice.line || voice.failed) && (
        <p
          className={`pa-room-voice-line${voice.inVoice ? " pa-room-voice-line-in" : ""}`}
          role="status"
        >
          <span aria-hidden="true">🔊</span>{" "}
          {voice.failed
            ? "Couldn't move you into voice. Click Join Room Voice Chat again to open Discord."
            : voice.line}
        </p>
      )}
      {warning !== null && !updateFirst && (
        // Spec 0054 — 5 minutes before an idle room closes, everybody in
        // it is told, and one click starts its clock again.
        <div className="pa-room-warning" role="alert">
          <span>This room closes {warning} because nothing has happened.</span>
          <button type="button" className="pa-btn pa-btn-main" disabled={busy} onClick={onKeepOpen}>
            Keep it open
          </button>
        </div>
      )}

      {updating && (
        // Spec 0056 — rooms stay open and chat works; a new game waits.
        // Spec 0146 — and a room with no game closes 10 minutes into the hold.
        <div className="pa-room-warning" role="status">
          <span>{updating}</span>
          {updateCloses && <span> {updateCloses}</span>}
        </div>
      )}

      <div className="pa-seats">
        {room.members.map((member) => (
          <div
            key={member.userId}
            className={`pa-seat${member.userId === me ? " pa-seat-you" : ""}`}
          >
            <Avatar
              avatar={avatarOf(lobby, member.userId)}
              size={SEAT_AVATAR}
              rank={rankOf(lobby, member.userId)}
              {...presenceOf(lobby, member.userId, member.displayName, now)}
            />
            <span className="pa-seat-text">
              <span className="pa-seat-name">
                {member.displayName}
                {holdsBelt(lobby, member.userId) && <BeltMark />}
                {/* Spec 0016 (7): no "· you" -- you know who you are. */}
                {member.userId !== me && member.isHost && (
                  <span className="pa-seat-tag"> · host</span>
                )}
              </span>
              {/* §5.47: your own deck only; the other player's is never shown. */}
              <span className="pa-seat-deck">
                {member.userId === me
                  ? (member.selectedDeckName ?? "No deck chosen yet")
                  : playing
                    ? "Playing"
                    : member.ready
                      ? "Deck chosen"
                      : "Choosing a deck…"}
              </span>
            </span>
            <span className={`pa-seat-ready${member.ready || playing ? " pa-seat-ready-on" : ""}`}>
              {playing ? "Playing" : member.ready ? "✓ Ready" : "Not ready"}
            </span>
          </div>
        ))}
        {!full && (
          <div className="pa-seat pa-seat-open">
            <Avatar
              avatar={
                invited
                  ? avatarOf(lobby, invited.userId)
                  : askedBy
                    ? avatarOf(lobby, askedBy.userId)
                    : null
              }
              size={SEAT_AVATAR}
            />
            <span className="pa-seat-text">
              <span className="pa-seat-name">
                {invited ? invited.displayName : askedBy ? askedBy.displayName : "Open seat"}
              </span>
              <span className="pa-seat-deck">
                {invited
                  ? "Invited, waiting for an answer"
                  : askedBy
                    ? "Asked to join"
                    : "Invite someone from Players"}
              </span>
            </span>
            {askedBy && (
              // Spec 0016 R3 — answered right on the seat as well as in the pop-up.
              <span className="pa-seat-answer">
                <button type="button" className="pa-btn" onClick={() => onAnswerAsk(false)}>
                  Decline
                </button>
                <button
                  type="button"
                  className="pa-btn pa-btn-main"
                  onClick={() => onAnswerAsk(true)}
                >
                  Accept
                </button>
              </span>
            )}
          </div>
        )}
      </div>

      {playing ? (
        <p className="pa-your-room-note">
          The game is being played. Nothing here can change it. Closing a browser or leaving the
          room does not concede.
        </p>
      ) : (
        <>
          <ol className="pa-steps" aria-label="Getting the game going">
            <li className={`pa-step${deckDone ? " pa-step-done" : ""}`}>
              <span className="pa-step-key">1 · Your deck{deckDone ? " ✓" : ""}</span>
              <span className={`pa-select-wrap pa-deck-select${chosen ? " pa-deck-pick" : ""}`}>
                {/* Spec 0012 — the chosen deck's icon, inside the dropdown, shown only to you. */}
                {chosen && <DeckIcon name={iconOf(chosen)} size={ICON} />}
                <label className="pa-visually-hidden" htmlFor={deckId}>
                  Your deck for this game
                </label>
                <select
                  id={deckId}
                  className="pa-select"
                  value={myMember?.selectedDeckId ?? ""}
                  disabled={busy || preparing || starting}
                  onChange={(event) => onSelectDeck(event.target.value || null)}
                >
                  {/* Spec 0019 — shown until a deck is chosen, never offered in the
                      open list: the only choices are decks. */}
                  <option value="" disabled hidden>
                    {decksRead.value && decks.length === 0 ? "No decks yet" : "Choose a deck"}
                  </option>
                  {decks.map(({ deck, shared }) => (
                    <option key={deck.deckId} value={deck.deckId}>
                      {/* The room's word for the chosen deck wins: it is the server's
                        current name, and the list here was read when the page
                        opened (P7-AA: renamed while chosen). */}
                      {deck.deckId === myMember?.selectedDeckId && myMember.selectedDeckName
                        ? myMember.selectedDeckName
                        : deck.displayName}{" "}
                      ({deck.totalCards} cards)
                      {shared ? ` · shared by ${deck.ownerDisplayName}` : ""}
                    </option>
                  ))}
                </select>
                <svg aria-hidden="true" width="11" height="7" viewBox="0 0 11 7">
                  <path d="M1 1 L5.5 5.5 L10 1" />
                </svg>
              </span>
              {/* Spec 0016 (1): no line under the dropdown, but the way to a deck stays. */}
              {!decksRead.value && decksRead.failed && (
                <LoadFailed text="Your decks could not be loaded." onRetry={decksRead.refresh} />
              )}
              {decksRead.value && decks.length === 0 && (
                <span className="pa-step-note">
                  <Link to="/decks">Go to the Deck Depot to add a deck</Link>
                </span>
              )}
            </li>
            <li className={`pa-step${readyDone ? " pa-step-done" : ""}`}>
              <span className="pa-step-key">2 · Ready{readyDone ? " ✓" : ""}</span>
              {myMember && (
                <button
                  type="button"
                  className={`pa-btn pa-ready${myMember.ready ? " pa-ready-on" : ""}`}
                  aria-pressed={myMember.ready}
                  disabled={
                    busy || preparing || starting || (!myMember.ready && !myMember.selectedDeckId)
                  }
                  onClick={() => onReady(!myMember.ready)}
                >
                  {myMember.ready ? "Ready ✓" : "I'm ready"}
                </button>
              )}
            </li>
            <li className={`pa-step${checking ? " pa-step-done" : ""}`}>
              <span className="pa-step-key">3 · Start</span>
              {checking ? (
                // Spec 0016 (5) — both players see the game is on its way.
                <span className="pa-start-row">
                  <span className="pa-start-box pa-start-loading" role="status">
                    <span aria-hidden="true" className="pa-start-spin" />
                    Checking both decks…
                  </span>
                  {iHost && preparing && !starting && (
                    <button type="button" className="pa-btn" onClick={onCancelStart}>
                      Cancel
                    </button>
                  )}
                </span>
              ) : iHost && canStart ? (
                <button type="button" className="pa-btn pa-btn-main pa-start" onClick={onStart}>
                  Start game
                </button>
              ) : (
                // Spec 0013 — shaped like a button, plainly not one: dashed,
                // dimmed, an hourglass, no pointer. Spec 0016 (4): it says
                // what it is waiting for. Spec 0157: hourglass B, "glass only".
                <span className="pa-start-box pa-start-wait" role="status">
                  <Hourglass size={17} />
                  {iHost && room.everyoneReady && !updating ? "Start game" : waitingFor}
                </span>
              )}
            </li>
          </ol>

          {guest && closing === guest.userId ? (
            <Ask
              ask={`Close ${room.name}?`}
              why={`${guest.displayName} is sent back to the lobby.`}
              no="Keep it open"
              yes="Close room"
              busy={busy}
              back={closeButton}
              onNo={() => setClosing(null)}
              onYes={() => {
                setClosing(null);
                onClose();
              }}
            />
          ) : (
            <div className="pa-room-actions">
              {iHost ? (
                <>
                  {/* With the other host actions (owner, 2026-10-22): it had sat at the
                    end of the help sentence, where it read as part of the note. */}
                  {guest && !preparing && !starting && (
                    <button
                      type="button"
                      className="pa-btn"
                      disabled={busy}
                      onClick={() => onRemove(guest.userId)}
                    >
                      Remove {guest.displayName}
                    </button>
                  )}
                  <button
                    type="button"
                    ref={closeButton}
                    className="pa-btn pa-btn-danger"
                    disabled={busy}
                    // Spec 0244: asked first only when somebody else would be sent away.
                    onClick={() => (guest ? setClosing(guest.userId) : onClose())}
                  >
                    Close room
                  </button>
                </>
              ) : (
                <button type="button" className="pa-btn" disabled={busy} onClick={onLeave}>
                  Leave seat
                </button>
              )}
            </div>
          )}
        </>
      )}
    </article>
  );
}

// --- the one dialog slot ------------------------------------------------------------

function Dialog({
  label,
  title,
  sub,
  primary,
  onPrimary,
  secondary,
  onSecondary,
  onDismiss,
  risky = false,
}: {
  label: string;
  title: string;
  /** A line under the title, when there is more to say. */
  sub?: string;
  primary: string;
  onPrimary: () => void;
  secondary?: string;
  onSecondary?: () => void;
  /** Present when closing it is "later", not an answer. */
  onDismiss?: () => void;
  /** Something is lost by "yes". */
  risky?: boolean;
}) {
  const titleId = useId();
  const firstRef = useRef<HTMLButtonElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const escape = onDismiss ?? onSecondary;
  usePageWindow(box, escape, firstRef);
  return (
    <div className="pa-dialog-backdrop" onClick={escape}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="pa-dialog"
        ref={box}
        onClick={(event) => event.stopPropagation()}
      >
        {onDismiss && (
          <button
            type="button"
            className="pa-btn pa-btn-sm pa-btn-quiet pa-dialog-close"
            aria-label="Close"
            onClick={onDismiss}
          >
            ×
          </button>
        )}
        <div className="pa-dialog-label">{label}</div>
        <h2 id={titleId} className="pa-dialog-title">
          {title}
        </h2>
        {sub && <p className="pa-dialog-sub">{sub}</p>}
        <div className="pa-dialog-buttons">
          {/* Spec 0244: "no" first; a risky "yes" is red, and the keyboard starts on "no". */}
          {secondary && onSecondary && (
            <button
              ref={risky ? firstRef : undefined}
              type="button"
              className="pa-btn"
              onClick={onSecondary}
            >
              {secondary}
            </button>
          )}
          <button
            ref={risky ? undefined : firstRef}
            type="button"
            className={`pa-btn ${risky ? "pa-btn-danger" : "pa-btn-main"}`}
            onClick={onPrimary}
          >
            {primary}
          </button>
        </div>
      </div>
    </div>
  );
}
