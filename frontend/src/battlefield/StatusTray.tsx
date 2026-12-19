// Spec 0038 -- each player's status tray: floating mana, counters, held
// markers and the command zone, in one row beside the player's plate.
// Phase 9 W-21 (Amendment 18, owner 2026-11-05) -- its list:
//
//   - the row uses SHORT names ("Liliana emblem", "Undercity · Secret
//     Entrance", "The Ring ×2"), and always shows at least one thing --
//     never a lone "+N";
//   - a click on a marker, a command-zone chip or "+N" opens ONE list,
//     beside the tray (left of the right-hand column, pointing at it), so
//     it never covers the turn steps, the action button or a plate;
//   - the list says names AND what they do: a held marker's rule in plain
//     words, an emblem's and a dungeon room's words from the game, the
//     Ring's four abilities with the ones earned lit;
//   - Esc, a click anywhere else or the chip again closes it; opening one
//     player's list closes the other's; Space or Peek fades it.

//
// Spec 0086 (owner 2026-11-13, canvas gaps-players-1113) -- the row as
// pictures: energy, experience, rad and tickets are round badges whose
// numbers step with a rising +N/-N (7 B); the city's blessing and the Ring's
// count are badges too (Amendment 1); a dungeon is a small map card whose
// marker steps room to room; an emblem is a square tile with its
// planeswalker's picture (8). The monarch and the initiative are on the face
// picture now (playerMarks.tsx FaceMarks), and still in the list. A mana
// chip's count steps up as each ball lands (11 A, poolHeld.ts).

import { sameProps } from "./sameProps";
import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { CommandWords, Snapshot, SnapshotEmblem } from "../match";
import { PeekFoot, WindowButton, WindowShell } from "./GameWindow";
import { useKeyOwner } from "./keys";
import { ESCAPE_ORDER } from "./layers";
import { PopOut } from "./PopOut";
import { ManaText, symbolUrl } from "./ManaCost";
import { CountBadge, COUNT_LOOK, countKind, DungeonMap, EmblemTile } from "./playerMarks";
import { reducedMotion } from "./reducedMotion";
import { heldPool, poolKey, usePoolHeld } from "./poolHeld";
import { paced } from "./motion";
import {
  andList,
  capitalNumber,
  countWords as nounCount,
  numberWord,
  symbolWords,
  timesWord,
} from "../words";
import { SigilKey, type Who } from "./PlayerSigils";
import { DROP, EASE, T } from "./lookValues";

type Player = Snapshot["players"][number];

/** Spec 0038 — floating mana in WUBRG order, then colourless. */
const MANA_ORDER = ["W", "U", "B", "R", "G", "C"] as const;
/** Spec 0038 — a tray's one row, in the rail's units: 216 less padding. */
const TRAY_ROOM = 198;
const TRAY_GAP = 6;
/** About how wide an item is drawn, from its words: a chip's padding,
 * border and dot, then ~6.6 per letter at the chips' size. */
const itemWidth = (text: string, dot: boolean) => 16 + (dot ? 12 : 0) + text.length * 6.6;
/** Spec 0086 -- a badge, a map card and an emblem tile, as game.css draws them. */
const BADGE_W = 26;
const MAP_CARD_W = 53;
const EMBLEM_W = 24;
/**
 * "three energy", "one experience counter", "two tickets": a badge's words
 * (spec 0113, W1-119: in words; a counter the tray has no look for is a
 * counter, its name as players say it: "two charge counters").
 */
function countWords(name: string, count: number): string {
  const kind = countKind(name);
  const look = COUNT_LOOK[kind];
  if (!look || kind === "other") {
    return nounCount(count, `${name.replaceAll("_", " ").toLowerCase()} counter`);
  }
  return `${numberWord(count)} ${count === 1 ? look.one : look.many}`;
}
/** "monarch" → "Monarch": Forge names a designation in lower case. */
const titled = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * W-21 -- a held marker's rule, in plain words. The rules' own, not a
 * card's: they never change.
 */
export const HELD_WORDS: Record<string, string> = {
  monarch: "You draw a card at the end of your turn. Combat damage to you takes it.",
  initiative: "Venture into the Undercity each upkeep. Combat damage to you takes it.",
  "city's blessing": "Yours for the rest of the game: cards with ascend count it.",
};

/** Spec 0242 (Decision 105 S6 A) -- "60% cool", and what it means: Rainbow Dash's own rule. */
const coolWords = (percent: number) => `${percent}% cool`;
const coolnessSays = (yours: boolean) =>
  `Each attack by a creature of ${yours ? "yours" : "theirs"} with flying or haste makes ${yours ? "you" : "them"} 20% cooler. At 100%, Sonic Rainboom is ready.`;

/** W-21 -- the Ring's four abilities (rule 701.54c), earned one per temptation. */
export const RING_WORDS = [
  "Your Ring-bearer is legendary and can't be blocked by creatures with greater power.",
  "Whenever your Ring-bearer attacks, draw a card, then discard a card.",
  "Whenever your Ring-bearer becomes blocked by a creature, that creature's controller sacrifices it at end of combat.",
  "Whenever your Ring-bearer deals combat damage to a player, each opponent loses 3 life.",
];

/** "Emblem — Liliana, Defiant Necromancer" → "Liliana emblem"; "Undercity (room: Lost Well)" → "Undercity · Lost Well". */
export function shortName(thing: string): string {
  const emblem = /^Emblem\s*[—–-]\s*(.+)$/.exec(thing);
  if (emblem) return `${emblem[1]!.split(",")[0]!.trim()} emblem`;
  const room = /^(.+?) \(room: (.+)\)$/.exec(thing);
  if (room) return `${room[1]} · ${room[2]}`;
  return thing;
}

/** "Emblem — Liliana, Defiant Necromancer" → "Liliana, Defiant Necromancer's emblem". */
function fullName(thing: string): string {
  const emblem = /^Emblem\s*[—–-]\s*(.+)$/.exec(thing);
  if (emblem) return `${emblem[1]!.trim()}'s emblem`;
  const room = /^(.+?) \(room: (.+)\)$/.exec(thing);
  if (room) return room[1]!;
  return thing;
}

/** Spec 0113 (W1-280) -- the floating mana, said: "two red and one green". */
export function poolWords(pool: Record<string, number>): string {
  return andList(
    Object.entries(pool)
      .filter(([, n]) => n > 0)
      .map(([colour, n]) => `${numberWord(n)} ${symbolWords(colour)}`),
  );
}

// One list open on the whole page: opening one player's closes the other's.
let openSeat: number | null = null;
const openWatchers = new Set<() => void>();
function setOpenSeat(seat: number | null) {
  if (seat === openSeat) return;
  openSeat = seat;
  for (const watcher of openWatchers) watcher();
}
/** Spec 0185 -- a plate sigil's click opens its player's list (the key). */
export function openStatusList(seat: number) {
  setOpenSeat(seat);
}
const watchOpen = (watcher: () => void) => {
  openWatchers.add(watcher);
  return () => openWatchers.delete(watcher);
};

/** Spec 0038 + W-21 -- a player's status tray and its list. */
function StatusTrayView({
  player,
  side,
  who,
  spectating = false,
  emblems = [],
  artUrl,
}: {
  player: Player;
  side: "opponent" | "viewer";
  /** Spec 0185 -- who its key's words are about, and to whom. */
  who?: Who | undefined;
  /** Spec 0067 -- a spectator's tray: nobody's "you". */
  spectating?: boolean;
  /** Spec 0086 -- the board's emblems, each with the card that made it (its picture). */
  emblems?: readonly SnapshotEmblem[];
  artUrl?: (art: string) => string;
}) {
  const open =
    useSyncExternalStore(
      watchOpen,
      () => openSeat,
      () => null,
    ) === player.seat;
  const toggle = () => setOpenSeat(open ? null : player.seat);
  const tray = useRef<HTMLDivElement | null>(null);
  // Spec 0170 -- the list is a pop-out (PopOut.tsx) over the table, placed
  // from the tray's rectangle; a click inside it is not a click away.
  const list = useRef<HTMLElement | null>(null);

  // Esc (third in the Escape order: spec 0170, Decision 22), or a click
  // anywhere outside this tray and its list, closes it.
  useKeyOwner("Escape", ESCAPE_ORDER.popOut, open, () => setOpenSeat(null));
  useEffect(() => {
    if (!open) return undefined;
    const away = (event: PointerEvent) => {
      const at = event.target as Node;
      if (!tray.current?.contains(at) && !list.current?.contains(at)) setOpenSeat(null);
    };
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [open]);
  // A list left open when the tray goes (the game ends) does not linger.
  useEffect(() => () => setOpenSeat(null), []);

  const mana = MANA_ORDER.filter((c) => (player.manaPool[c] ?? 0) > 0);
  // Spec 0077 (A) -- poison is the badge by the life shield (PoisonBadge),
  // not a chip here; the tray keeps energy, experience and the rest.
  const kept = player.counters.filter((c) => c.name.toUpperCase() !== "POISON");
  const counters = kept.map((c) => countWords(c.name, c.count));
  // Spec 0086 (11 A) -- each chip less what is still flying in.
  usePoolHeld();
  const shownMana = (c: string) => (player.manaPool[c] ?? 0) - heldPool(poolKey(player.seat, c));
  // Spec 0086 -- what is new in the tray since the last board grows in.
  const seenKeys = useRef<Set<string> | null>(null);
  const fresh = (key: string) => seenKeys.current !== null && !seenKeys.current.has(key);
  const blessed = player.designations.some((d) => d.toLowerCase() === "city's blessing");
  const words = player.commandWords ?? [];
  const chip = (key: string, className: string, text: string, label?: string) => (
    <button
      type="button"
      className={`gs-chip ${className}`}
      key={key}
      aria-expanded={open}
      aria-label={label}
      onClick={toggle}
    >
      {text}
    </button>
  );
  const items: { key: string; width: number; node: ReactNode }[] = [
    ...mana.map((c) => ({
      key: `mana:${c}`,
      width: 26 + 9 * String(player.manaPool[c]).length,
      node: (
        // Spec 0062 -- spent, a ball leaves from here (data-pool). Spec 0086
        // -- its mana flies in: the count steps up as each ball lands (the
        // chip holds its place and shows from the first).
        // Spec 0222 (F-SCR-07) -- a button like every other tray item: a
        // click opens the status list.
        <button
          type="button"
          className="gs-mana gs-mana-button"
          key={`mana:${c}`}
          data-pool={`${player.seat}:${c}`}
          data-shown={shownMana(c)}
          aria-expanded={open}
          aria-label={`${player.name}: floating mana, ${poolWords({ [c]: player.manaPool[c] ?? 0 })}`}
          onClick={toggle}
          style={shownMana(c) <= 0 ? { visibility: "hidden" } : undefined}
        >
          <img src={symbolUrl(c)} alt={symbolWords(c)} draggable={false} />
          {Math.max(0, shownMana(c))}
        </button>
      ),
    })),
    // Spec 0086 (7 B) -- round picture badges, not word chips.
    ...kept.map((c) => ({
      key: `counter:${c.name}`,
      width: BADGE_W,
      node: (
        <CountBadge
          key={`counter:${c.name}`}
          kind={countKind(c.name)}
          count={c.count}
          label={`${player.name}: ${countWords(c.name, c.count)}`}
          side={side}
          expanded={open}
          onClick={toggle}
          fresh={fresh(`counter:${c.name}`)}
        />
      ),
    })),
    // Amendment 1 -- the city's blessing: a badge, a gold pulse when gained.
    ...(blessed
      ? [
          {
            key: "blessing",
            width: BADGE_W,
            node: (
              <CountBadge
                key="blessing"
                kind="blessing"
                count={null}
                label={`${player.name} has the city's blessing`}
                side={side}
                expanded={open}
                onClick={toggle}
                fresh={fresh("blessing")}
              />
            ),
          },
        ]
      : []),
    // Amendment 1 -- the Ring's count: a badge that ticks +1 at each temptation.
    ...(player.ringTempted > 0
      ? [
          {
            key: "ring",
            width: BADGE_W,
            node: (
              <CountBadge
                key="ring"
                kind="ring"
                count={player.ringTempted}
                label={`The Ring has tempted ${player.name} ${timesWord(player.ringTempted)}`}
                side={side}
                expanded={open}
                onClick={toggle}
                fresh={fresh("ring")}
              />
            ),
          },
        ]
      : []),
    // Spec 0242 (Decision 105 S6 A) -- Rainbow Dash's score, the player's own: it stays when she leaves.
    ...(player.coolness
      ? [
          {
            key: "coolness",
            width: itemWidth(coolWords(player.coolness), false),
            node: chip("coolness", "gs-chip-zone", coolWords(player.coolness)),
          },
        ]
      : []),
    ...player.command.flatMap((thing, i) => {
      // Spec 0086 -- the Ring is its badge now.
      if (thing === "The Ring") return [];
      const said = words[i]?.name && thing.startsWith(words[i].name) ? words[i] : undefined;
      const id = player.commandIds?.[i];
      const key = `command:${id ?? `${i}:${thing}`}`;
      // Spec 0086 (8) -- a dungeon is its map card.
      if (said?.rooms && said.rooms.length > 0) {
        return [
          {
            key,
            width: MAP_CARD_W,
            node: (
              <DungeonMap
                key={key}
                id={id}
                name={fullName(thing)}
                rooms={said.rooms}
                side={side}
                expanded={open}
                onClick={toggle}
                fresh={fresh(key)}
              />
            ),
          },
        ];
      }
      // Spec 0086 (8) -- an emblem is a tile with its planeswalker's picture.
      if (/^Emblem\s*[—–-]/.test(thing)) {
        return [
          {
            key,
            width: EMBLEM_W,
            node: (
              <EmblemTile
                key={key}
                id={id}
                name={fullName(thing)}
                emblem={emblems.find((e) => e.id === id)}
                says={said?.says}
                artUrl={artUrl}
                expanded={open}
                onClick={toggle}
                fresh={fresh(key)}
              />
            ),
          },
        ];
      }
      const text = shortName(thing);
      return [{ key, width: itemWidth(text, false), node: chip(key, "gs-chip-zone", text) }];
    }),
  ];
  // Spec 0086 -- remembered after this board, for the next one's "new".
  useLayoutEffect(() => {
    seenKeys.current = new Set(items.map((item) => item.key));
  });
  // Spec 0086 (8) -- a completed dungeon's map card shrinks away (nothing jumps).
  const leaving = useLeaving(items.filter((item) => item.width === MAP_CARD_W));
  // As many as fit in the row; the rest behind "+N" (room kept for it).
  // Never a lone "+N": the first thing always shows, cut short if it must be.
  const total = items.reduce((sum, item, i) => sum + item.width + (i ? TRAY_GAP : 0), 0);
  const fits = total <= TRAY_ROOM;
  const shown: typeof items = [];
  let used = itemWidth("+9", false) + TRAY_GAP;
  for (const item of fits ? [] : items) {
    if (shown.length > 0 && used + item.width > TRAY_ROOM) break;
    shown.push(item);
    used += item.width + TRAY_GAP;
  }
  if (fits) shown.push(...items);
  // For a screen reader (spec 0113, W1-122, W1-280, W1-359): "Alice:
  // three energy, the monarch. Floating mana: two red and one green.
  // Command zone: The Ring; the Ring has tempted them twice."
  const said = [
    [...counters, ...player.designations.map((d) => `the ${d.toLowerCase()}`)].join(", "),
    mana.length > 0 ? `Floating mana: ${poolWords(player.manaPool)}` : "",
    player.coolness ? coolWords(player.coolness) : "",
    player.command.length > 0
      ? `Command zone: ${player.command.join(", ")}${player.ringTempted > 0 ? `; the Ring has tempted them ${timesWord(player.ringTempted)}` : ""}`
      : "",
  ]
    .filter(Boolean)
    .join(". ");
  return (
    <div
      ref={tray}
      className={`gs-status gs-status-${side}${items.length > 0 ? " gs-status-on" : ""}`}
      data-seat={player.seat}
    >
      {said && <span className="pa-visually-hidden">{`${player.name}: ${said}`}</span>}
      {shown.map((item) => item.node)}
      {leaving}
      {!fits && items.length > shown.length && (
        <button
          type="button"
          className="gs-chip gs-chip-more"
          aria-expanded={open}
          aria-label={`${capitalNumber(items.length - shown.length)} more. Show everything`}
          onClick={toggle}
        >
          +{items.length - shown.length}
        </button>
      )}
      {open && (
        // Where the rail's CSS put it: 7.4 + 14 rail units left of the tray,
        // its top 4 above the opponent's tray, its bottom 4 below yours.
        <PopOut
          anchor={tray.current}
          corner={side === "opponent" ? "top-right" : "bottom-right"}
          dx={-(7.4 + 14)}
          dy={side === "opponent" ? -4 : 4}
          holderRef={list}
        >
          <StatusList
            player={player}
            side={side}
            who={who}
            spectating={spectating}
            mana={mana}
            onClose={() => setOpenSeat(null)}
          />
        </PopOut>
      )}
    </div>
  );
}

export const StatusTray = memo(StatusTrayView, sameProps);

/**
 * Spec 0086 (8) -- items that left the tray (a dungeon completed) are drawn
 * a moment longer, shrinking away where they were.
 */
function useLeaving(now: readonly { key: string; node: ReactNode }[]): ReactNode {
  const last = useRef<Map<string, ReactNode>>(new Map());
  const [gone, setGone] = useState<{ key: string; node: ReactNode }[]>([]);
  const keys = now.map((item) => item.key).join("|");
  useLayoutEffect(() => {
    const was = last.current;
    last.current = new Map(now.map((item) => [item.key, item.node]));
    if (reducedMotion()) return;
    const left = [...was].filter(([key]) => !last.current.has(key));
    if (left.length > 0) setGone((g) => [...g, ...left.map(([key, node]) => ({ key, node }))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when the set changes
  }, [keys]);
  return gone.map((g) => (
    <Leaving
      key={`leaving:${g.key}`}
      onGone={() => setGone((all) => all.filter((x) => x.key !== g.key))}
    >
      {g.node}
    </Leaving>
  ));
}

function Leaving({ children, onGone }: { children: ReactNode; onGone: () => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== "function") {
      onGone();
      return;
    }
    const shrink = el.animate(
      [
        { transform: "scale(1)", opacity: 1, filter: DROP.statusShrink },
        { transform: "scale(0)", opacity: 0 },
      ],
      { duration: paced(T[450]), easing: EASE.cubicInOut, fill: "forwards" },
    );
    shrink.onfinish = onGone;
    shrink.oncancel = onGone;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  }, []);
  return (
    <span ref={ref} className="gs-leaving" aria-hidden="true" data-leaving="true">
      {children}
    </span>
  );
}

/** W-21 -- the list: grouped, each thing once, with what it does. */
export function StatusList({
  player,
  side,
  who,
  spectating,
  mana,
  onClose,
}: {
  player: Player;
  side: "opponent" | "viewer";
  who: Who | undefined;
  spectating: boolean;
  mana: readonly string[];
  onClose: () => void;
}) {
  // Spec 0067 -- a spectator's trays are nobody's: "for them" both.
  const yours = side === "viewer" && !spectating;
  const words = player.commandWords ?? [];
  // Spec 0185 -- the monarch and the initiative are in the key (with the
  // plate's sigils); the Held section keeps the rest (the city's blessing).
  const keyed = who !== undefined;
  const held = player.designations.filter((d) => !keyed || (d !== "monarch" && d !== "initiative"));
  // Spec 0077 -- poison is the badge by the life shield, not listed here.
  const counters = player.counters
    .filter((c) => c.name.toUpperCase() !== "POISON")
    .map((c) => countWords(c.name, c.count));
  return (
    // Spec 0222 (F-LAY-12) -- Tab stays inside the open list; Space or Peek
    // fades it (Amendment 18). It is drawn only while open, so the shell's
    // Peek is the tray's old usePeek(open).
    <WindowShell
      frame="status"
      className={`gs-status-list-${side}`}
      label={`${player.name}: in effect for ${yours ? "you" : "them"}`}
      data={{ "data-whose": yours ? "yours" : "theirs" }}
    >
      <span className="gs-status-pointer" aria-hidden="true" />
      <div className="gs-status-body">
        <p className="gs-status-from">
          {player.name}: in effect for {yours ? "you" : "them"}
        </p>
        {/* Spec 0185 (D6) -- the key: each player sigil, its card and how long. */}
        {who && <SigilKey player={player} who={who} />}
        {mana.length > 0 && (
          <section>
            <h3 className="gs-status-sec">Mana</h3>
            <p className="gs-status-line">
              {mana.map((c) => (
                <span className="gs-mana" key={c}>
                  <img src={symbolUrl(c)} alt={symbolWords(c)} draggable={false} />
                  {player.manaPool[c]}
                </span>
              ))}
              <span className="gs-status-note">empties at the end of the step</span>
            </p>
          </section>
        )}
        {counters.length > 0 && (
          <section>
            <h3 className="gs-status-sec">Counters</h3>
            <p className="gs-status-line">{counters.join(", ")}</p>
          </section>
        )}
        {held.length > 0 && (
          <section>
            <h3 className="gs-status-sec">Held</h3>
            {held.map((d) => (
              <div key={d} className="gs-status-thing">
                <b>{titled(d)}</b>
                {HELD_WORDS[d.toLowerCase()] && (
                  <p className="gs-status-says">{HELD_WORDS[d.toLowerCase()]}</p>
                )}
              </div>
            ))}
          </section>
        )}
        {(player.command.length > 0 || !!player.coolness) && (
          <section>
            <h3 className="gs-status-sec">Command zone</h3>
            {!!player.coolness && (
              <div className="gs-status-thing">
                <b>{coolWords(player.coolness)}</b>
                <p className="gs-status-says">{coolnessSays(yours)}</p>
              </div>
            )}
            {player.command.map((thing, i) => (
              <CommandThing
                key={`${i}:${thing}`}
                thing={thing}
                words={words[i]?.name && thing.startsWith(words[i].name) ? words[i] : undefined}
                tempted={player.ringTempted}
              />
            ))}
          </section>
        )}
      </div>
      {/* Spec 0057, item 2 -- Peek and "or hold Space" left, Close right. */}
      <PeekFoot className="gs-status-foot">
        <WindowButton look="quiet" onClick={onClose}>
          Close
        </WindowButton>
      </PeekFoot>
    </WindowShell>
  );
}

/** One command-zone piece: its full name and, from the game, what it does. */
function CommandThing({
  thing,
  words,
  tempted,
}: {
  thing: string;
  words: CommandWords | undefined;
  tempted: number;
}) {
  if (thing === "The Ring") {
    return (
      <div className="gs-status-thing">
        <b>The Ring</b>
        {tempted > 0 && `: tempted ${timesWord(tempted)}`}
        <ul className="gs-status-ring">
          {RING_WORDS.map((line, i) => (
            <li key={line} className={i < tempted ? "gs-status-lit" : "gs-status-off"}>
              <span aria-hidden="true">{i < tempted ? "✓ " : "○ "}</span>
              <span className="pa-visually-hidden">{i < tempted ? "Earned: " : "Not yet: "}</span>
              {line}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const rooms = words?.rooms;
  if (rooms && rooms.length > 0) {
    const here = rooms.find((r) => r.here);
    const next = here ? rooms.filter((r) => here.next.includes(r.name)) : [];
    return (
      <div className="gs-status-thing">
        <b>{fullName(thing)}</b>
        {here && `: in ${here.name}`}
        {here && (
          <p className="gs-status-says">
            {next.length === 0 ? (
              "The last room: the next venture completes it."
            ) : (
              <>
                Next:{" "}
                {next.map((r, i) => (
                  <span key={r.name}>
                    {i > 0 && " or "}
                    <b>{r.name}</b> (<ManaText text={r.says.replace(/\.$/, "")} />)
                  </span>
                ))}
              </>
            )}
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="gs-status-thing">
      <b>{fullName(thing)}</b>
      {words?.says && (
        <p className="gs-status-says">
          <ManaText text={words.says} />
        </p>
      )}
    </div>
  );
}
