// Spec 0185 (Phase 12 Standard 6 items 7, 10 and 11; Decision 50 D6, owner
// 2026-12-11) -- player sigils: what a player IS, on their plate, in the
// sigil family's look (the approved sheet's "Player sigils", round):
//
//   - an ice shield for "can't be targeted" (hexproof, shroud, protection on
//     the player: Leyline of Sanctity, True Believer, Teferi's Protection);
//   - a lock for "can't lose the game" (Platinum Angel, Angel's Grace);
//   - an ice heart with a bar for "life can't change" (Teferi's Protection),
//     on the plate for as long as it lasts (item 10);
//   - the crown and the initiative stay where they are, on the face picture
//     (spec 0086), and now explain themselves the same way.
//   - spec 0213 (Decision 87, Canvas 36 Q5): speed, the sheet's gauge with
//     its number in the corner; one more land each turn, a mountain with
//     "+1"; no maximum hand size, a hand of cards -- bone, left of the rest.
//   - spec 0220 (Decision 95 S3 A, Canvas 40): dungeons completed, a folded
//     map with the count in its corner, from the first dungeon finished; its
//     note names them. Read from the game's `dungeonsCompleted` (public).
//
// Pointing at any of them opens its note beside it (the card sigils' note,
// spec 0178): its name, what it means, and -- when the game says -- the card
// it comes from and how long. A click opens the player's tray list, which is
// the key: every player sigil with its card and how long.
//
// Read only from what the game sent (`states`, `designations`): never from a
// card's name or text, and a source the game does not link is never guessed
// (Standard 6 item 11).

import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { screenZoom, unzoomRect } from "./uiScale";
import type { PlayerState, Snapshot, SnapshotPlayer } from "../match";
import { popOutHolder } from "./PopOut";
import { NOTE_GAP, notePlace } from "./SigilParts";
import { SHIELD, type SigilRim } from "./sigils";
import { andList, numberWord } from "../words";

/** The plate's player sigils (left to right; the row stands right-aligned over the shield). */
export type PlateSigilId =
  "dungeons" | "noMaxHand" | "extraLand" | "speed" | "target" | "cantLose" | "lifeCantChange";
/** Every player sigil: the plate's and the face picture's. */
export type PlayerSigilId = PlateSigilId | "monarch" | "initiative";

// Spec 0213 (Canvas 36 Q5): the three new ones stand left of the others.
// Spec 0220 (Canvas 40 S3 A): dungeons completed first, at the left.
export const PLATE_ORDER: readonly PlateSigilId[] = [
  "dungeons",
  "noMaxHand",
  "extraLand",
  "speed",
  "target",
  "cantLose",
  "lifeCantChange",
];

interface PlayerSigilKind {
  rim: SigilRim;
  name: string;
  picture: ReactNode;
}

/** The sheet's pictures, on the 24 box, in the sigil's ink. */
export const PLAYER_SIGILS: Record<PlayerSigilId, PlayerSigilKind> = {
  target: {
    rim: "ice",
    name: "Can't be targeted",
    picture: (
      <>
        <path d={SHIELD} />
        <circle cx="12" cy="11.5" r="3.2" />
        <path d="M7.5 16.5l9-10" />
      </>
    ),
  },
  cantLose: {
    rim: "bone",
    name: "Can't lose the game",
    picture: (
      <>
        <rect x="5" y="10.5" width="14" height="10" rx="2" />
        <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
      </>
    ),
  },
  lifeCantChange: {
    rim: "ice",
    name: "Life can't change",
    picture: (
      <>
        <path d="M12 20s-7-4.4-7-9.8A4 4 0 0 1 12 7.8a4 4 0 0 1 7 2.4C19 15.6 12 20 12 20z" />
        <path d="M8.5 13h7" />
      </>
    ),
  },
  // Spec 0213: the sheet's gauge (sigil-catalog "Speed (1 to 4)").
  speed: {
    rim: "bone",
    name: "Speed",
    picture: (
      <>
        <path d="M3.5 17.5a8.5 8.5 0 1 1 17 0" />
        <path d="M12 17.5l4.5-5.5" />
      </>
    ),
  },
  extraLand: {
    rim: "bone",
    name: "More land plays",
    picture: (
      <>
        <path d="M2.5 19.5l7-12 4.5 7 2.5-3.5 5 8.5z" />
        <path d="M7.5 10.9l2-1.6 2 1.6" />
      </>
    ),
  },
  noMaxHand: {
    rim: "bone",
    name: "No maximum hand size",
    picture: (
      <>
        <rect x="3.5" y="6.5" width="9" height="13" rx="1.5" transform="rotate(-12 8 13)" />
        <rect x="11.5" y="5" width="9" height="13" rx="1.5" transform="rotate(10 16 11.5)" />
      </>
    ),
  },
  // Spec 0220 (Decision 95 S3 A): a folded map, its path dotted to a cross.
  dungeons: {
    rim: "bone",
    name: "Dungeons completed",
    picture: (
      <>
        <path d="M3 6.5l5.5-2 7 2 5.5-2v13l-5.5 2-7-2-5.5 2z" />
        <path d="M8.5 4.5v13M15.5 6.5v13" />
        <path d="M11 11.5l2 2M13 11.5l-2 2" />
      </>
    ),
  },
  monarch: {
    rim: "bone",
    name: "The monarch",
    picture: <path d="M3 18.5h18L19.5 7l-4.5 4.2L12 4.5l-3 6.7L4.5 7z" />,
  },
  initiative: {
    rim: "bone",
    name: "The initiative",
    picture: (
      <>
        <path d="M3 6l6-2.5 6 2.5 6-2.5v14.5l-6 2.5-6-2.5-6 2.5z" />
        <path d="M9 3.5v14.5M15 6v14.5" />
      </>
    ),
  },
};

/** Which plate sigil a state belongs to (dungeons completed are not a state: `dungeonsCompleted`). */
export function sigilOf(state: PlayerState): Exclude<PlateSigilId, "dungeons"> {
  if (state.kind === "cantLose") return "cantLose";
  if (state.kind === "lifeCantChange") return "lifeCantChange";
  if (state.kind === "speed" || state.kind === "extraLand" || state.kind === "noMaxHand")
    return state.kind;
  return "target";
}

/**
 * Spec 0213 -- the number in a plate sigil's corner: speed's ("2"), the
 * extra lands' ("+1"; "∞" for any number); none for the rest.
 */
export function cornerNumber(states: readonly PlayerState[]): string | null {
  const s = states[0];
  if (!s) return null;
  if (s.kind === "speed" && s.n) return String(s.n);
  if (s.kind === "extraLand") return s.what === "any" ? "∞" : `+${s.n ?? 1}`;
  return null;
}

/** Spec 0213 -- a sigil's title in its note: "Speed 2", "One more land each turn". */
export function sigilTitle(id: PlayerSigilId, states: readonly PlayerState[]): string {
  const s = states[0];
  if (id === "speed" && s?.n) return `Speed ${s.n}`;
  if (id === "extraLand" && s) {
    if (s.what === "any") return "Any number of lands each turn";
    return (s.n ?? 1) === 1
      ? "One more land each turn"
      : `${numberWord(s.n ?? 1)} more lands each turn`;
  }
  return PLAYER_SIGILS[id].name;
}

/**
 * The plate's sigils for [states], each with its states, in the plate's order;
 * spec 0220: and dungeons completed ([dungeons], one name per completion),
 * from the first one, with no states.
 */
export function plateSigils(
  states: readonly PlayerState[] | undefined,
  dungeons: readonly string[] = [],
): { id: PlateSigilId; states: PlayerState[] }[] {
  return PLATE_ORDER.flatMap((id): { id: PlateSigilId; states: PlayerState[] }[] => {
    if (id === "dungeons") return dungeons.length > 0 ? [{ id, states: [] }] : [];
    const mine = (states ?? []).filter((s) => sigilOf(s) === id);
    return mine.length > 0 ? [{ id, states: mine }] : [];
  });
}

/**
 * Spec 0220 (Decision 95 S3 A) -- the dungeons sigil's note: "Dungeons
 * completed: two", then who completed which ("You completed Tomb of
 * Annihilation." "Pat completed Lost Mine of Phandelver twice."), each dungeon
 * once, in the order first completed.
 */
export function dungeonNote(dungeons: readonly string[], who: Who): PlateNoteText {
  const counts = new Map<string, number>();
  for (const d of dungeons) counts.set(d, (counts.get(d) ?? 0) + 1);
  const named = [...counts].map(([name, n]) =>
    n === 1 ? name : n === 2 ? `${name} twice` : `${name} ${n} times`,
  );
  const said = `${who.you ? "You" : who.name} completed ${andList(named)}.`;
  return {
    id: "dungeons",
    title: `Dungeons completed: ${numberWord(dungeons.length)}`,
    lines: [said],
  };
}

/** Who the words are about: "you" (the viewer's own plate) or the player's name. */
export interface Who {
  /** The plate's player, as the words name them ("you" on your own). */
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
    // Spec 0213 (Decision 87, Canvas 36 Q5).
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

/** A note's words: the sigil's name, then each state's meaning and source, each once. */
export function plateNote(
  id: PlateSigilId,
  states: readonly PlayerState[],
  who: Who,
): PlateNoteText {
  const lines: string[] = [];
  for (const s of states) {
    for (const line of [meaning(s, who), sourceLine(s, who)]) {
      if (line && !lines.includes(line)) lines.push(line);
    }
  }
  return { id, title: sigilTitle(id, states), lines };
}

/** The monarch's and the initiative's notes (rules words: they never change). */
export function holderNote(kind: "monarch" | "initiative", who: Who): PlateNoteText {
  const them = who.you ? "you" : "them";
  const line =
    kind === "monarch"
      ? `${who.you ? "You draw" : `${who.name} draws`} a card at the end of ${who.you ? "your" : "their"} turn. Deal combat damage to ${them} to take it.`
      : `${who.you ? "You venture" : `${who.name} ventures`} into the Undercity each upkeep. Deal combat damage to ${them} to take it.`;
  return { id: kind, title: PLAYER_SIGILS[kind].name, lines: [line] };
}

export interface PlateNoteText {
  id: PlayerSigilId;
  title: string;
  lines: readonly string[];
}

/** One round player sigil, its picture in its rim. */
export function PlayerSigilFace({ id }: { id: PlayerSigilId }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PLAYER_SIGILS[id].picture}
    </svg>
  );
}

/** Pointing (mouse or pen; a touch has no pointing): which piece, and its note. */
export function usePlatePointing(): {
  pointed: { el: HTMLElement; note: PlateNoteText } | null;
  on: (note: PlateNoteText) => {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => void;
    onPointerLeave: (event: PointerEvent<HTMLElement>) => void;
    onFocus: (event: FocusEvent<HTMLElement>) => void;
    onBlur: (event: FocusEvent<HTMLElement>) => void;
  };
} {
  const [pointed, setPointed] = useState<{ el: HTMLElement; note: PlateNoteText } | null>(null);
  const leave = (el: HTMLElement) => setPointed((was) => (was && was.el === el ? null : was));
  return {
    pointed,
    on: (note) => ({
      onPointerEnter: (event) => {
        if (event.pointerType === "touch") return;
        setPointed({ el: event.currentTarget, note });
      },
      onPointerLeave: (event) => leave(event.currentTarget),
      // Spec 0234 (Decision 101 S2 A) -- the Tab key's focus shows the note too,
      // as on every other control with the game's note (a click's focus does not).
      onFocus: (event) => {
        const el = event.currentTarget;
        if (focusByKey(el)) setPointed({ el, note });
      },
      onBlur: (event) => leave(event.currentTarget),
    }),
  };
}

/** Focus by the Tab key (`:focus-visible`), as the white ring shows it. */
export function focusByKey(el: HTMLElement): boolean {
  try {
    return el.matches(":focus-visible");
  } catch {
    return el.ownerDocument.documentElement.dataset["focusBy"] === "key";
  }
}

/**
 * Where a plate note stands: beside the whole plate (never over its name or
 * life), level with the sigil, and wholly on the screen -- a sigil at the top
 * of the far plate would put a centred note's top off it (the 0185 shot).
 * [noteH] is the note's height before scaling (0 until measured).
 */
export function plateNotePlace(
  sigil: DOMRect,
  plate: DOMRect | null,
  layer: DOMRect,
  noteH: number,
): CSSProperties {
  const beside = plate ? new DOMRect(plate.left, sigil.top, plate.width, sigil.height) : sigil;
  const place = notePlace(beside, layer);
  const scale = Math.max(1, layer.height / 1080);
  const half = (noteH * scale) / 2;
  const edge = NOTE_GAP * scale;
  const top = Math.min(Math.max(Number(place.top), half + edge), layer.height - half - edge);
  return { ...place, top };
}

/** The note, beside its plate, through the pop-out layer (spec 0178's note). */
export function PlateNote({ anchor, note }: { anchor: HTMLElement; note: PlateNoteText }) {
  const [style, setStyle] = useState<CSSProperties | null>(null);
  const self = useRef<HTMLDivElement | null>(null);
  const holder = popOutHolder(anchor);
  useLayoutEffect(() => {
    if (!holder) return;
    const plate = anchor.closest(".gs-seat");
    // Spec 0212 -- in the screen's own units (its zoom undone).
    const z = screenZoom(holder);
    const next = plateNotePlace(
      unzoomRect(anchor.getBoundingClientRect(), z),
      plate ? unzoomRect(plate.getBoundingClientRect(), z) : null,
      unzoomRect(holder.getBoundingClientRect(), z),
      self.current?.offsetHeight ?? 0,
    );
    setStyle((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  }, [anchor, holder, note, style]);
  if (!holder || !style) return null;
  return createPortal(
    <div
      ref={self}
      className="bf-sigil-note gs-player-note"
      data-player-note={note.id}
      style={style}
      role="tooltip"
    >
      <span
        className={`gs-psigil gs-psigil-big bf-rim-${PLAYER_SIGILS[note.id].rim}`}
        aria-hidden="true"
      >
        <PlayerSigilFace id={note.id} />
      </span>
      <span className="bf-sigil-note-words">
        <b>{note.title}</b>
        {note.lines.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </span>
    </div>,
    holder,
  );
}

/**
 * The plate's sigils, along its top edge above the life shield: each round,
 * pointing opens its note, a click opens the tray list (the key).
 */
export function PlateSigils({
  player,
  who,
  onOpenKey,
}: {
  player: SnapshotPlayer;
  who: Who;
  onOpenKey: () => void;
}) {
  const { pointed, on } = usePlatePointing();
  const sigils = plateSigils(player.states, player.dungeonsCompleted);
  if (sigils.length === 0) return null;
  return (
    <span className="gs-plate-sigils" data-seat={player.seat}>
      {sigils.map(({ id, states }) => {
        const dungeons = id === "dungeons";
        const note = dungeons
          ? dungeonNote(player.dungeonsCompleted, who)
          : plateNote(id, states, who);
        // Spec 0220 -- the dungeons' count in the corner, from one.
        const corner = dungeons ? String(player.dungeonsCompleted.length) : cornerNumber(states);
        return (
          <button
            type="button"
            key={id}
            className={`gs-psigil bf-rim-${PLAYER_SIGILS[id].rim}`}
            data-player-sigil={id}
            aria-label={`${note.title}. ${note.lines.join(" ")}`}
            onClick={onOpenKey}
            {...on(note)}
          >
            <PlayerSigilFace id={id} />
            {/* Spec 0213 -- speed's number, the extra lands' "+1", in the sigil's corner. */}
            {corner && (
              <span className="gs-psigil-n" aria-hidden="true">
                {corner}
              </span>
            )}
          </button>
        );
      })}
      {pointed && <PlateNote anchor={pointed.el} note={pointed.note} />}
    </span>
  );
}

/**
 * The tray list's key (D6): every player sigil this player has, with its
 * picture, name, and where it came from and how long ("Can't be targeted:
 * from Leyline of Sanctity, while it stays"); the monarch and the initiative
 * until combat damage takes them.
 */
export function SigilKey({ player, who }: { player: SnapshotPlayer; who: Who }) {
  const rows: { id: PlayerSigilId; key: string; words: string; title?: string }[] = [];
  // Spec 0220 -- dungeons completed, named.
  if (player.dungeonsCompleted.length > 0) {
    const note = dungeonNote(player.dungeonsCompleted, who);
    rows.push({ id: "dungeons", key: "dungeons", words: note.lines[0]!, title: note.title });
  }
  for (const { id, states } of plateSigils(player.states)) {
    for (const s of states) {
      const long = howLong(s, who);
      const where = s.from ? `from ${s.from}${long ? `, ${long}` : ""}` : null;
      const what = meaning(s, who);
      const key = `${id}:${s.kind}:${s.from ?? ""}:${s.how ?? ""}`;
      if (rows.some((r) => r.key === key)) continue;
      rows.push({
        id,
        key,
        words: where ? `${what} ${capital(where)}.` : what,
        title: sigilTitle(id, [s]),
      });
    }
  }
  const held = (["monarch", "initiative"] as const).filter((d) => player.designations.includes(d));
  for (const kind of held) {
    rows.push({
      id: kind,
      key: kind,
      words: `${holderNote(kind, who).lines[0]} Until someone deals combat damage to ${who.you ? "you" : who.name}.`,
    });
  }
  if (rows.length === 0) return null;
  return (
    <section className="gs-sigil-key" aria-label="Player sigils">
      <h3 className="gs-status-sec">On {who.you ? "you" : who.name}</h3>
      {rows.map((r) => (
        <div key={r.key} className="gs-sigil-key-row" data-key-sigil={r.id}>
          <span className={`gs-psigil bf-rim-${PLAYER_SIGILS[r.id].rim}`} aria-hidden="true">
            <PlayerSigilFace id={r.id} />
          </span>
          <p>
            <b>{r.title ?? PLAYER_SIGILS[r.id].name}</b> {r.words}
          </p>
        </div>
      ))}
    </section>
  );
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** For a screen reader: "can't be targeted and can't lose the game". */
export function plateSaid(
  states: readonly PlayerState[] | undefined,
  dungeons: readonly string[] = [],
): string {
  return andList(
    plateSigils(states, dungeons).map(({ id }) => PLAYER_SIGILS[id].name.toLowerCase()),
  );
}
