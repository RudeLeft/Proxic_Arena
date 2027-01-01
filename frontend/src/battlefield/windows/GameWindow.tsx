// One look for every game window.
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
// The owner's choice: ONE shell for every game window
// (`WindowShell` below): the frame, the kicker and title (`WindowHead`), the
// footer with Peek (`WindowActions`, `PeekFoot`) and its buttons
// (`WindowButton`), the Tab hold, Escape and the click-away of a
// close-up, and the placement (pointing.ts). The question windows, the
// reports column, the close-ups, the zone viewer, the opening hand, the away,
// pause and game-over windows and the status list are all drawn by it; a
// window that draws its own frame fails `ci/look/check-windows.mjs` (AGENTS
// UI-016).

import { landTop } from "../board/geometry";
import { useReportPlace } from "./reportPlace";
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
  coversMore,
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
import { WindowClose } from "../../ui/WindowClose";
import { noteAttrs } from "../sigils/ControlNote";
import { Titled } from "./Titled";
import { TieRibbon } from "../casting/Arrows";
import { reducedMotion } from "../motion/reducedMotion";

// Rule 6: holding Space, or holding any window's Peek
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
 * What every question window shows,
 * whichever window it is: the game's refusal of the last answer (it
 * stays inside its question window), whose vote it is and, under Mindslaver,
 * that the answer is for another seat (above the title). Given once, by the game screen,
 * around the window; the frame (Bubble, Tray, the opening hand) draws it,
 * so a window built later can't leave it out.
 */
export const WindowFacts = createContext<{
  notice: string | null;
  /** "Playing for Alice" (Mindslaver). */
  playing?: string | null;
  vote?: string | null;
  /** The stack or casting card asked about: a window of cards stands beside it. */
  beside?: TrayBeside | null;
}>({
  notice: null,
});

/** The refusal and whose vote it is, as the frames draw them. */
export function WindowFactLines() {
  const { notice, vote } = useContext(WindowFacts);
  return (
    <>
      {vote && <p className="gs-win-prompt gs-win-acting">{vote}</p>}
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
  // The owner's choice: Space's owners in order: typing in the chat,
  // a countdown ("resolve now"), then Peek (keys.ts decides).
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
 * The Peek button: press and hold to fade every window and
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
 * The Peek footer's left half, the same in every
 * window: Peek, then "or hold Space" (under it, in a narrow window).
 */
export function PeekHint({
  after = null,
  className = "",
}: {
  after?: ReactNode;
  /** The opening hand's own place for it. */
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
 * A window's footer: the Peek hint on the left, the
 * window's own buttons on the right, a clear gap between.
 */
export function PeekFoot({
  className = "",
  children,
  after = null,
}: {
  className?: string;
  children?: ReactNode;
  /** Words after "or hold Space" (a report's ". Press R to replay"). */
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
 * The owner's choice: what a window points at: the request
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
 * A window's own height, measured before it paints (so a tall
 * window is never placed as if it were short); the estimate until then and
 * where nothing is laid out (tests).
 */
export function useMeasuredHeight(
  /** The window's own element, when its caller keeps one. */
  given?: RefObject<HTMLDivElement | null>,
  /** Measured only for a window that is placed by it (the shell's other frames are not). */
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
 * The owner's choice: the far spot's gold ring on the card and the thin
 * gold ribbon to it (step 4 only); nothing otherwise.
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
        <TieRibbon from={from} to={to} reduced={reducedMotion()} />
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
 * The owner's choice: every game window's frame, by name: the
 * classes its outside is drawn with, written here and nowhere else (the gate,
 * `ci/look/check-windows.mjs`, reads this list and fails any of them written by
 * hand). The look itself is game.css's, unchanged.
 */
export const FRAMES = {
  /** A quick question beside its card (and the pointing window family). */
  bubble: "gs-win gs-bubble",
  /** A big question with many cards, rising from the bottom of the table. */
  tray: "gs-win gs-tray",
  /** The other player is away, beside their plate. */
  away: "gs-win gs-bubble gs-away-win",
  /** Their connection dropped: the away window's look and place. */
  pause: "gs-win gs-bubble gs-away-win gs-pause-win",
  /** What a card can do (the action pop-up), beside its card. */
  popup: "gs-popup",
  /** A card's or a stack card's close-up, over the dimmed screen. */
  closeUp: "gs-inspect",
  /** A graveyard, exile, sideboard or a shown hand, over the dimmed screen. */
  zone: "gs-viewer gs-ztray",
  /** The game is over, across the table. */
  over: "gs-over",
  /** The game is over, for a spectator. */
  spectatorOver: "gs-spectator-over",
  /** The opening hand, over the table. */
  opening: "gs-opening",
  /** A plate's status list, beside its tray. */
  status: "gs-status-list",
  /** The reports column at the top left. */
  reports: "gs-reveal gs-report-column",
} as const;

export type Frame = keyof typeof FRAMES;

/** The frames that name the side they point from (`gs-bubble-left` ...). */
const SIDED: Partial<Record<Frame, string>> = { bubble: "gs-bubble-" };

/**
 * Who holds the keyboard: a window ("window"), a close-up before any
 * other ("closeUp"), or nobody -- the reports column, which waits beside the
 * game while you play on, and leaves Tab to the table.
 */
export type Holds = "window" | "closeUp" | "none";

/** A window placed by the one order for windows (pointing.ts), at its measured height. */
interface Placement {
  anchor: Anchor;
  geometry: Geometry;
  /** The width it is placed at. */
  width: number;
  /** Whether that width is set on the frame too (else the style sheet's). */
  sized?: boolean;
}

const NOTHING = () => {};
/** Where a window stands, and for what; `closed`: when it went. */
interface Kept {
  key: string;
  placed: Placed;
  closed: number | null;
}
/** The last window's: the next question about the same card (the next creature to crew) opens there. */
let lastKept: Kept | null = null;
export const SAME_WINDOW_MS = 1000; // not paced: a limit

const stay = (event: ReactMouseEvent) => event.stopPropagation();

/**
 * The owner's choice: the one shell every game window is drawn
 * in. It owns the frame (`FRAMES`), the Peek
 * fade, the Tab hold, Escape at its place in the one order
 * (`escape`), a close-up's dimmed backdrop and its click-away
 * (`backdrop`), and the placement beside its card with the notch and the far
 * spot's marks (`place`). What is inside -- the head, the body, the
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
  /** The bubble's notch, at the card that asks. */
  pointer?: boolean;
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
  // Tab stays inside the open window.
  useHoldsFocus(self, holds === "closeUp", holds !== "none");
  // The owner's choice: Escape's one owner at this window's place.
  useKeyOwner("Escape", escape?.rank ?? ESCAPE_ORDER.closeUp, !!escape, escape?.on ?? NOTHING);
  const ask = place ? askOf(place.anchor) : null;
  const report = useReportPlace();
  const table = place ? tableFor(place.geometry) : null;
  const fresh =
    place && ask && table
      ? placeWindow(
          report ? { ...ask, keep: [...ask.keep, report] } : ask,
          { w: place.width, h: height },
          table,
        )
      : null;
  // The owner's choice: placed once its height is measured,
  // a window keeps its place while its words change its height (a name typed,
  // its results coming); it moves up only as far as keeps it on the table.
  // Placed again when what it points at, or the table, changes, or when it would now lie over a
  // card you can choose: not because a creature beside it was tapped (crewing).
  const placeKey = place && ask ? JSON.stringify([ask.card, ask.inHand, place.width, table]) : "";
  const [kept, setKept] = useState<Kept | null>(() =>
    lastKept && (lastKept.closed === null || Date.now() - lastKept.closed < SAME_WINDOW_MS)
      ? lastKept
      : null,
  );
  useEffect(() => {
    if (!kept) return undefined;
    const mine = { ...kept, closed: null as number | null };
    lastKept = mine;
    return () => {
      mine.closed = Date.now();
    };
  }, [kept]);
  const was =
    kept?.key === placeKey && table
      ? {
          ...kept.placed,
          h: height,
          y: Math.max(table.y, Math.min(kept.placed.y, table.y + table.h - height)),
        }
      : null;
  const stays = was && ask && fresh && !coversMore(was, fresh, ask.keep);
  if (fresh && measured && !stays) setKept({ key: placeKey, placed: fresh, closed: null });
  const placed = stays ? was : fresh;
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
      data-side={placed?.side}
      data-step={placed?.step}
      {...data}
      style={where || style ? { ...where, ...style } : undefined}
      onClick={backdrop ? stay : undefined}
    >
      {pointer && <span className="gs-bubble-pointer" />}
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
 * The small gold line (the card asking, whose it is) and the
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
  const { playing } = useContext(WindowFacts);
  return (
    <>
      {playing && <span className="gs-win-from gs-win-playing">{playing}</span>}
      <span className="gs-win-from">{from}</span>
      <h2 className={`gs-win-title${titleClass ? ` ${titleClass}` : ""}`}>
        <Titled>{title}</Titled>
      </h2>
    </>
  );
}

/** A window's head: its picture (when it has one) beside the kicker and title. */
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
 * A window's button row: Peek and "or hold Space" on the left,
 * its own buttons (`WindowButton`) on the right.
 */
export function WindowActions({ children }: { children?: ReactNode }) {
  return (
    <div className="gs-win-actions">
      <PeekHint />
      <div className="gs-win-buttons">{children}</div>
    </div>
  );
}

/**
 * How a window's button looks. The owner's choice: the two looks drawn, two names -- the main answer (gold) and the second
 * (outlined, the default).
 */
type ButtonLook = "main" | "second";

const LOOKS: Record<ButtonLook, string> = {
  main: " gs-win-btn-main",
  second: " gs-win-btn-second",
};

/**
 * Every button in a game window, drawn once: the one button set
 * by its look. The one place a window's buttons are made,
 * so the game's own hover note on a button (the owner's choice) and the button look
 * the pages will share (the owner's choice) are each added here once, for every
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
  /** The window's decline ("Don't ..."), drawn as the second button. */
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
 * The open question window says its title here, so the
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
 * A quick question, pointing at the card it is about
 * (the owner's choice: placed by pointing.ts, its notch on the edge facing the card; at the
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
  /** A line above the question itself (what the players before you sacrificed). */
  lead?: ReactNode;
  children?: ReactNode;
  actions: ReactNode;
  /**
   * A window wider than the standard one, for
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
      pointer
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
      <WindowFactLines />
      <WindowActions>{actions}</WindowActions>
    </WindowShell>
  );
}

/** The tray's gap to the table's top and bottom edges (game.css .gs-tray). */
export const TRAY_EDGE = 20;

/** A tray's least width (window.css .gs-tray). */
const TRAY_LEAST = 460;

/** The card a tray is about, and the stack's left edge with its badges. */
export interface TrayBeside {
  card: Rect;
  left: number;
  /** A card on the table: how far right a tray at its right may reach. */
  right?: number;
}

/**
 * The owner's choice: a tray about a
 * stack card (Demonic Tutor's search) never covers it, nor the stack with
 * its badges: its right edge stands the windows' gap (the notch and its 8
 * px) left of them, and it is never wider than the table left of there.
 * About a card on the table, it stands on the side with more room.
 */
export function trayBeside(
  beside: TrayBeside,
  geometry: Geometry,
): { side: "left" | "right"; x: number; maxWidth: number } {
  const edge = Math.min(beside.card.x, beside.left) - WINDOW_GAP;
  const left = { side: "left" as const, x: edge, maxWidth: edge - (geometry.play.x + TRAY_EDGE) };
  if (beside.right === undefined) return left;
  const x = beside.card.x + beside.card.w + WINDOW_GAP;
  const maxWidth = beside.right - TRAY_EDGE - x;
  return maxWidth > left.maxWidth ? { side: "right", x, maxWidth } : left;
}

/**
 * The notch on that tray's right edge, from its top: at
 * the card's middle, kept NOTCH_END from the corners; null when the tray
 * (top [top], [height] tall) doesn't reach beside the card.
 */
export function trayNotch(card: Rect, top: number, height: number): number | null {
  if (card.y + card.h <= top || card.y >= top + height) return null;
  const middle = card.y + card.h / 2 - top;
  return Math.round(Math.max(NOTCH_END, Math.min(height - NOTCH_END, middle)));
}

/**
 * The owner's choice: a tray of [height] stands above your lands, or above your hand when it is
 * too tall for that, never over the hand; the tallest it may be keeps its top on the table.
 */
export function trayStands(g: Geometry, height: number): { bottom: number; maxHeight: number } {
  const above = (y: number) => Math.round(g.height - y + TRAY_EDGE);
  const lands = landTop(g);
  return {
    bottom: above(height <= lands - 2 * TRAY_EDGE ? lands : g.handTop),
    maxHeight: Math.round(g.handTop - 2 * TRAY_EDGE),
  };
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
   * The owner's choice: another player's hand: room for seven
   * cards in one row at 1920x1080 (more may still wrap), still clear of the
   * stack on the right.
   */
  wide?: boolean;
  /**
   * What the act button's line is made from, when not the
   * title: another player's hand shown for a discard says the game's question
   * ("Discard a card from Pat's hand."), not "Look at Pat's hand".
   */
  asked?: string | null;
  /** A cross in its corner, and a click outside it, close it. */
  onClose?: () => void;
}) {
  useAskedTitle(asked ?? title);
  // As wide as its cards need (no dead space), centred
  // on the table, never wider than the room left of the stack.
  const centre = geometry.play.x + geometry.play.w * 0.45;
  const maxWidth = geometry.play.w * (wide ? 0.88 : 0.82);
  // About a card: beside it, its notch at the card.
  const beside = useContext(WindowFacts).beside ?? null;
  const room = beside ? trayBeside(beside, geometry) : null;
  const by = room && room.maxWidth >= TRAY_LEAST ? room : null;
  const [notch, setNotch] = useState<number | null>(null);
  const self = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState(0);
  const body = useRef<HTMLDivElement | null>(null);
  // Too tall for the table: its scrollbar's width is kept on both sides.
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    setScrolls(body.current!.scrollHeight > body.current!.clientHeight);
    const tray = self.current?.getBoundingClientRect();
    const frame = (self.current?.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    if (!tray || !frame) return;
    // In the screen's own units (its zoom undone).
    const z = screenZoom(self.current);
    const box = unzoomRect(tray, z);
    const parent = unzoomRect(frame, z);
    setHeight(box.height);
    if (beside) {
      const at = trayNotch(beside.card, box.top - parent.top, box.height);
      setNotch((now) => (now === at ? now : at));
    }
    // Again whenever the table's size or the tray's contents change; the
    // equality above stops a loop.
  }, [geometry, children, height, beside]);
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
      data={{ "data-kind": kind, "data-side": by?.side }}
      rootRef={self}
      pointer={!!by && notch !== null}
      // A tray that closes (List choices) closes on
      // Escape too, as the pile viewer does; at the action pop-up's place.
      escape={onClose ? { rank: ESCAPE_ORDER.actionPopup, on: onClose } : undefined}
      style={{
        left: by ? by.x : centre,
        maxWidth: by ? by.maxWidth : maxWidth,
        ...trayStands(geometry, height),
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
        <WindowFactLines />
      </div>
      {onClose && <WindowClose className="gs-ztray-close" onClose={onClose} game />}
      <WindowActions>{actions}</WindowActions>
    </WindowShell>
  );
}
