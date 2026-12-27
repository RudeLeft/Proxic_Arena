// The Admin page's Rooms section: the open rooms, and Force Close.

import { useRef, useState } from "react";
import { andList } from "../base/words";
import { roomStatus } from "../lobby/lobbyView";
import { Ask } from "../ui/Ask";
import { NotLoaded } from "../ui/LoadState";
import type { Loading, Run } from "./adminPanel";
import { closesText, forceClose, forceClosedText, idleText, type AdminRoom } from "./rooms";
import { toneClass, type Tone } from "./tone";

/** Green in a game, plain while a seat is free, amber on the way to a game. */
function roomTone(room: AdminRoom["room"]): Tone {
  if (room.status === "IN_MATCH") return "ok";
  return room.status === "OPEN" && room.seats.length < room.desiredPlayerCount ? "plain" : "warn";
}

export function RoomsPanel({
  rooms: list,
  failed,
  refresh,
  now,
  run,
}: Loading & { rooms: AdminRoom[] | null; now: number; run: Run }) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const lastAsked = useRef<string | null>(null);
  const asked = useRef<HTMLButtonElement | null>(null);
  const rooms = list ?? [];
  const heading = useRef<HTMLHeadingElement | null>(null);
  return (
    <section className="pa-admin-panel">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title" ref={heading} tabIndex={-1}>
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
          <li className="pa-admin-list-head pa-admin-room">
            <span>Room</span>
            <span>Players</span>
            <span>Status</span>
            <span>Idle</span>
            <span>Actions</span>
          </li>
        )}
        {rooms.map(({ room, lastActivityAt }) => {
          const playing = room.status === "IN_MATCH";
          return (
            <li key={room.roomId} className="pa-admin-room">
              <span className="pa-admin-room-name">{room.name}</span>
              <span className="pa-admin-room-who">
                {room.seats.map((seat) => seat.displayName).join(" vs ") || "Nobody seated"}
              </span>
              {/* Spec 0139 (review #12): a dot and a word, never boxed like a button. */}
              <span className={`pa-admin-room-state ${toneClass(roomTone(room))}`}>
                {roomStatus(room)}
              </span>
              <span className="pa-admin-account-meta">
                {idleText(lastActivityAt, now)}
                {/* Spec 0054 — when an idle room closes on its own. */}
                {room.clearsAt && ` · ${closesText(now, room.clearsAt)}`}
              </span>
              {confirming === room.roomId ? (
                <Ask
                  ask={`Close ${room.name}?`}
                  why={
                    playing
                      ? "The game ends with no winner, and both players are sent back to the lobby."
                      : room.seats.length > 0
                        ? `${andList(room.seats.map((seat) => seat.displayName))} ${
                            room.seats.length === 1 ? "is" : "are"
                          } sent back to the lobby.`
                        : undefined
                  }
                  no="Keep It Open"
                  yes="Close Room"
                  back={asked}
                  onNo={() => setConfirming(null)}
                  onYes={() => {
                    setConfirming(null);
                    // Spec 0240: the row is going; the focus goes to the section's title.
                    heading.current?.focus();
                    void run(
                      () => forceClose(room.roomId),
                      () =>
                        forceClosedText(
                          room.name,
                          playing,
                          room.seats.map((seat) => seat.displayName),
                        ),
                    );
                  }}
                />
              ) : (
                <button
                  ref={(button) => {
                    if (button && lastAsked.current === room.roomId) asked.current = button;
                  }}
                  type="button"
                  className="pa-btn pa-btn-sm pa-btn-danger"
                  onClick={() => {
                    lastAsked.current = room.roomId;
                    setConfirming(room.roomId);
                  }}
                >
                  Force Close
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
