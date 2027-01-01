import { T } from "../look/lookValues";
// Cheaper "you can pick this" glow, calmer flyers.
//
// The glow used to animate the card's own box-shadow,
// so every marked card was repainted on every frame. Now the card keeps the
// still drop shadow, and a soft layer (`.bf-breath`, casting/choosing.css) drawn right
// after it, over that shadow as the glow was, carries the glow; only the
// opacity of the glow's two halves animates, which the browser composites
// without repainting.
// The card's own movements (a flip, a fighter's lunge, a shake) are played on
// the layer too, so the glow goes where the card goes, as it did when it was
// the card's shadow.
//
// Flyers bob on their own; above FLY_SYNC_AT on
// the table they bob in step on one clock (the page's timeline), and while
// the tab is hidden they do not bob at all.

/** More flyers than this on the table bob in step. */
export const FLY_SYNC_AT = 12;

/** The CSS animations that make a flyer hover: its wrapper's (`.bf-flight`) and its shadow's. */
const FLY_ANIMATIONS: ReadonlySet<string> = new Set(["bf-fly", "bf-fly-shadow"]);
/** One bob (flyers.css `bf-fly`). */
const FLY_LOOP_MS = T[5000]; // not paced: a loop

/** More sick creatures than this on the table drift their z's in step. */
export const ZZ_SYNC_AT = 12;

/** A summoning-sick creature's drifting z's. */
const ZZ_ANIMATIONS: ReadonlySet<string> = new Set(["bf-zz"]);

/** One loop of the z's (battlefield.css `bf-zz`), and a third of it. */
export const ZZ_LOOP_MS = T[2800]; // not paced: a loop
export const ZZ_GAP_MS = T[933]; // not paced: a loop

/** What a card's movement may change that what stands on it must follow. */
const FOLLOWED = ["transform", "translate", "rotate", "scale", "opacity", "filter"];

/**
 * Everything standing on a table card beside its button (which clips its edge): the glow, the tap
 * mark, the pay sign, the gem, a pile's seal, the pointer and the tabs; and a flyer's shadow.
 */
const ON_A_CARD =
  ".bf-breath, .bf-tap, .bf-pay-sign, .bf-gem, .bf-marked-n, .bf-tpointer, .bf-tags, .bf-fly-shadow";

type Css = Animation & { animationName?: string; transitionProperty?: string };
const isCss = (a: Animation) =>
  typeof (a as Css).animationName === "string" || typeof (a as Css).transitionProperty === "string";

const SHADOW = "bf-fly-shadow";
/** A shadow keeps its own blur and fading. */
const SHADOW_FOLLOWS = ["transform", "translate", "rotate", "scale"];

/** Each movement already played on a piece. */
const mirrored = new WeakMap<Element, WeakSet<Animation>>();

/** The card (or tab) a piece stands on: a tab's own glow is right after it. */
function hostOf(piece: Element): HTMLElement | null {
  const before = piece.previousElementSibling as HTMLElement | null;
  if (piece.classList.contains("bf-breath")) return before;
  // A flyer's shadow lies on the table, outside the wrapper its card bobs in.
  const at = piece.classList.contains(SHADOW)
    ? ":scope > .bf-flight > .bf-card"
    : ":scope > .bf-card";
  return piece.parentElement?.querySelector<HTMLElement>(at) ?? null;
}

/** The middle of [host] as [piece] counts it: what it turns and grows about, with its card. */
function middleFor(piece: HTMLElement, host: HTMLElement): string | null {
  if (piece.classList.contains("bf-breath")) return null;
  const x = host.offsetLeft + host.offsetWidth / 2 - piece.offsetLeft;
  const y = host.offsetTop + host.offsetHeight / 2 - piece.offsetTop;
  return `${x}px ${y}px`;
}

/**
 * Plays each card's own movements (its Web Animations: a flip, a lunge, a shake) on everything
 * that stands on it too, from the same moment, so they move as one piece. A click hurries them
 * alike (motion.ts `hurry`). CSS animations are left to CSS (a flyer's marks ride in its bobbing
 * wrapper, `.bf-flight`).
 */
export function followCards(root: ParentNode | null) {
  if (root) follow(root.querySelectorAll<HTMLElement>(ON_A_CARD));
}

function follow(pieces: Iterable<HTMLElement>) {
  for (const piece of pieces) {
    const host = hostOf(piece);
    if (!host || typeof host.getAnimations !== "function" || typeof piece.animate !== "function")
      continue;
    const done = mirrored.get(piece) ?? new WeakSet<Animation>();
    mirrored.set(piece, done);
    for (const animation of host.getAnimations()) {
      if (done.has(animation) || isCss(animation) || animation.playState === "finished") continue;
      const effect = animation.effect as KeyframeEffect | null;
      if (!effect || typeof effect.getKeyframes !== "function") continue;
      const keyframes = effect.getKeyframes();
      const followed = piece.classList.contains(SHADOW) ? SHADOW_FOLLOWS : FOLLOWED;
      if (!keyframes.some((frame) => followed.some((key) => frame[key] !== undefined))) continue;
      const middle = middleFor(piece, host);
      const frames = keyframes.map((frame) => {
        const kept: Keyframe = {};
        if (frame.offset !== null && frame.offset !== undefined) kept.offset = frame.offset;
        if (frame.easing) kept.easing = frame.easing;
        if (frame.composite && frame.composite !== "auto") kept.composite = frame.composite;
        for (const key of followed) if (frame[key] !== undefined) kept[key] = frame[key];
        if (middle) kept["transformOrigin"] = middle;
        return kept;
      });
      // A shake lies over a lunge, on the card and on its marks.
      const over = effect.composite && effect.composite !== "replace";
      const mirror = piece.animate(frames, {
        ...effect.getTiming(),
        ...(over ? { composite: effect.composite } : {}),
      });
      if (animation.startTime !== null) mirror.startTime = animation.startTime;
      else if (animation.currentTime !== null) mirror.currentTime = animation.currentTime;
      if (animation.playbackRate !== 1) mirror.updatePlaybackRate(animation.playbackRate);
      if (animation.playState === "paused") mirror.pause();
      // A card still waiting to start may start a moment before or after its marks.
      if (animation.startTime === null)
        void animation.ready?.then(
          () => {
            if (animation.startTime !== null) mirror.startTime = animation.startTime;
          },
          () => undefined,
        );
      animation.addEventListener("cancel", () => mirror.cancel());
      done.add(animation);
    }
  }
}

// --- Only the cards that started moving -----------------------------------------------

/** Cards with something standing on them that have started a Web Animation since the last look. */
const started = new Set<Element>();
/** Pieces already looked at: a new one has its card's running movements copied once. */
const piecesSeen = new WeakSet<Element>();
let watched: typeof Element.prototype.animate | null = null;

/**
 * Notes every `animate()` on a card that has something beside it,
 * so the Board looks only at those. True while it is the page's animate; false
 * when something replaced it since (a test's stand-in): then nobody knows what
 * started, and the Board looks at every card once, as before 0095.
 */
function watchAnimate(): boolean {
  if (typeof Element === "undefined" || typeof Element.prototype.animate !== "function")
    return false;
  if (Element.prototype.animate === watched) return true;
  // Called below with the element as `this` (apply), as the page calls it.
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const own = Element.prototype.animate;
  const noting = function (this: Element, ...args: Parameters<Element["animate"]>) {
    if (
      this.nextElementSibling?.classList.contains("bf-breath") ||
      (this.classList.contains("bf-card") && this.closest(".bf-slot")?.querySelector(ON_A_CARD))
    )
      started.add(this);
    return own.apply(this, args);
  };
  Element.prototype.animate = noting;
  watched = noting;
  return false;
}
watchAnimate();

/**
 * followCards for what changed only: the cards that started a
 * Web Animation since the last call, and what is new on a card.
 * No card is asked for its animations (which makes the browser work out
 * every style) when nothing started.
 */
export function followStarted(root: ParentNode | null) {
  if (!root) return;
  const pieces = [...root.querySelectorAll<HTMLElement>(ON_A_CARD)];
  if (!watchAnimate()) {
    started.clear();
    for (const piece of pieces) piecesSeen.add(piece);
    follow(pieces);
    return;
  }
  const moved = pieces.filter((piece) => {
    const fresh = !piecesSeen.has(piece);
    piecesSeen.add(piece);
    const host = hostOf(piece);
    return !!host && (fresh || started.has(host));
  });
  started.clear();
  follow(moved);
}

/** Every hovering flyer's CSS animation under the board (or those named). */
function flyAnimations(
  root: Element | null,
  names: ReadonlySet<string> = FLY_ANIMATIONS,
): Animation[] {
  if (!root || typeof root.getAnimations !== "function") return [];
  return root
    .getAnimations({ subtree: true })
    .filter((a) => names.has((a as Css).animationName ?? ""));
}

/**
 * In step: every z's drift runs on the page's own timeline from
 * its zero; each letter keeps its own third of the loop (its delay), so they
 * stay apart.
 */
export function driftInStep(root: Element | null) {
  for (const a of flyAnimations(root, ZZ_ANIMATIONS)) if (a.startTime !== 0) a.startTime = 0;
}

const inStep = new WeakSet<Animation>();
/**
 * In step: every flyer's hover at the same point of its bob, on
 * the page's own timeline (its own offset, the delay, made up for).
 * One already hovering falls into step over one bob, a little faster
 * or slower, and never hops; a new one, or `now` (the tab was hidden), at once.
 */
export function bobInStep(root: Element | null, now = false) {
  if (!root) return;
  const timers = bobTimers.get(root) ?? new Set<number>();
  bobTimers.set(root, timers);
  for (const a of flyAnimations(root)) {
    if (inStep.has(a) && !now) continue;
    inStep.add(a);
    // One bob earlier: a start ahead of a new page's clock would hold the flyer still until then.
    const start = -Number(a.effect?.getTiming().delay ?? 0) - FLY_LOOP_MS;
    const set = () => {
      a.playbackRate = 1;
      a.startTime = start;
    };
    if (now || a.startTime === null) {
      set();
      continue;
    }
    const half = FLY_LOOP_MS / 2;
    const late =
      ((((Number(a.startTime) - start + half) % FLY_LOOP_MS) + FLY_LOOP_MS) % FLY_LOOP_MS) - half;
    a.updatePlaybackRate(1 + late / FLY_LOOP_MS);
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      if (a.playState === "running") set();
    }, FLY_LOOP_MS);
    timers.add(timer);
  }
}

/** A board's waiting "back to its own speed" timers, cleared when the board goes. */
const bobTimers = new WeakMap<Element, Set<number>>();
export function stopBobTimers(root: Element | null) {
  if (!root) return;
  for (const timer of bobTimers.get(root) ?? []) window.clearTimeout(timer);
  bobTimers.delete(root);
}

const STILL_WHEN_HIDDEN: ReadonlySet<string> = new Set([...FLY_ANIMATIONS, ...ZZ_ANIMATIONS]);

/**
 * The tab hidden: no flyer bobs; shown again: they go on.
 * Nor do the z's drift.
 */
export function pauseFlyers(root: Element | null, hidden: boolean) {
  for (const a of flyAnimations(root, STILL_WHEN_HIDDEN)) {
    if (hidden && a.playState === "running") a.pause();
    else if (!hidden && a.playState === "paused") a.play();
  }
}
