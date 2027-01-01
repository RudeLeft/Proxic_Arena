// The Lobby's Players panel: who is online or was last here, where they are,
// and Invite on each row.

import { useMemo, useState, useEffect } from "react";
import { Ask } from "../ui/Ask";
import type { LobbyState } from "./state";
import { playerRows, rankOf, presenceOf, holdsBelt, lastHere, type PlayerRow } from "./lobbyView";
import { Avatar } from "../ui/avatars";
import { ICON } from "../ui/pictureSizes";
import { BeltMark } from "../hall/BeltMark";
import { useMinute } from "../ui/useMinute";

/** Straight after Invite the pointer is still on the button; Withdraw waits this long. */
const SETTLE_MS = 2200;

export function PlayersPanel({
  lobby,
  me,
  onInvite,
  onWithdraw,
  needRoomFor,
  onOpenRoomAndInvite,
  onNoRoom,
}: {
  lobby: LobbyState;
  me: string;
  onInvite: (row: PlayerRow) => void;
  onWithdraw: (userId: string) => void;
  /** The player an invitation waits for a room for: asked under their row. */
  needRoomFor: string | null;
  onOpenRoomAndInvite: () => void;
  onNoRoom: () => void;
}) {
  // "Away 7 min" counts on by itself.
  const now = useMinute();
  const rows = useMemo(() => playerRows(lobby, me, now), [lobby, me, now]);
  // You, marked "(you)", in your place among the others online.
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
  const outgoingTo = lobby.outgoing.map((sent) => sent.to.userId).join();

  // Straight after Invite the pointer is still on the button, so
  // offering to undo it at once reads as a mistake: it settles first.
  const [settled, setSettled] = useState("");
  useEffect(() => {
    // One taken back or answered leaves the others settled.
    setSettled((was) =>
      was
        .split(",")
        .filter((id) => outgoingTo.includes(id))
        .join(),
    );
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
          settled={settled.includes(row.user.userId)}
          onInvite={() => onInvite(row)}
          onWithdraw={onWithdraw}
        />
        {/* The owner's choice: asked in place, as every page asks. */}
        {needRoomFor === row.user.userId && (
          <Ask
            ask="You need a room before you can invite anyone."
            why={`Open a room and the invitation to ${row.user.displayName} will be for that one.`}
            no="Keep Looking"
            yes="Open a Room"
            risky={false}
            onNo={onNoRoom}
            onYes={onOpenRoomAndInvite}
          />
        )}
      </li>
    );
  };

  return (
    <section className="pa-panel pa-lobby-players">
      <div className="pa-panel-head">
        <h2 id="players-heading" className="pa-panel-title">
          Players
        </h2>
      </div>
      {/* Two titled groups, always open: nothing to fold. */}
      <div className="pa-player-groups">
        <h3 className="pa-group">
          Online <span className="pa-group-n">{online.length}</span>
        </h3>
        <ul className="pa-player-list">
          {/* Not before the first list has come: "nobody" was a lie for the
              moment a refresh takes. */}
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
            <h3 className="pa-group pa-group-later">
              Offline <span className="pa-group-n">{offline.length}</span>
            </h3>
            <ul className="pa-player-list pa-player-list-offline">{offline.map(line)}</ul>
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
  onWithdraw: (userId: string) => void;
}) {
  switch (row.control.kind) {
    case "none":
      return null;
    case "invite":
      return (
        <button
          type="button"
          className="pa-btn pa-btn-sm pa-btn-second pa-invite"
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
          onClick={() => {
            if (settled) onWithdraw(row.user.userId);
          }}
        >
          <span className="pa-at-rest">Invited</span>
          <span className="pa-on-hover">Withdraw</span>
        </button>
      );
    case "blocked":
      // a word, not a faded button: "In a room",
      // "In a game". A reason of your own (no free seat) shows nothing here;
      // the row's tooltip says it.
      return row.control.word ? (
        <span className="pa-player-word" title={row.control.why}>
          {row.control.word}
        </span>
      ) : null;
  }
}
