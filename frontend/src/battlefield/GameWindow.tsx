// One look for every game window — PHASE_09 W-00 (owner 2026-10-30).
//
// Quick questions are a BUBBLE beside the card asking (on the stack, on the
// board, in the hand), pointing at it; big ones with many cards are a TRAY
// rising from the bottom of the table, over the hand. Both keep the seven
// rules: the card asking is shown; plain words; cards as cards; one button
// style (the main answer gold, on the right); never over the stack or the
// answer button; hold Space to peek at the table; Esc backs out where the
// rules allow (the question's own business) and clicking away answers
// nothing.

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
import type { Box, Geometry, Rect } from "./layout";
import { placeWindow, tableFor, windowWidth, type Placed, type PointAsk } from "./pointing";
import { useKeyOwner } from "./keys";
import { useHoldsFocus } from "./focusHold";
import { SPACE_ORDER } from "./layers";
import { ManaText } from "./ManaCost";
import { screenZoom, unzoomRect } from "./uiScale";

// Rule 6 (Amendment 18): holding Space, or holding any window's Peek
// button, fades EVERY open window at once to show the table; letting go
// brings them back. One switch for the whole page, so a Peek pressed in
// one window and Space behave the same.
let peeking = false;
const peekWatchers = new Set<() => void>();
export function setPeeking(on: boolean) {
  if (on === peeking) return;
  peeking = on;
  for (const watcher of peekWatchers) watcher();
}
const watchPeek = (watcher: () => void) => {
  peekWatchers.add(watcher);
  return () => peekWatchers.delete(watcher);
};

/**
 * Phase 9 second audit (Amendment 22) -- what every question window shows,
 * whichever window it is: the game's refusal of the last answer (W-23:
 * "refusals stay inside their question window") and, under Mindslaver,
 * that the answer is for another seat. Given once, by the game screen,
 * around the window; the frame (Bubble, Tray, the opening hand) draws it,
 * so a window built later can't leave it out.
 */
export const WindowFacts = createContext<{ notice: string | null; actingFor: string | null }>({
  notice: null,
  actingFor: null,
});

/** The refusal and the acting-for line, as the frames draw them. */
export function WindowFactLines({ title }: { title?: string }) {
  const { notice, actingFor } = useContext(WindowFacts);
  return (
    <>
      {/* Not when the window's own title already says it (the general window; spec 0102: "Playing for Alice"). */}
      {actingFor && title !== actingFor && (
        <p className="gs-win-prompt gs-win-acting">{actingFor}</p>
      )}
      {notice && (
        <p className="gs-win-prompt gs-win-notice" role="alert">
          <ManaText text={notice} />
        </p>
      )}
    </>
  );
}

/** Whether the windows are faded right now; `active` adds Space while this window is open. */
export function usePeek(active: boolean): boolean {
  const peek = useSyncExternalStore(
    watchPeek,
    () => peeking,
    () => false,
  );
  // Spec 0170 (Decision 22) -- Space's owners in order: typing in the chat,
  // spec 0035's countdown ("resolve now"), then Peek (keys.ts decides).
  useKeyOwner("Space", SPACE_ORDER.peek, active, () => setPeeking(true));
  useEffect(() => {
    if (!active) return undefined;
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") setPeeking(false);
    };
    const away = () => setPeeking(false);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", away);
    return () => {
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", away);
      // A window closing while held must not leave the next one faded.
      setPeeking(false);
    };
  }, [active]);
  return active && peek;
}

/**
 * The Peek button (Amendment 18): press and hold to fade every window and
 * see the table, let go and they're back. Holding, not a click, so no
 * question is ever left hidden.
 */
export function PeekButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      className={`gs-win-btn gs-peek-btn ${className}`.trim()}
      aria-label="Peek: hold to see the battlefield (or hold Space)"
      title="Hold to see the battlefield (or hold Space)"
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setPeeking(true);
      }}
      onPointerUp={() => setPeeking(false)}
      onPointerCancel={() => setPeeking(false)}
      onLostPointerCapture={() => setPeeking(false)}
      onClick={(event) => event.preventDefault()}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="gs-peek-eye">
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      Peek
    </button>
  );
}

/**
 * Spec 0057, item 2 -- the Peek footer's left half, the same in every
 * window: Peek, then "or hold Space" (under it, in a narrow window).
 */
export function PeekHint({
  after = null,
  className = "",
}: {
  after?: ReactNode;
  /** Spec 0222 (F-WIN-23) -- the opening hand's own place for it. */
  className?: string;
}) {
  return (
    <span className={`gs-win-peek-hint ${className}`.trim()}>
      <PeekButton />
      <span className="gs-peek-or">or hold Space{after}</span>
    </span>
  );
}

/**
 * Spec 0057, item 2 -- a window's footer: the Peek hint on the left, the
 * window's own buttons on the right, a clear gap between.
 */
export function PeekFoot({
  className = "",
  children,
  after = null,
}: {
  className?: string;
  children?: ReactNode;
  /** Spec 0103, item 3 -- words after "or hold Space" (a report's ". Press R to replay"). */
  after?: ReactNode;
}) {
  return (
    <div className={`gs-peek-foot ${className}`.trim()}>
      <PeekHint after={after} />
      {children && <span className="gs-peek-foot-buttons">{children}</span>}
    </div>
  );
}

/**
 * Spec 0173 (Decision 35) -- what a window points at: the request
 * `windowAsk` builds (pointing.ts), or a card's box alone (points at it,
 * nothing else to keep clear).
 */
export type Anchor = PointAsk | Box;

/** About how tall a quick question is, until it has measured itself. */
const ESTIMATE_H = 240;

/** The request for an anchor. */
export function askOf(anchor: Anchor): PointAsk {
  return "keep" in anchor
    ? anchor
    : {
        card: { x: anchor.x, y: anchor.y, w: anchor.w, h: anchor.h },
        keep: [],
        yourLands: [],
        theirLands: [],
        rest: [],
      };
}

/**
 * Spec 0173 -- a window's own height, measured before it paints (so a tall
 * window is never placed as if it were short); the estimate until then and
 * where nothing is laid out (tests).
 */
export function useMeasuredHeight(): [RefObject<HTMLDivElement | null>, number] {
  const self = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  // Every render on purpose: the window's words change its height. Settles
  // at once -- it sets only a changed height.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const h = self.current?.offsetHeight ?? 0;
    if (h > 0 && (height === null || Math.abs(h - height) > 0.5)) setHeight(h);
  });
  return [self, height ?? ESTIMATE_H];
}

/**
 * Spec 0173 (Decision 35) -- the far spot's gold ring on the card and the thin
 * dashed gold line to it (step 4 only); nothing otherwise.
 */
export function FarMarks({
  placed,
  card,
  peek,
}: {
  placed: Placed;
  card: Rect | null;
  peek: boolean;
}) {
  if (placed.step !== 4 || !placed.line || !card) return null;
  const { from, to } = placed.line;
  return (
    <>
      <svg className={`gs-far-line${peek ? " gs-win-peek" : ""}`} aria-hidden="true">
        <path d={`M ${from.x} ${from.y} L ${to.x} ${to.y}`} />
      </svg>
      <span
        className={`gs-asking-ring gs-far-ring${peek ? " gs-win-peek" : ""}`}
        aria-hidden="true"
        style={{ left: card.x, top: card.y, width: card.w, height: card.h }}
      />
    </>
  );
}

/** The notch's place along its edge, for the style sheet. */
export function notchStyle(placed: Placed): Record<string, string> {
  return placed.notch === null ? {} : { ["--gs-notch" as string]: `${placed.notch}px` };
}

/**
 * A quick question, pointing at the card it is about (spec 0173, Decision
 * 35: placed by pointing.ts, its notch on the edge facing the card; at the
 * far spot with a ring and a dashed line; mid-table with no notch when it is
 * about no card).
 */
export function Bubble({
  anchor,
  geometry,
  label,
  from,
  title,
  titleClass,
  kind,
  picture,
  lead,
  children,
  actions,
  width: wanted,
}: {
  anchor: Anchor;
  geometry: Geometry;
  /** What a screen reader calls the window. */
  label: string;
  /** The small gold line: the card asking, and which copy it is. */
  from: string;
  title: string;
  /** An extra class on the title (the scripted games read it). */
  titleClass?: string;
  /** The question's kind, as `data-kind` (the scripted games read it). */
  kind?: string;
  picture?: ReactNode;
  /** Spec 0112 -- a line above the question itself (what the players before you sacrificed). */
  lead?: ReactNode;
  children?: ReactNode;
  actions: ReactNode;
  /**
   * Spec 0218 (Canvas 39 Q1 A) -- a window wider than the standard one, for
   * what must be laid out side by side (three sticker sheets as on paper).
   */
  width?: number;
}) {
  const peek = usePeek(true);
  const width = wanted ?? windowWidth(geometry);
  const [self, height] = useMeasuredHeight();
  // Spec 0222 (F-LAY-12) -- Tab stays inside the open window.
  useHoldsFocus(self);
  const ask = askOf(anchor);
  const placed = placeWindow(ask, { w: width, h: height }, tableFor(geometry));
  const side = placed.side;
  return (
    <>
      <FarMarks placed={placed} card={ask.card} peek={peek} />
      <div
        ref={self}
        className={`gs-win gs-bubble gs-bubble-${side}${peek ? " gs-win-peek" : ""}`}
        role="dialog"
        data-kind={kind}
        data-side={side}
        data-step={placed.step}
        aria-label={label}
        style={{ left: placed.x, top: placed.y, width, ...notchStyle(placed) }}
      >
        <span className="gs-bubble-pointer" aria-hidden="true" />
        {lead}
        <div className="gs-win-head">
          {picture && <div className="gs-win-picture">{picture}</div>}
          <div className="gs-win-words">
            <span className="gs-win-from">{from}</span>
            <h2 className={`gs-win-title${titleClass ? ` ${titleClass}` : ""}`}>
              <ManaText text={title} />
            </h2>
          </div>
        </div>
        {children}
        <WindowFactLines title={title} />
        <div className="gs-win-actions">
          <PeekHint />
          {actions}
        </div>
      </div>
    </>
  );
}

/** A big question, many cards: a tray from the bottom of the table. */
/** The tray's gap to the table's top and bottom edges (game.css .gs-tray). */
export const TRAY_EDGE = 12;

/**
 * Amendment 22's lift: how far above the table's bottom a tray must sit to
 * clear the corner buttons (`dock`), or null when it doesn't reach under
 * them. Sideways only: lifted, it no longer overlaps upwards, and must stay
 * lifted.
 */
export function trayLift(
  tray: Pick<DOMRect, "left">,
  frame: Pick<DOMRect, "bottom">,
  dock: Pick<DOMRect, "top" | "right">,
): number | null {
  return tray.left < dock.right ? Math.round(frame.bottom - dock.top + 8) : null;
}

/**
 * Spec 0205 (Gate 9 G9-B2-D04) -- a lifted tray's place: raised by the lift,
 * and its tallest made shorter by the same amount, so its top stays
 * TRAY_EDGE inside the table. It once kept its full height and a long list
 * ("Choose a type", 382 types) pushed its title off the screen.
 */
export function liftedStyle(lift: number | null): { bottom?: number; maxHeight?: string } {
  return lift === null ? {} : { bottom: lift, maxHeight: `calc(100% - ${lift + TRAY_EDGE}px)` };
}

export function Tray({
  geometry,
  label,
  from,
  title,
  titleClass,
  kind,
  prompt,
  children,
  actions,
  wide,
}: {
  geometry: Geometry;
  label: string;
  from: string;
  title: string;
  titleClass?: string;
  kind?: string;
  prompt?: string | null;
  children: ReactNode;
  actions: ReactNode;
  /**
   * Spec 0104 (owner 2026-11-19) -- another player's hand: room for seven
   * cards in one row at 1920x1080 (more may still wrap), still clear of the
   * stack on the right.
   */
  wide?: boolean;
}) {
  const peek = usePeek(true);
  // As wide as its cards need (owner 2026-10-30: no dead space), centred
  // on the table, never wider than the room left of the stack.
  const centre = geometry.play.x + geometry.play.w * 0.45;
  const maxWidth = geometry.play.w * (wide ? 0.88 : 0.82);
  // Amendment 22: a wide tray reached under the corner buttons (gear,
  // Report, List choices), which stay on top (rule 5): it then rises
  // just above them instead.
  const self = useRef<HTMLDivElement | null>(null);
  // Spec 0222 (F-LAY-12) -- Tab stays inside the open window.
  useHoldsFocus(self);
  const [lift, setLift] = useState<number | null>(null);
  useLayoutEffect(() => {
    const tray = self.current?.getBoundingClientRect();
    const frame = (self.current?.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    const dock = document.querySelector(".gs-dock-anchor")?.getBoundingClientRect();
    if (!tray || !frame || !dock || dock.width === 0) return;
    // Spec 0212 -- in the screen's own units (its zoom undone).
    const z = screenZoom(self.current);
    const to = trayLift(unzoomRect(tray, z), unzoomRect(frame, z), unzoomRect(dock, z));
    setLift((now) => (now === to ? now : to));
    // Again whenever the table's size or the tray's contents change; the
    // equality above stops a loop.
  }, [geometry, children]);
  return (
    <div
      ref={self}
      className={`gs-win gs-tray${peek ? " gs-win-peek" : ""}`}
      role="dialog"
      data-kind={kind}
      aria-label={label}
      style={{ left: centre, maxWidth, ...liftedStyle(lift) }}
    >
      <div className="gs-win-words gs-tray-body">
        <span className="gs-win-from">{from}</span>
        <h2 className={`gs-win-title${titleClass ? ` ${titleClass}` : ""}`}>
          <ManaText text={title} />
        </h2>
        {prompt && (
          <p className="gs-win-prompt gs-question-prompt decision-prompt">
            <ManaText text={prompt} />
          </p>
        )}
        {children}
        <WindowFactLines title={title} />
      </div>
      <div className="gs-win-actions gs-tray-actions">
        <PeekHint />
        {actions}
      </div>
    </div>
  );
}
