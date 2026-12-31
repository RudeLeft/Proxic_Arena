// The computer's deck and how well it plays, in your room.

import { DropArrow } from "../ui/DropArrow";
import { andList } from "../base/words";
import type { ReactNode } from "react";
import type { ComputerLevel, RoomMemberView } from "./state";

const LEVELS: { level: ComputerLevel; name: string }[] = [
  { level: "EASY", name: "Easy" },
  { level: "HARD", name: "Hard" },
];

export function ComputerSeat({
  seat,
  options,
  none,
  disabled,
  onSet,
}: {
  seat: RoomMemberView & { computer: ComputerLevel };
  /** The decks the host may choose, as the host's own list draws them. */
  options: ReactNode;
  /** Shown until one is chosen. */
  none: string;
  disabled: boolean;
  onSet: (level: ComputerLevel, deckId: string | null) => void;
}) {
  const avoids = seat.computerAvoids ?? [];
  return (
    <>
      <div className="pa-room-format pa-room-computer">
        <span className="pa-step-key">{seat.displayName} plays</span>
        <span className="pa-select-wrap">
          <select
            className="pa-select"
            value={seat.selectedDeckId ?? ""}
            disabled={disabled}
            onChange={(event) => onSet(seat.computer, event.target.value || null)}
          >
            <option value="" disabled hidden>
              {none}
            </option>
            {options}
          </select>
          <DropArrow />
        </span>
        <span className="pa-step-key">How well</span>
        {LEVELS.map(({ level, name }) => (
          <button
            key={level}
            type="button"
            className={`pa-choice${level === seat.computer ? " pa-choice-on" : ""}`}
            disabled={disabled}
            onClick={() => level !== seat.computer && onSet(level, seat.selectedDeckId)}
          >
            {name}
          </button>
        ))}
      </div>
      {avoids.length > 0 && (
        <p className="pa-room-avoids">
          The computer doesn&apos;t know how to use {andList(avoids)}. It may play this deck badly.
        </p>
      )}
    </>
  );
}
