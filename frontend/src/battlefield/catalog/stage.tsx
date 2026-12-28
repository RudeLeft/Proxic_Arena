// Spec 0198 (Decision 68, Canvas 22) -- the catalog's stages: where each
// entry's live piece is drawn, at the real size of the screen the top bar
// picks (never shrunk; a stage scrolls when the piece is bigger than it).
//
// Nothing here draws a game piece itself: a stage only gives the game's own
// component the box, the card height and the holders it expects (the table
// for a Board, a `.gs-screen` with its `.gs-popouts` for a note).

import {
  Component,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Board } from "../board/Board";
import { type BoardProps } from "../board/boardTypes";
import { geometry } from "../board/geometry";
import { type Geometry } from "../board/layoutTypes";
import { sigilH } from "../sigils/SigilParts";
import { ControlNotes } from "../sigils/ControlNote";
import { LobbyConnectionContext } from "../../shell/LobbyConnection";
import { EMPTY_LOBBY } from "../../lobby/state";
import { uiScaleFor, uiScaleStyle } from "../board/uiScale";

/** The three screens the top bar draws at (UI-006: 1920 x 1080 and above). */
export const SIZES = {
  1920: { w: 1920, h: 1080 },
  2560: { w: 2560, h: 1440 },
  3840: { w: 3840, h: 2160 },
} as const;
export type ScreenSize = keyof typeof SIZES;

/** What every entry is drawn with: the top bar's three switches, worked out. */
export interface Ctx {
  size: ScreenSize;
  /** The seat switch: the piece as the other player's. */
  theirs: boolean;
  reduced: boolean;
  w: number;
  h: number;
  g: Geometry;
  /** The card height the table draws at this size. */
  cardH: number;
  /** The viewer's seat for a drawn table: 1, or 2 when "theirs" is on. */
  viewer: number;
  /**
   * Spec 0264 item 5g (B-02) -- the game screen's zoom at this size
   * (uiScale.ts): every stage is laid out for a screen 1080 tall and drawn at
   * this zoom, as `.gs-screen` is, so a window is 760 px wide at 3840 as in the
   * game. `w`, `h`, `g` and `cardH` are in those 1080-tall units.
   */
  zoom: number;
}

export function ctxOf(size: ScreenSize, theirs: boolean, reduced: boolean): Ctx {
  const zoom = uiScaleFor(SIZES[size].h);
  const w = SIZES[size].w / zoom;
  const h = SIZES[size].h / zoom;
  const g = geometry({ width: w, height: h });
  return { size, theirs, reduced, w, h, g, cardH: g.cardH, viewer: theirs ? 2 : 1, zoom };
}

/** A stage's own zoom and its custom properties at this size. */
function stageVars(ctx: Ctx): CSSProperties {
  return { ...cardVars(ctx), ...uiScaleStyle(ctx.zoom) };
}

export const CtxContext = createContext<Ctx>(ctxOf(1920, false, false));
export const useCtx = () => useContext(CtxContext);

/** A card's custom properties at this size: what the sigils, badges and gems size from. */
export function cardVars(ctx: Ctx): CSSProperties {
  return {
    ["--card-h" as string]: `${ctx.cardH.toFixed(2)}px`,
    ["--sigil-h" as string]: sigilH(ctx.cardH).toFixed(4),
  };
}

/** A plain stage: a piece on a little piece of felt, at the card size of this screen. */
export function Felt({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const ctx = useCtx();
  return (
    <div className={`ct-felt${wide ? " ct-felt-wide" : ""}`} style={stageVars(ctx)}>
      {children}
    </div>
  );
}

/** A `.gs-screen` of its own (not fixed), so a note portals into ITS pop-out holder. */
export function ScreenStage({
  children,
  height = 220,
  width,
}: {
  children: ReactNode;
  height?: number;
  width?: number;
}) {
  const ctx = useCtx();
  return (
    <div
      className="gs-screen ct-screen"
      style={{ ...stageVars(ctx), height, ...(width ? { width } : {}) }}
    >
      {children}
      <div className="gs-popouts" />
      {/* Spec 0234 -- the hover note, live on the stage as on the game screen. */}
      <ControlNotes />
    </div>
  );
}

/** [render] once its anchor element exists (a note needs the element it points at). */
export function WithAnchor({
  anchor,
  render,
}: {
  anchor: ReactNode;
  render: (el: HTMLElement) => ReactNode;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [el, setEl] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const first = ref.current?.firstElementChild;
    setEl(first instanceof HTMLElement ? first : ref.current);
  }, []);
  return (
    <>
      <span ref={ref} className="ct-anchor">
        {anchor}
      </span>
      {el && render(el)}
    </>
  );
}

/** The made-up pictures are data URIs already (fixture.ts syntheticScan). */
export const asIs = (art: string) => art;

/** The lobby the plates read (pictures, Hall rings): empty, never a socket (not a game). */
const NO_LOBBY = { lobby: EMPTY_LOBBY, setLobby: () => {}, send: () => {} };
export function NoLobby({ children }: { children: ReactNode }) {
  return (
    <LobbyConnectionContext.Provider value={NO_LOBBY}>{children}</LobbyConnectionContext.Provider>
  );
}

/**
 * A whole table at this screen's size, drawn by the game's Board, in a
 * window that scrolls to [focus] (a selector inside the table): the piece
 * is drawn where the game draws it, never cut out or redrawn.
 */
export function BoardStage({
  focus,
  height = 380,
  after,
  ...props
}: Partial<BoardProps> & {
  focus: string;
  height?: number;
  /** Something to do once drawn (the aim beam's made-up pointer move). */
  after?: (table: HTMLElement) => void;
}) {
  const ctx = useCtx();
  const view = useRef<HTMLDivElement | null>(null);
  const table = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    let tries = 0;
    let timer = 0;
    const place = () => {
      const box = view.current;
      const target = table.current?.querySelector<HTMLElement>(focus);
      if (!box || !table.current) return;
      if (!target) {
        if (++tries < 20) timer = window.setTimeout(place, 100);
        return;
      }
      const frame = table.current.getBoundingClientRect();
      const r = target.getBoundingClientRect();
      // Centred; a piece bigger than the stage shows its start (top left).
      const x = r.left - frame.left;
      const y = r.top - frame.top;
      box.scrollLeft = Math.max(
        0,
        r.width > box.clientWidth - 16 ? x - 8 : x + r.width / 2 - box.clientWidth / 2,
      );
      box.scrollTop = Math.max(
        0,
        r.height > box.clientHeight - 16 ? y - 8 : y + r.height / 2 - box.clientHeight / 2,
      );
      box.dataset.focused = "true";
      after?.(table.current);
    };
    timer = window.setTimeout(place, 150);
    return () => window.clearTimeout(timer);
  }, [focus, after, ctx.size]);
  return (
    <div ref={view} className="ct-viewport" style={{ height }} data-focus={focus}>
      <div
        ref={table}
        className="ct-table"
        style={{ width: ctx.w, height: ctx.h, ...uiScaleStyle(ctx.zoom) }}
      >
        <Board
          {...{
            battlefield: [],
            hand: [],
            ...props,
            viewerSeat: ctx.viewer,
            artUrl: asIs,
          }}
        />
      </div>
    </div>
  );
}

/** One entry's piece failing to draw is said on that entry, never a blank page. */
export class DrawGuard extends Component<
  { id: string; children: ReactNode },
  { failed: string | null }
> {
  override state: { failed: string | null } = { failed: null };
  static getDerivedStateFromError(error: unknown) {
    return { failed: error instanceof Error ? error.message : String(error) };
  }
  override render() {
    if (this.state.failed !== null)
      return (
        <p className="ct-failed" data-draw-failed={this.props.id}>
          This piece failed to draw: {this.state.failed}
        </p>
      );
    return this.props.children;
  }
}
