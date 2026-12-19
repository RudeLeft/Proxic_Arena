// Spec 0250 (Phase 12 Decision 115, Canvas 47; owner 2026-12-19) -- every mark
// a player has, in ONE ordered list: what they count, the titles they hold and
// the rules on them. The plate's rows and the player's list (PlateRows.tsx)
// both read it, so a mark is the same name, picture, number and place in both.
//
// Everything is what the game sent (counters, designations, the command zone,
// states, sticker sheets): never read off a card's name or text, and a source
// the game does not link is never guessed (Standard 6 item 11).

import type { ReactNode } from "react";
import type {
  CommandWords,
  PlayerState,
  Snapshot,
  SnapshotCard,
  SnapshotEmblem,
  SnapshotPlayer,
  StackEntry,
} from "../match";
import { andList, capital, countWords, numberWord, timesWord } from "../words";
import { rulesLines } from "./closeUpLines";
import { COLOUR } from "./colours";
import { POISON_DROP_PATH } from "./iconPaths";
import { COUNT_LOOK, CROWN, INITIATIVE, countKind } from "./playerMarks";
import { SHIELD, type SigilRim } from "./sigils";

/**
 * The one order (Decision 115): counts, then titles, then rules. A kind the
 * game names that has no place here of its own is "other" (a counter) or
 * "thing" (a command-zone piece), each with the plain tile.
 */
const ORDER = [
  "poison",
  "rad",
  "energy",
  "experience",
  "ticket",
  "other",
  "ring",
  "speed",
  "coolness",
  "monarch",
  "initiative",
  "blessing",
  "dungeon",
  "emblem",
  "thing",
  "curse",
  "stickers",
  "target",
  "cantLose",
  "lifeCantChange",
  "prevent",
  "extraLand",
  "noMaxHand",
] as const;
export type MarkKind = (typeof ORDER)[number];

/** The list's three parts; a kind's is where it stands in the order. */
export type MarkGroup = "counts" | "titles" | "rules";
export function groupOf(kind: MarkKind): MarkGroup {
  const at = ORDER.indexOf(kind);
  return at < ORDER.indexOf("monarch")
    ? "counts"
    : at < ORDER.indexOf("target")
      ? "titles"
      : "rules";
}

/** Which marks keep a row when there are too many: the ones that change what you do first. */
const KEEP: readonly MarkKind[] = [
  "poison",
  "cantLose",
  "target",
  "monarch",
  "initiative",
  "energy",
  "rad",
  "curse",
  "emblem",
  "prevent",
  "lifeCantChange",
  "ring",
  "speed",
  "dungeon",
  "experience",
  "ticket",
  "other",
  "thing",
  "stickers",
  "coolness",
  "blessing",
  "extraLand",
  "noMaxHand",
];

/** Violet hurts you, ice protects you, bone is the rest; never gold (gold means "you can click this"). */
export function rimOf(kind: MarkKind): SigilRim {
  if (kind === "poison" || kind === "rad" || kind === "curse") return "violet";
  if (kind === "target" || kind === "cantLose" || kind === "lifeCantChange" || kind === "prevent")
    return "ice";
  return "bone";
}

export interface PlateMark {
  kind: MarkKind;
  /** Its own name among the player's marks ("emblem:card:12"). */
  key: string;
  /** Its name on the row. */
  name: string;
  /** Its number, as shown ("7", "60%", "+1"). */
  n?: string | undefined;
  /** What it means for this player, a sentence each. */
  lines: readonly string[];
  /** A card's picture in the tile (an emblem's planeswalker, a Curse), when it has one. */
  art?: string | null | undefined;
  /** The card it is, or is made by: its trigger rises from here. */
  card?: string | undefined;
  /** A trigger of its own waits on the stack. */
  hot?: boolean | undefined;
  /** The dungeon's rooms, while they are in one. */
  rooms?: CommandWords["rooms"];
}

// --- the pictures ---------------------------------------------------------------

/** A count's picture (a 24 x 24 box, centred on 0) on the tile's emblem box. */
const count = (kind: string) => {
  const look = COUNT_LOOK[kind] ?? COUNT_LOOK["other"]!;
  return (
    <g transform="translate(12 12) scale(.92)" style={{ fill: look.col, stroke: "none" }}>
      {look.pic}
    </g>
  );
};
const line = (picture: ReactNode) => <g className="s">{picture}</g>;

/** Each kind's picture, on the sigil tile's 24-unit emblem box. */
export const MARK_PICTURES: Record<Exclude<MarkKind, "dungeon" | "emblem" | "curse">, ReactNode> = {
  poison: (
    <path
      style={{ fill: COLOUR.green83b, stroke: "none" }}
      transform="translate(12 13.4) scale(1.15)"
      d={POISON_DROP_PATH}
    />
  ),
  rad: count("rad"),
  energy: count("energy"),
  experience: count("experience"),
  ticket: count("ticket"),
  other: count("other"),
  thing: count("other"),
  ring: count("ring"),
  blessing: count("blessing"),
  speed: line(
    <>
      <path d="M3.5 17.5a8.5 8.5 0 1 1 17 0" />
      <path d="M12 17.5l4.5-5.5" />
    </>,
  ),
  // Sunglasses: Rainbow Dash's own word for it.
  coolness: line(
    <path d="M2.5 9h19M4 9c0 5 1.5 6.5 4 6.5S11.5 14 11.5 9M12.5 9c0 5 1.5 6.5 4 6.5S20 14 20 9" />,
  ),
  monarch: (
    <svg x="1" y="1" width="22" height="22" viewBox="0 0 28 22">
      {CROWN}
    </svg>
  ),
  initiative: (
    <svg x="1" y="1" width="22" height="22" viewBox="0 0 24 28">
      {INITIATIVE}
    </svg>
  ),
  stickers: line(
    <>
      <path d="M4 4h16v10l-6 6H4z" />
      <path d="M20 14h-6v6" />
      <path d="M8 9.5h.1M14 9.5h.1M8 13c1.2 1.5 3 1.8 4.5 1" />
    </>,
  ),
  target: line(
    <>
      <path d={SHIELD} />
      <circle cx="12" cy="11.5" r="3.2" />
      <path d="M7.5 16.5l9-10" />
    </>,
  ),
  cantLose: line(
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </>,
  ),
  lifeCantChange: line(
    <>
      <path d="M12 20s-7-4.4-7-9.8A4 4 0 0 1 12 7.8a4 4 0 0 1 7 2.4C19 15.6 12 20 12 20z" />
      <path d="M8.5 13h7" />
    </>,
  ),
  prevent: line(
    <>
      <path d={SHIELD} />
      <path d="M12 7v6.5M9 11l3 3 3-3" />
    </>,
  ),
  extraLand: line(
    <>
      <path d="M2.5 19.5l7-12 4.5 7 2.5-3.5 5 8.5z" />
      <path d="M7.5 10.9l2-1.6 2 1.6" />
    </>,
  ),
  noMaxHand: line(
    <>
      <rect x="3.5" y="6.5" width="9" height="13" rx="1.5" transform="rotate(-12 8 13)" />
      <rect x="11.5" y="5" width="9" height="13" rx="1.5" transform="rotate(10 16 11.5)" />
    </>,
  ),
};

// --- the words ------------------------------------------------------------------

/** Who the words are about: "you" (the viewer's own plate) or the player's name. */
export interface Who {
  name: string;
  you: boolean;
  /** Each seat's name, for "until Pat's next turn". */
  names: Readonly<Record<number, string>>;
  /** The viewer's seat (none for a spectator): "until your next turn". */
  viewer: number | null;
}

/** [player]'s words, for this board's viewer ([mine]: the viewer's own plate). */
export function plateWho(board: Snapshot, player: SnapshotPlayer, mine: boolean): Who {
  return {
    name: player.name,
    you: mine && !board.spectator,
    names: Object.fromEntries(board.players.map((p) => [p.seat, p.name])),
    viewer: board.spectator ? null : board.seat,
  };
}

/** How long, in words, or null when the game did not say. */
export function howLong(state: PlayerState, who: Who): string | null {
  switch (state.how) {
    case "while":
      return "while it stays";
    case "eot":
      return "until end of turn";
    case "game":
      return "for the rest of the game";
    case "nextTurn":
      if (state.until === undefined) return null;
      return state.until === who.viewer
        ? "until your next turn"
        : `until ${who.names[state.until] ?? "that player"}'s next turn`;
    default:
      return null;
  }
}

/** "From Leyline of Sanctity, while it stays." -- or null when the game links no card. */
export function sourceLine(state: PlayerState, who: Who): string | null {
  if (!state.from) return null;
  const long = howLong(state, who);
  return `From ${state.from}${long ? `, ${long}` : ""}.`;
}

/** What one state means, for [who]. */
export function meaning(state: PlayerState, who: Who): string {
  const them = who.you ? "you" : who.name;
  const their = who.you ? "Your" : `${who.name}'s`;
  switch (state.kind) {
    case "hexproof":
      // Hexproof is against the player's opponents: on the other player's
      // plate that is you; a spectator is nobody's opponent.
      return `Spells and abilities ${who.you ? "your opponents" : who.viewer !== null ? "you" : `${who.name}'s opponents`} control can't target ${them}.`;
    case "shroud":
      return `Spells and abilities can't target ${them}.`;
    case "protection":
      return state.what === "everything" || !state.what
        ? `Protection from everything: nothing can target ${them}, and all damage to ${them} is prevented.`
        : `Protection from ${state.what}: it can't target ${them}, and its damage to ${them} is prevented.`;
    case "cantLose":
      return `${who.you ? "You" : who.name} can't lose the game.`;
    case "lifeCantChange":
      return `${their} life total can't change.`;
    case "speed":
      return (state.n ?? 0) >= 4
        ? `${who.you ? "You are" : `${who.name} is`} at max speed: abilities that say "Max speed" work.`
        : `Goes up once each of ${who.you ? "your" : "their"} turns when an opponent loses life. Max speed is 4.`;
    case "extraLand": {
      const may = who.you ? "You may" : `${who.name} may`;
      const turns = `on each of ${who.you ? "your" : "their"} turns`;
      if (state.what === "any") return `${may} play any number of lands ${turns}.`;
      const n = state.n ?? 1;
      return n === 1
        ? `${may} play an extra land ${turns}.`
        : `${may} play ${n} extra lands ${turns}.`;
    }
    case "noMaxHand":
      return `${who.you ? "You have" : `${who.name} has`} no maximum hand size.`;
  }
}

/** The states that are one mark: each one's meaning and source, each sentence once. */
function stateLines(states: readonly PlayerState[], who: Who): string[] {
  const all = states.flatMap((s) => [meaning(s, who), sourceLine(s, who)]);
  return [...new Set(all.filter((l): l is string => l !== null))];
}

function stateKind(state: PlayerState): MarkKind {
  return state.kind === "hexproof" || state.kind === "shroud" || state.kind === "protection"
    ? "target"
    : state.kind;
}

const STATE_NAMES: Partial<Record<MarkKind, string>> = {
  target: "Can't be targeted",
  cantLose: "Can't lose",
  lifeCantChange: "Life can't change",
  speed: "Speed",
  extraLand: "More lands",
  noMaxHand: "No hand limit",
};

/** A counter's words: what its number is for. */
function counterLines(kind: MarkKind, name: string, n: number, who: Who): string[] {
  const you = who.you;
  switch (kind) {
    case "poison":
      return [`${n} of 10. At 10 ${you ? "you lose" : `${who.name} loses`} the game.`];
    case "rad":
      return [
        `At the start of ${you ? "your" : "their"} first main phase, ${you ? "you mill" : `${who.name} mills`} that many cards, and ${you ? "lose" : "loses"} 1 life and a rad counter for each nonland card milled.`,
      ];
    case "energy":
      return [`${n} to spend.`];
    case "experience":
      return ["Cards that use experience counters count them."];
    case "ticket":
      return [`${n} to spend on ability and size stickers.`];
    default:
      return [`${capital(countWords(n, `${name.toLowerCase()} counter`))}.`];
  }
}

const COUNT_NAMES: Partial<Record<MarkKind, string>> = {
  poison: "Poison",
  rad: "Rad",
  energy: "Energy",
  experience: "Experience",
  ticket: "Tickets",
};

/** The Ring's four abilities (rule 701.54c), earned one per temptation. */
export const RING_WORDS = [
  "Your Ring-bearer is legendary and can't be blocked by creatures with greater power.",
  "Whenever your Ring-bearer attacks, draw a card, then discard a card.",
  "Whenever your Ring-bearer becomes blocked by a creature, that creature's controller sacrifices it at end of combat.",
  "Whenever your Ring-bearer deals combat damage to a player, each opponent loses 3 life.",
];

/** "Prevent the next 3 damage to Bob this turn" ("to you" on your own plate). */
export function preventWords(n: number, who: Who): string {
  return `Prevent the next ${n} damage to ${who.you ? "you" : who.name} this turn.`;
}

/** The monarch's and the initiative's rules (they never change). */
function holderLine(kind: "monarch" | "initiative", who: Who): string {
  const them = who.you ? "you" : "them";
  return kind === "monarch"
    ? `${who.you ? "You draw" : `${who.name} draws`} a card at the end of ${who.you ? "your" : "their"} turn. Deal combat damage to ${them} to take it.`
    : `${who.you ? "You venture" : `${who.name} ventures`} into the Undercity each upkeep. Deal combat damage to ${them} to take it.`;
}

/** "You completed Tomb of Annihilation and Lost Mine of Phandelver twice." */
export function completedLine(dungeons: readonly string[], who: Who): string {
  const times = new Map<string, number>();
  for (const d of dungeons) times.set(d, (times.get(d) ?? 0) + 1);
  const named = [...times].map(([name, n]) => (n === 1 ? name : `${name} ${timesWord(n)}`));
  return `${who.you ? "You" : who.name} completed ${andList(named)}.`;
}

/** "Emblem — Liliana, Defiant Necromancer" is named "Liliana emblem". */
const EMBLEM = /^Emblem\s*[—–-]\s*(.+)$/;
/** "Undercity (room: Lost Well)". */
const ROOM = /^(.+?) \(room: (.+)\)$/;

/** "{R} 2 from Mountain and Mountain": each colour floating, and the cards that made it when known. */
export function manaLines(
  player: Pick<SnapshotPlayer, "manaPool" | "manaFrom">,
  nameOf: (id: string) => string | undefined,
): string[] {
  return Object.entries(player.manaPool).flatMap(([colour, n]) => {
    const from = (player.manaFrom ?? [])
      .filter((run) => run.colour === colour)
      .map((run) => run.from && nameOf(run.from));
    return n > 0 && from.length > 0 && from.every((name) => name !== undefined && name !== "")
      ? [`{${colour}} ${n} from ${andList(from as string[])}.`]
      : [];
  });
}

/** Where the dungeon is, and what its next rooms do. */
function dungeonLines(name: string, rooms: NonNullable<CommandWords["rooms"]>): string[] {
  const here = rooms.find((r) => r.here);
  if (!here) return [`${name}.`];
  const next = rooms.filter((r) => here.next.includes(r.name));
  return [
    `${name}, in ${here.name}.`,
    next.length === 0
      ? "The last room: the next venture completes it."
      : `Next: ${next.map((r) => `${r.name} (${r.says.replace(/\.$/, "")})`).join(" or ")}.`,
  ];
}

/** The poison counters the game says a player has. */
export function poisonOf(player: Pick<SnapshotPlayer, "counters">): number {
  return player.counters.find((c) => c.name.toUpperCase() === "POISON")?.count ?? 0;
}

// --- the list -------------------------------------------------------------------

/** What a player's marks are read from. */
export interface MarkFacts {
  player: SnapshotPlayer;
  who: Who;
  /** The poison shown now (it steps up as each hit lands). */
  poison: number;
  /** The "prevent the next N" shown now (it steps down as a hit is stopped). */
  prevent: number;
  emblems: readonly SnapshotEmblem[];
  /** The Curses (Auras) on this player. */
  curses: readonly SnapshotCard[];
  /** The triggers waiting on the stack. */
  triggers: readonly StackEntry[];
}

/** Every mark [player] has, in the one order. */
export function plateMarks(facts: MarkFacts): PlateMark[] {
  const { player, who, triggers } = facts;
  const marks: PlateMark[] = [];
  for (const c of player.counters) {
    const known = countKind(c.name) as MarkKind;
    const name = c.name.replaceAll("_", " ");
    const n = known === "poison" ? facts.poison : c.count;
    marks.push({
      kind: known,
      key: known === "other" ? `other:${c.name}` : known,
      name: COUNT_NAMES[known] ?? `${capital(name.toLowerCase())} counters`,
      n: String(n),
      lines: counterLines(known, name, n, who),
    });
  }
  // Counters all taken away by a hit still to show: the row goes when its number does.
  if (facts.poison > 0 && !marks.some((m) => m.kind === "poison"))
    marks.push({
      kind: "poison",
      key: "poison",
      name: "Poison",
      n: String(facts.poison),
      lines: counterLines("poison", "poison", facts.poison, who),
    });
  if (player.ringTempted > 0)
    marks.push({
      kind: "ring",
      key: "ring",
      name: "The Ring",
      n: String(player.ringTempted),
      lines: [`It has tempted ${who.you ? "you" : who.name} ${timesWord(player.ringTempted)}.`],
      card: player.commandIds?.[player.command.indexOf("The Ring")],
    });
  if (player.coolness)
    marks.push({
      kind: "coolness",
      key: "coolness",
      name: "Coolness",
      n: `${player.coolness}%`,
      lines: [
        `Each attack by a creature of ${who.you ? "yours" : "theirs"} with flying or haste makes ${who.you ? "you" : "them"} 20% cooler. At 100%, Sonic Rainboom is ready.`,
      ],
    });
  for (const kind of ["monarch", "initiative"] as const)
    if (player.designations.includes(kind))
      marks.push({
        kind,
        key: kind,
        name: capital(kind),
        lines: [holderLine(kind, who)],
        hot: triggers.some((s) => s.from === kind && s.controller === player.seat),
      });
  if (player.designations.includes("city's blessing"))
    marks.push({
      kind: "blessing",
      key: "blessing",
      name: "City's blessing",
      lines: [
        `${who.you ? "Yours" : "Theirs"} for the rest of the game: cards with ascend count it.`,
      ],
    });
  const completed = player.dungeonsCompleted;
  let inDungeon = false;
  player.command.forEach((thing, i) => {
    if (thing === "The Ring") return;
    const sent = player.commandWords?.[i];
    const said = sent?.name && thing.startsWith(sent.name) ? sent : undefined;
    const card = player.commandIds?.[i];
    const hot = card !== undefined && triggers.some((s) => s.source === card);
    if (said?.rooms && said.rooms.length > 0) {
      inDungeon = true;
      marks.push({
        kind: "dungeon",
        key: "dungeon",
        name: "Dungeon",
        n: completed.length > 0 ? String(completed.length) : undefined,
        lines: [
          ...dungeonLines(ROOM.exec(thing)?.[1] ?? thing, said.rooms),
          ...(completed.length > 0 ? [completedLine(completed, who)] : []),
        ],
        rooms: said.rooms,
        card,
        hot,
      });
      return;
    }
    const emblem = EMBLEM.exec(thing)?.[1]?.trim();
    const made = emblem ? facts.emblems.find((e) => e.id === card) : undefined;
    marks.push({
      kind: emblem ? "emblem" : "thing",
      key: `${emblem ? "emblem" : "thing"}:${card ?? `${i}:${thing}`}`,
      name: emblem ? `${emblem.split(",")[0]!.trim()} emblem` : thing,
      lines: said?.says ? [said.says] : emblem ? [`${emblem}'s emblem.`] : [],
      art: made?.crop ?? made?.art,
      card,
      hot,
    });
  });
  if (completed.length > 0 && !inDungeon)
    marks.push({
      kind: "dungeon",
      key: "dungeon",
      name: "Dungeon",
      n: String(completed.length),
      lines: [completedLine(completed, who)],
    });
  for (const card of facts.curses)
    marks.push({
      kind: "curse",
      key: `curse:${card.id}`,
      name: card.name,
      lines: [`On ${who.you ? "you" : who.name}.`, ...rulesLines(card)],
      art: card.crop ?? card.art,
      hot: triggers.some((s) => s.source === card.id),
    });
  const sheets = player.stickerSheets ?? [];
  if (sheets.length > 0) {
    const used = sheets.flatMap((s) => s.stickers).filter((s) => s.used).length;
    marks.push({
      kind: "stickers",
      key: "stickers",
      name: "Stickers",
      lines: [
        `${who.you ? "Your" : `${who.name}'s`} sticker sheets: ${used === 0 ? "none" : numberWord(used)} used so far.`,
      ],
    });
  }
  const states = new Map<MarkKind, PlayerState[]>();
  for (const s of player.states ?? []) {
    const kind = stateKind(s);
    states.set(kind, [...(states.get(kind) ?? []), s]);
  }
  for (const [kind, list] of states) {
    const first = list[0]!;
    marks.push({
      kind,
      key: kind,
      name: STATE_NAMES[kind]!,
      n:
        kind === "speed"
          ? first.n
            ? String(first.n)
            : undefined
          : kind === "extraLand"
            ? first.what === "any"
              ? "∞"
              : `+${first.n ?? 1}`
            : undefined,
      lines: stateLines(list, who),
    });
  }
  if (facts.prevent > 0)
    marks.push({
      kind: "prevent",
      key: "prevent",
      name: "Prevent damage",
      n: String(facts.prevent),
      lines: [preventWords(facts.prevent, who)],
    });
  // A stable sort: two of a kind (two emblems, two Curses) stand as the game has them.
  return marks.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

/** Rows a plate has room for: one fewer while mana floats. "See all" takes one of them. */
export const ROWS = 6;

/** The marks with a row of their own, and how many stand behind "See all". */
export function rowsOf(
  marks: readonly PlateMark[],
  room: number,
): { rows: readonly PlateMark[]; more: number } {
  if (marks.length <= room) return { rows: marks, more: 0 };
  const kept = new Set(
    [...marks].sort((a, b) => KEEP.indexOf(a.kind) - KEEP.indexOf(b.kind)).slice(0, room - 1),
  );
  return { rows: marks.filter((m) => kept.has(m)), more: marks.length - kept.size };
}
