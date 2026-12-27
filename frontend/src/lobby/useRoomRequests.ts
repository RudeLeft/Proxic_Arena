// The Lobby page's requests about its room: ask, wait, and take the server's
// answer or say its refusal. Starting a game, leaving, and inviting a player
// who needs a room first are here too.

import { useCallback, useEffect, useState } from "react";
import { gameNotStarted, gameStarting } from "../early/filesAhead";
import { adoptRoom, gameNews } from "./reduce";
import {
  cancelPreparation,
  createRoom,
  fetchMatchSetupId,
  prepareMatch,
  type RoomResult,
} from "./roomRequests";
import { launchMatch } from "./gameRequests";
import type { RoomFailure } from "./request";
import type { LobbyState, RoomView } from "./state";
import type { PlayerRow } from "./lobbyView";

export function useRoomRequests(
  room: RoomView | null,
  setLobby: (next: (previous: LobbyState) => LobbyState) => void,
  send: (message: Record<string, unknown>) => void,
) {
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState(false);
  const [needRoomFor, setNeedRoomFor] = useState<PlayerRow | null>(null);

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
        setLobby((previous) => ({ ...adoptRoom(previous, result.room), setupProblem: null }));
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
          notice: gameNews(previous.notice),
          match: null,
        }));
      } else {
        refused(result.failure);
      }
    },
    [setLobby, refused],
  );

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
    const prepared = await prepareMatch(room.roomId, room.revision);
    if (!prepared.ok) {
      gameNotStarted();
      setStarting(false);
      refused(prepared.failure);
      return;
    }
    setLobby((previous) => adoptRoom(previous, prepared.room));
    const setupId = await fetchMatchSetupId(room.roomId);
    const launched = setupId ? await launchMatch(setupId) : null;
    setStarting(false);
    if (launched?.ok) {
      setLobby((previous) => ({ ...previous, match: launched.match, notice: null }));
      return;
    }
    gameNotStarted();
    refused(
      launched
        ? launched.failure
        : { errorCode: "NOT_STARTED", detail: "The game could not be started. Try again." },
    );
    const reopened = await cancelPreparation(room.roomId);
    if (reopened.ok) setLobby((previous) => adoptRoom(previous, reopened.room));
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

  /** "Open a room" from the need-a-room question: open one, then send the invitation it was for. */
  const openRoomAndInvite = useCallback(async () => {
    const row = needRoomFor;
    setNeedRoomFor(null);
    const result = await run(() => createRoom());
    if (result.ok && row) send({ type: "INVITE", userId: row.user.userId });
  }, [needRoomFor, run, send]);

  // In a room the question is answered: gone, and not asked again after it.
  const inRoom = room !== null;
  useEffect(() => {
    if (inRoom) setNeedRoomFor(null);
  }, [inRoom]);

  return {
    busy,
    starting,
    needRoomFor,
    setNeedRoomFor,
    run,
    runLeaving,
    startMatch,
    invite,
    openRoomAndInvite,
  };
}
