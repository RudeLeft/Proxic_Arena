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

/**
 * Seats one more with the deck it played last, or with none when this room can't take that one.
 * With [userId], the computer that sits there gets that deck.
 */
export async function seatComputer(room: RoomView, userId?: string): Promise<RoomResult> {
  const { level, deckId } = lastComputer();
  const seat = (deck: string | null) =>
    setComputer(room.roomId, { level, deckId: deck, ...(userId ? { userId } : {}) }, room.revision);
  const seated = deckId ? await seat(deckId) : null;
  return seated?.ok ? seated : seat(null);
}

/** A computer with a deck in every seat nobody has. */
async function fillSeats(room: RoomView): Promise<RoomResult> {
  let result: RoomResult = { ok: true, room };
  for (const { userId } of room.members.filter((m) => m.computer && !m.selectedDeckId))
    if (result.ok) result = await seatComputer(result.room, userId);
  for (let open = room.desiredPlayerCount - room.members.length; open > 0; open--)
    if (result.ok) result = await seatComputer(result.room);
  return result;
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
  const steps: ((room: RoomView) => Promise<RoomResult>)[] = [
    (room) => setFormat(room.roomId, commander ? COMMANDER_ROOM : OPEN_FORMAT_ROOM, room.revision),
    (room) => selectDeck(room.roomId, deckId, room.revision),
    fillSeats,
  ];
  for (const step of steps) {
    if (!result.ok) return result;
    result = await step(result.room);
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
