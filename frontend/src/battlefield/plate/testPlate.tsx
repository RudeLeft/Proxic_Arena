// For tests: one player's marks as the game screen's plate draws
// them, with the list and the sheets they open, without the rest of the screen.

import { useRef, useState } from "react";
import type {
  Snapshot,
  SnapshotEmblem,
  SnapshotPlayer,
  StackEntry,
  ThisTurn,
} from "../../match/board";
import {
  PlateDungeon,
  PlateList,
  PlateRows,
  PlateSheets,
  type PlateOpen,
  type PlateSide,
} from "./PlateRows";
import { plateMarks, poisonOf, type Who } from "./plateMarks";

export function TestPlate({
  player,
  side = "viewer",
  emblems = [],
  triggers = [],
}: {
  player: SnapshotPlayer;
  side?: PlateSide;
  emblems?: readonly SnapshotEmblem[];
  triggers?: readonly StackEntry[];
}) {
  const plate = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<PlateOpen | null>(null);
  const who: Who = {
    name: player.name,
    you: side === "viewer",
    names: { [player.seat]: player.name },
    viewer: side === "viewer" ? player.seat : 3 - player.seat,
  };
  const marks = plateMarks({
    player,
    who,
    poison: poisonOf(player),
    prevent: player.preventNext ?? 0,
    emblems,
    curses: [],
    triggers,
  });
  const beside = { anchor: plate.current, side, who, onClose: () => setOpen(null) };
  return (
    <div ref={plate} className={`gs-seat gs-seat-${side}`} data-seat={player.seat}>
      <PlateRows
        player={player}
        marks={marks}
        manaFrom={[]}
        side={side}
        open={open}
        onOpen={setOpen}
      />
      {open === "list" && (
        <PlateList
          {...beside}
          marks={marks}
          ringTempted={player.ringTempted}
          onSheets={() => setOpen("sheets")}
          onDungeon={() => setOpen("dungeon")}
        />
      )}
      {open === "dungeon" && <PlateDungeon {...beside} mark={marks.find((m) => m.rooms)!} />}
      {open === "sheets" && <PlateSheets {...beside} player={player} />}
    </div>
  );
}

/** A turn with nothing done in it but [over]. */
export function thisTurn(over: Partial<ThisTurn> = {}): ThisTurn {
  return {
    spells: 0,
    drawn: 0,
    landPlayed: false,
    lifeGained: 0,
    lifeLost: 0,
    attacked: false,
    leftBattlefield: false,
    crime: false,
    ...over,
  };
}

/** A player of the board with nothing but their life. */
export function plainPlayer(over: Partial<Snapshot["players"][number]> = {}): SnapshotPlayer {
  return {
    seat: 1,
    name: "RudeLeft",
    life: 20,
    handCount: 7,
    libraryCount: 40,
    graveyardCount: 0,
    counters: [],
    designations: [],
    command: [],
    ringTempted: 0,
    dungeonsCompleted: [],
    manaPool: {},
    ...over,
  };
}
