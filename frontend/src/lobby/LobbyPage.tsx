// The Lobby — PHASE_07 §7.64, Amendments 9 and 11, over Phase 5 and 6.
//
// Spec 0006 (owner 2026-10-24): players on the left, your room as the
// main area with the other rooms under it, chat on the right; stacked on
// a phone. While you are in a game, its own page (/game) is shown instead.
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

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "../account/AuthContext";
import { useLobbyConnection } from "../shell/LobbyConnection";
import { EMPTY_LIBRARY, listDecks, type DeckLibrary } from "../depot/decks";
import { DECKS_KEY, useKept } from "../early/kept";
import { adoptRoom } from "./reduce";
import {
  cancelPreparation,
  closeRoom,
  createRoom,
  currentRoomAnswer,
  keepRoomOpen,
  leaveRoom,
  removeMember,
  selectDeck,
  setReady,
} from "./roomRequests";
import { currentMatchAnswer } from "./gameRequests";
import { ChatPanel } from "./LobbyChat";
import { LobbyVoice } from "./LobbyVoice";
import { voiceOn } from "./voice";
import { PlayersPanel } from "./PlayersPanel";
import { RoomsColumn } from "./RoomsColumn";
import { useRoomRequests } from "./useRoomRequests";

/**
 * Spec 0259 item 7: a room name's most letters, the server's
 * `RoomNames.MAX_LENGTH`: 17 W's stay on one line in every Players row at
 * 1920 x 1080 in Chrome, Edge and Firefox (was 40).
 */
const ROOM_NAME_MAX = 17;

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
  const [roomName, setRoomName] = useState("");

  // §5.119 — a refresh lands you back in the room, and §6.114 back in
  // the match. Asked over HTTP as well as awaited on the socket,
  // because the socket only tells you once.
  useEffect(() => {
    let cancelled = false;
    void currentRoomAnswer().then((answer) => {
      const room = answer.ok ? answer.room : null;
      if (cancelled || !room) return;
      setLobby((previous) => adoptRoom(previous, room));
    });
    void currentMatchAnswer().then((answer) => {
      const match = answer.ok ? answer.match : null;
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

  const room = lobby.room;
  const {
    busy,
    starting,
    needRoomFor,
    setNeedRoomFor,
    run,
    runLeaving,
    startMatch,
    invite,
    openRoomAndInvite,
  } = useRoomRequests(room, setLobby, send);

  if (!me) return null;

  const openRoom = async (event: FormEvent) => {
    event.preventDefault();
    const result = await run(() => createRoom(fetch, roomName));
    if (result.ok) setRoomName("");
  };

  // Amendment 9 -- rooms are opened on demand, and may be named. Spec 0159:
  // the form sits in the Open Rooms title row (it was beside "Lobby"),
  // hidden while you are in a room, as before.
  const openRoomForm = room ? null : (
    <form className="pa-panel-actions pa-open-room" onSubmit={(event) => void openRoom(event)}>
      <input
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
        Open a Room
      </button>
    </form>
  );

  return (
    <main className="pa-main pa-frame pa-lobby">
      {/* In a game you go to /game: nothing of the lobby is shown on the way. */}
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
            needRoomFor={needRoomFor?.user.userId ?? null}
            onOpenRoomAndInvite={() => void openRoomAndInvite()}
            onNoRoom={() => setNeedRoomFor(null)}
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
            onRemove={(userId) => {
              if (room) void run(() => removeMember(room.roomId, userId, room.revision));
            }}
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
    </main>
  );
}
