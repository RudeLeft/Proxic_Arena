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
//
// Spec 0231 (Phase 12 Decision 99) -- ONE shell for every game window
// (`WindowShell` below): the frame, the kicker and title (`WindowHead`), the
// footer with Peek (`WindowActions`, `PeekFoot`) and its buttons
// (`WindowButton`), the Tab hold (spec 0222), Escape and the click-away of a
// close-up, and the placement (pointing.ts). The question windows, the
// reports column, the close-ups, the zone viewer, the opening hand, the away,
// pause and game-over windows and the status list are all drawn by it; a
// window that draws its own frame fails `ci/look/check-windows.mjs` (AGENTS
// UI-016).

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import type { Box, Geometry, Rect } from "../board/layoutTypes";
import {
  NOTCH_END,
  WINDOW_GAP,
  placeWindow,
  tableFor,
  windowWidth,
  type Placed,
  type PointAsk,
} from "../casting/pointing";
import { useKeyOwner } from "./keys";
import { useHoldsFocus } from "./focusHold";
import { ESCAPE_ORDER, SPACE_ORDER } from "../look/layers";
import { ManaText } from "../card/ManaCost";
import { screenZoom, unzoomRect } from "../board/uiScale";
import { EYE_PATH } from "../look/iconPaths";
import { CloseMark } from "./CloseMark";
import { noteAttrs } from "../sigils/ControlNote";
import { Titled } from "./Titled";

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
        <p className="gs-win-prompt gs-win-notice">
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
    <WindowButton
      className={`gs-peek-btn ${className}`.trim()}
      {...noteAttrs("Peek", "Hold to see the battlefield (or hold Space).")}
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
      <svg viewBox="0 0 24 24" className="gs-peek-eye">
        <path d={EYE_PATH} />
        <circle cx="12" cy="12" r="3" />
      </svg>
      Peek
    </WindowButton>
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
export function useMeasuredHeight(
  /** Spec 0231 -- the window's own element, when its caller keeps one. */
  given?: RefObject<HTMLDivElement | null>,
  /** Spec 0231 -- measured only for a window that is placed by it (the shell's other frames are not). */
  active = true,
): [RefObject<HTMLDivElement | null>, number, boolean] {
  const own = useRef<HTMLDivElement | null>(null);
  const self = given ?? own;
  const [height, setHeight] = useState<number | null>(null);
  // Every render on purpose: the window's words change its height. Settles
  // at once -- it sets only a changed height.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (!active) return;
    const h = self.current?.offsetHeight ?? 0;
    if (h > 0 && (height === null || Math.abs(h - height) > 0.5)) setHeight(h);
  });
  return [self, height ?? ESTIMATE_H, height !== null];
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
      <svg className={`gs-far-line${peek ? " gs-win-peek" : ""}`}>
        <path d={`M ${from.x} ${from.y} L ${to.x} ${to.y}`} />
      </svg>
      <span
        className={`gs-asking-ring gs-far-ring${peek ? " gs-win-peek" : ""}`}
        style={{ left: card.x, top: card.y, width: card.w, height: card.h }}
      />
    </>
  );
}

/** The notch's place along its edge, for the style sheet. */
function notchStyle(placed: Placed): Record<string, string> {
  return placed.notch === null ? {} : { ["--gs-notch" as string]: `${placed.notch}px` };
}

/**
 * Spec 0231 (Phase 12 Decision 99) -- every game window's frame, by name: the
 * classes its outside is drawn with, written here and nowhere else (the gate,
 * `ci/look/check-windows.mjs`, reads this list and fails any of them written by
 * hand). The look itself is game.css's, unchanged.
 */
export const FRAMES = {
  /** A quick question beside its card (and the pointing window family, spec 0173). */
  bubble: "gs-win gs-bubble",
  /** A big question with many cards, rising from the bottom of the table. */
  tray: "gs-win gs-tray",
  /** The other player is away (Phase 9 W-26), beside their plate. */
  away: "gs-win gs-bubble gs-away-win",
  /** Their connection dropped (spec 0120): the away window's look and place. */
  pause: "gs-win gs-bubble gs-away-win gs-pause-win",
  /** What a card can do (the action pop-up), beside its card. */
  popup: "gs-popup",
  /** A card's or a stack card's close-up, over the dimmed screen. */
  closeUp: "gs-inspect",
  /** A graveyard, exile, sideboard or a shown hand, over the dimmed screen. */
  zone: "gs-viewer gs-ztray",
  /** The game is over (Phase 9 W-24), across the table. */
  over: "gs-over",
  /** The game is over, for a spectator (spec 0067). */
  spectatorOver: "gs-spectator-over",
  /** The opening hand, over the table (spec 0089). */
  opening: "gs-opening",
  /** A plate's status list, beside its tray (Phase 9 W-21). */
  status: "gs-status-list",
  /** The reports column at the top left (spec 0172). */
  reports: "gs-reveal gs-report-column",
} as const;

export type Frame = keyof typeof FRAMES;

/** The frames that name the side they point from (`gs-bubble-left` ...). */
const SIDED: Partial<Record<Frame, string>> = { bubble: "gs-bubble-" };

/**
 * Who holds the keyboard (spec 0222): a window ("window"), a close-up before any
 * other ("closeUp"), or nobody -- the reports column, which waits beside the
 * game while you play on, and leaves Tab to the table.
 */
export type Holds = "window" | "closeUp" | "none";

/** A window placed by Decision 35's order (pointing.ts), at its measured height. */
interface Placement {
  anchor: Anchor;
  geometry: Geometry;
  /** The width it is placed at. */
  width: number;
  /** Whether that width is set on the frame too (else the style sheet's). */
  sized?: boolean;
}

const NOTHING = () => {};
const stay = (event: ReactMouseEvent) => event.stopPropagation();

/**
 * Spec 0231 (Phase 12 Decision 99) -- the one shell every game window is drawn
 * in. It owns the frame (`FRAMES`), the Peek
 * fade, the Tab hold (spec 0222), Escape at its place in the one order (spec
 * 0170, `escape`), a close-up's dimmed backdrop and its click-away
 * (`backdrop`), and the placement beside its card with the notch and the far
 * spot's marks (`place`, spec 0173). What is inside -- the head, the body, the
 * footer -- is the window's own, drawn with `WindowHead`, `WindowActions`,
 * `PeekFoot` and `WindowButton`.
 */
export function WindowShell({
  frame,
  className,
  region = false,
  holds = "window",
  peek: given,
  escape,
  backdrop,
  pointer,
  place,
  style,
  data,
  rootRef,
  children,
}: {
  frame: Frame;
  /** More classes after the frame's: its state ("gs-over-won"), its side. */
  className?: string | undefined;
  /** Not a window: the reports column, which waits beside the game. */
  region?: boolean;
  holds?: Holds;
  /**
   * Whether the windows are faded now, when the caller already knows (the
   * status list's tray owns its Space); else the shell's own `usePeek`.
   */
  peek?: boolean | undefined;
  /** Escape at [rank] in the one order (ESCAPE_ORDER) closes it. */
  escape?: { rank: number; on: () => void } | undefined;
  /** A close-up's backdrop: the screen dimmed behind it; a click on it does this. */
  backdrop?: (() => void) | undefined;
  /** The bubble's notch: "" for the plain one, or a class for its place ("gs-away-pointer"). */
  pointer?: string | undefined;
  place?: Placement | undefined;
  style?: CSSProperties | undefined;
  data?: { [key: `data-${string}`]: string | number | undefined } | undefined;
  /** The frame's element, for a window that also measures or moves it. */
  rootRef?: RefObject<HTMLDivElement | null> | undefined;
  children?: ReactNode;
}) {
  const own = usePeek(given === undefined);
  const peek = given ?? own;
  const [self, height, measured] = useMeasuredHeight(rootRef, place !== undefined);
  // Spec 0222 (F-LAY-12) -- Tab stays inside the open window.
  useHoldsFocus(self, holds === "closeUp", holds !== "none");
  // Spec 0170 (Decision 22) -- Escape's one owner at this window's place.
  useKeyOwner("Escape", escape?.rank ?? ESCAPE_ORDER.closeUp, !!escape, escape?.on ?? NOTHING);
  const ask = place ? askOf(place.anchor) : null;
  const table = place ? tableFor(place.geometry) : null;
  const fresh =
    place && ask && table ? placeWindow(ask, { w: place.width, h: height }, table) : null;
  // Spec 0258 item 11 (Decision 125) -- placed once its height is measured,
  // a window keeps its place while its words change its height (a name typed,
  // its results coming); it moves up only as far as keeps it on the table.
  // Placed again when what it points at, or the table, changes.
  const placeKey = place && ask ? JSON.stringify([ask, place.width, table]) : "";
  const [kept, setKept] = useState<{ key: string; placed: Placed } | null>(null);
  if (fresh && measured && kept?.key !== placeKey) setKept({ key: placeKey, placed: fresh });
  const placed =
    fresh && table && kept?.key === placeKey
      ? {
          ...kept.placed,
          y: Math.max(table.y, Math.min(kept.placed.y, table.y + table.h - height)),
        }
      : fresh;
  const sided = placed && SIDED[frame] ? ` ${SIDED[frame]}${placed.side}` : "";
  const faded = peek && !backdrop ? " gs-win-peek" : "";
  const where =
    placed && place
      ? {
          left: placed.x,
          top: placed.y,
          ...(place.sized ? { width: place.width } : {}),
          ...notchStyle(placed),
        }
      : null;
  const win = (
    <div
      ref={self}
      className={`${FRAMES[frame]}${sided}${className ? ` ${className}` : ""}${faded}`}
      data-window={region ? undefined : ""}
      {...data}
      data-side={placed?.side}
      data-step={placed?.step}
      style={where || style ? { ...where, ...style } : undefined}
      onClick={backdrop ? stay : undefined}
    >
      {pointer !== undefined && (
        <span className={`gs-bubble-pointer${pointer ? ` ${pointer}` : ""}`} />
      )}
      {children}
    </div>
  );
  if (backdrop)
    return (
      <div className={`gs-backdrop${peek ? " gs-win-peek" : ""}`} onClick={backdrop}>
        {win}
      </div>
    );
  return placed && ask ? (
    <>
      <FarMarks placed={placed} card={ask.card} peek={peek} />
      {win}
    </>
  ) : (
    win
  );
}

/**
 * Spec 0231 -- the small gold line (the card asking, whose it is) and the
 * window's title, as every window writes them.
 */
export function WindowKicker({
  from,
  title,
  titleClass,
}: {
  from: ReactNode;
  title: ReactNode;
  /** An extra class on the title (the scripted games read it). */
  titleClass?: string | undefined;
}) {
  return (
    <>
      <span className="gs-win-from">{from}</span>
      <h2 className={`gs-win-title${titleClass ? ` ${titleClass}` : ""}`}>
        <Titled>{title}</Titled>
      </h2>
    </>
  );
}

/** Spec 0231 -- a window's head: its picture (when it has one) beside the kicker and title. */
export function WindowHead({
  picture,
  pictureClass,
  from,
  title,
  titleClass,
}: {
  picture?: ReactNode;
  /** An extra class on the picture's place (the away window's face). */
  pictureClass?: string;
  from: ReactNode;
  title: ReactNode;
  titleClass?: string | undefined;
}) {
  return (
    <div className="gs-win-head">
      {picture && (
        <div className={`gs-win-picture${pictureClass ? ` ${pictureClass}` : ""}`}>{picture}</div>
      )}
      <div className="gs-win-words">
        <WindowKicker from={from} title={title} titleClass={titleClass} />
      </div>
    </div>
  );
}

/**
 * Spec 0231 -- a window's button row: Peek and "or hold Space" on the left,
 * its own buttons (`WindowButton`) on the right.
 */
export function WindowActions({ children }: { children?: ReactNode }) {
  return (
    <div className="gs-win-actions">
      <PeekHint />
      {children}
    </div>
  );
}

/**
 * Spec 0231 -- how a window's button looks. Spec 0267 item 15 (Decision 138 Q6,
 * B-07): the two looks drawn, two names -- the main answer (gold) and the second
 * (outlined, the default).
 */
type ButtonLook = "main" | "second";

const LOOKS: Record<ButtonLook, string> = {
  main: " gs-win-btn-main",
  second: " gs-win-btn-second",
};

/**
 * Spec 0231 -- every button in a game window, drawn once: the one button set
 * (Standard 2 item 3) by its look. The one place a window's buttons are made,
 * so the game's own hover note on a button (Decision 101) and the button look
 * the pages will share (Decision 102) are each added here once, for every
 * window.
 */
export function WindowButton({
  look = "second",
  decline = false,
  className,
  ref,
  children,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & {
  look?: ButtonLook;
  /** Spec 0267 item 15 -- the window's decline ("Don't ..."), drawn as the second button. */
  decline?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={ref}
      type="button"
      className={`gs-win-btn${LOOKS[look]}${decline ? " gs-win-decline" : ""}${className ? ` ${className}` : ""}`}
      {...rest}
    >
      <Titled>{children}</Titled>
    </button>
  );
}

/**
 * Spec 0258 item 17 -- the open question window says its title here, so the
 * act button's second line is the window's own question ("Split these into 2
 * piles", "Assign 9 damage"), never a general "Make a choice".
 */
export const AskedTitle = createContext<((title: string | null) => void) | null>(null);

function useAskedTitle(title: string) {
  const say = useContext(AskedTitle);
  useLayoutEffect(() => {
    if (!say) return undefined;
    say(title);
    return () => say(null);
  }, [say, title]);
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
  const width = wanted ?? windowWidth(geometry);
  useAskedTitle(title);
  return (
    <WindowShell
      frame="bubble"
      data={{ "data-kind": kind }}
      pointer=""
      place={{ anchor, geometry, width, sized: true }}
    >
      {lead}
      <WindowHead
        picture={picture}
        from={from}
        title={<ManaText text={title} />}
        titleClass={titleClass}
      />
      {children}
      <WindowFactLines title={title} />
      <WindowActions>{actions}</WindowActions>
    </WindowShell>
  );
}

/** A big question, many cards: a tray from the bottom of the table. */
/** The tray's gap to the table's top and bottom edges (game.css .gs-tray). */
export const TRAY_EDGE = 12;

/** Spec 0264 item 2 -- the stack card a tray is about, and the stack's left edge with its badges. */
export interface TrayBeside {
  card: Rect;
  left: number;
}

/**
 * Spec 0264 item 2 (Decision 131 Q3 A; Standard 4 item 1) -- a tray about a
 * stack card (Demonic Tutor's search) never covers it, nor the stack with
 * its badges: its right edge stands the windows' gap (the notch and its 8
 * px) left of them, and it is never wider than the table left of there.
 */
export function trayBeside(
  beside: TrayBeside,
  geometry: Geometry,
): { right: number; maxWidth: number } {
  const right = Math.min(beside.card.x, beside.left) - WINDOW_GAP;
  return { right, maxWidth: right - (geometry.play.x + TRAY_EDGE) };
}

/**
 * Spec 0264 item 2 -- the notch on that tray's right edge, from its top: at
 * the card's middle, kept NOTCH_END from the corners; null when the tray
 * (top [top], [height] tall) doesn't reach beside the card.
 */
export function trayNotch(card: Rect, top: number, height: number): number | null {
  if (card.y + card.h <= top || card.y >= top + height) return null;
  const middle = card.y + card.h / 2 - top;
  return Math.round(Math.max(NOTCH_END, Math.min(height - NOTCH_END, middle)));
}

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
  from,
  title,
  titleClass,
  kind,
  prompt,
  children,
  actions,
  wide,
  beside,
  asked,
  onClose,
}: {
  geometry: Geometry;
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
  /**
   * Spec 0264 item 2 -- the resolving stack card the tray is about (Demonic
   * Tutor's search), and the stack's left edge with its badges: the tray
   * stands left of them, its notch at the card (trayBeside).
   */
  beside?: TrayBeside | null;
  /**
   * Spec 0264 item 5b -- what the act button's line is made from, when not the
   * title: another player's hand shown for a discard says the game's question
   * ("Discard a card from Pat's hand."), not "Look at Pat's hand".
   */
  asked?: string | null;
  /** A cross in its corner, and a click outside it, close it (spec 0253). */
  onClose?: () => void;
}) {
  useAskedTitle(asked ?? title);
  // As wide as its cards need (owner 2026-10-30: no dead space), centred
  // on the table, never wider than the room left of the stack.
  const centre = geometry.play.x + geometry.play.w * 0.45;
  const maxWidth = geometry.play.w * (wide ? 0.88 : 0.82);
  const by = beside ? trayBeside(beside, geometry) : null;
  const [notch, setNotch] = useState<number | null>(null);
  // Amendment 22: a wide tray reached under the corner buttons (gear,
  // Report, List choices), which stay on top (rule 5): it then rises
  // just above them instead.
  const self = useRef<HTMLDivElement | null>(null);
  const [lift, setLift] = useState<number | null>(null);
  const body = useRef<HTMLDivElement | null>(null);
  // Spec 0251 -- too tall for the table: its scrollbar's width is kept on both sides.
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    setScrolls(body.current!.scrollHeight > body.current!.clientHeight);
    const tray = self.current?.getBoundingClientRect();
    const frame = (self.current?.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    const dock = document.querySelector(".gs-dock-anchor")?.getBoundingClientRect();
    if (!tray || !frame || !dock || dock.width === 0) return;
    // Spec 0212 -- in the screen's own units (its zoom undone).
    const z = screenZoom(self.current);
    const box = unzoomRect(tray, z);
    const parent = unzoomRect(frame, z);
    const to = trayLift(box, parent, unzoomRect(dock, z));
    setLift((now) => (now === to ? now : to));
    if (beside) {
      const at = trayNotch(beside.card, box.top - parent.top, box.height);
      setNotch((now) => (now === at ? now : at));
    }
    // Again whenever the table's size or the tray's contents change; the
    // equality above stops a loop.
  }, [geometry, children, lift, beside]);
  // The click outside only closes it: it never also plays the card under it.
  useEffect(() => {
    if (!onClose) return undefined;
    const away = (event: MouseEvent) => {
      if (self.current?.contains(event.target as Node)) return;
      event.stopPropagation();
      event.preventDefault();
      onClose();
    };
    window.addEventListener("click", away, true);
    return () => window.removeEventListener("click", away, true);
  }, [onClose]);
  return (
    <WindowShell
      frame="tray"
      data={{ "data-kind": kind }}
      rootRef={self}
      className={by ? "gs-tray-beside" : undefined}
      pointer={by && notch !== null ? "" : undefined}
      // Spec 0264 item 5a (A-06) -- a tray that closes (List choices) closes on
      // Escape too, as the pile viewer does; at the action pop-up's place.
      escape={onClose ? { rank: ESCAPE_ORDER.actionPopup, on: onClose } : undefined}
      style={{
        left: by ? by.right : centre,
        maxWidth: by ? by.maxWidth : maxWidth,
        ...liftedStyle(lift),
        ...(by && notch !== null ? { ["--gs-notch" as string]: `${notch}px` } : {}),
      }}
    >
      <div ref={body} className={`gs-win-words gs-tray-body${scrolls ? " gs-even-scroll" : ""}`}>
        <WindowKicker from={from} title={<ManaText text={title} />} titleClass={titleClass} />
        {prompt && (
          <p className="gs-win-prompt gs-question-prompt decision-prompt">
            <ManaText text={prompt} />
          </p>
        )}
        {children}
        <WindowFactLines title={title} />
      </div>
      {onClose && (
        <button type="button" className="gs-ztray-close" onClick={onClose} {...noteAttrs("Close")}>
          <CloseMark />
        </button>
      )}
      <WindowActions>{actions}</WindowActions>
    </WindowShell>
  );
}
