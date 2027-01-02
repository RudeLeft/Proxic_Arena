// The owner's choice: a player's
// marks on their plate, and the two windows they open:
//
//   - each mark is a row, its own box: the cut-corner tile, its name in large
//     words, its number in a shaded end. At most six rows (five while mana
//     floats); the rest stand behind "See all". The rows grow from the plate
//     toward the middle, so the life total and the piles never move;
//   - pointing at a row shows its note; a click opens the player's list, every
//     mark explained in the same order; a click on Stickers opens the sheets;
//   - floating mana has a line of its own at the plate's inner edge.
//
// Which marks, their order and their words are plateMarks.tsx's.

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useFit } from "../../ui/FitName";
import type { SnapshotPlayer } from "../../match/board";
import { WUBRG } from "../../base/words";
import { PREVENT_STEP_MS, PREVENT_TICK_AT_MS } from "../card/CardBadges";
import { focusByKey, plateNotePlace } from "../sigils/ControlNote";
import { WindowClose } from "../../ui/WindowClose";
import { PeekFoot, WindowButton, WindowShell } from "../windows/GameWindow";
import { ESCAPE_ORDER } from "../look/layers";
import { onLifeClocks, preventedBlowIn } from "../motion/lifeTicks";
import { EASE, T } from "../look/lookValues";
import { ManaText, symbolUrl } from "../card/ManaCost";
import {
  MARK_PICTURES,
  RING_WORDS,
  ROWS,
  groupOf,
  rimOf,
  rowsOf,
  type MarkGroup,
  type PlateMark,
  type Who,
} from "./plateMarks";
import {
  COUNT_LOOK,
  COUNT_PILL_MS,
  CountPicture,
  DungeonMap,
  pillFrames,
  steppedCount,
  countStepMs,
  useHurry,
} from "./playerMarks";
import { heldPool, poolKey, usePoolHeld } from "../board/poolHeld";
import { PLATE_LEFT } from "./plate";
import { useClearOfEdge } from "../board/useClearOfEdge";
import { PopOut, popOutHolder } from "./PopOut";
import { DungeonChart } from "./DungeonChart";
import { pictureUrl } from "../../cards/closeUp";
import { paced } from "../motion/motion";
import { useGoneAfter } from "../motion/goneAfter";
import { reducedMotion } from "../motion/reducedMotion";
import { SigilTile } from "../sigils/SigilTile";
import { StickerSheets } from "../windows/StickerWindows";
import { screenZoom, unzoomRect } from "../board/uiScale";
import { Titled } from "../windows/Titled";
import { Sign } from "../../ui/Sign";

export type PlateSide = "viewer" | "opponent";
/** What a plate has open beside it: the player's list, their sticker sheets, or their dungeon's map. */
export type PlateOpen = "list" | "sheets" | "dungeon";

// --- a mark ---------------------------------------------------------------------

/** A mark's picture in its cut-corner tile, its frame in its group's colour. */
export function MarkTile({
  mark,
  side = "viewer",
  data,
}: {
  mark: PlateMark;
  side?: PlateSide;
  /** Where things fly to and rise from (flights.tsx, Board.tsx). */
  data?: Record<`data-${string}`, string | number | undefined>;
}) {
  const { kind, art } = mark;
  return (
    <span
      className={`gs-mark-tile bf-rim-${rimOf(kind)}${mark.hot ? " gs-mark-hot" : ""}`}
      {...data}
    >
      {kind === "dungeon" ? (
        <DungeonMap rooms={mark.rooms ?? []} side={side} />
      ) : (
        <SigilTile
          mode="card"
          id="flying"
          bare={!!art}
          body={MARK_PICTURES[kind === "emblem" || kind === "curse" ? "thing" : kind]}
        />
      )}
      {art && <img src={pictureUrl(art)} alt="" draggable={false} />}
    </span>
  );
}

/**
 * A row's number. A whole number steps to its new value point by point (90 ms a point), with a +N
 * or -N rising off it; "60%", "+1" and a
 * number the life clocks already step ([clocked]) are simply drawn.
 */
function MarkNumber({ mark, side }: { mark: PlateMark; side: PlateSide }) {
  const ref = useRef<HTMLElement>(null);
  const n = mark.n!;
  const value = /^\d+$/.test(n) ? Number(n) : null;
  const last = useRef(value);
  const [shown, setShown] = useState(n);
  const [pill, setPill] = useState<{ d: number; key: number } | null>(null);
  useLayoutEffect(() => {
    const from = last.current;
    last.current = value;
    setShown(n);
    const el = ref.current;
    if (value === null || from === null || from === value) return undefined;
    if (!el || typeof el.animate !== "function" || reducedMotion()) return undefined;
    const d = value - from;
    // A hit's poison and its "+N" are the fight's own (Board.tsx); damage
    // prevented shows at the life shield: those two step with no pill here.
    if (mark.kind !== "prevent" && !(mark.kind === "poison" && d > 0))
      setPill({ d, key: performance.now() });
    const span = countStepMs(d) * (Math.abs(d) - 1);
    const clock = el.animate([{ opacity: 1 }, { opacity: 1 }], { duration: span || 1 });
    let frame = 0;
    const tick = () => {
      const t = Number(clock.currentTime ?? span);
      setShown(String(t >= span ? value : steppedCount(from, value, t)));
      if (t < span) frame = window.requestAnimationFrame(tick);
    };
    tick();
    const end = () => {
      window.cancelAnimationFrame(frame);
      setShown(n);
    };
    clock.onfinish = end;
    return () => {
      clock.onfinish = null;
      clock.cancel();
      window.cancelAnimationFrame(frame);
    };
  }, [n, value, mark.kind]);
  useLayoutEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(".gs-count-pill");
    if (!pill || !el || typeof el.animate !== "function" || reducedMotion()) return;
    const rise = el.animate(pillFrames(side === "opponent"), {
      duration: COUNT_PILL_MS,
      easing: EASE.cubicOut,
      fill: "both",
    });
    const done = () => setPill((now) => (now?.key === pill.key ? null : now));
    rise.onfinish = done;
    rise.oncancel = done;
  }, [pill, side]);
  useHurry(ref, pill !== null);
  const look = COUNT_LOOK[mark.kind];
  return (
    <b ref={ref} className="gs-mark-n">
      {shown}
      {pill && (
        <span
          className="gs-count-pill"
          style={
            look && { ["--count-col" as string]: look.col, ["--count-face" as string]: look.face }
          }
        >
          {look && <CountPicture kind={mark.kind} />}
          <span>{pill.d > 0 ? `+${pill.d}` : `−${-pill.d}`}</span>
        </span>
      )}
    </b>
  );
}

function MarkRow({
  mark,
  seat,
  side,
  pointing,
  onOpen,
}: {
  mark: PlateMark;
  seat: number;
  side: PlateSide;
  pointing: ReturnType<typeof usePointing>["on"];
  onOpen: () => void;
}) {
  const name = useRef<HTMLSpanElement>(null);
  useFit(name, mark.name);
  const { kind } = mark;
  const holder = kind === "monarch" || kind === "initiative" ? kind : undefined;
  return (
    <button
      type="button"
      className="gs-mark"
      data-row={mark.key}
      data-mark={kind}
      onClick={onOpen}
      // A poison hit still on its way: its row is there for it, and shows as it lands.
      style={kind === "poison" && mark.n === "0" ? { visibility: "hidden" } : undefined}
      {...pointing(mark.key)}
    >
      <MarkTile
        mark={mark}
        side={side}
        data={{
          "data-seat": seat,
          "data-count-kind": groupOf(kind) === "counts" ? kind : undefined,
          "data-holder": holder,
          "data-emblem": kind === "emblem" ? mark.card : undefined,
          "data-rise-from": holder ? `${holder}:${seat}` : mark.card,
        }}
      />
      <span ref={name} className="gs-mark-name">
        {mark.name}
      </span>
      {mark.n !== undefined && <MarkNumber mark={mark} side={side} />}
    </button>
  );
}

// --- floating mana ----------------------------------------------------------------

const MANA_ORDER = [...WUBRG, "C"] as const;

/** Floating mana, on its own line: each colour's count steps up as its mana flies in (poolHeld.ts). */
function ManaLine({
  player,
  pointing,
}: {
  player: SnapshotPlayer;
  pointing: ReturnType<typeof usePointing>["on"];
}) {
  const ref = useRef<HTMLDivElement>(null);
  usePoolHeld();
  const colours = MANA_ORDER.filter((c) => (player.manaPool[c] ?? 0) > 0);
  useFit(ref, colours.map((c) => player.manaPool[c]).join());
  return (
    <div ref={ref} className="gs-mana" data-row="mana" {...pointing("mana")}>
      {colours.map((c) => {
        const n = (player.manaPool[c] ?? 0) - heldPool(poolKey(player.seat, c));
        return (
          <span
            key={c}
            className="gs-mana-n"
            data-pool={`${player.seat}:${c}`}
            style={n <= 0 ? { visibility: "hidden" } : undefined}
          >
            <img src={symbolUrl(c)} alt="" draggable={false} />
            {Math.max(0, n)}
          </span>
        );
      })}
      {colours.length < 5 && <span className="gs-mana-key">floating mana</span>}
    </div>
  );
}

// --- the block of rows --------------------------------------------------------------

/** A row arriving, leaving or making room. */
export const ROW_MS = paced(T[300]);

/**
 * Nothing jumps: when a row comes or goes, the block opens or closes over
 * ROW_MS, the rows that stay glide to their places, a new one fades in at its
 * own and a gone one fades where it stood. Places are measured from the edge
 * of the block that never moves: its top on the other plate, its bottom on yours.
 */
function useRowsGlide(ref: RefObject<HTMLElement | null>, side: PlateSide, keys: string) {
  const last = useRef<{
    h: number;
    rows: Map<string, { at: number; tall: number; el: HTMLElement }>;
  } | null>(null);
  const opening = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const block = ref.current;
    if (!block) return;
    // Still opening or closing from the last change: on from the height it
    // shows, to its real one.
    const from = opening.current ? block.offsetHeight : last.current?.h;
    opening.current?.cancel();
    const h = block.offsetHeight;
    const edge = side === "opponent" ? 0 : h;
    const rows = new Map<string, { at: number; tall: number; el: HTMLElement }>(
      [...block.querySelectorAll<HTMLElement>(":scope > [data-row]")].map((el) => [
        el.dataset["row"]!,
        { at: el.offsetTop - edge, tall: el.offsetHeight, el },
      ]),
    );
    const was = last.current;
    last.current = { h, rows };
    if (!was || typeof block.animate !== "function" || reducedMotion()) return;
    const how = { duration: ROW_MS, easing: EASE.spark };
    if (from !== h) {
      const run = block.animate([{ height: `${from}px` }, { height: `${h}px` }], how);
      opening.current = run;
      run.onfinish = run.oncancel = () => {
        if (opening.current === run) opening.current = null;
      };
    }
    for (const [key, { at, el }] of rows) {
      const before = was.rows.get(key);
      if (!before) el.animate([{ opacity: 0 }, { opacity: 1 }], how);
      else if (before.at !== at)
        el.animate(
          [{ transform: `translateY(${before.at - at}px)` }, { transform: "translateY(0)" }],
          how,
        );
    }
    for (const [key, { at, tall, el }] of was.rows) {
      if (rows.has(key)) continue;
      const ghost = el.cloneNode(true) as HTMLElement;
      for (const part of [ghost, ...ghost.querySelectorAll<HTMLElement>("*")])
        for (const name of Object.keys(part.dataset)) delete part.dataset[name];
      ghost.inert = true;
      ghost.classList.add("gs-mark-gone");
      if (side === "opponent") ghost.style.top = `${at}px`;
      else ghost.style.bottom = `${-at - tall}px`;
      block.append(ghost);
      const fade = ghost.animate([{ opacity: 1 }, { opacity: 0 }], how);
      fade.onfinish = fade.oncancel = () => ghost.remove();
    }
  }, [ref, side, keys]);
}

/** A Curse's light (game.css `.gs-curse-light`). */
const CURSE_LIGHT_MS = paced(T[1200]);

/**
 * The owner's choice: as a Curse lands on this player, a thin light runs once from
 * its card to the picture of its new row. Not for a Curse already there when
 * the page opens, nor for one whose row stands behind "See all".
 */
function useCurseLight(
  block: RefObject<HTMLElement | null>,
  side: PlateSide,
  marks: readonly PlateMark[],
) {
  const [light, setLight] = useState<readonly { path: string; card: string }[] | null>(null);
  useGoneAfter(light, CURSE_LIGHT_MS, setLight);
  const curses = marks.flatMap((m) => (m.kind === "curse" ? [m.card!] : []));
  const seen = useRef(curses);
  const now = curses.join("|");
  useEffect(() => {
    const before = seen.current;
    seen.current = curses;
    if (reducedMotion()) return;
    for (const card of curses) if (!before.includes(card)) shine(card);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new Curse, not a new board
  }, [now]);
  function shine(card: string) {
    const onTable = () =>
      document.querySelector(
        // Or the pile of copies it lies in.
        `.bf-board :is([data-object-id="${card}"], [data-members-ids~="${card}"])`,
      );
    const run = () => {
      const box = block.current;
      const tile = box?.querySelector(`[data-row="curse:${card}"] .gs-mark-tile`);
      const from = onTable();
      if (!box || !tile || !from) return;
      const [a, b, c] = [from, tile, box].map((el) => el.getBoundingClientRect()) as [
        DOMRect,
        DOMRect,
        DOMRect,
      ];
      const k = c.width / box.offsetWidth || 1;
      // From the edge of the block that never moves as rows come and go.
      const edge = side === "opponent" ? c.top : c.bottom;
      const [sx, sy] = [(a.x + a.width / 2 - c.x) / k, (a.bottom - edge) / k];
      const [ex, ey] = [(b.x + b.width / 2 - c.x) / k, (b.y + b.height / 2 - edge) / k];
      const at = (...p: number[]) => p.map((v) => v.toFixed(1)).join(" ");
      const path = `M${at(sx, sy)} C ${at(sx, (sy + ey) / 2)}, ${at(ex - 160, ey - 160)}, ${at(ex, ey)}`;
      setLight((lit) => [...(lit ?? []), { card, path }]);
    };
    // Once the card has landed: its place on the table glides in from the stack, or
    // is not drawn until its caster's big card has flown onto it.
    const whenStill = () => {
      window.requestAnimationFrame(() => {
        const place = onTable()?.closest(".bf-slot");
        const glides = place?.getAnimations?.() ?? [];
        if (place && getComputedStyle(place).opacity === "0") whenStill();
        else if (glides.length === 0) run();
        else void Promise.allSettled(glides.map((g) => g.finished)).then(whenStill);
      });
    };
    whenStill();
  }
  return light;
}

/** A plate's marks: its rows, "See all" when there are more, and floating mana at the inner edge. */
export function PlateRows({
  player,
  marks,
  manaFrom,
  side,
  open,
  onOpen,
}: {
  player: SnapshotPlayer;
  marks: readonly PlateMark[];
  /** Which cards made the mana floating now (plateMarks.tsx manaLines). */
  manaFrom: readonly string[];
  side: PlateSide;
  open: PlateOpen | null;
  onOpen: (what: PlateOpen | null) => void;
}) {
  const mana = MANA_ORDER.some((c) => (player.manaPool[c] ?? 0) > 0);
  const { rows, folded } = rowsOf(marks, mana ? ROWS - 1 : ROWS);
  const ref = useRef<HTMLDivElement>(null);
  // Before the rows glide: their places are measured where they come to stand.
  const light = useCurseLight(ref, side, marks);
  useRowsGlide(
    ref,
    side,
    [mana ? "mana" : "", ...rows.map((m) => m.key), folded.length > 0 ? "more" : ""].join("|"),
  );
  const { pointed, on } = usePointing();
  const toggle = (what: PlateOpen) => () => onOpen(open === what ? null : what);
  // Pointed at a row that has since gone: no note.
  const mark = pointed && rows.find((m) => m.key === pointed.key);
  const note =
    pointed?.key === "mana" && mana
      ? { name: "Floating mana", lines: ["Gone when this step ends.", ...manaFrom] }
      : mark;
  const manaLine = mana && <ManaLine player={player} pointing={on} />;
  return (
    <div
      ref={ref}
      className={`gs-marks${rows.length > 0 ? " gs-marks-some" : mana ? " gs-marks-on" : ""}`}
      data-seat={player.seat}
    >
      {side === "viewer" && manaLine}
      {rows.map((mark) => {
        const what = mark.kind === "stickers" ? "sheets" : mark.rooms ? "dungeon" : "list";
        return (
          <MarkRow
            key={mark.key}
            mark={mark}
            seat={player.seat}
            side={side}
            pointing={on}
            onOpen={toggle(what)}
          />
        );
      })}
      {folded.length > 0 && (
        // The owner's choice: "See all" names the marks behind it, no count.
        <button type="button" className="gs-mark-more" data-row="more" onClick={toggle("list")}>
          <b>See All</b>
          <span>{folded.map((m) => m.name).join(", ")}</span>
        </button>
      )}
      {side === "opponent" && manaLine}
      {light?.map(({ card, path }) => (
        <svg key={card} className="gs-curse-light" data-light-of={card}>
          <path d={path} className="gs-curse-light-glow" />
          <path d={path} className="gs-curse-light-core" pathLength={1} />
        </svg>
      ))}
      {pointed && note && (
        <PlateNote
          anchor={pointed.el}
          of={mark ? mark.kind : "mana"}
          name={note.name}
          lines={note.lines}
          tile={mark && <MarkTile mark={mark} />}
        >
          {mark?.kind === "ring" && <RingSteps tempted={player.ringTempted} />}
        </PlateNote>
      )}
    </div>
  );
}

/** What the Ring does: the steps reached so far lit, the rest dimmed. */
function RingSteps({ tempted }: { tempted: number }) {
  return (
    <ul className="gs-status-steps">
      {RING_WORDS.map((words, i) => (
        <li key={words} className={i < tempted ? "gs-status-lit" : "gs-status-off"}>
          <span>{i < tempted ? "✓" : <Sign of="ring" />} </span>
          {words}
        </li>
      ))}
    </ul>
  );
}

// --- the note -----------------------------------------------------------------------

/** Pointing at a thing with a note (mouse or pen; a touch has no pointing), or Tab's focus on it. */
export function usePointing() {
  const [pointed, setPointed] = useState<{ el: HTMLElement; key: string } | null>(null);
  const leave = (el: HTMLElement) => setPointed((was) => (was?.el === el ? null : was));
  // A browser says nothing when what is under the pointer is taken away.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- after EVERY drawing; it ends at null
  useEffect(() => {
    if (pointed && !pointed.el.isConnected) setPointed(null);
  });
  return {
    pointed,
    on: (key: string) => ({
      onPointerEnter: (event: PointerEvent<HTMLElement>) => {
        if (event.pointerType !== "touch") setPointed({ el: event.currentTarget, key });
      },
      onPointerLeave: (event: PointerEvent<HTMLElement>) => leave(event.currentTarget),
      onFocus: (event: FocusEvent<HTMLElement>) => {
        if (focusByKey(event.currentTarget)) setPointed({ el: event.currentTarget, key });
      },
      onBlur: (event: FocusEvent<HTMLElement>) => leave(event.currentTarget),
    }),
  };
}

/** A row's or the picture's note, beside its plate and level with it; or a skipped step's, beside the bar. */
export function PlateNote({
  anchor,
  of,
  tile,
  name,
  lines,
  children,
  foot,
}: {
  anchor: HTMLElement;
  /** What it is about: a mark's kind, "mana", "face" or "skipped". */
  of: string;
  tile?: ReactNode;
  name: string;
  lines: readonly string[];
  /** More words under its lines. */
  children?: ReactNode;
  /** Lines of their own under all of it. */
  foot?: ReactNode;
}) {
  const [style, setStyle] = useState<CSSProperties | null>(null);
  const self = useRef<HTMLDivElement | null>(null);
  useClearOfEdge(self);
  const holder = popOutHolder(anchor);
  useLayoutEffect(() => {
    if (!holder) return;
    // Beside the whole plate, or the whole turn bar.
    const plate = anchor.closest(".gs-seat, .gs-ladder");
    const z = screenZoom(holder);
    const next = plateNotePlace(
      unzoomRect(anchor.getBoundingClientRect(), z),
      plate ? unzoomRect(plate.getBoundingClientRect(), z) : null,
      unzoomRect(holder.getBoundingClientRect(), z),
      self.current?.offsetHeight ?? 0,
    );
    setStyle((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  }, [anchor, holder, name, lines, style]);
  if (!holder || !style) return null;
  return createPortal(
    <div ref={self} className="bf-sigil-note gs-player-note" data-player-note={of} style={style}>
      {tile}
      <span className="bf-sigil-note-words">
        <b>{name}</b>
        {lines.map((l) => (
          <span key={l}>
            <ManaText text={l} />
          </span>
        ))}
        {children}
      </span>
      {foot}
    </div>,
    holder,
  );
}

// --- the two windows ------------------------------------------------------------------

/** A window beside its plate; a click anywhere else, Escape or its × closes it. */
function PlateWindow({
  anchor,
  side,
  title,
  look = "",
  onClose,
  children,
}: {
  anchor: HTMLElement | null;
  side: PlateSide;
  title: string;
  /** Its width's class, for what the list's is too narrow for. */
  look?: "" | "gs-status-sheets" | "gs-status-chart";
  onClose: () => void;
  children: ReactNode;
}) {
  const holder = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const away = (event: globalThis.PointerEvent) => {
      const at = event.target as Node;
      // A row's own click opens and closes it.
      if (
        holder.current?.contains(at) ||
        anchor?.querySelector(".gs-marks, .gs-small-marks")?.contains(at)
      )
        return;
      onClose();
    };
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [anchor, onClose]);
  return (
    <PopOut
      anchor={anchor}
      corner={side === "opponent" ? "top-right" : "bottom-right"}
      dx={-(PLATE_LEFT + 14)}
      holderRef={holder}
    >
      <WindowShell
        frame="status"
        className={`gs-status-list-${side} ${look}`}
        escape={{ rank: ESCAPE_ORDER.popOut, on: onClose }}
      >
        <span className="gs-status-pointer" />
        <div className="gs-status-body">
          <h2 className="gs-status-title">
            <Titled>{title}</Titled>
          </h2>
          {children}
        </div>
        <PeekFoot className="gs-status-foot" />
        <WindowClose onClose={onClose} game />
      </WindowShell>
    </PopOut>
  );
}

const GROUPS: readonly MarkGroup[] = ["counts", "titles", "rules"];

/** The player's list: every mark, in the plate's order, with what it means. */
export function PlateList({
  anchor,
  side,
  who,
  marks,
  ringTempted,
  onSheets,
  onDungeon,
  onClose,
}: {
  anchor: HTMLElement | null;
  side: PlateSide;
  who: Who;
  marks: readonly PlateMark[];
  ringTempted: number;
  onSheets: () => void;
  onDungeon: () => void;
  onClose: () => void;
}) {
  const on = who.you ? "you" : who.name;
  const heads: Record<MarkGroup, string> = {
    counts: "Counts",
    titles: "Titles and emblems",
    rules: `Rules on ${on}`,
  };
  return (
    <PlateWindow
      anchor={anchor}
      side={side}
      title={`${who.name}: in effect for ${who.you ? "you" : "them"}`}
      onClose={onClose}
    >
      {GROUPS.map((group) => {
        const mine = marks.filter(
          (m) => groupOf(m.kind) === group && !(m.kind === "poison" && m.n === "0"),
        );
        if (mine.length === 0) return null;
        return (
          <section key={group}>
            <h3 className="gs-status-sec">
              <Titled>{heads[group]}</Titled>
            </h3>
            {mine.map((mark) => (
              <div key={mark.key} className="gs-status-mark" data-list-mark={mark.kind}>
                <MarkTile mark={mark} />
                <div>
                  <b>
                    {mark.name}
                    {mark.n !== undefined && <span> {mark.n}</span>}
                  </b>
                  {mark.lines.map((l) => (
                    <p key={l}>
                      <ManaText text={l} />
                    </p>
                  ))}
                  {mark.kind === "ring" && <RingSteps tempted={ringTempted} />}
                  {mark.rooms && (
                    <WindowButton look="second" onClick={onDungeon}>
                      Look at the map
                    </WindowButton>
                  )}
                  {mark.kind === "stickers" && (
                    <WindowButton look="second" onClick={onSheets}>
                      Look at the sheets
                    </WindowButton>
                  )}
                </div>
              </div>
            ))}
          </section>
        );
      })}
    </PlateWindow>
  );
}

/** The dungeon a player is in, as its map: nothing to choose. */
export function PlateDungeon({
  anchor,
  side,
  mark,
  onClose,
}: {
  anchor: HTMLElement | null;
  side: PlateSide;
  mark: PlateMark;
  onClose: () => void;
}) {
  return (
    <PlateWindow
      anchor={anchor}
      side={side}
      title={mark.dungeon!}
      look="gs-status-chart"
      onClose={onClose}
    >
      <DungeonChart rooms={mark.rooms!} />
    </PlateWindow>
  );
}

/** A player's sticker sheets (public, CR 123.2c), to look at: nothing to choose. */
export function PlateSheets({
  anchor,
  side,
  who,
  player,
  onClose,
}: {
  anchor: HTMLElement | null;
  side: PlateSide;
  who: Who;
  player: SnapshotPlayer;
  onClose: () => void;
}) {
  const sheets = player.stickerSheets ?? [];
  const used = sheets.flatMap((s) => s.stickers).filter((s) => s.used).length;
  const tickets = player.counters.find((c) => /^TICKETS?$/i.test(c.name))?.count ?? 0;
  return (
    <PlateWindow
      anchor={anchor}
      side={side}
      title={`${who.you ? "Your" : `${who.name}'s`} sticker sheets`}
      look="gs-status-sheets"
      onClose={onClose}
    >
      <p>
        {used === 0 ? "None" : used} used so far. {who.you ? "You have" : `${who.name} has`}{" "}
        {tickets === 0 ? "no" : tickets} {tickets === 1 ? "ticket" : "tickets"}.
      </p>
      <StickerSheets sheets={sheets} />
    </PlateWindow>
  );
}

// --- damage prevented, as it is used ------------------------------------------------

/**
 * The "prevent the next N" to show now. A hit it stops on this board takes it
 * down one at a time from the moment the blow lands: a combat blow at its place
 * on the fight clock, a resolving spell's on the creature square's beat. Any
 * other change shows at once.
 */
export function useShownPrevent(
  seat: number,
  count: number,
  soaked: { key: string; prevented: number } | null,
): number {
  const [left, setLeft] = useState<{ key: string; n: number } | null>(null);
  const seen = useRef(soaked?.key ?? null);
  const last = useRef(count);
  const key = soaked?.key ?? null;
  let now = left && left.key === key ? Math.max(left.n, count) : count;
  if (key !== seen.current) {
    // What was left before the hit, even when that board was never drawn.
    const from = Math.max(last.current, count + (soaked?.prevented ?? 0));
    seen.current = key;
    if (key && from > count && !reducedMotion()) {
      now = from;
      setLeft({ key, n: from });
    }
  }
  last.current = count;
  const more = now > count;
  useEffect(() => {
    if (!more || !key) return undefined;
    let timer = 0;
    let started = false;
    const step = () => {
      started = true;
      setLeft((l) => (l && l.n > count ? { ...l, n: l.n - 1 } : null));
      timer = window.setTimeout(step, PREVENT_STEP_MS);
    };
    const wait = () => {
      if (started) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(step, preventedBlowIn(seat) ?? PREVENT_TICK_AT_MS);
    };
    wait();
    // The fight's clock may start just after this plate is drawn: timed again.
    const stop = onLifeClocks(wait);
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [more, key, seat, count]);
  return now;
}
