// Playing the computer: what it played last time, and "Test This Deck".

import { useState } from "react";
import { useNavigate } from "react-router";
import {
  createRoom,
  currentRoomAnswer,
  selectDeck,
  setComputer,
  setFormat,
  type RoomResult,
} from "./roomRequests";
import type { ComputerLevel, RoomView } from "./state";
import { COMMANDER_ROOM, OPEN_FORMAT_ROOM } from "./words";

const KEY = "proxic.computer";

interface ComputerSetup {
  level: ComputerLevel;
  deckId: string | null;
}

/** What it played last time in this browser; Hard with no deck the first time. */
function lastComputer(): ComputerSetup {
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<ComputerSetup>;
    return {
      level: kept.level === "EASY" ? "EASY" : "HARD",
      deckId: typeof kept.deckId === "string" ? kept.deckId : null,
    };
  } catch {
    return { level: "HARD", deckId: null };
  }
}

export function keepComputer(setup: ComputerSetup): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(setup));
  } catch {
    // Private windows may refuse: next time it starts with no deck.
  }
}

/** Seats it with the deck it played last, or with none when this room can't take that one. */
export async function seatComputer(room: RoomView): Promise<RoomResult> {
  const { level, deckId } = lastComputer();
  if (deckId) {
    const seated = await setComputer(room.roomId, level, deckId, room.revision);
    if (seated.ok) return seated;
  }
  return setComputer(room.roomId, level, null, room.revision);
}

/** Your room with [deckId] chosen and the computer seated, or why not. */
async function roomToTest(deckId: string, commander: boolean): Promise<RoomResult> {
  const no = (detail: string): RoomResult => ({
    ok: false,
    failure: { errorCode: "NOT_TESTED", detail },
  });
  const now = await currentRoomAnswer(fetch);
  if (!now.ok) return no("The room could not be opened. Try again.");
  if (now.room?.status === "IN_MATCH") return no("You are in a game. Finish it first.");
  // A guest beside you, or you are the guest.
  if (now.room?.members.some((m) => !m.isHost && !m.computer))
    return no("You are in a room with another player. Leave it first.");
  let result: RoomResult = now.room ? { ok: true, room: now.room } : await createRoom();
  const steps: ((room: RoomView) => Promise<RoomResult> | null)[] = [
    (room) => setFormat(room.roomId, commander ? COMMANDER_ROOM : OPEN_FORMAT_ROOM, room.revision),
    (room) => selectDeck(room.roomId, deckId, room.revision),
    (room) =>
      room.members.some((m) => m.computer && m.selectedDeckId) ? null : seatComputer(room),
  ];
  for (const step of steps) {
    if (!result.ok) return result;
    result = (await step(result.room)) ?? result;
  }
  return result;
}

/** "Test This Deck": press it with the deck; the lobby opens when the room is ready. */
export function useTestDeck() {
  const navigate = useNavigate();
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const test = async (deckId: string, commander: boolean) => {
    setOpening(true);
    setProblem(null);
    const result = await roomToTest(deckId, commander);
    setOpening(false);
    if (!result.ok) return setProblem(result.failure.detail);
    // The lobby reads your room when it opens.
    void navigate("/play");
  };
  return { opening, problem, test };
}
