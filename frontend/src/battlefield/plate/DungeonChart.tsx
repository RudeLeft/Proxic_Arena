import { useState } from "react";
import type { CommandWords } from "../../match/board";
import { ManaText } from "../card/ManaCost";
import { mapLayout } from "./playerMarks";

type Rooms = NonNullable<CommandWords["rooms"]>;

const ROOM_H = 48;
const LEVEL_H = 84;
/** A room's width beside others, and alone on its level (its name is longer), in percent. */
const BESIDE = 31;
const ALONE = 46;

/**
 * The owner's choice: a dungeon drawn as its map, the way down. The gold room
 * is where the player is, the lit ones can be next, and the room pointed at
 * is read below. While [onEnter] asks which is next, a click on a lit room enters it.
 */
export function DungeonChart({
  rooms,
  busy = false,
  onEnter,
}: {
  rooms: Rooms;
  busy?: boolean;
  /** What a click on each room there is to choose from does, by its name. */
  onEnter?: Readonly<Record<string, () => void>>;
}) {
  const here = rooms.find((r) => r.here);
  const [pointed, setPointed] = useState<string | null>(null);
  const read = rooms.find((r) => r.name === pointed) ?? here ?? rooms[0]!;
  const { rooms: placed, paths } = mapLayout(rooms);
  const depths = [...new Set(placed.map((r) => r.x))].sort((a, b) => a - b);
  const at = placed.map((room) => {
    const beside = placed.filter((r) => r.x === room.x);
    return {
      x: 50 + (beside.indexOf(room) - (beside.length - 1) / 2) * (BESIDE + 3),
      y: depths.indexOf(room.x) * LEVEL_H + ROOM_H / 2,
      wide: beside.length > 1 ? BESIDE : ALONE,
    };
  });
  const height = (depths.length - 1) * LEVEL_H + ROOM_H;
  const nextUp = (name: string) => (onEnter ? name in onEnter : !!here?.next.includes(name));
  return (
    <div className="gs-chart">
      <div className="gs-chart-map" style={{ height }} onPointerLeave={() => setPointed(null)}>
        <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none">
          {paths.map(([i, j]) => (
            <line
              key={`${i}-${j}`}
              x1={at[i]!.x}
              y1={at[i]!.y}
              x2={at[j]!.x}
              y2={at[j]!.y}
              className={
                rooms[i]!.here && nextUp(rooms[j]!.name) ? "gs-chart-way" : "gs-chart-path"
              }
            />
          ))}
        </svg>
        {rooms.map((room, i) => {
          const enter = onEnter?.[room.name];
          const look = {
            className: `gs-chart-room${room.here ? " gs-chart-here" : nextUp(room.name) ? " gs-chart-next" : room.next.length === 0 ? " gs-chart-last" : ""}`,
            style: {
              left: `${at[i]!.x}%`,
              top: at[i]!.y,
              width: `${at[i]!.wide}%`,
              height: ROOM_H,
            },
            onPointerEnter: () => setPointed(room.name),
          };
          return enter ? (
            <button key={room.name} type="button" disabled={busy} onClick={enter} {...look}>
              {room.name}
            </button>
          ) : (
            <span key={room.name} {...look}>
              {room.name}
            </span>
          );
        })}
      </div>
      {/* Every room's words lie in the one box, so it is as tall as the longest and never moves. */}
      <div className="gs-chart-read">
        {rooms.map((room) => (
          <p key={room.name} data-read={room === read}>
            <b>{room.name}</b>
            <ManaText text={room.says} />
          </p>
        ))}
      </div>
    </div>
  );
}
