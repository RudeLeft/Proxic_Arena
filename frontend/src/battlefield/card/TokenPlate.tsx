import type { Hue } from "./CardFace";

// Line drawings on a 24 by 24 box, one for each kind many cards make.
const SKULL =
  "M5 10a7 7 0 0 1 14 0c0 2.6-1 4-2.5 5v4h-9v-4C6 14 5 12.6 5 10ZM10.5 19v-2M13.5 19v-2M9.5 9.5v2M14.5 9.5v2";
const PAW =
  "M12 12c2.5 0 5 2.6 5 5 0 1.6-1.2 2.5-2.5 2.5-1 0-1.5-.5-2.5-.5s-1.5.5-2.5.5C8.2 19.5 7 18.6 7 17c0-2.4 2.5-5 5-5ZM5 11v-1.5M9.5 8V5.5M14.5 8V5.5M19 11V9.5";
const LEAF = "M5 19C5 10 10 5 19 5c0 9-5 14-14 14ZM5 19l8-8";
const WING = "M3 7c7 0 9 2 9 6 0-4 2-6 9-6-1 6-4 8-9 11C7 15 4 13 3 7Z";
const GEAR =
  "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2";
const FLAME =
  "M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2.5 1.5-4 2.5-5 .3 1.5 1 2 1.5 2C10 8 10.5 5 12 3Z";
const EMBLEM: Readonly<Record<string, string>> = {
  Soldier: "M12 3l7 2.5V12c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V5.5ZM12 7.5v9M8.5 10.5h7",
  Knight: "M12 3v12M9 15h6M12 15v5M10.5 20h3",
  Zombie: SKULL,
  Skeleton: SKULL,
  Wolf: "M4 4l5 4h6l5-4-1 10-7 7-7-7ZM8.5 11.5l1.5 1M15.5 11.5l-1.5 1M11 16h2",
  Cat: PAW,
  Bear: PAW,
  Beast: PAW,
  Dog: PAW,
  Saproling: LEAF,
  Plant: LEAF,
  Elf: LEAF,
  Bird: WING,
  Angel: WING,
  Faerie: WING,
  Dragon: FLAME,
  Elemental: FLAME,
  Spirit: "M6 20V10a6 6 0 0 1 12 0v10l-2-2-2 2-2-2-2 2-2-2ZM10 10v1.5M14 10v1.5",
  Goblin: "M3 8l5 1.5a5 5 0 0 1 8 0L21 8l-4 6c-.5 3-2.5 5-5 5s-4.5-2-5-5ZM10 12v1M14 12v1M10 16h4",
  Construct: GEAR,
  Thopter: GEAR,
  Servo: GEAR,
  Golem: GEAR,
  Clue: "M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12ZM14.5 14.5L20 20",
  Treasure: "M7 5h10l4 5-9 10L3 10ZM3 10h18M9 10l3 10 3-10",
  Food: "M12 8c-3-2-7 0-7 5 0 4 3 7 5 7 1 0 1-.5 2-.5s1 .5 2 .5c2 0 5-3 5-7 0-5-4-7-7-5ZM12 8c0-2 1-4 3-4",
  Blood: "M12 3c3 5 6 8 6 12a6 6 0 0 1-12 0c0-4 3-7 6-12Z",
};
export const CREST = "M12 3l7 2.5V12c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V5.5Z";

/** The emblem of the kind [name] says ("Incubator Token" says none), or null. */
export function kindEmblem(name: string): { kind: string; path: string } | null {
  const kind = name.split(" ").find((word) => word in EMBLEM);
  return kind ? { kind, path: EMBLEM[kind]! } : null;
}

/** The owner's choice: a token no real card shows, an engraved plate of its color with its kind's emblem. */
export function TokenPlate({ name, hue }: { name: string; hue: Hue }) {
  const emblem = kindEmblem(name);
  return (
    <span className={`bf-token-plate bf-plate-${hue}`}>
      <svg viewBox="0 0 24 24" data-emblem={emblem?.kind ?? "crest"}>
        <path d={emblem?.path ?? CREST} />
      </svg>
    </span>
  );
}
