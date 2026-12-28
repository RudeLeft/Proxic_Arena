// The battlefield, drawn — PHASE_07 §7.15–§7.20, BATTLEFIELD_RENDERING.md
// §5, §7 steps 2 and 4.
//
// Draws what layout() decides and nothing else: every position comes from
// it, every card is a real <button> placed by transform, and each carries
// its Phase 6 id and state as data attributes so a test reads the board
// the way a player sees it (§7.42, §7.45). No game logic: what a card IS
// is Forge's, from the snapshot; where it is, is layout()'s.
//
// Movement (step 4, PHASE 7 AMENDMENT 6). Every card is one element keyed
// by its object id, in one layer, so when its box changes -- a tap, a row
// re-centring, a land played from the hand, a creature returned to it --
// the same element glides there (a CSS transition on `transform`). A card
// that was nowhere on the board travels in from its zone in the rail; a
// card that left travels to its zone as a "ghost" (no id, no clicks) and
// fades. None of it gates input (§7.36): the board's state is always the
// newest snapshot's, and an animation only decorates the way there.
//
// Lines and effects (step 5, PHASE 7 AMENDMENTS 4 and 7; restyled MTG
// Arena-fashion, owner 2026-10-21): glowing arrows from attackers to what
// they attack and from blockers to what they block, from a spell's card on
// the stack (drawn large at the right edge of the play area) to what it
// targets, which glows, and a chain while an Aura or Equipment's host is
// chosen -- in one SVG layer that takes no clicks. Combat damage plays one
// fight at a time (Phase 10 A-13, fights.ts): the table dims, the fighters
// rear back and lunge, slash marks and numbers land; other damage shows a
// burst and the amount. All of it is drawn from data Forge supplies (§7.61
// B2-B4, B13, and the damage wave's fights); none of it is inferred here.

import { UI_BASE_HEIGHT } from "./uiScale";
import { useScreenTabOrder } from "./tabOrder";
import { useStackRoll } from "./stackRoll";
import { sameContent } from "./sameProps";
import { reducedMotion } from "../motion/reducedMotion";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { COLOUR } from "../look/colours";
import { cardNoteAttrs } from "../sigils/ControlNote";
import { T } from "../look/lookValues";
import { FanCardView, FanMoreView } from "./FanCards";
import { fanBoxes, type FanCard, fanMore, fanReach, peekBox } from "./pileFan";
import { type CompanionSides, handKeep, withCompanions } from "./companion";
import { NextLabel } from "./NextLabel";
import { costChange } from "../card/ManaCost";
import type { PayPip } from "../casting/manaBalls";
import { abilityPayBox, chooseUnderStack } from "../casting/stepAside";
import { type Named, nextSaid, type Speaker } from "./stackRead";
import { closeUpOf, SharpCard } from "../../cards/closeUp";
import { AbilityPaying } from "../casting/AbilityPaying";
import { PAY_LINGER_MS, PAY_RISE_FRESH_MS } from "../casting/leaving";
import { inCombat } from "./membership";
import { HAND_ORIGIN, OPPONENT_HAND_ORIGIN, type Side, TAPPED_ORIGIN } from "./sizes";
import { geometry } from "./geometry";
import { layout } from "./layout";
import type { Box, Geometry, Layout, Viewport } from "./layoutTypes";
import {
  type AnchorId,
  anchors,
  AT_ZONE_SCALE,
  BANISH_MS,
  boxAt,
  boxOfPlaced,
  drawnNow,
  fateMs,
  glideFrames,
  handReadBox,
  handRiseBox,
  hurry,
  LIFE_R,
  MERGE_COLOUR,
  MERGE_DIM,
  MERGE_FLASH_MS,
  MERGE_MS,
  MERGE_PULL_MS,
  MERGE_RING_MS,
  MOVE_MS,
  PACE,
  paced,
  type Placed,
  placedNow,
  plateRects,
  type Point,
  PULL_MS,
  RETURN_MS,
  RIFFLE_BEAT_MS,
  RIFFLE_CARDS,
  RIFFLE_MS,
  riffleFrames,
  SETTLE_EASING,
  SETTLE_MS,
  SWEEP_MS,
  TETHER_MS,
} from "../motion/motion";
import { FireArrow, TargetBeam } from "../casting/Arrows";
import { fireArrow } from "../casting/fireArrow";
import {
  arc,
  arcToRing,
  beamToBanner,
  centreOf,
  facingPort,
  LINE_THEME,
  type LineKind,
  pathOf,
  pointOn,
  type Port,
  type Route,
  routeAt,
  shownShare,
  STUD_AT,
  type TargetRef,
  TIP_GAP,
  topOf,
} from "../motion/arcs";
import { effectSizes, playerPoint } from "../motion/effects";
import {
  drawnWhole,
  stackMarkAt,
  stackPlaces,
  stackScaleSeen,
  stackSpotBoxes,
  stripStep,
  withSpellBoxes,
} from "../motion/stackPlaces";
import { ensureLayerStyles, INSIDE, LAYER, LEVEL } from "../look/layers";
import { AimLayerContext } from "../casting/AimPointer";
import { type FightPlan, type Stand } from "../motion/fights";
import { endLifeSteps } from "../motion/lifeTicks";
import { type BadgeChange, PEEL_MS, TOKEN_MS, WAVE_NUMBER_AT, waves } from "./piles";
import {
  CANVAS_H,
  MILL_BEAT_MS,
  type Pose,
  poseOf,
  showAt,
  showFrames,
  type TileChange,
} from "../motion/graves";
import type { TileMove } from "./boardData";
import {
  greyNumber,
  numberPoint,
  WARD_FLARE_MS,
  wardFlareFrames,
  wardRingMarks,
} from "../motion/survive";
import { PickGem } from "../casting/PickGem";
import { actHandlers } from "./cardClicks";
import { type GoneMark } from "../card/CardBadges";
import { type CardMark, cardMarks, HEX_MARK } from "../sigils/marks";
import {
  COMBAT_POP_MS,
  combatPopFrames,
  HELD_IN_MS,
  heldInFrames,
  MARK_BEAT_MS,
  WHY_PULSE_MS,
  whyPulseFrames,
} from "../motion/markMotion";
import { Breath } from "../motion/Breath";
import {
  bobInStep,
  driftInStep,
  FLY_SYNC_AT,
  followStarted,
  pauseFlyers,
  stopBobTimers,
  ZZ_SYNC_AT,
} from "../motion/breathMotion";
import { TargetPointer } from "../casting/TargetPointer";
import { modeLines, XMedallion, xmedRight } from "../card/SpellMarks";
import { useGoneAfter } from "../motion/goneAfter";
import { ALIVE_BACK_MS, aliveTimes } from "../motion/alive";
import {
  FIZZLE_HOLD_MS,
  glowFrames,
  heldCard,
  type HeldMemory,
  MARK_GROW_MS,
  markFrames,
  nextHeld,
  NO_HELD,
  ORIGINAL_GLOW_MS,
  waitingBoxes,
} from "./copies";
import {
  endSizeSteps,
  type PlayedSize,
  sizesLength,
  sizesStillPlaying,
  startSizeSteps,
} from "../motion/sizeTicks";
import type {
  BoardCard,
  BoardProps,
  Merge,
  OpponentHandCard,
  Return,
  StackView,
} from "./boardTypes";
import { CardFace, figure, lookOf, shortType, STACK_KIND, stackFocus } from "../card/CardFace";
import { type Reading, ReadingCard } from "../card/ReadingCard";
import { flies, sick } from "../motion/idle";
import {
  atRest,
  type Drawn,
  glide,
  gliding,
  SLOT_CARD,
  tickBadge,
  tickTile,
} from "../motion/drawn";
import {
  asMarks,
  ATTACK_BEAT_MS,
  ATTACK_MS,
  ATTACK_SHOWN_MS,
  BLOCK_BEAT_MS,
  BLOCK_MS,
  type Effect,
  type FightMark,
  type Fizzle,
  type Fusion,
  type Ghost,
  ghostKey,
  type Line,
  MERGE_SPARKS,
  type ReturnMark,
  SPLIT_ICON,
  type Strike,
  type Tab,
} from "../motion/ghosts";
import {
  LANDED_FADE_MS,
  LINE_OUT_MS,
  NOT_PAUSED,
  PULSE_MS,
  RESOLVE_MS,
  REST_AGAIN_MS,
  REST_RING,
  REST_RING_X,
  REST_RING_Y,
  SAME_BOARD_MS,
  SPELL_HIT_MS,
  SPLIT_LIFT_MS,
  TETHERS_GONE_MS,
  WASH_MS,
} from "../motion/boardTimes";
import { PeekCard, tabBox } from "./tabs";
import { refKey } from "../casting/stackBeam";
import {
  type Drawing,
  type Item,
  marksOnly,
  sameIds,
  SlotView,
  tableCard,
  type TableCardKey,
} from "./tableCard";
import { liveAimed } from "../casting/TablePointer";
import { handCard, type HandCardKey, theirHandCard, type TheirHandCardKey } from "./handCard";
import { FAN_GONE_MS, type FanBefore, playFans } from "../motion/playFans";
import { stackRestRecord } from "../motion/stackRest";
import { PayPips } from "../casting/PayPips";
import { restartSweep } from "../motion/restartSweep";
import { GhostCard } from "../motion/GhostCard";
import {
  CopyMark,
  FightMarkView,
  FizzleView,
  ReturnMarkView,
  SpellMark,
  StrikeView,
} from "../motion/marksDrawn";
import "./battlefield.css";
import { playDamage } from "../motion/playDamage";
import { playStack } from "../motion/playStack";
import { playLife } from "../motion/playLife";
import { playFightsOf } from "../motion/playFights";
import { playSurvive } from "../motion/playSurvive";
import { readHands } from "../motion/playHands";
import { playDiscards, playIntoPiles, playOutOfPiles } from "../motion/playPiles";
import { readTokensMade } from "../motion/tokensMade";
import { playLandings } from "../motion/playLandings";
import { playNewTabs, playLeavingTabs } from "../motion/playTabs";
import { playMoves } from "../motion/playMoves";
import { playLeaving } from "../motion/playLeaving";
import { playDeaths, playHeldFlights } from "../motion/playDeaths";
import { playResolved } from "../motion/playResolved";
import { playOpening } from "../motion/playOpening";
import { playTicks } from "../motion/playTicks";
import { playAlive } from "../motion/playAlive";
import { playShuffles } from "../motion/playShuffles";
import { type TableUpdate } from "../motion/tableUpdate";

// Spec 0170 -- the layer list as CSS custom properties, once per document.
ensureLayerStyles();

export type { TargetRef } from "../motion/arcs";

/** Spec 0094 -- how much higher 0061's discard pick lifts a hand card (game.css `.bf-picked`). */
const PICK_LIFT = 0.08;

/** Spec 0069 -- an id for a line's own gradient. */
function lookId(key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + key.charCodeAt(i)) | 0;
  return `bf-g${(h >>> 0).toString(36)}`;
}

const NO_CARDS: readonly OpponentHandCard[] = [];
const NO_STACK: readonly StackView[] = [];
const NO_FANS: readonly FanCard[] = [];

export function Board({
  battlefield,
  hand,
  opponentHand = NO_CARDS,
  opponentName = "your opponent",
  viewerName = null,
  onOpponentHand,
  onFanMore,
  splits,
  onSplit,
  viewerSeat,
  artUrl,
  arrivals,
  departures,
  merges,
  returns,
  tileMoves,
  countered,
  leftBy,
  fizzled,
  survive = null,
  opening = null,
  veilHand = false,
  openingDelay = 0,
  restart = null,
  onRestartSwept,
  moments = null,
  flyingOnto = null,
  castFromHand = null,
  castingId = null,
  handLeft = null,
  hiddenStack = null,
  onFrontArriving,
  restPause = NOT_PAUSED,
  quietStack,
  stackPay = null,
  stackPayLive = false,
  stackPayCard = null,
  stackPayAt = null,
  sourceLight = null,
  combat,
  stack,
  copying = NO_STACK,
  pointedStack,
  handCosts,
  damage,
  life,
  sizeChanges: sizes0078,
  dayTime = null,
  pulse = null,
  onPick,
  onInspect,
  choosable,
  unpayable,
  selected,
  marked,
  picked,
  liftHand = null,
  chosenTargets,
  gems,
  shake = null,
  payPicks,
  turnNow = null,
  lit,
  asking,
  fans = NO_FANS,
  companions,
  sideboard = false,
  pileCards,
  piled,
  onStackFocus,
  rail,
  top,
  state,
  overlay,
  castCover = null,
  castCoverSeen,
  castCoverMany,
  landingOnStack = null,
}: BoardProps) {
  const ref = useRef<HTMLDivElement>(null);
  // Spec 0258 item 1 -- Tab among the cards in screen order.
  useScreenTabOrder(ref);
  const cardsRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  // Spec 0059 item 9 -- the attacker pointed at (or focused, or tapped on a
  // touch screen): its attack line shows; at rest none do, its badge says.
  const [aimedSet, setAimed] = useState<string | null>(null);
  // Spec 0222 (F-LAY-13) -- only while that card is still attacking: an
  // attacker that dies or leaves under the pointer (or a combat that ends
  // with it pointed at) gets no pointer-leave, and its line and the dimming
  // of the other fights outlived it. Read from the combat itself, as the
  // lines are, and let go below so it never comes back next combat.
  const aimed = liveAimed(aimedSet, combat);
  useEffect(() => {
    if (aimedSet !== null && aimed === null) setAimed(null);
  }, [aimedSet, aimed]);
  // Spec 0254, item 2 (Decision 120 B) -- an attack just declared strikes,
  // then fades: when each attacker was first seen attacking (those already
  // attacking when the board first drew, long ago), and a redraw when the
  // last strike is over (its line then fades out as every line does).
  const struckAt = useRef<Map<string, number> | null>(null);
  {
    const was = struckAt.current;
    const now = performance.now();
    const seen = new Map<string, number>();
    for (const a of combat?.attackers ?? [])
      seen.set(a.id, was === null ? -Infinity : (was.get(a.id) ?? now));
    struckAt.current = seen;
  }
  const struck = struckAt.current;
  const lastStrike = Math.max(-Infinity, ...struck.values());
  const [, setStruck] = useState(0);
  useEffect(() => {
    const left = lastStrike + ATTACK_SHOWN_MS - performance.now();
    if (!(left > 0)) return undefined;
    // Spec 0276: a timer's delay is a whole number of ms (849.7 runs as 849), so
    // it could fire a fraction early; the redraw then still saw the strike as
    // showing, and with lastStrike unchanged no timer came again -- the attack
    // line stayed drawn. Rounded up, plus a millisecond for the two clocks.
    const timer = window.setTimeout(() => setStruck((n) => n + 1), Math.ceil(left) + 1);
    return () => window.clearTimeout(timer);
  }, [lastStrike]);
  // Spec 0111 -- the one of a soulbond pair pointed at (or keyboard-focused):
  // its partner lifts (`lifted`, below) and both link marks glow.
  const [pointedPair, setPointedPair] = useState<string | null>(null);
  // Spec 0028 — the stack card the player points at: its line shows
  // instead of the front card's, and the rest of the stack fades.
  const [pointedOnStack, setPointedOnStack] = useState<string | null>(null);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  /** Phase 10 A-07: the board wipe's flash, keyed by when it began. */
  const [sweep, setSweep] = useState<number | null>(null);
  // Spec 0222 (F-LAY-14) -- gone in its time, whether or not its animation ran.
  useGoneAfter(sweep, SWEEP_MS, setSweep);
  /** Spec 0089 (Q2 A) -- the opening update last played. */
  const playedOpening = useRef<string | null>(null);
  /** Spec 0102, item 1 -- the restart last swept. */
  const playedRestart = useRef<string | null>(null);
  /** Phase 10 A-08: the gold lines pulling stolen creatures across. */
  const [tethers, setTethers] = useState<{ key: string; from: Point; to: Point }[]>([]);
  /** Phase 10 A-10: the merges' bursts. */
  const [fusions, setFusions] = useState<Fusion[]>([]);
  /** Phase 10 A-14: the riffling libraries; spec 0073: tokens' sparks. */
  const [returnMarks, setReturnMarks] = useState<ReturnMark[]>([]);
  /** Spec 0074: the countering spells' beams striking. */
  const [strikes, setStrikes] = useState<Strike[]>([]);
  /** Spec 0079: the fizzled spells' beams finding nothing. */
  const [fizzles, setFizzles] = useState<Fizzle[]>([]);
  const [effects, setEffects] = useState<Effect[]>([]);
  const wave = useRef<{ key: string } | null>(null);
  /** Spec 0080 -- the last update whose flickers, and whose survivors, were played. */
  const playedFlickers = useRef<string | null>(null);
  const playedSurvive = useRef<string | null>(null);
  /** Spec 0080 -- survivors already shown in a fight (their dome played with the blow). */
  const fightSurvivors = useRef(new Set<string>());
  /** Phase 10 A-13: the fights' marks, the clock they all run on, and the dead's part in them. */
  const [marks, setMarks] = useState<FightMark[]>([]);
  /** Spec 0085 -- each card's marks just ended, shrinking away. */
  const [goneMarks, setGoneMarks] = useState<ReadonlyMap<string, readonly GoneMark[]>>(
    () => new Map(),
  );
  const dropGoneMark = useCallback((key: string) => {
    setGoneMarks((now) => {
      let changed = false;
      const next = new Map<string, readonly GoneMark[]>();
      for (const [card, list] of now) {
        const kept = list.filter((g) => g.key !== key);
        if (kept.length !== list.length) changed = true;
        if (kept.length > 0) next.set(card, kept);
      }
      return changed ? next : now;
    });
  }, []);
  const fightClock = useRef<Animation | null>(null);
  /** Spec 0078 -- the clock a creature shrunk to death counts down on before it breaks. */
  const deathClock = useRef<Animation | null>(null);
  // Spec 0067 -- a board that goes takes its fights' life steps with it.
  useEffect(() => () => endLifeSteps(), []);
  /** A spell's damage: what it hit waits for its burst before it leaves. */
  /** Spec 0084 -- the update whose library shuffles have riffled. */
  const shuffledKey = useRef<string | null>(null);
  /** Spec 0084 -- the board whose comings alive have played (each once). */
  const aliveSeen = useRef<unknown>(null);
  const spellHits = useRef<{
    ids: Set<string>;
    delay: number;
    /** Spec 0083 -- when each hit lands (its crack and number). */
    landed: Map<string, number>;
    /** When they were worked out: the delays count from here (spec 0239, G18). */
    at: number;
  } | null>(null);
  /**
   * Spec 0239 (G18) -- what is left of a wait a spell's hits gave, [ms] from
   * when they came: a creature leaving turns later never waits for the old hit.
   */
  const hitLeft = useCallback((ms: number): number => {
    const gone = performance.now() - (spellHits.current?.at ?? 0);
    return gone < SAME_BOARD_MS ? ms : Math.max(0, ms - gone);
  }, []);
  /** How long a card leaving now waits for the spell that hit it. */
  const struckLeft = useCallback(
    (id: string): number => (spellHits.current?.ids.has(id) ? hitLeft(spellHits.current.delay) : 0),
    [hitLeft],
  );
  const fightGhosts = useRef(
    new Map<string, { frames: Keyframe[]; duration: number; delay: number; shatterAt: number }>(),
  );
  /** Spec 0073 -- when each drawn card's fight ends (its dead shatter), on the fights' clock. */
  const fightEnds = useRef(new Map<string, number>());
  /**
   * Spec 0084 -- a fight or bite spell's blows: when each card was struck, on
   * the fight clock, so its power/toughness changes with its slashes and
   * number (never at the fight's end).
   */
  const strikeAt = useRef(new Map<string, number>());
  /** Spec 0084 -- the fight clock of a fight or bite spell (its spell need not wait for it). */
  const spellFight = useRef<Animation | null>(null);
  const timers = useRef<number[]>([]);
  useLayoutEffect(
    () => () => {
      for (const t of timers.current) window.clearTimeout(t);
    },
    [],
  );
  const elements = useRef(new Map<string, HTMLDivElement>());
  // Spec 0096 -- one callback for every slot, so a slot kept as it was is not redrawn for it.
  /** Spec 0256 (item 14) -- where a card moving or hovering was drawn as its element went. */
  const leftFrom = useRef(new Map<string, Placed>());
  const registerSlot = useCallback((id: string, element: HTMLDivElement | null) => {
    const was = elements.current.get(id);
    if (element) elements.current.set(id, element);
    else elements.current.delete(id);
    // (React lets go of an element before it takes it off the page.)
    const at = !element && was && !atRest(was) ? drawnNow(was) : null;
    if (at) leftFrom.current.set(id, at);
  }, []);
  /** Phase 10 A-10: the merges already played (each board's are played once). */
  const playedMerges = useRef<ReadonlyMap<string, Merge> | undefined>(undefined);
  /** Spec 0074: the tile moves already played (each board's are played once). */
  const playedTiles = useRef<readonly TileMove[] | undefined>(undefined);
  /**
   * Spec 0099 Amendment 1 (3) -- each plate tile's last number run: its
   * changes, its newest number's animation (the clock it runs on) and the
   * number it ends on, so the next board carries what it has not reached.
   */
  const tileRuns = useRef(
    new Map<string, { run: Animation; changes: readonly TileChange[]; end: number }>(),
  );
  const previous = useRef<{
    viewport: Viewport;
    at: Map<string, { box: Box; origin: { x: number; y: number } }>;
    drawn: Map<string, Drawn>;
    mounted: Set<string>;
    /** Spec 0028 — the stack as it was drawn: each object and its card's box. */
    stack: { s: StackView; box: Box }[];
    /** The hand card pointed at then: its rise is a settle, not a Glide. */
    pointed: string | null;
    /** Phase 10 A-17 -- every attached card's tab then. */
    tabs: Map<string, Tab>;
    /** Phase 10 A-13 -- the drawn card each object was drawn as. */
    itemOf: Map<string, string>;
    /** Spec 0073 -- each pile then, by its card: its members, oldest first. */
    piles: Map<string, string[]>;
    cards: Map<string, BoardCard>;
    /** Phase 10 A-11/A-12 -- the drawn cards attacking or blocking then. */
    roles: Map<string, "attack" | "block">;
  } | null>(null);

  /** Phase 10 A-13: how long the fights still playing hold the table (on the animation clock). */
  const holdLeft = () => {
    const clock = fightClock.current;
    if (!clock || clock.playState !== "running") return 0;
    const end = Number(clock.effect?.getComputedTiming().endTime ?? 0);
    const now = Number(clock.currentTime ?? 0);
    return Math.max(0, (end - now) / Math.abs(clock.playbackRate || 1));
  };

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setViewport({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Phase 10 A-13 (found filming the rebuilt stack): the board a combat
  // damage step's wave comes on has already lost the dead, and Forge has
  // already ended the blocks (a dead attacker has none), so its layout is
  // the RESULT -- survivors home, the dead gone. From its very first frame,
  // every card stays where it stood in combat until the fights have played
  // (the clock's end, or a click hurrying it); then all go home together.
  // Pinned here, in the drawing itself, not left to an animation's first
  // frame. Decided as the board is drawn, so nothing waits on an effect.
  const pins = useRef<{ key: string; boxes: Map<string, Box> } | null>(null);
  const [released, setReleased] = useState<string | null>(null);
  if (
    (damage?.combat || damage?.fight) &&
    damage.fights?.length &&
    damage.key !== pins.current?.key &&
    damage.key !== wave.current?.key &&
    previous.current &&
    !reducedMotion()
  ) {
    pins.current = {
      key: damage.key,
      boxes: new Map([...previous.current.at].map(([id, at]) => [id, at.box])),
    };
  }
  const pinned = pins.current && pins.current.key !== released ? pins.current.boxes : null;
  // Spec 0079 (owner) -- the HELD SPOT: a permanent gone while a spell on
  // the stack still aims at it keeps its place, a dashed outline with its
  // name faint inside, until every spell aimed at it is done (a spell that
  // fizzled at it: until its fizzle has played). Remembered between boards,
  // as the pins are; worked out as the board is drawn.
  const heldMemory = useRef<HeldMemory>(NO_HELD);
  const heldFor = useRef<{
    battlefield: readonly BoardCard[];
    stack: readonly StackView[] | undefined;
    tick: number;
  } | null>(null);
  const [heldTick, setHeldTick] = useState(0);
  if (
    heldFor.current?.battlefield !== battlefield ||
    heldFor.current.stack !== stack ||
    heldFor.current.tick !== heldTick
  ) {
    const was = heldFor.current?.stack ?? [];
    const gone = new Set(
      was
        .filter((s) => s.card && fizzled?.has(s.card))
        .flatMap((s) => [s.id, ...(s.members ?? [])]),
    );
    heldMemory.current = nextHeld(
      heldMemory.current,
      battlefield,
      stack ?? [],
      performance.now(),
      heldFor.current?.stack !== stack ? gone : new Set(),
      // On the board's clock: the spot goes when its outline has broken up
      // (releaseHeld, so a click or slow motion moves it too); this is only
      // the latest it can stay, should that never run.
      reducedMotion() ? 0 : FIZZLE_HOLD_MS * 20,
    );
    heldFor.current = { battlefield, stack, tick: heldTick };
  }
  const heldNow = heldMemory.current.held;
  const table = useMemo(
    () =>
      heldNow.size === 0
        ? battlefield
        : [...battlefield, ...[...heldNow].map(([card, spot]) => heldCard(spot, card))],
    [battlefield, heldNow],
  );
  // A spot kept for a fizzle goes when the fizzle has played (sooner when a
  // click hurried it: releaseHeld), at the latest when its time is up.
  useEffect(() => {
    const ends = [...heldNow.values()].flatMap((spot) => (spot.until ? [spot.until] : []));
    if (ends.length === 0) return undefined;
    const t = window.setTimeout(
      () => setHeldTick((n) => n + 1),
      Math.max(0, Math.min(...ends) - performance.now()) + 16,
    );
    return () => window.clearTimeout(t);
  }, [heldNow]);
  /** Spec 0079 -- the held spots whose outline is breaking up now (the fizzle playing). */
  const breaking = useRef(new Set<string>());
  const releaseHeld = (card: string) => {
    const spot = heldMemory.current.held.get(card);
    if (!spot || spot.until === undefined) return;
    const held = new Map(heldMemory.current.held);
    held.delete(card);
    heldMemory.current = { ...heldMemory.current, held };
    setHeldTick((n) => n + 1);
  };
  const laidOut = useMemo(() => {
    const fighting = combat ? inCombat(table, combat) : table;
    // Spec 0070: a card picked to pay stands apart from its pile, and a
    // card picked to tap leans (layout's TAPPED_TILT); paid, it is tapped.
    if (!payPicks || payPicks.size === 0) return fighting;
    return fighting.map((card) => {
      const mark = payPicks.get(card.id);
      return mark ? { ...card, paying: mark.lean ? ("lean" as const) : ("mark" as const) } : card;
    });
  }, [table, combat, payPicks]);
  // Spec 0040 — each side's card size last time, so a side grows back only
  // with room to spare. Kept in state, so layout() itself stays pure.
  const [sideSizes, setSideSizes] = useState<Partial<Record<Side, number>>>({});
  // Spec 0087 -- each side's hand keeps clear of the fan beside its plate.
  const fanViewer = fans.filter((card) => card.side === "viewer").length;
  const fanOpponent = fans.length - fanViewer;
  // Spec 0215 -- the sides with a companion waiting, as a stable value.
  const companionViewer = companions?.viewer;
  const companionOpponent = companions?.opponent;
  const companionSides = useMemo<CompanionSides | undefined>(() => {
    if (!companionViewer && !companionOpponent) return undefined;
    const out: CompanionSides = {};
    if (companionViewer) out.viewer = true;
    if (companionOpponent) out.opponent = true;
    return out;
  }, [companionViewer, companionOpponent]);
  const keepRight = useMemo(
    () =>
      viewport
        ? fanReach(
            { viewer: fanViewer, opponent: fanOpponent },
            withCompanions(geometry(viewport), companionSides),
          )
        : undefined,
    [fanViewer, fanOpponent, viewport, companionSides],
  );
  // Spec 0093 -- each side's land row last time, so a land that taps (or is
  // picked to pay) leaves every other pile in its place; it re-packs once at
  // that side's untap step. Kept here, so layout() itself stays pure.
  // The same ref keeps each side's noncreatures on a middle line (spec 0150:
  // one moves back only with a card's room to spare) and its piles' order (spec
  // 0256). A ref: it changes nothing drawn by itself, so it costs no render.
  // Spec 0256 (item 12): with whose view it was, so Switch sides lays each
  // player's side from that player's own rows.
  const laidBefore = useRef<{ seat: number; out: Layout } | null>(null);
  const turnNumber = turnNow?.turn ?? 0;
  const turnSeat = turnNow?.activeSeat ?? 0;
  const turnPhase = turnNow?.phase ?? "";
  const landTurns = useMemo(() => {
    if (turnNumber <= 0 || turnPhase === "UNTAP") return undefined;
    const side: Side = turnSeat === viewerSeat ? "viewer" : "opponent";
    return { [side]: turnNumber };
  }, [turnNumber, turnSeat, turnPhase, viewerSeat]);
  const result = useMemo(() => {
    if (!viewport) return null;
    const was = laidBefore.current;
    const ownSides = <T,>(sides: T & Partial<Record<Side, unknown>>): T =>
      was && was.seat !== viewerSeat
        ? { ...sides, viewer: sides.opponent, opponent: sides.viewer }
        : sides;
    const out = layout(
      {
        battlefield: laidOut,
        hand,
        opponentHand,
        viewerSeat,
        previousScale: ownSides(sideSizes),
        keepRight,
        companions: companionSides,
        sideboard,
        ...(was
          ? {
              previousLands: ownSides(was.out.lands),
              previousOverflow: ownSides(was.out.overflow),
              previousOrder: ownSides(was.out.order),
            }
          : {}),
        landTurns,
        // Spec 0096 -- places, boxes and lines unchanged keep their objects.
        previousLayout: was?.out,
      },
      viewport,
    );
    laidBefore.current = { seat: viewerSeat, out };
    return out;
  }, [
    laidOut,
    hand,
    opponentHand,
    viewerSeat,
    viewport,
    sideSizes,
    keepRight,
    companionSides,
    sideboard,
    landTurns,
  ]);
  // Spec 0087 -- where each fan card stands now, and where each stood on the
  // board before (kept until the next board: a card cast from the fan rises
  // from there, a trigger or ability of it lifts off there).
  const fanBoxesNow = useMemo(
    () => (result ? fanBoxes(fans, result.geometry) : new Map<string, Box>()),
    [fans, result],
  );
  // Spec 0106 -- each side's "+N", past its fan's places.
  const fanMoreNow = useMemo(() => (result ? fanMore(fans, result.geometry) : []), [fans, result]);
  const fanWas = useRef<FanBefore>({
    fans: NO_FANS,
    boxes: new Map(),
    clones: new Map(),
    piles: new Set(),
    gone: new Map(),
    more: new Set(),
  });
  const fanBox = (id: string): Box | undefined =>
    fanBoxesNow.get(id) ?? fanWas.current.boxes.get(id) ?? fanWas.current.gone.get(id)?.box;
  const scales = result?.scales;
  useEffect(() => {
    if (scales && (scales.viewer !== sideSizes.viewer || scales.opponent !== sideSizes.opponent)) {
      setSideSizes(scales);
    }
  }, [scales, sideSizes]);
  const byId = useMemo(() => new Map(table.map((card) => [card.id, card])), [table]);
  // Phase 9 W-20 -- the stack readable (the whole card, close-up size).
  // Spec 0179 (Decision 46 E2 B, Standard 5 item 4) -- one size, for both
  // players: a question no longer shrinks it (it zoomed 3 -> 1.5 -> 3 within
  // one cast). It steps back to STACK_SCALE only while a card the question
  // lets you choose lies under the readable column, and (spec 0066, item 5)
  // while "Still to pay" is shown, held a moment after the payment question
  // for its last ball: it keeps its size till it goes.
  const stackCount = (stack ?? []).length;
  const choosableUnderStack = useMemo(
    () =>
      !!asking &&
      !!result &&
      !!choosable &&
      chooseUnderStack(result.geometry, result.boxes, choosable, stackCount),
    [asking, result, choosable, stackCount],
  );
  // Spec 0184 (Standard 5 item 9) -- paying for an ability no longer shrinks
  // the stack: the ability's card pays at ABILITY_PAY_SCALE and lands on the
  // readable stack with only a slight grow (lands to tap under the column
  // still step it back, spec 0179's chooseUnder).
  // Spec 0258 item 6 (Decision 125, Canvas 57 S13 C) -- the front spell's
  // targets in a graveyard stand beside it at table size while it waits: it
  // steps down to its 1.5 size at the top of its big space. Not while a card
  // under the column may be chosen: they go back to the strip then.
  const withSpell = useMemo(() => {
    const front = stack?.[0];
    if (!front || choosableUnderStack) return [] as string[];
    const fanned = new Set(fans.map((f) => f.id));
    return front.targets.flatMap((t) => {
      const card = "object" in t && !fanned.has(t.object) ? piled?.get(t.object) : undefined;
      return card && !card.faceDown && card.zone === "graveyard" ? [card.id] : [];
    });
  }, [stack, choosableUnderStack, fans, piled]);
  const stackScale = stackScaleSeen(choosableUnderStack || withSpell.length > 0, false);
  const stackHigh = withSpell.length > 0;
  // Spec 0245 (Decision 107 S8) -- a stack longer than fits rolls behind its front card.
  const stackIds = useMemo(
    () => (stack ?? []).map((s) => (s.count ? `${s.id}x${s.count}` : s.id)),
    [stack],
  );
  const slots = result ? stackSpotBoxes(result.geometry, stackCount, stackScale).length : 0;
  const rolled = useStackRoll(stackIds, slots > 1 ? Math.max(0, stackCount - slots) : 0);

  /**
   * What one object's button does and says (§7.24-§7.30). A pile answers
   * as its first choosable member (tapping "a Forest" is choosing one of
   * them, §7.58), else as its lead.
   */
  // Spec 0190 (Decision 62, Canvas 18 D) -- what the stack item in focus
  // targets wears the pointer: always the front item's, the one pointed at
  // instead while it is pointed at. Spec 0100, item 3 -- an overloaded
  // spell's pointer goes on all it would hit.
  const targeted = useMemo(
    () =>
      new Set(
        (stack ?? [])
          // Never ahead of the table (HID-005): not while its card is still
          // hidden on its way (the other player's cast turning over, flying).
          .filter((s) => s.id === stackFocus(stack, pointedOnStack ?? pointedStack))
          .filter((s) => s.id !== hiddenStack)
          .flatMap((s) => [
            ...s.targets.flatMap((t) => ("object" in t ? [t.object] : [])),
            ...(s.hits ?? []),
          ]),
      ),
    [stack, pointedStack, pointedOnStack, hiddenStack],
  );
  // Spec 0100, item 4 -- divided damage: each target's share, beside its pointer.
  const targetShares = useMemo(() => {
    const s = (stack ?? []).find((e) => e.id === stackFocus(stack, pointedOnStack ?? pointedStack));
    return new Map(Object.entries(s?.shares ?? {}));
  }, [stack, pointedStack, pointedOnStack]);
  // Spec 0100, item 7 / 0190 -- whose the focused entry is: the pointer on
  // its targets is the other player's red, or your gold.
  const focusTheirs = useMemo(() => {
    const s = (stack ?? []).find((e) => e.id === stackFocus(stack, pointedOnStack ?? pointedStack));
    return s?.seat !== undefined && s.seat !== viewerSeat;
  }, [stack, pointedStack, pointedOnStack, viewerSeat]);
  // Spec 0100, item 9 -- the game screen's life shields follow the entry in focus.
  const focusNow = stackFocus(stack, pointedOnStack ?? pointedStack);
  useEffect(() => {
    onStackFocus?.(focusNow);
  }, [focusNow, onStackFocus]);
  // Spec 0100, item 9 (combat Q3 C) -- pointing at a stack card lifts its
  // source and its targets a little, glowing gold; nothing dims.
  // Spec 0111 (canvas "1" A) -- and pointing at one of a soulbond pair lifts
  // its partner, the same light.
  const pairPartner = pointedPair ? byId.get(pointedPair)?.pairedWith : undefined;
  // A pair that ended (or a card that left) under the pointer is let go: its
  // handlers are gone with the pair, so it would never be let go otherwise.
  useEffect(() => {
    if (pointedPair !== null && !pairPartner) setPointedPair(null);
  }, [pointedPair, pairPartner]);
  const lifted = useMemo(() => {
    const out = new Set<string>();
    if (pairPartner && byId.has(pairPartner)) out.add(pairPartner);
    // Spec 0203 -- a payment's sources (a tax's Propaganda), lit while it is asked.
    for (const id of sourceLight ?? []) if (byId.has(id)) out.add(id);
    if (pointedOnStack === null) return out;
    const s = (stack ?? []).find((e) => e.id === pointedOnStack);
    if (!s) return out;
    if (s.source) out.add(s.source);
    for (const t of s.targets) if ("object" in t) out.add(t.object);
    return out;
  }, [stack, pointedOnStack, pairPartner, byId, sourceLight]);
  // Spec 0189 (Decision 61) -- the pointed stack item's source lights in the
  // item's owner's colour, as its stack edge (spec 0181, the same rule for a
  // spectator): red when theirs; yours stays gold.
  const liftedTheirs = useMemo(() => {
    if (pointedOnStack === null) return null;
    const s = (stack ?? []).find((e) => e.id === pointedOnStack);
    return s?.source && s.seat !== undefined && s.seat !== viewerSeat ? s.source : null;
  }, [stack, pointedOnStack, viewerSeat]);
  // Spec 0203 -- the lit sources the other player controls, in their colour.
  const sourceTheirs = useMemo(
    () =>
      new Set(
        (sourceLight ?? []).filter((id) => {
          const seat = byId.get(id)?.seat;
          return seat !== undefined && seat !== viewerSeat;
        }),
      ),
    [sourceLight, byId, viewerSeat],
  );
  const act = useMemo(() => {
    const pickOf = (ids: readonly string[]) => ids.find((id) => choosable?.has(id)) ?? ids[0]!;
    return (ids: readonly string[], inHand = false) => {
      const id = pickOf(ids);
      const canChoose = ids.some((one) => choosable?.has(one));
      // §7.54, owner 2026-11-05 ("dimmed, no glow"): a hand card Forge
      // says cannot be paid for right now is dimmed and does not breathe,
      // but stays clickable -- Forge has the last word. It used to be
      // dimmed only when NOT choosable, which a hand card never is, so the
      // mark never showed. Elsewhere on the board the old rule stands.
      const dim = inHand
        ? canChoose &&
          ids.some((one) => unpayable?.has(one)) &&
          !ids.some((one) => choosable?.has(one) && !unpayable?.has(one))
        : !canChoose && ids.some((one) => unpayable?.has(one));
      const isSelected = ids.some((one) => one === selected);
      const isTargeted = ids.some((one) => targeted.has(one));
      const isLifted = ids.some((one) => lifted.has(one));
      const liftedTheirsHere =
        (liftedTheirs !== null && ids.includes(liftedTheirs)) ||
        ids.some((one) => sourceTheirs.has(one));
      const isChosen = ids.some((one) => chosenTargets?.has(one));
      const isLit = ids.some((one) => lit?.has(one));
      const isPairPointed = pointedPair !== null && ids.includes(pointedPair);
      // W-14: how many of these are selected for the attack or block.
      const marks = marked ? ids.filter((one) => marked.includes(one)).length : 0;
      const isPicked = ids.some((one) => picked?.has(one));
      const pay = ids.map((one) => payPicks?.get(one)).find((mark) => mark !== undefined);
      // Spec 0175 (Decision 36) -- chosen: a gold edge and the gold gem.
      const gem = ids.map((one) => gems?.get(one)).find((n) => n !== undefined);
      // Spec 0176 -- an attacker or blocker selected keeps combat's own ring:
      // its gem, no gold edge. A wrong click shakes the card.
      const shaking = shake && ids.includes(shake.objectId) ? ` bf-shake-${shake.n % 2}` : "";
      return {
        className: `${shaking}${gem !== undefined && !marks ? " bf-gem-chosen" : ""}${canChoose && !dim ? " bf-choosable" : ""}${isSelected ? " bf-selected" : ""}${dim ? " bf-unpayable" : ""}${isTargeted ? " bf-targeted" : ""}${isLifted ? " bf-lifted" : ""}${liftedTheirsHere ? " bf-lifted-theirs" : ""}${isChosen ? " bf-chosen-target" : ""}${marks ? " bf-marked" : ""}${isLit ? " bf-lit" : ""}${isPicked ? " bf-picked" : ""}${pay ? ` bf-pay-picked bf-pay-${pay.tone}` : ""}`,
        marks,
        chosen: isChosen,
        gem,
        // Spec 0190 (Decision 62) -- the pointer goes on it: a target of the
        // stack item in focus, or one you have chosen for your own spell.
        targeted: isTargeted || isChosen,
        // Spec 0100, item 7 / 0190 -- in the other player's red (one
        // you chose is yours: gold).
        theirs: isTargeted && !isChosen && focusTheirs,
        // Spec 0100, item 4 -- its share of divided damage, beside the pointer.
        share:
          isTargeted && !isChosen
            ? ids.map((one) => targetShares.get(one)).find((n) => n !== undefined)
            : undefined,
        pay,
        // Spec 0090 (2) -- it breathes "you can pick this" (the soft layer,
        // Breath): choosable and not dimmed (a tab, always then). A card
        // picked to pay holds still, and one picked or marked -- except a
        // flyer, whose hover and breath went on: as the CSS before 0090 had it.
        breathing: canChoose && !dim,
        still: marks > 0 || isPicked,
        data: {
          "data-choosable": canChoose ? "true" : undefined,
          "data-selected": isSelected ? "true" : undefined,
          "data-marked": marks ? String(marks) : undefined,
          "data-unpayable": dim ? "true" : undefined,
          "data-chosen-target": isChosen ? "true" : undefined,
          "data-gem": gem !== undefined ? String(gem) : undefined,
          "data-lit": isLit ? "true" : undefined,
          "data-picked": isPicked ? "true" : undefined,
          "data-pay-picked": pay ? pay.word : undefined,
          "data-lifted": isLifted ? "true" : undefined,
          "data-lifted-tone": liftedTheirsHere ? "theirs" : undefined,
          "data-pair-pointed": isPairPointed ? "true" : undefined,
        },
        /** Spec 0096 -- the one a click picks (a pile's first choosable member, else its lead). */
        pickId: id,
        handlers: actHandlers(id, ids, onPick, onInspect),
      };
    };
  }, [
    choosable,
    unpayable,
    selected,
    marked,
    picked,
    chosenTargets,
    gems,
    shake,
    payPicks,
    lit,
    targeted,
    targetShares,
    focusTheirs,
    lifted,
    liftedTheirs,
    sourceTheirs,
    pointedPair,
    onPick,
    onInspect,
  ]);

  // Spec 0090 (3) -- more than FLY_SYNC_AT flyers on the table bob in step,
  // and stay in step until none is left (going out of step would jump them).
  const flyingNow = battlefield.filter(flies).length;
  const inStepRef = useRef(false);
  const inStep = flyingNow > FLY_SYNC_AT || (inStepRef.current && flyingNow > 0);
  inStepRef.current = inStep;
  // Spec 0092 (3) -- and more than ZZ_SYNC_AT sick creatures drift their z's in step.
  const sickNow = battlefield.filter(sick).length;
  const zzStepRef = useRef(false);
  const zzStep = sickNow > ZZ_SYNC_AT || (zzStepRef.current && sickNow > 0);
  zzStepRef.current = zzStep;

  // Spec 0096 -- each object's drawing as last made, by its key: an object
  // nothing happened to keeps its drawing and its Item, so the board's own
  // drawing skips it (SlotView) and React never walks into it.
  const drawings = useRef(new Map<string, Drawing>());
  // The game screen's pick and inspect change with every board; a kept
  // drawing calls the latest through these (stable) ones.
  const onPickNow = useRef(onPick);
  onPickNow.current = onPick;
  const onInspectNow = useRef(onInspect);
  onInspectNow.current = onInspect;
  const pickNow = useCallback(
    (objectId: string, members?: readonly string[]) => onPickNow.current?.(objectId, members),
    [],
  );
  const inspectNow = useCallback((objectId: string) => onInspectNow.current?.(objectId), []);
  const items = useMemo<Item[]>(() => {
    if (!result) return [];
    const g = result.geometry;
    const sideOf = (seat: number) => (seat === viewerSeat ? "viewer" : "opponent");
    const out: Item[] = [];
    const was = drawings.current;
    const now = new Map<string, Drawing>();
    drawings.current = now;
    const kept = <K,>(
      name: string,
      key: K,
      make: (key: K) => { drawn: Drawn; content: ReactNode },
      id: string,
      ids: string[],
      box: Box,
      origin: { x: number; y: number },
    ): Item => {
      const before = was.get(name);
      const made: Drawing =
        before && before.make === make && sameContent(before.key, key)
          ? before
          : { key, make, ...make(key), item: null };
      now.set(name, made);
      const item = made.item;
      if (item && item.box === box && item.origin === origin && sameIds(item.ids, ids)) return item;
      made.item = { id, ids, box, origin, drawn: made.drawn, content: made.content };
      return made.item;
    };

    // Owner 2026-11-01 (item 3) -- rows whose cards overlap: a flyer there
    // only bobs (no sway into the next card).
    const crowded = new Set<string>();
    const byRow = new Map<string, Box[]>();
    for (const slot of result.slots) {
      const boxes = byRow.get(slot.row) ?? [];
      boxes.push(slot.box);
      byRow.set(slot.row, boxes);
    }
    for (const [row, boxes] of byRow) {
      const sorted = [...boxes].sort((a, b) => a.x - b.x);
      if (sorted.some((box, i) => i > 0 && box.x - sorted[i - 1]!.x < sorted[i - 1]!.w * 0.98))
        crowded.add(row);
    }

    // Spec 0059 item 9, spec 0063 -- what each unblocked attacker attacks (a
    // blocked one hits its blockers, spec 0037): its words, and its line on
    // pointing. Every attacker answers pointing, blocked ones too.
    const blockedIds = new Set((combat?.blocks ?? []).map((b) => b.attacker));
    const aims = new Map<string, TargetRef>();
    const attacks = new Map<string, TargetRef>();
    for (const a of combat?.attackers ?? []) {
      attacks.set(a.id, a.target);
      if (!blockedIds.has(a.id)) aims.set(a.id, a.target);
    }
    // Spec 0063 (R2) -- what is attacked glows; brighter while an attacker
    // aimed at it is pointed at, and the pointed blocked attacker's
    // blockers light up blue.
    const leadOf = new Map<string, string>();
    for (const slot of result.slots) for (const id of slot.ids) leadOf.set(id, slot.ids[0]!);
    const attacked = new Set<string>();
    const hot = new Set<string>();
    for (const [id, target] of aims) {
      if (!("object" in target)) continue;
      attacked.add(target.object);
      if (aimed !== null && leadOf.get(id) === aimed) hot.add(target.object);
    }
    const litBlockers = new Set<string>();
    for (const b of combat?.blocks ?? []) {
      if (aimed !== null && leadOf.get(b.attacker) === aimed) litBlockers.add(b.blocker);
    }
    for (const slot of result.slots) {
      const lead = byId.get(slot.ids[0]!)!;
      // Spec 0079 (owner) -- a held spot: the place of a permanent gone while
      // a spell still aims at it. A dashed outline with its name faint inside;
      // nothing to click, nothing slides into it.
      if (lead.held) {
        const of = lead.id.slice("held:".length);
        const name = lead.known && !lead.faceDown ? lead.name : "";
        out.push({
          id: lead.id,
          ids: [lead.id],
          box: slot.box,
          origin: TAPPED_ORIGIN,
          drawn: {
            name,
            look: lookOf(lead.kind, lead.types),
            type: "",
            pt: "",
            art: null,
            faceDown: false,
            known: false,
            side: slot.row.startsWith("viewer") ? "viewer" : sideOf(lead.seat),
          },
          content: (
            <div className="bf-held" data-held={of}>
              {name && <span className="bf-held-name">{name}</span>}
            </div>
          ),
        });
        continue;
      }
      const count = slot.ids.length;
      const side = slot.row.startsWith("viewer") ? "viewer" : sideOf(lead.seat);
      const attached = slot.attached.map((id) => byId.get(id)!);
      const attacker = slot.ids.map((id) => attacks.get(id)).find((t) => t !== undefined);
      const glows = slot.ids.some((id) => attacked.has(id));
      const leadAct = act(slot.ids);
      // Spec 0096 -- everything this card's drawing is made from; the same as
      // last update, it is the same drawing (and React skips it).
      const key: TableCardKey = {
        lead,
        attached,
        row: slot.row,
        blocks: slot.faces ?? lead.blocks,
        // Spec 0073 -- a card cast onto its twins counts once its flight has
        // landed on the pile, never before.
        count,
        shownCount:
          flyingOnto !== null && flyingOnto !== lead.id && slot.ids.includes(flyingOnto)
            ? count - 1
            : count,
        side,
        ids: slot.ids,
        act: marksOnly(leadAct),
        tags: attached.map((card) => marksOnly(act([card.id]))),
        crowded: crowded.has(slot.row),
        aims: attacker ? refKey(attacker) : undefined,
        aimedHere: attacker !== undefined && aimed === lead.id,
        attacked: glows ? (slot.ids.some((id) => hot.has(id)) ? "hot" : "true") : undefined,
        pointedBlocker: slot.ids.some((id) => litBlockers.has(id)),
        shown: lead.attacking || lead.blocking ? shownShare(result.slots, lead.id) : 1,
        zzStep,
        gone: goneMarks.get(lead.id),
        onGone: dropGoneMark,
        drawnH: (pinned?.get(lead.id) ?? slot.box).h,
        artUrl,
        onPick: onPick ? pickNow : undefined,
        onInspect: onInspect ? inspectNow : undefined,
        setAimed,
        setPaired: setPointedPair,
        viewerSeat,
      };
      out.push(
        kept(
          `t:${lead.id}`,
          key,
          tableCard,
          lead.id,
          [...slot.ids, ...slot.attached],
          pinned?.get(lead.id) ?? slot.box,
          TAPPED_ORIGIN,
        ),
      );
    }

    for (const card of hand) {
      const rest = result.boxes.get(card.id);
      if (!rest) continue;
      // Spec 0094 -- pointed at, it only rises a little; the reading card
      // above the fan shows the whole card (ReadingCard, below).
      // Spec 0174 (E0 0.4) -- the hand card being shown as the big casting
      // card neither rises nor has a reading card: it is drawn once, there.
      const zoomed = card.id !== castFromHand && (pointed === card.id || liftHand === card.id);
      const key: HandCardKey = {
        card,
        // Owner 2026-10-21: the cost the cast would take right now when
        // Forge has said (you hold priority), the printed cost otherwise.
        now: handCosts?.get(card.id) ?? null,
        zoomed,
        act: marksOnly(act([card.id], true)),
        artUrl,
        onPick: onPick ? pickNow : undefined,
        onInspect: onInspect ? inspectNow : undefined,
        setPointed,
        drawnH: (zoomed ? handRiseBox(rest, g) : rest).h,
      };
      out.push(
        kept(
          `h:${card.id}`,
          key,
          handCard,
          card.id,
          [card.id],
          zoomed ? handRiseBox(rest, g) : rest,
          HAND_ORIGIN,
        ),
      );
    }

    // Spec 0031 — the opponent's hand: backs, and any card shown to you.
    // Clicking it opens the shown cards, as the plate's Hand tile did.
    opponentHand.forEach((card, i) => {
      const rest = result.boxes.get(card.id);
      if (!rest) return;
      // Spec 0071, item 2, as spec 0094 has it -- a card you may see comes
      // down a little while pointed at, and the reading card under their
      // hand shows the whole card; a hidden back never moves.
      const slid = !!card.shown && pointed === card.id;
      const key: TheirHandCardKey = {
        card,
        nth: i,
        of: opponentHand.length,
        slid,
        artUrl,
        onOpponentHand,
        setPointed,
        drawnH: (slid ? handRiseBox(rest, g, "opponent") : rest).h,
      };
      out.push(
        kept(
          `o:${card.id}`,
          key,
          theirHandCard,
          card.id,
          [card.id],
          slid ? handRiseBox(rest, g, "opponent") : rest,
          OPPONENT_HAND_ORIGIN,
        ),
      );
    });
    return out;
  }, [
    result,
    byId,
    onPick,
    onInspect,
    pickNow,
    inspectNow,
    hand,
    opponentHand,
    onOpponentHand,
    viewerSeat,
    artUrl,
    pointed,
    liftHand,
    castFromHand,
    act,
    handCosts,
    pinned,
    combat,
    aimed,
    flyingOnto,
    goneMarks,
    dropGoneMark,
    zzStep,
  ]);
  // Spec 0256 (item 18) -- the cards are drawn in the order they first came,
  // whoever attacks (each one's layer says what is on top): a card moved in the
  // page would start its hover again, and lose the keyboard's focus.
  const cameInOrder = useRef<readonly string[]>([]);
  const drawnItems = useMemo(() => {
    const now = new Map(items.map((item) => [item.id, item]));
    const ids = new Set([...cameInOrder.current.filter((id) => now.has(id)), ...now.keys()]);
    cameInOrder.current = [...ids];
    return cameInOrder.current.map((id) => now.get(id)!);
  }, [items]);
  // Spec 0094 -- the reading card of the hand card pointed at (or focused):
  // yours above your hand, a card of theirs you may see below theirs.
  const reading = useMemo((): Reading | null => {
    if (!result || !pointed) return null;
    const g = result.geometry;
    // Spec 0174 (E0 0.4) -- not for the hand card shown as the big casting card.
    const mine = hand.find((card) => card.id === pointed && card.id !== castFromHand);
    if (mine) {
      const rest = result.boxes.get(mine.id);
      if (!rest) return null;
      const a = act([mine.id], true);
      const now = handCosts?.get(mine.id) ?? null;
      const change = costChange(now, mine.manaCost);
      return {
        id: mine.id,
        side: "viewer",
        box: handReadBox(
          rest,
          g,
          "viewer",
          handKeep(g, "viewer", keepRight?.viewer),
          a.data["data-picked"] ? PICK_LIFT : 0,
        ),
        cardH: g.cardH,
        cardW: g.cardW,
        name: mine.name,
        art: mine.art ? artUrl(mine.art) : null,
        cost: change && now ? now : null,
        change,
        className: a.className,
        breathes: a.breathing && !a.pay && !a.still,
        pay: a.pay ? a.pay.tone : null,
        seen: !!mine.seen,
        face: {
          name: mine.name,
          look: lookOf(mine.kind, mine.types),
          type: shortType(mine.types),
          pt: figure(mine),
          art: mine.art ? artUrl(mine.art) : null,
          crop: mine.crop ? artUrl(mine.crop) : null,
          faceDown: false,
          side: "viewer",
          cost: now ?? mine.manaCost ?? null,
          costChange: change,
          costFirst: true,
        },
      };
    }
    const theirs = opponentHand.find((card) => card.id === pointed && card.shown);
    const shown = theirs?.shown;
    const rest = theirs && result.boxes.get(theirs.id);
    if (!theirs || !shown || !rest) return null;
    return {
      id: theirs.id,
      side: "opponent",
      box: handReadBox(rest, g, "opponent", handKeep(g, "opponent", keepRight?.opponent)),
      cardH: g.cardH,
      cardW: g.cardW,
      name: shown.name,
      art: shown.art ? artUrl(shown.art) : null,
      cost: null,
      change: null,
      className: "",
      breathes: false,
      pay: null,
      seen: !!shown.seen,
      face: {
        name: shown.name,
        look: lookOf(shown.kind, shown.types),
        type: shortType(shown.types),
        pt: figure(shown),
        art: shown.art ? artUrl(shown.art) : null,
        crop: shown.crop ? artUrl(shown.crop) : null,
        faceDown: false,
        side: "opponent",
        cost: shown.manaCost ?? null,
      },
    };
  }, [result, pointed, hand, opponentHand, act, handCosts, artUrl, keepRight, castFromHand]);
  // A card pointed at that has left the hand (cast, discarded) is no longer
  // pointed at: back in the hand, it waits for the pointer again.
  useEffect(() => {
    if (!pointed) return;
    if (hand.some((card) => card.id === pointed)) return;
    if (opponentHand.some((card) => card.id === pointed && card.shown)) return;
    setPointed(null);
  }, [pointed, hand, opponentHand]);
  // A card selected to attack or block draws over its neighbours, the steal
  // tether and the wash (LEVEL.picked, spec 0258 item 5); one wearing the
  // target pointer (spec 0190) over its neighbours too (LEVEL.marked): its
  // arrow stands above it, over the row above, never under that row's cards.
  const zOf = (item: Item) =>
    item.ids.some((one) => marked?.includes(one))
      ? LEVEL.picked
      : item.ids.some((one) => targeted.has(one) || chosenTargets?.has(one))
        ? LEVEL.marked
        : item.box.z;

  /** Where every object is drawn now: piles' members and hosts' tags
   * share their card's box. */
  const positions = useMemo(() => {
    const at = new Map<string, { box: Box; origin: { x: number; y: number }; item: string }>();
    for (const item of items) {
      for (const id of item.ids) at.set(id, { box: item.box, origin: item.origin, item: item.id });
    }
    return at;
  }, [items]);

  // Spec 0066, item 1 -- a stack card's arrows wait until it has arrived.
  // A card cast is hidden under its flight (`hiddenStack`, yours and the
  // other player's); a trigger or ability rises out of its card (RISE_MS);
  // anything else slides in (STACK_IN_MS). `arriving` says until when.
  const stackEls = useRef(new Map<string, HTMLDivElement>());
  const arriving = useRef(new Map<string, number>());
  const rose = useRef(new Set<string>());
  /**
   * Spec 0184 (E7 b) -- where the ability being paid for was drawn last (its
   * card at the stack's next spot), by its source: its stack card rises from
   * there, solid, once paid.
   */
  const payRise = useRef<{ source: string; box: Box; at: number } | null>(null);
  // The ability's card stays while its last mana ball lands (GameScreen holds
  // `stackPay` for it after the question): until its stack card takes over,
  // never a moment with neither.
  // The real game showed one frame with neither between the question's end
  // and the stack card's board, so it also lingers PAY_LINGER_MS after that.
  // Spec 0254 -- it may be paid over a stack that is not empty: `before` holds
  // the stack entries there when it began, so its own stack card is the new one.
  const heldPayCard = useRef<{
    card: NonNullable<typeof stackPayCard>;
    pips: readonly PayPip[];
    until: number | null;
    before: ReadonlySet<string>;
  } | null>(null);
  const [, setPayLinger] = useState(0);
  {
    const held = heldPayCard.current;
    if (stackPayCard)
      heldPayCard.current = {
        card: stackPayCard,
        pips: stackPay && stackPay.length > 0 ? stackPay : (held?.pips ?? []),
        until: null,
        before:
          held?.card.id === stackPayCard.id ? held.before : new Set((stack ?? []).map((s) => s.id)),
      };
    else if (held && stackPay && stackPay.length > 0)
      heldPayCard.current = { ...held, pips: stackPay };
    else if (held && held.until === null)
      heldPayCard.current = { ...held, until: performance.now() + PAY_LINGER_MS };
    else if (held && held.until !== null && performance.now() >= held.until)
      heldPayCard.current = null;
  }
  const payHeld = heldPayCard.current;
  // Spec 0203 -- a tax's card, where it is drawn now (none: the stack spot, as before).
  const payFoot = stackPayAt ? (positions.get(stackPayAt)?.box ?? null) : null;
  const payCard = stackPayCard ?? payHeld?.card ?? null;
  // Spec 0254 -- the ability's own stack card, once it is there (the front one).
  const payLanded =
    !!payHeld &&
    (stack ?? []).some(
      (s) =>
        s.kind === "ability" &&
        (s.source ?? s.leftFrom) === payHeld.card.id &&
        !payHeld.before.has(s.id),
    );
  const payUntil = payHeld?.until ?? null;
  useEffect(() => {
    if (payUntil === null) return undefined;
    const timer = window.setTimeout(
      () => setPayLinger((n) => n + 1),
      Math.max(0, payUntil - performance.now()) + 16,
    );
    return () => window.clearTimeout(timer);
  }, [payUntil]);
  const paidFrom = (s: StackView): Box | undefined => {
    const was = payRise.current;
    // Spec 0254 -- or the card sacrificed to pay for it (a Food), gone since.
    const from = s.source ?? s.leftFrom;
    return s.kind === "ability" &&
      !!from &&
      was?.source === from &&
      performance.now() - was.at < PAY_RISE_FRESH_MS
      ? was.box
      : undefined;
  };
  // Spec 0088 (Q1 A) -- triggers waiting for their spell to land (cascade), by the spell's stack id
  // (spec 0239, G18: each of them, a spell can have two).
  const afterLanding = useRef(new Map<string, (() => void)[]>());
  const [, setArrived] = useState(0);
  // Spec 0082 -- each card of copies made together is ONE element while it
  // lasts: on its way (beside the entry it copies), landing on the stack and
  // ticking down. Its React key is its lasting key -- or, when that key is
  // new and a copy on it was drawn just before on a card now gone (the one
  // being aimed picked its target; the cards landed), that card's key.
  // `copyCards` is what each was last drawn as: its key, count, box, things.
  const copyCards = useRef(new Map<string, { n: number; box: Box; things: readonly string[] }>());
  // Spec 0083 (L2) -- the element each stack entry was last drawn on, by
  // entry id (every member of an "xN" card too): when the entry leading a
  // card of identical triggers resolves, the next one takes the card over
  // -- the same element, never a new card popping in at full strength.
  const drawnOn = useRef(new Map<string, string>());
  const renderKeys = useMemo(() => {
    const out = new Map<string, string>();
    const all = [...(stack ?? []), ...copying];
    const present = new Set(all.map((s) => s.key ?? s.id));
    const taken = new Set<string>();
    const lastDrawn = drawnOn.current;
    const next = new Map<string, string>();
    for (const s of all) {
      let k = s.key ?? s.id;
      if (!s.key) {
        // Was it (or one of its members) drawn on a card whose own lead has
        // gone? That card is this one.
        const inherited = [s.id, ...(s.members ?? [])]
          .map((id) => lastDrawn.get(id))
          .find(
            (old) =>
              old !== undefined && (old === s.id || !all.some((o) => o !== s && o.id === old)),
          );
        if (inherited) k = inherited;
      }
      if (s.key && !copyCards.current.has(k)) {
        for (const [old, was] of copyCards.current) {
          if (present.has(old) || taken.has(old)) continue;
          if ((s.things ?? []).some((t) => was.things.includes(t))) {
            k = old;
            break;
          }
        }
      }
      while (taken.has(k)) k += "+";
      taken.add(k);
      out.set(s.id, k);
      for (const id of [s.id, ...(s.members ?? [])]) next.set(id, k);
    }
    drawnOn.current = next;
    return out;
  }, [stack, copying]);
  const keyOf = (s: StackView) => renderKeys.get(s.id) ?? s.key ?? s.id;
  // Spec 0082 -- copies still peeling onto their card: not drawn on it yet.
  const peeling = useRef(new Set<string>());
  // Spec 0079 (Q3 B): every entry an "xN" card stood for was seen -- the
  // next of a storm's copies leading the card is no new card.
  const seenStack = previous.current
    ? new Set(previous.current.stack.flatMap((was) => [was.s.id, ...(was.s.members ?? [])]))
    : null;
  // Spec 0184 (E5 A) -- an entry left the stack with this stack (kept for
  // every render of it, so the wait is not dropped by a re-render).
  const stackSeen = useRef<{ stack: typeof stack; left: boolean }>({ stack, left: false });
  if (stackSeen.current.stack !== stack) {
    const was = stackSeen.current.stack ?? [];
    stackSeen.current = {
      stack,
      left: was.some((w) => !(stack ?? []).some((s) => s.id === w.id)),
    };
  }
  const stackLeftNow = stackSeen.current.left;
  const freshOnStack = (s: StackView) =>
    seenStack !== null && !seenStack.has(s.id) && s.id !== hiddenStack && !quietStack?.has(s.id);
  // Spec 0084 -- an ability whose card left the table as it was played (a
  // Treasure, a Clue, a fetch land sacrificed to pay for it; Karn going to
  // 0 loyalty) lifts off where that card was, as it goes: never fades in at
  // the stack spot.
  // Spec 0086, Amendment 1 -- a trigger whose card is not on the table but
  // drawn in the rail rises from its picture there: the monarch's draw from
  // the crown, the initiative's venture, a dungeon room's, an emblem's: each
  // from its tile on the player's plate (marked data-rise-from).
  const railBox = (s: StackView): Box | undefined => {
    // Spec 0087 -- and an ability or trigger of a card in a pile: from the
    // card in its fan, else from its pile's tile (riseFrom "pile:...").
    if (
      (s.kind !== "trigger" && s.kind !== "ability") ||
      !s.riseFrom ||
      typeof document === "undefined"
    )
      return undefined;
    const el = document.querySelector(`[data-rise-from="${s.riseFrom}"]`);
    const root = ref.current;
    if (!el || !root) return undefined;
    const drawn = el.getBoundingClientRect();
    const rb = root.getBoundingClientRect();
    const k = root.offsetWidth > 0 ? rb.width / root.offsetWidth || 1 : 1;
    // Growing in from nothing as it arrives with this board (scale 0): its
    // place on the screen is its centre, its size its layout's (in its
    // parent's scale).
    let r = { left: drawn.left, top: drawn.top, width: drawn.width, height: drawn.height };
    if (r.width === 0 && r.height === 0) {
      const own = el as HTMLElement;
      const parent = own.parentElement;
      const p = parent?.getBoundingClientRect();
      const ps = parent && p && parent.offsetWidth > 0 ? p.width / parent.offsetWidth || k : k;
      const w = (own.offsetWidth || 0) * ps;
      const h = (own.offsetHeight || 0) * ps;
      if (w === 0 && h === 0) return undefined;
      r = { left: drawn.left - w / 2, top: drawn.top - h / 2, width: w, height: h };
    }
    return {
      x: (r.left - rb.left) / k,
      y: (r.top - rb.top) / k,
      w: r.width / k,
      h: r.height / k,
      scale: 1,
      rotation: 0,
      z: 0,
    };
  };
  // Spec 0087 -- and a card standing in a fan (now, or on the board before).
  const sourceBox = (id: string): Box | undefined =>
    positions.get(id)?.box ?? previous.current?.at.get(id)?.box ?? fanBox(id);
  for (const s of stack ?? []) {
    if (
      freshOnStack(s) &&
      !s.copy &&
      (s.kind === "trigger" || s.kind === "ability") &&
      ((!!s.source && positions.has(s.source) && byId.has(s.source)) ||
        paidFrom(s) !== undefined ||
        (!!s.leftFrom && (!!previous.current?.at.get(s.leftFrom) || !!fanBox(s.leftFrom))) ||
        railBox(s) !== undefined) &&
      !reducedMotion()
    )
      rose.current.add(s.id);
  }
  // A cast card that has just landed: its stack card is shown whole at
  // once under the flight (spec 0174; spec 0216: the slot no longer eases
  // its opacity at all); its arrows wait for that too.
  const wasHidden = useRef<string | null>(null);
  const justLanded = wasHidden.current !== hiddenStack ? wasHidden.current : null;
  const stackWaiting = (s: StackView) =>
    s.id === hiddenStack ||
    s.id === justLanded ||
    freshOnStack(s) ||
    (arriving.current.get(s.id) ?? 0) > performance.now();
  // Spec 0105 -- the top of the stack resting (nobody can answer it): the
  // ring on its corner empties from the moment its card has landed on this
  // screen until `rest.ms` after the board that said so arrived -- one CSS
  // animation of that length. The card itself leaves with the next board
  // (the resolution), never on a page timer: the screen cannot run ahead of
  // the game (ARCH-003). `restSeen`: when each resting entry was first drawn
  // with its rest; `restLanded`: when it had landed.
  const restSeen = useRef(new Map<string, number>());
  const restLanded = useRef(new Map<string, number>());
  // Spec 0120 (D10) -- after a pause the rest runs again, whole: from when the game went on.
  const restAgain = useRef<{ epoch: number; at: number }>({ epoch: restPause.epoch, at: 0 });
  if (restAgain.current.epoch !== restPause.epoch)
    restAgain.current = { epoch: restPause.epoch, at: performance.now() };
  const restRing = (s: StackView, i: number): number | null => {
    if (!s.rest || i !== 0 || s.waiting) return null;
    const now = performance.now();
    const again = restAgain.current.at;
    if (again > 0 && (restSeen.current.get(s.id) ?? now) < again)
      return Math.max(0, Math.min(s.rest.ms, REST_AGAIN_MS) - (now - again));
    const seen = restSeen.current.get(s.id) ?? now;
    restSeen.current.set(s.id, seen);
    if (stackWaiting(s)) return null;
    let landed = restLanded.current.get(s.id);
    if (landed === undefined) {
      landed = now;
      restLanded.current.set(s.id, landed);
      stackRestRecord().push({
        id: s.id,
        name: s.name,
        ms: s.rest.ms,
        seen,
        landed,
        ring: Math.max(0, s.rest.ms - (landed - seen)),
        left: null,
      });
    }
    return Math.max(0, s.rest.ms - (landed - seen));
  };
  // Spec 0174 (Gate 7a E0 0.2) -- the front card still on its way: the
  // response countdown waits for it (GameScreen `counting`), told before
  // this frame is painted, so no ring is drawn for it while it is unseen.
  const frontCard = stack?.[0];
  const frontArriving = !!frontCard && stackWaiting(frontCard);
  const frontArrivingRef = useRef(onFrontArriving);
  frontArrivingRef.current = onFrontArriving;
  useLayoutEffect(() => {
    frontArrivingRef.current?.(frontArriving);
  }, [frontArriving]);
  useLayoutEffect(() => {
    const here = new Set((stack ?? []).map((s) => s.id));
    const now = performance.now();
    for (const r of stackRestRecord()) if (r.left === null && !here.has(r.id)) r.left = now;
    for (const id of [...restSeen.current.keys()]) {
      if (here.has(id)) continue;
      restSeen.current.delete(id);
      restLanded.current.delete(id);
    }
  }, [stack]);
  useLayoutEffect(() => {
    const was = wasHidden.current;
    wasHidden.current = hiddenStack;
    if (!was || was === hiddenStack) return;
    // Spec 0088 (Q1 A) -- the spell landed: its cascade trigger lifts off it now.
    const lifts = afterLanding.current.get(was) ?? [];
    afterLanding.current.delete(was);
    for (const lift of lifts) lift();
    const done = () => {
      arriving.current.set(was, 0);
      setArrived((n) => n + 1);
    };
    const el = stackEls.current.get(was);
    const fading =
      !reducedMotion() && el && typeof el.getAnimations === "function"
        ? el.getAnimations().find((a) => a instanceof CSSTransition)
        : undefined;
    arriving.current.set(was, Infinity);
    timers.current.push(window.setTimeout(done, fading ? 160 * 20 : LANDED_FADE_MS));
    if (fading) void fading.finished.then(done, done);
  }, [hiddenStack]);
  // Damage, once per wave. Declared before the stack's and the movement
  // effects, so what arrives in the same update waits for the fights (spec
  // 0086: a trigger the hit caused -- the monarch's, a "deals combat damage"
  // trigger -- rises only once that hit has landed).
  // Phase 10 A-13 (owner
  // 2026-11-06, Amendment 15): a combat damage step's damage plays one fight
  // at a time (fights.ts) -- the game says who fought whom; anything else
  // (a spell) cracks what it hit (spec 0083) and the amount rises there.
  useLayoutEffect(() => {
    if (!result || !damage || damage.key === wave.current?.key) return;
    return playDamage({
      result,
      damage,
      wave,
      previous,
      positions,
      byId,
      viewerSeat,
      ref,
      holdLeft,
      survive,
      playFights,
      popCombatSquares,
      pins,
      setReleased,
      life,
      stack,
      pulseSquare,
      setMarks,
      elements,
      setEffects,
      timers,
      spellHits,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [damage, result, positions, viewerSeat]);

  useLayoutEffect(() => {
    return playStack({
      previous,
      copyCards,
      result,
      stack,
      stackScale,
      rolled,
      stackHigh,
      copying,
      keyOf,
      stackEls,
      positions,
      elements,
      viewerSeat,
      arriving,
      setArrived,
      timers,
      peeling,
      artUrl,
      setGhosts,
      holdLeft,
      hiddenStack,
      quietStack,
      rose,
      railBox,
      paidFrom,
      payRise,
      sourceBox,
      afterLanding,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per stack
  }, [stack, copying]);

  // Spec 0082 (owner C) -- a creature that enters prepared (or becomes
  // prepared): it pulses gold and the gold square with its spell's picture
  // settles on it (0076's grow), once it has arrived. Nothing goes to the
  // exile pile. Reduce motion: the square is simply there.
  const preparedThen = useRef<Map<string, string> | null>(null);
  useLayoutEffect(() => {
    const was = preparedThen.current;
    const now = new Map(
      battlefield.flatMap((c) => (c.prepared ? [[c.id, c.prepared.id] as const] : [])),
    );
    preparedThen.current = now;
    if (!was || reducedMotion()) return;
    for (const [card, spell] of now) {
      if (was.get(card) === spell) continue;
      const item = positions.get(card)?.item;
      const element = item ? elements.current.get(item) : undefined;
      if (!element) continue;
      const delay = previous.current?.cards.has(card) ? 0 : MOVE_MS + paced(T[120]);
      element
        .querySelector<HTMLElement>(SLOT_CARD)
        ?.animate(glowFrames(), { duration: ORIGINAL_GLOW_MS, delay, easing: "linear" });
      const mark = element.querySelector<HTMLElement>(".bf-mark-prepared");
      if (mark && typeof mark.animate === "function")
        mark.animate(markFrames(), {
          duration: MARK_GROW_MS,
          delay: delay + paced(T[200]),
          easing: "linear",
          fill: "backwards",
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per board
  }, [battlefield]);

  // Spec 0077 (owner 2026-11-12, canvas life-1112) -- every life change
  // that is not combat's (combat's play with the fights above), once per
  // round: damage and loss look alike (A · Impact: the shield shakes, a
  // crack flashes, a red "−N" rises), a gain rises green with a soft glow,
  // poison counts up on the badge with a green "+N"; each steps point by
  // point. It lands when the resolving spell's beam does (its spark reaches
  // the shield), at once with no beam, and after any fights still playing.
  // All on one clock on the board, so a click hurries it (A-00).
  const lifeRound = useRef<string | null>(null);
  const lifeClock = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    if (!result || !life || life.key === lifeRound.current) return;
    return playLife({
      result,
      life,
      lifeRound,
      previous,
      ref,
      viewerSeat,
      stack,
      holdLeft,
      lifeClock,
      setMarks,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per round
  }, [life, result]);
  useEffect(() => () => lifeClock.current?.cancel(), []);

  // Spec 0083 (14 C, owner) -- day becoming night (or back): a short, light
  // wash crosses the table -- blue dusk for night, gold dawn for day -- and
  // fades (the turn ladder's medallion says which it is now). Not the first
  // day or night a daybound card makes: only a change.
  const dayWas = useRef(dayTime);
  const [wash, setWash] = useState<{ key: number; to: "day" | "night" } | null>(null);
  // Spec 0222 (F-LAY-14) -- gone in its time, whether or not its animation ran.
  useGoneAfter(wash, WASH_MS, setWash);
  useLayoutEffect(() => {
    const was = dayWas.current;
    dayWas.current = dayTime;
    if (!was || !dayTime || was === dayTime || reducedMotion()) return;
    setWash({ key: performance.now(), to: dayTime === "night" ? "night" : "day" });
  }, [dayTime]);

  // Spec 0083 (17, owner) -- identical replacement effects applied without a
  // question (two Leylines of the Void exiling a card): no words; their
  // permanents pulse gold as the card moves.
  const pulseSeen = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!pulse || pulse.key === pulseSeen.current || !result) return;
    const first = pulseSeen.current === null && previous.current === null;
    pulseSeen.current = pulse.key;
    if (first || reducedMotion()) return;
    // A pile of them (two Leylines side by side are one pile) pulses once.
    const items = new Set(pulse.cards.map((id) => positions.get(id)?.item));
    for (const item of items) {
      const card = item ? elements.current.get(item)?.querySelector<HTMLElement>(SLOT_CARD) : null;
      if (card && typeof card.animate === "function")
        card.animate(glowFrames(), { duration: PULSE_MS, easing: "linear" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per pulse
  }, [pulse, result]);

  // Spec 0083 (18 B) -- a split-second spell leaving the stack (it
  // resolved): its gold ring lifts, fading where it was, as the card glows
  // and goes; the dimmed hand brightens with it (CSS, the board's
  // data-split-second).
  useLayoutEffect(() => {
    const was = previous.current?.stack ?? [];
    if (!result || reducedMotion()) return;
    const now = new Set((stack ?? []).map((s) => s.id));
    const lifted: FightMark[] = [];
    for (const { s, box } of was) {
      if (!s.splitSecond || now.has(s.id)) continue;
      const out = 4 * box.scale;
      lifted.push({
        key: `split:${s.id}:${performance.now()}`,
        kind: "splitring",
        style: {
          left: box.x - out,
          top: box.y - out,
          width: box.w + 2 * out,
          height: box.h + 2 * out,
        },
        frames: [
          { offset: 0, opacity: 1 },
          { offset: 1, opacity: 0 },
        ],
        duration: SPLIT_LIFT_MS,
        delay: 0,
        of: s.id,
      });
    }
    if (lifted.length > 0) setMarks((list) => [...list, ...lifted]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per stack
  }, [stack]);

  // Spec 0078 (owner 2026-11-12, canvas pt-1112) -- a permanent's number
  // and badges changing (sizeTicks.ts), once per round, all on one clock on
  // the board so a click hurries it (A-00): together (an Anthem's creatures
  // all at once, 4 A), when the resolving spell's beam lands on it (a
  // permanent spell: when it has flown onto the table; a trigger: when it
  // has gone back into its card), after any fights still playing. Damage
  // left by a fight shows as its fight ends (6 A): the fight keeps its own
  // red number (A-13).
  const sizeRound = useRef<string | null>(null);
  const sizeClock = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    if (!result || !sizes0078 || sizes0078.key === sizeRound.current) return;
    sizeRound.current = sizes0078.key;
    if (!previous.current) return; // spec 0239 (G11)
    const root = ref.current;
    if (
      sizes0078.changes.length === 0 ||
      reducedMotion() ||
      !root ||
      typeof root.animate !== "function"
    )
      return;
    const stackNow = new Set((stack ?? []).map((s) => s.id));
    const onTable = new Set(battlefield.map((c) => c.id));
    let lead = 0;
    for (const { s } of previous.current?.stack ?? []) {
      if (stackNow.has(s.id)) continue;
      if (s.card && onTable.has(s.card)) lead = Math.max(lead, MOVE_MS);
      else if (s.source && onTable.has(s.source)) lead = Math.max(lead, RESOLVE_MS + MOVE_MS);
      else lead = Math.max(lead, RESOLVE_MS);
    }
    const hold = holdLeft();
    const start = hold + lead;
    const fightNow = Number(fightClock.current?.currentTime ?? 0);
    const hitAt = (card: string) => {
      const item = positions.get(card)?.item;
      const end = item !== undefined ? fightEnds.current.get(item) : undefined;
      // Spec 0084: a fight or bite spell's blow -- as it lands.
      const blow = item !== undefined ? strikeAt.current.get(item) : undefined;
      if (blow !== undefined && hold > 0) return Math.max(0, blow - fightNow);
      if (end !== undefined && hold > 0) return Math.max(0, end - fightNow - T[150]);
      // Spec 0083 (13 B): a spell's damage shows on the card's number as its
      // crack and rising "−N" land (the spark arriving), not after.
      if (spellHits.current?.ids.has(card))
        return hitLeft(
          Math.max(0, spellHits.current.landed.get(card) ?? spellHits.current.delay - SPELL_HIT_MS),
        );
      return Math.max(0, hold - T[150]);
    };
    const played: PlayedSize[] = sizes0078.changes.map((change) => ({
      key: `${sizes0078.key}:${change.card}`,
      change,
      at: change.look === "hit" ? hitAt(change.card) : start,
    }));
    const carried = sizesStillPlaying("sizes");
    const total =
      Math.max(sizesLength(played), ...carried.map((s) => s.at + paced(T[200]))) + paced(T[50]);
    sizeClock.current?.cancel();
    const clock = root.animate([{ opacity: 1 }, { opacity: 1 }], {
      duration: total,
      id: "size-clock",
    });
    sizeClock.current = clock;
    startSizeSteps("sizes", () => Number(clock.currentTime ?? total), played, carried);
    clock.onfinish = () => {
      if (sizeClock.current === clock) endSizeSteps("sizes");
    };
    clock.oncancel = () => {
      if (sizeClock.current === clock) endSizeSteps("sizes");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per round
  }, [sizes0078, result]);

  // Spec 0085 (owner 2026-11-13, canvas gaps-marks-1113) -- marks and held
  // cards changing, once per board, on the board's clock (a click hurries
  // them, A-00). A mark a permanent did not have grows in place in its tile
  // (spec 0254 item 7; spec 0085's riser rose off the card in a gold square):
  // all its new marks together, several cards a beat apart (Heroic
  // Intervention's three at once). It starts with the round's number changes: when the
  // resolving spell's beam lands (after any fights). A mark that ends shrinks
  // away then. 4 A: a card it now holds shows its tab once that card has
  // gone into exile, with a glow, and the holder glows. A card new to the
  // table simply wears its marks. Reduce motion: they are simply there.
  const marksThen = useRef<Map<string, { marks: CardMark[]; holding: string[] }> | null>(null);
  /** Spec 0085 -- cards whose holder has gone, still in exile: they glow when they come out. */
  const freed = useRef(new Set<string>());
  useLayoutEffect(() => {
    const was = marksThen.current;
    const nowMarks = new Map(
      battlefield.map((c) => [
        c.id,
        {
          // 0080's hexagon grows in and shrinks away as the others do.
          marks: [...cardMarks(c), ...(c.indestructible ? [HEX_MARK] : [])],
          holding: (c.holding ?? []).map((h) => h.id),
        },
      ]),
    );
    marksThen.current = nowMarks;
    const root = ref.current;
    if (!was || !result || !root || reducedMotion()) return;
    const stackNow = new Set((stack ?? []).map((s) => s.id));
    const onTable = new Set(battlefield.map((c) => c.id));
    let lead = 0;
    for (const { s } of previous.current?.stack ?? []) {
      if (stackNow.has(s.id)) continue;
      if (s.card && onTable.has(s.card)) lead = Math.max(lead, MOVE_MS);
      else if (s.source && onTable.has(s.source)) lead = Math.max(lead, RESOLVE_MS + MOVE_MS);
      else lead = Math.max(lead, RESOLVE_MS);
    }
    const start = holdLeft() + lead;
    const gone = new Map<string, GoneMark[]>();
    const drawnFor = new Set<string>();
    let beat = 0;
    for (const card of battlefield) {
      const then = was.get(card.id);
      const at = positions.get(card.id);
      if (!then || !at || drawnFor.has(at.item)) continue;
      drawnFor.add(at.item);
      const marksNow = nowMarks.get(card.id)!.marks;
      const added = marksNow.filter((m) => !then.marks.some((b) => b.key === m.key));
      const ended = then.marks.filter((b) => !marksNow.some((m) => m.key === b.key));
      if (ended.length > 0)
        gone.set(
          card.id,
          ended.map((m) => ({
            key: `${m.key}:${card.id}:${performance.now()}`,
            mark: m,
            delay: start,
          })),
        );
      const element = elements.current.get(at.item);
      if (added.length === 0 || !element) continue;
      const delay = start + beat * MARK_BEAT_MS;
      beat++;
      // Spec 0254 item 7 -- a new mark grows in place in its own tile (spec
      // 0101's markIn), as the effect arrives: nothing rises off the card.
      // A printed combat square pops on as the attack is declared.
      for (const m of added) {
        const sq = element.querySelector<HTMLElement>(`.bf-mark[data-mark="${m.key}"]`);
        if (sq && typeof sq.animate === "function")
          sq.animate(combatPopFrames(), {
            duration: COMBAT_POP_MS,
            delay: m.combat ? start : delay,
            easing: "linear",
            fill: "backwards",
          });
      }
    }
    // 4 A -- a newly held card's tab, once the card is in exile.
    const exiled = holdLeft() + lead + BANISH_MS + MOVE_MS;
    for (const card of battlefield) {
      const then = was.get(card.id);
      const fresh = nowMarks.get(card.id)!.holding.filter((id) => !then?.holding.includes(id));
      if (!then || fresh.length === 0) continue;
      const at = positions.get(card.id);
      const element = at ? elements.current.get(at.item) : undefined;
      if (!element) continue;
      for (const id of fresh) {
        const tab = element.querySelector<HTMLElement>(`.bf-tag-held[data-held-card="${id}"]`);
        if (tab && typeof tab.animate === "function")
          tab.animate(heldInFrames(), {
            duration: HELD_IN_MS,
            delay: exiled,
            easing: "linear",
            fill: "backwards",
          });
      }
      element
        .querySelector<HTMLElement>(SLOT_CARD)
        ?.animate(glowFrames(), { duration: ORIGINAL_GLOW_MS, delay: exiled, easing: "linear" });
    }
    if (gone.size > 0)
      setGoneMarks((now) => {
        const next = new Map(now);
        for (const [card, list] of gone) next.set(card, [...(next.get(card) ?? []), ...list]);
        return next;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per board
  }, [battlefield]);
  useEffect(
    () => () => {
      sizeClock.current?.cancel();
      deathClock.current?.cancel();
      endSizeSteps();
    },
    [],
  );

  /**
   * Phase 10 A-13 -- play a combat damage step's fights, after any still
   * playing (`hold`). Every part is an animation on the board's clock -- the
   * fighters' moves (on their cards, so their places can hold or Glide on
   * their own), the dimming, the slash marks and numbers -- so a
   * click hurries all of it together and nothing waits on a timer.
   */
  /** Spec 0101 -- a square on a drawn card ([selector] inside it) pulses once at [delay] (0085's why-pulse). */
  function pulseSquare(
    item: string,
    selector: string,
    delay: number,
    frames = whyPulseFrames(),
    duration = WHY_PULSE_MS,
  ) {
    for (const square of elements.current.get(item)?.querySelectorAll<HTMLElement>(selector) ?? [])
      if (typeof square.animate === "function")
        square.animate(frames, { duration, delay, easing: "ease-in-out" });
  }

  /**
   * Spec 0101, item 3 (combat Q1 A) -- each combat square pops as it works:
   * first strike (and double strike) as the first-strike damage lands,
   * deathtouch with its deathtouch hit, lifelink as the life rises, trample
   * as a blocked attacker's damage reaches the player. Read from the damage
   * wave the game sent (who fought whom, which hit was deathtouch, the
   * gains), never worked out. Only a square drawn pops (a gained one too).
   */
  function popCombatSquares(plan: FightPlan, hold: number, standOf: (id: string) => Stand | null) {
    const pop = (card: string, key: string, at: number) => {
      const el = elements.current.get(standOf(card)?.item ?? card);
      const square = el?.querySelector<HTMLElement>(`.bf-mark[data-mark="kw:${key}"]`);
      if (square && typeof square.animate === "function")
        square.animate(whyPulseFrames(), {
          duration: WHY_PULSE_MS,
          delay: hold + at,
          easing: "ease-in-out",
        });
    };
    for (const fight of plan.fights) {
      const first = fight.strikes.reduce((t, s) => Math.min(t, s.at), Infinity);
      const fighters = [fight.attacker, ...fight.blockers];
      if (plan.firstStrike && Number.isFinite(first))
        for (const id of fighters) {
          pop(id, "first strike", first);
          pop(id, "double strike", first);
        }
      for (const strike of fight.strikes) {
        if (strike.deathtouch) {
          const from = strike.target === fight.attacker ? fight.blockers : [fight.attacker];
          for (const id of from) pop(id, "deathtouch", strike.at);
        }
      }
      // Spec 0107 -- trample pops as the attacker, past its blockers, reaches
      // the shield (or what it attacks): the carry-on's hit, not the blocker's.
      if (fight.carry) pop(fight.attacker, "trample", fight.carry.at);
      for (const gain of fight.gains) for (const id of fighters) pop(id, "lifelink", gain.at);
    }
  }

  function playFights(
    plan: FightPlan,
    hold: number,
    standOf: (id: string) => Stand | null,
    lifeOf: (seat: number) => Point,
    g: Geometry,
    /**
     * Spec 0084: false for a fight or bite spell -- each card's
     * power/toughness changes as its blow lands.
     */
    combatStep = true,
  ) {
    playFightsOf({
      ref,
      hold,
      plan,
      strikeAt,
      combatStep,
      fightGhosts,
      fightEnds,
      fightClock,
      spellFight,
      life,
      setReleased,
      items,
      standOf,
      previous,
      positions,
      elements,
      g,
      damage,
      pulseSquare,
      survive,
      fightSurvivors,
      viewerName,
      viewerSeat,
      lifeOf,
      setMarks,
    });
  }

  // Spec 0101, row 6 (combat Q6 v3; Decided 2) -- ward. As a ward trigger
  // rises onto the stack (`ward`: the game's keyword origin), its creature's
  // ward square flares and a ring pulses out from it; as the trigger leaves,
  // the square flares again, and when it countered the spell (`left`, by the
  // warded creature) a second ring and a grey 0. Paid: the flare only.
  // Reduce motion: none of it.
  const wardsThen = useRef<ReadonlyMap<string, string> | null>(null);
  useLayoutEffect(() => {
    const now = new Map<string, string>();
    for (const e of stack ?? []) if (e.ward) now.set(e.id, e.ward);
    const was = wardsThen.current;
    wardsThen.current = now;
    if (!was || !result || reducedMotion()) return;
    const at = holdLeft();
    const added: FightMark[] = [];
    const play = (id: string, creature: string, ring: boolean, zero: boolean) => {
      const p = positions.get(creature);
      if (!p) return;
      pulseSquare(p.item, '.bf-mark[data-mark^="kw:ward"]', at, wardFlareFrames(), WARD_FLARE_MS);
      const key = `ward:${id}:${creature}:${ring ? "ring" : "flare"}:${zero ? "zero" : ""}`;
      if (ring) added.push(...asMarks(wardRingMarks(key, p.box, at, p.item)));
      if (zero)
        added.push(
          ...asMarks([
            greyNumber(key, numberPoint(p.box), "0", at + 450, result.geometry.cardH * 0.3, p.item),
          ]),
        );
    };
    for (const [id, creature] of now) if (!was.has(id)) play(id, creature, true, false);
    for (const [id, creature] of was) {
      if (now.has(id)) continue;
      const countered = [...(leftBy ?? new Map<string, string>()).values()].includes(creature);
      play(id, creature, countered, countered);
    }
    if (added.length > 0) setMarks((list) => [...list, ...added]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per board
  }, [stack, result]);

  // Spec 0125, item 1 (owner 2026-11-27, "At the refusal") -- a lone block
  // the game refused because the attacker has menace: the attacker's menace
  // square pops (0101's combat pulse), on both screens, once per board. The
  // block stays where the defender put it (nothing moves). Reduce motion:
  // no pop, as for every combat square.
  const menacePopped = useRef<string | null>(null);
  useLayoutEffect(() => {
    const refused = moments?.menaceRefused;
    if (!moments || !refused || menacePopped.current === moments.key) return;
    menacePopped.current = moments.key;
    if (!previous.current || reducedMotion()) return; // spec 0239 (G11)
    const at = holdLeft();
    for (const attacker of refused) {
      const p = positions.get(attacker);
      if (p) pulseSquare(p.item, '.bf-mark[data-mark="kw:menace"]', at);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per board
  }, [moments]);

  // Spec 0080 (owner 2026-11-12, canvas survive-1112) -- once per update:
  // a regeneration shield breaking instead of its card (Q3 B), the hex dome
  // round an indestructible card something tried to destroy (Q4b F1: a
  // Wrath, a Murder; a lethal fight plays its dome with the blow, above),
  // and a permanent turning solid again as it phases in (Q2 A). When the
  // blow lands: after any fights, after the resolving spell's beam, after a
  // wipe's flash. Declared before the movement effect: the board drawn
  // before is still `previous`. Reduce motion: none of it (the marks show).
  useLayoutEffect(() => {
    if (!result || !survive || survive.key === playedSurvive.current) return;
    return playSurvive({
      survive,
      playedSurvive,
      previous,
      fightSurvivors,
      stack,
      battlefield,
      holdLeft,
      damage,
      positions,
      g,
      pulseSquare,
      setMarks,
      elements,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per update
  }, [survive, result]);

  // Spec 0091 -- read as each update's movements start.
  const castCoverRef = useRef(castCover);
  castCoverRef.current = castCover;
  const castCoverSeenRef = useRef(castCoverSeen);
  castCoverSeenRef.current = castCoverSeen;
  const castCoverManyRef = useRef(castCoverMany);
  castCoverManyRef.current = castCoverMany;
  const landingRef = useRef(landingOnStack);
  landingRef.current = landingOnStack;
  // After each commit, before paint: start what should move.
  useLayoutEffect(() => {
    if (!result) return;
    const g = result.geometry;
    const where = anchors(g);
    const now = new Map<string, { box: Box; origin: { x: number; y: number } }>();
    const drawn = new Map<string, Drawn>();
    for (const item of items) {
      for (const id of item.ids) now.set(id, { box: item.box, origin: item.origin });
      drawn.set(item.id, item.drawn);
    }
    // Phase 10 A-17 -- every attached card's tab, now.
    const tabs = new Map<string, Tab>();
    for (const slot of result.slots) {
      slot.attached.forEach((id, i) => {
        const card = byId.get(id);
        if (!card) return;
        tabs.set(id, {
          box: tabBox(slot.box, i, slot.attached.length, g),
          host: slot.ids[0]!,
          drawn: {
            name: card.name,
            look: lookOf(card.kind, card.types),
            type: shortType(card.types),
            pt: "",
            art: card.art ? artUrl(card.art) : null,
            crop: card.crop ? artUrl(card.crop) : null,
            faceDown: card.faceDown,
            known: card.known,
            side: card.seat === viewerSeat ? "viewer" : "opponent",
            table: true,
          },
        });
      });
    }
    const centre = (box: Box) => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 });
    const chains: { key: string; from: Point; to: Point }[] = [];
    const arriving: string[] = [];
    const before = previous.current;
    const resized =
      before !== null && (before.viewport.width !== g.width || before.viewport.height !== g.height);
    const still = reducedMotion();
    // Phase 10 A-13: while fights play, everything else that moves waits for
    // them (held where it was), then goes -- the survivors home with the rest.
    let hold = still ? 0 : holdLeft();
    // Phase 10 A-11/A-12: who attacks and who blocks, now.
    const roles = new Map<string, "attack" | "block">();
    for (const item of items) {
      const card = byId.get(item.id);
      if (card?.attacking) roles.set(item.id, "attack");
      else if (card?.blocking) roles.set(item.id, "block");
    }
    // An attacker steps forward, a blocker glides up to face it: a little
    // slower than a Glide, each a beat after the one before.
    let stepping = 0;
    let facing = 0;
    // Spec 0084 (6 B, "Power flows in") -- a permanent that became a
    // creature (a vehicle crewed, Mutavault animated), or stopped being one
    // at the turn's end: the game's kind says so. Gold motes run from what
    // made it alive (the creatures that crewed it, or its own ability's stack
    // spot) into it, a gold ring breathes, and only then does it slide to the
    // creature line, its power/toughness rising in; at the turn's end a grey
    // ring closes in, a grey number rises off, and it slides back.
    const living: {
      id: string;
      item: string;
      up: boolean;
      from: Point[];
      times: ReturnType<typeof aliveTimes>;
      pt: string;
    }[] = [];
    const slideAt = new Map<string, number>();
    if (before && !still && !resized && aliveSeen.current !== before) {
      const stackNow = new Set((stack ?? []).map((s) => s.id));
      for (const card of battlefield) {
        const was = before.cards.get(card.id);
        const item = positions.get(card.id)?.item;
        if (!was || !item || was.name !== card.name || was.faceDown !== card.faceDown) continue;
        const up = was.kind !== "creature" && card.kind === "creature";
        const down = was.kind === "creature" && card.kind !== "creature";
        if (!up && !down) continue;
        const from: Point[] = [];
        if (up) {
          for (const by of moments?.crewed.get(card.id) ?? []) {
            const box = positions.get(by)?.box ?? before.at.get(by)?.box;
            if (box) from.push(centre(box));
          }
          if (from.length === 0) {
            const ability = before.stack.find(
              (e) => e.s.source === card.id && !stackNow.has(e.s.id),
            );
            if (ability) from.push(centre(ability.box));
          }
        }
        const times = up
          ? aliveTimes(hold, from.length > 0, MOVE_MS)
          : { motes: hold, pulse: hold, slide: hold + ALIVE_BACK_MS, number: hold };
        const shown = up ? card : was;
        living.push({
          id: card.id,
          item,
          up,
          from,
          times,
          pt:
            shown.power !== null && shown.toughness !== null
              ? `${shown.power}/${shown.toughness}`
              : "",
        });
        slideAt.set(item, times.slide);
      }
    }
    const pace = (id: string): { delay: number; duration: number } => {
      const sliding = slideAt.get(id);
      if (sliding !== undefined) return { delay: sliding, duration: MOVE_MS };
      const role = roles.get(id);
      if (!role || before?.roles.get(id) === role) return { delay: hold, duration: MOVE_MS };
      return role === "attack"
        ? { delay: hold + ATTACK_BEAT_MS * stepping++, duration: ATTACK_MS }
        : { delay: hold + BLOCK_BEAT_MS * facing++, duration: BLOCK_MS };
    };

    if (resized && cardsRef.current) {
      // Spec 0256 (item 9): a card on its way goes on from where it is drawn to
      // its place in the new size, in the time it had left.
      const { cardW, cardH } = geometry(before.viewport);
      for (const item of items) {
        const element = elements.current.get(item.id);
        const run = element && gliding.get(element);
        const at = run?.playState === "running" ? placedNow(element!) : null;
        if (!at) continue;
        const timing = run!.effect!.getComputedTiming();
        const played = Number(run!.currentTime ?? 0);
        const wait = Math.max(0, Number(timing.delay ?? 0) - played);
        const left = Number(timing.endTime ?? 0) - played - wait;
        const from = boxOfPlaced(at, cardW, cardH, item.origin, item.box.z);
        run!.cancel();
        glide(
          element!,
          glideFrames(
            { ...from, scale: from.w / g.cardW },
            item.box,
            g.cardW,
            g.cardH,
            item.origin,
          ),
          wait / run!.playbackRate,
          left / run!.playbackRate,
        );
      }
      // The rest: a new window size is not a move, everything goes straight there.
      // Forcing a style pass with transitions off makes it so.
      cardsRef.current.dataset.instant = "true";
      void cardsRef.current.offsetWidth;
      delete cardsRef.current.dataset.instant;
    }

    // Spec 0102, item 1 -- the game restarted: the sweep alone. The table now
    // drawn is the empty one between the games; nothing on it is compared
    // with game 1's (ids are kept across a restart).
    const restartNow = restart !== null && playedRestart.current !== restart.key;
    if (restartNow) playedRestart.current = restart.key;
    if (restartNow && before && !resized && !still) {
      const swept = restartSweep({ restart, before, where, g });
      if (swept.ghosts.length > 0) setGhosts((list) => [...list, ...swept.ghosts]);
      if (swept.marks.length > 0) setReturnMarks((list) => [...list, ...swept.marks]);
      for (const [tile, changes] of swept.ticks) {
        const n = ref.current?.querySelector<HTMLElement>(
          `[data-zone-tile="${tile}"] .gs-zone-n:not(.gs-zone-was)`,
        );
        if (!n) continue;
        tileRuns.current.get(tile)?.run.cancel();
        const run = tickTile(n, changes);
        if (run) tileRuns.current.set(tile, { run, changes, end: Number(n.textContent) });
      }
      const key = restart.key;
      timers.current.push(window.setTimeout(() => onRestartSwept?.(key), swept.done));
    } else if (restartNow) {
      const key = restart.key;
      timers.current.push(window.setTimeout(() => onRestartSwept?.(key), 0));
    } else if (before && !resized && !still) {
      // Phase 10 A-14 (owner 2026-11-06, Amendment 17): back to a hand, onto
      // or into a library -- "D · Lift and glide". Shuffled in, the riffle
      // once it has landed: one per destination, however many cards went
      // there together. Spec 0075 (owner 2026-11-12): no word pill ("Back to
      // your hand", "On top of Bob's library") -- the report window explains
      // it, to the player it happened to.
      const returning: ReturnMark[] = [];
      const tagged = new Set<string>();
      const markReturn = (
        id: string,
        ret: Return,
        delay: number,
        // Spec 0074: out of a graveyard, it lands after rising and being shown.
        ms = RETURN_MS,
      ) => {
        if (ret.zone !== "library" || ret.where !== "shuffled") return;
        const key = `${ret.zone}:${ret.side}:${ret.where}`;
        if (tagged.has(key)) return;
        tagged.add(key);
        const stamp = `${key}:${id}:${performance.now()}`;
        const land = delay + ms;
        const pile = where[`${ret.side}:library`];
        const w = g.cardW * AT_ZONE_SCALE;
        const h = g.cardH * AT_ZONE_SCALE;
        for (let i = 0; i < RIFFLE_CARDS; i++) {
          returning.push({
            key: `riffle:${stamp}:${i}`,
            kind: "riffle",
            style: { left: pile.x, top: pile.y, width: w, height: h },
            frames: riffleFrames(i, h / 56),
            duration: RIFFLE_MS,
            delay: land + i * RIFFLE_BEAT_MS,
            of: id,
          });
        }
      };
      const update: TableUpdate = {
        items,
        before,
        returns,
        struckLeft,
        battlefield,
        arrivals,
        now,
        handLeft,
        g,
        freed,
        ref,
        fanWas,
        where,
        markReturn,
        stack,
        byId,
        elements,
        returning,
        flyingOnto,
        pace,
        viewerSeat,
        artUrl,
        drawn,
        result,
        survive,
        playedFlickers,
        merges,
        playedMerges,
        pointed,
        setGhosts,
        setFusions,
        timers,
        setTethers,
        sizes0078,
        leftFrom,
        castCoverRef,
        castCoverSeenRef,
        castCoverManyRef,
        departures,
        moments,
        fightEnds,
        fightClock,
        castingId,
        fightGhosts,
        tabs,
        chains,
        centre,
        arriving,
        setSweep,
        setMarks,
        countered,
        leftBy,
        fizzled,
        heldMemory,
        positions,
        breaking,
        releaseHeld,
        opening,
        playedOpening,
        openingDelay,
        tileRuns,
        living,
        aliveSeen,
        shuffledKey,
        tagged,
      };

      const {
        newBacks,
        handOver,
        flights,
        landAt,
        leaveAt,
        isBack,
        backsBefore,
        backsNow,
        gap,
        leftBack,
        fromTheirHand,
        backGhost,
      } = readHands(update, { hold });

      // Spec 0074 (owner 2026-11-12, canvas "grave-1112") -- discards, mills,
      // and cards out of a graveyard or exile, each from where the game moved
      // it; after the spell that did it has glowed (it leaves at RESOLVE_MS).
      const graveGhosts: Ghost[] = [];
      /** Each plate tile's number changes as its cards leave and land (e.g. "viewer:graveyard"). */
      const ticks = new Map<string, TileChange[]>();
      const tick = (tile: string, at: number, by: number) =>
        ticks.set(tile, [...(ticks.get(tile) ?? []), { at, by }]);
      // Once per board: pointing at a card re-runs this, and must not play them again.
      const tm = tileMoves !== playedTiles.current ? (tileMoves ?? []) : [];
      const spellLeft = before.stack.some((e) => !(stack ?? []).some((s) => s.id === e.s.id));
      const closeTime = hold + (spellLeft && tm.length > 0 ? RESOLVE_MS : 0);
      const centred = { x: 0.5, y: 0.5 };
      const tileAt = (side: Side, zone: string): Pose => ({
        ...where[`${side}:${zone}` as AnchorId],
        r: 0,
        s: AT_ZONE_SCALE,
        o: 1,
      });
      const faceLook = (m: TileMove): Drawn => ({
        name: m.face.name,
        look: lookOf(m.face.kind, m.face.types),
        type: shortType(m.face.types),
        pt: figure(m.face),
        art: m.face.art ? artUrl(m.face.art) : null,
        crop: m.face.crop ? artUrl(m.face.crop) : null,
        faceDown: m.face.faceDown,
        known: m.face.known,
        side: m.to.side,
      });
      const backLook: Drawn = {
        name: "",
        look: "artifact",
        type: "",
        pt: "",
        art: null,
        faceDown: true,
        side: "opponent",
      };
      const ghostAt = (
        look: Drawn,
        id: string,
        at: { box: Box; origin: Point },
        frames: Keyframe[],
        duration: number,
        delay: number,
        extra: Partial<Ghost> = {},
      ): Ghost => ({
        ...look,
        id,
        box: at.box,
        origin: at.origin,
        to: at.box,
        toOrigin: at.origin,
        fade: false,
        delay,
        own: { frames, duration },
        waits: true,
        ...extra,
      });
      const tileBox = (side: Side, zone: string) => ({
        box: boxAt(where[`${side}:${zone}` as AnchorId], g),
        origin: centred,
      });
      const { discards, discardOrder, hiddenDiscards, closeAt, discardGap } = playDiscards(update, {
        tm,
        backsBefore,
        backsNow,
        closeTime,
        gap,
        tileAt,
        graveGhosts,
        ghostAt,
        backLook,
        tick,
        faceLook,
      });
      playIntoPiles(update, {
        tm,
        tileAt,
        tileBox,
        closeTime,
        centred,
        graveGhosts,
        ghostAt,
        backLook,
        faceLook,
        tick,
      });
      const { freedRise, outPose, riseOf, riseInto } = playOutOfPiles(update, {
        tm,
        tileAt,
        graveGhosts,
        ghostAt,
        faceLook,
        tileBox,
        centred,
        closeTime,
        tick,
        closeAt,
        newBacks,
        backLook,
      });
      /** A risen card's frames onto its place (the table, a hand), landing exactly. */
      const risen = (
        r: { start: number; move: TileMove },
        box: Box,
        origin: Point,
        half: "after" | null,
      ) =>
        showFrames(
          outPose(r.move),
          showAt(g.rail.x, g.height, r.move.from.side === "opponent"),
          poseOf(box, origin),
          g.cardW,
          g.cardH,
          origin,
          half ? "theirHand" : r.move.to.zone === "battlefield" ? "table" : "hand",
          half,
          box,
        );
      const {
        sparkAt,
        made,
        tokenIndex,
        madeAt,
        spreadOf,
        copySource,
        glowOriginal,
        markIn,
        spark,
      } = readTokensMade(update, { hold });
      // Spec 0123 (P11-A2) -- when a library's first drawn card lifts off:
      // after the spell that did it has glowed, and after this board's mill
      // stream off that library (its cards counted by the mill above).
      const drawn0 = new Map<string, number>();
      const milledUntil = new Map<string, number>();
      for (const [tile, changes] of ticks)
        if (tile.endsWith(":library"))
          milledUntil.set(tile, Math.max(...changes.map((c) => c.at)) + MILL_BEAT_MS);
      const drawStart = (tile: string) =>
        Math.max(hold + (spellLeft ? RESOLVE_MS : 0), milledUntil.get(tile) ?? 0);
      const joins: Ghost[] = [];
      playLandings(update, {
        flights,
        tokenIndex,
        madeAt,
        copySource,
        sparkAt,
        spreadOf,
        spark,
        glowOriginal,
        markIn,
        landAt,
        riseOf,
        riseInto,
        risen,
        freedRise,
        fromTheirHand,
        leftBack,
        hold,
        joins,
        backGhost,
        drawn0,
        drawStart,
        isBack,
        backLook,
        tick,
      });
      playNewTabs(update, {
        tokenIndex,
        madeAt,
        glowOriginal,
        joins,
        copySource,
        sparkAt,
        spreadOf,
        spark,
        landAt,
        fromTheirHand,
        leftBack,
        hold,
        backGhost,
        riseOf,
        ghostAt,
        risen,
      });
      const stackNow = new Set((stack ?? []).map((s) => s.id));
      const { merged } = playMoves(update, {
        gap,
        isBack,
        discardGap,
        hiddenDiscards,
        tileBox,
        graveGhosts,
        ghostAt,
        hold,
        tileAt,
        tick,
        landAt,
        stackNow,
        closeAt,
      });
      const { leaving, shrinks } = playLeaving(update, {
        hold,
        handOver,
        merged,
        leaveAt,
        gap,
        isBack,
        discardGap,
        discardOrder,
        discards,
        closeTime,
        graveGhosts,
        ghostAt,
        tileAt,
        tick,
        landAt,
      });
      const { umbrasGoing } = playLeavingTabs(update, { leaving });
      playDeaths(update, { leaving, umbrasGoing, hold });
      if (leaving.length + joins.length > 0) setGhosts((list) => [...list, ...joins, ...leaving]);
      // Spec 0078, item 4 -- the shrinking dead count down on a clock of
      // their own on the board (a click hurries it with their shatter).
      if (shrinks.length > 0 && ref.current && typeof ref.current.animate === "function") {
        const length = sizesLength(shrinks) + 50;
        deathClock.current?.cancel();
        const clock = ref.current.animate([{ opacity: 1 }, { opacity: 1 }], {
          duration: length,
          id: "death-size-clock",
        });
        deathClock.current = clock;
        startSizeSteps("deaths", () => Number(clock.currentTime ?? length), shrinks);
        const over = () => {
          if (deathClock.current === clock) endSizeSteps("deaths");
        };
        clock.onfinish = over;
        clock.oncancel = over;
      }
      // Spec 0073 -- each pile's number, as the cards joining it land and the
      // cards leaving it lift off: the number it showed, then each change at
      // its moment (popping), on the board's animation clock (a click hurries
      // it with the cards).
      for (const slot of result.slots) {
        const lead = slot.ids[0]!;
        const was = slot.ids
          .map((id) => (before.cards.has(id) ? before.itemOf.get(id) : undefined))
          .find((x) => x !== undefined);
        const then = was ? (before.piles.get(was) ?? []) : [];
        const changes: BadgeChange[] = [];
        for (const id of slot.ids) {
          if (!then.includes(id) && id !== flyingOnto)
            changes.push({ at: landAt.get(id) ?? 0, by: 1 });
        }
        for (const id of then) {
          if (!slot.ids.includes(id)) changes.push({ at: leaveAt.get(id) ?? 0, by: -1 });
        }
        const element = elements.current.get(lead);
        if (element && changes.some((c) => c.at > 0)) tickBadge(element, then.length, changes);
      }
      // Spec 0089 (Q5 B) -- each wave of tokens lands with its own rising
      // "+8" (or the rest) beside the pile it joins.
      const waveNumbers: FightMark[] = [];
      waves(made.length).forEach((size, w) => {
        const first = made[w * 8]!;
        const slot = result.slots.find((x) => x.ids.includes(first));
        const at = slot ? now.get(slot.ids[0]!) : undefined;
        if (!at) return;
        const k = g.cardH / 135;
        waveNumbers.push({
          key: `wave:${first}:${performance.now()}`,
          kind: "number",
          tone: "green",
          style: {
            left: at.box.x + at.box.w + 30 * k,
            top: at.box.y + 10 * k,
            fontSize: 32 * k,
            zIndex: INSIDE.higher,
          },
          frames: [
            { offset: 0, opacity: 0, transform: "translate(-50%, -50%)" },
            { offset: 0.12, opacity: 1, transform: `translate(-50%, calc(-50% - ${4 * k}px))` },
            { offset: 0.7, opacity: 1, transform: `translate(-50%, calc(-50% - ${21 * k}px))` },
            { offset: 1, opacity: 0, transform: `translate(-50%, calc(-50% - ${30 * k}px))` },
          ],
          duration: T[1100], // not paced: a number to read (spec 0106)
          delay: madeAt(w * 8) + TOKEN_MS + WAVE_NUMBER_AT,
          text: `+${size}`,
          of: first,
        });
      });
      if (waveNumbers.length > 0) setMarks((list) => [...list, ...waveNumbers]);

      // Spec 0028 — a stack object that resolved (or was countered) glows,
      // its spark runs to what it targeted, then it leaves: a spell to its
      // owner's graveyard, an ability into the permanent it came from. A
      // permanent spell flies onto the table instead (the arrivals above).
      const stillThere = new Set((stack ?? []).map((s) => s.id));
      const sparks: Effect[] = [];
      const gone: Ghost[] = [];
      const struck: Strike[] = [];
      /** Spec 0079: the fizzled spells' beams finding nothing. */
      const fizzles: Fizzle[] = [];
      /** Spec 0080: the pale shield in front of a target that could no longer be chosen. */
      const fizzleWards: FightMark[] = [];
      // Spec 0084: a fight or bite spell resolves and goes to its graveyard
      // before its fight plays (the canvas's), never held on the stack
      // through it; everything else still waits for the fights.
      const fightsHold = hold;
      if (spellFight.current && spellFight.current === fightClock.current) hold = 0;
      // Spec 0091 Amendment 1 -- the held casting card is flying onto it.
      const landing = landingRef.current;
      if (landing && before.stack.some((e) => e.s.id === landing.id)) {
        hold = Math.max(hold, landing.ms);
      }
      playResolved(update, {
        stillThere,
        merged,
        gone,
        handOver,
        hold,
        struck,
        ghostAt,
        tileAt,
        tick,
        fizzleWards,
        fizzles,
        sparks,
      });
      playHeldFlights(update, { leaving, tm });
      if (graveGhosts.length > 0) setGhosts((list) => [...list, ...graveGhosts]);
      if (struck.length > 0) setStrikes((list) => [...list, ...struck]);
      if (fizzles.length > 0) setFizzles((list) => [...list, ...fizzles]);
      if (fizzleWards.length > 0) setMarks((list) => [...list, ...fizzleWards]);
      // A spot kept for a fizzle that is not playing here (no outline to
      // break): let go now.
      for (const [card, spot] of heldMemory.current.held)
        if (spot.until !== undefined && !breaking.current.has(card)) releaseHeld(card);
      playOpening(update, { tick, gone, backLook });
      // A tile already ticking counts the other cards landing in it this
      // update too (the spell that did it, a creature that died), as each
      // lands -- never one number early.
      for (const ghost of [...leaving, ...gone]) {
        if (!ghost.fade || ghost.returning || ghost.chained || ghost.own) continue;
        const tile = Object.entries(where).find(
          ([key, at]) =>
            (key.endsWith(":graveyard") || key.endsWith(":exile")) &&
            Math.abs(at.x - (ghost.to.x + ghost.to.w / 2)) < 1 &&
            Math.abs(at.y - (ghost.to.y + ghost.to.h / 2)) < 1,
        )?.[0];
        if (!tile) continue;
        // Spec 0099 (Q2a, Q2c) -- a card now in that pile (a creature that
        // died, one paid as a cost) is counted as it lands even when nothing
        // else lands there: the number waits for it, and the fan's card
        // rises after it (`landed` below). A token is gone, never counted.
        if (before.cards.get(ghost.id)?.token === true) continue;
        // Spec 0099 Amendment 1 -- a spell's ghost carries the stack's id;
        // it is counted by its card.
        if (!ticks.has(tile) && !pileCards?.has(ghost.card ?? ghost.id)) continue;
        const lead = ghost.fate ? fateMs(ghost.fate) + (ghost.peel ? PEEL_MS : 0) : 0;
        tick(tile, ghost.delay + lead + MOVE_MS, 1);
      }
      playTicks(update, { ticks });
      // Spec 0106 Amendment 1 (owner 2026-11-19) -- what an EARLIER board is
      // still bringing to a tile (Glimpse's ten-card mill, its cards still
      // flying when the board that makes them usable arrives): how long
      // until its last card lands there, on the tile's own count-up run.
      const coming = (tile: string) => {
        const run = tileRuns.current.get(tile);
        if (!run || run.run.playState !== "running") return 0;
        const last = Math.max(0, ...run.changes.map((c) => c.at));
        return Math.max(0, last - Number(run.run.currentTime ?? 0));
      };
      // Spec 0087 -- the fans, once per board: what this board brings
      // (pileFan.ts says which cards, Board draws them at rest).
      if (fanWas.current.fans !== fans)
        playFans({
          fans,
          more: fanMoreNow,
          was: fanWas.current,
          boxes: fanBoxesNow,
          piles: pileCards,
          cards: cardsRef.current,
          rail: ref.current,
          where,
          g,
          hold,
          resolved: before.stack.some((e) => !(stack ?? []).some((s) => s.id === e.s.id)),
          landed: (tile) => Math.max(0, ...(ticks.get(tile) ?? []).map((c) => c.at), coming(tile)),
        });
      hold = fightsHold;
      if (landing) {
        for (const ghost of gone) if (ghost.id === landing.id) ghost.unseen = landing.ms;
      }
      if (gone.length > 0) setGhosts((list) => [...list, ...gone]);
      playAlive(update);
      playShuffles(update, { hold });
      if (returning.length > 0) setReturnMarks((list) => [...list, ...returning]);
      if (chains.length > 0) {
        setTethers((list) => [...list, ...chains]);
        timers.current.push(
          window.setTimeout(
            () => setTethers((list) => list.filter((t) => !chains.includes(t))),
            TETHERS_GONE_MS,
          ),
        );
      }
      // The tab shows as its card lands, with a glow; the host pulses.
      for (const id of arriving) {
        const tab = cardsRef.current?.querySelector<HTMLElement>(`.bf-tag[data-object-id="${id}"]`);
        if (tab) {
          tab.classList.remove("bf-tab-arrive");
          void tab.offsetWidth;
          tab.classList.add("bf-tab-arrive");
        }
        const host = tab?.closest<HTMLElement>(".bf-slot");
        if (host) {
          host.classList.remove("bf-clink");
          void host.offsetWidth;
          host.classList.add("bf-clink");
        }
      }
      if (sparks.length > 0) {
        setEffects((list) => [...list, ...sparks]);
        timers.current.push(
          window.setTimeout(
            () => setEffects((list) => list.filter((e) => !sparks.includes(e))),
            RESOLVE_MS + paced(T[200]),
          ),
        );
      }
    }

    if (fanWas.current.fans !== fans) {
      // Spec 0087 -- what each fan card looked like and where it stood, for
      // the next board: a card that leaves the fan into its tile is that
      // look, sinking; one cast from it rises from that place.
      const clones = new Map<string, HTMLElement>();
      for (const el of cardsRef.current?.querySelectorAll<HTMLElement>(
        ":scope > [data-fan-card]",
      ) ?? [])
        if (el.dataset.fanCard) clones.set(el.dataset.fanCard, el.cloneNode(true) as HTMLElement);
      const gone = new Map(fanWas.current.gone);
      const nowIds = new Set(fans.map((c) => c.id));
      for (const [id, box] of fanWas.current.boxes)
        if (!nowIds.has(id) && !pileCards?.has(id)) gone.set(id, { box, at: performance.now() });
      for (const [id, was] of gone)
        if (nowIds.has(id) || performance.now() - was.at > FAN_GONE_MS) gone.delete(id);
      fanWas.current = {
        fans,
        boxes: fanBoxesNow,
        clones,
        piles: pileCards ?? new Set(),
        gone,
        more: new Set(fanMoreNow.map((m) => m.side)),
      };
    }
    leftFrom.current.clear();
    const spots = stackPlaces(g, (stack ?? []).length, stackScale, rolled.roll, stackHigh).boxes;
    playedMerges.current = merges;
    playedTiles.current = tileMoves;
    if (survive) playedFlickers.current = survive.key;
    const itemOf = new Map<string, string>();
    for (const item of items) for (const id of item.ids) itemOf.set(id, item.id);
    const piles = new Map(result.slots.map((slot) => [slot.ids[0]!, slot.ids]));
    previous.current = {
      pointed,
      tabs,
      itemOf,
      piles,
      cards: new Map(battlefield.map((card) => [card.id, card])),
      roles,
      viewport: { width: g.width, height: g.height },
      at: now,
      drawn,
      mounted: new Set(items.map((item) => item.id)),
      stack: (stack ?? []).slice(0, spots.length).map((s, i) => ({ s, box: spots[i]! })),
    };
  }, [
    struckLeft,
    opening,
    openingDelay,
    restart,
    onRestartSwept,
    fans,
    fanBoxesNow,
    fanMoreNow,
    pileCards,
    items,
    result,
    positions,
    byId,
    arrivals,
    departures,
    merges,
    returns,
    tileMoves,
    countered,
    leftBy,
    fizzled,
    survive,
    moments,
    opponentName,
    viewerName,
    stack,
    viewerSeat,
    artUrl,
    flyingOnto,
    castingId,
    handLeft,
    stackScale,
    stackHigh,
    rolled.roll,
    pointed,
    battlefield,
    sizes0078,
  ]);

  // Phase 10 A-00 (owner, at lock and on the canvas): the player acts while
  // cards move -- a click, a key -- and what is moving finishes in a tenth
  // of a second. Never a snap, never a wait.
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const now = () => hurry(root);
    document.addEventListener("pointerdown", now, true);
    document.addEventListener("keydown", now, true);
    return () => {
      document.removeEventListener("pointerdown", now, true);
      document.removeEventListener("keydown", now, true);
    };
  }, []);

  // Spec 0063 -- a line that goes (the pointer leaves an attacker, a spell
  // resolves) fades out over LINE_OUT_MS instead of vanishing: after each
  // drawing, a copy of every line drawn is kept; one no longer drawn is
  // put back, fading, outside React's lines (with reduced motion asked
  // for, it just goes).
  const linesRef = useRef<SVGSVGElement>(null);
  // Spec 0170 -- the aiming beam (AimPointer) draws into the one arrow SVG,
  // in this group over the settled lines: one drawing, one level.
  const [aimLayer, setAimLayer] = useState<SVGGElement | null>(null);
  const leavingRef = useRef<SVGGElement>(null);
  const lastLines = useRef(new Map<string, SVGGElement>());
  useLayoutEffect(() => {
    const now = new Map<string, SVGGElement>();
    for (const line of linesRef.current?.querySelectorAll<SVGGElement>(
      ":scope > [data-line], :scope > [data-block-tether]",
    ) ?? []) {
      now.set(line.dataset.key ?? "", line.cloneNode(true) as SVGGElement);
    }
    const out = leavingRef.current;
    if (out && !reducedMotion()) {
      for (const [key, line] of lastLines.current) {
        if (now.has(key)) continue;
        const blockKey = line.getAttribute("data-block-tether");
        line.removeAttribute("data-line");
        line.removeAttribute("data-block-tether");
        line.setAttribute(
          blockKey !== null ? "data-block-tether-leaving" : "data-line-leaving",
          blockKey ?? line.dataset.key ?? "",
        );
        line.classList.add("bf-line-out");
        out.appendChild(line);
        timers.current.push(window.setTimeout(() => line.remove(), LINE_OUT_MS));
      }
    }
    lastLines.current = now;
  });

  // Spec 0090 (2, 3) -- after every drawing, and after every other effect has
  // started its animations: each glow layer plays its card's movements; the
  // flyers bob in step (more than FLY_SYNC_AT), or not at all while the tab
  // is hidden. Once more on the next frame, for anything started late.
  // Spec 0095: only the cards that started moving (followStarted); the
  // next frame's look does nothing when nothing started since.
  const bobRoot = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    bobRoot.current = root;
    followStarted(root);
    if (typeof document !== "undefined" && document.hidden) pauseFlyers(root, true);
    else {
      if (inStep) bobInStep(root);
      if (zzStep) driftInStep(root);
    }
    if (typeof requestAnimationFrame !== "function") return undefined;
    const frame = requestAnimationFrame(() => followStarted(ref.current));
    return () => cancelAnimationFrame(frame);
  });
  useEffect(() => {
    const seen = () => {
      pauseFlyers(ref.current, document.hidden);
      if (!document.hidden && inStepRef.current) bobInStep(ref.current, true);
      if (!document.hidden && zzStepRef.current) driftInStep(ref.current);
    };
    document.addEventListener("visibilitychange", seen);
    return () => {
      document.removeEventListener("visibilitychange", seen);
      stopBobTimers(bobRoot.current);
    };
  }, []);

  // P11-C4 -- "where is it", for the game screen's overlay (a spell cast
  // flies there, mana balls leave from there): one function while none of
  // what it reads changed, so the overlay's parts are not drawn again when
  // only the board's own marks or ghosts did.
  const overlayAt = useMemo(() => {
    if (!result) return (): Box | null => null;
    const spots = stackPlaces(
      result.geometry,
      (stack ?? []).length,
      stackScale,
      rolled.roll,
      stackHigh,
    ).boxes;
    const spotAt = new Map((stack ?? []).map((s, i) => [s.id, spots[i]!]));
    const waitingAt = waitingBoxes(copying, stack ?? [], spots);
    const waitAt = new Map<string, Box>();
    for (const w of copying) {
      const box = waitingAt.get(w.id);
      if (!box) continue;
      for (const id of [w.id, ...(w.members ?? [])]) waitAt.set(id, box);
    }
    // Spec 0094 -- a hand card pointed at is "where" its reading card
    // is: a card cast from there rises from it.
    return (id: string): Box | null =>
      (reading?.id === id ? reading.box : null) ??
      positions.get(id)?.box ??
      spotAt.get(id) ??
      waitAt.get(id) ??
      fanBoxesNow.get(id) ??
      fanWas.current.boxes.get(id) ??
      fanWas.current.gone.get(id)?.box ??
      null;
  }, [result, stack, copying, stackScale, stackHigh, rolled.roll, reading, positions, fanBoxesNow]);

  if (!result) return <div ref={ref} className="bf-board" data-testid="battlefield" />;
  const g = result.geometry;
  // Spec 0083 (18 B) -- whose hand a split-second spell locks: the side that
  // did not cast it.
  const splitEntry = (stack ?? []).find((s) => s.splitSecond);
  const splitLock = splitEntry ? (splitEntry.seat === viewerSeat ? "opponent" : "viewer") : null;
  const where = anchors(g);
  const sizes = effectSizes(g);

  // The lines (AMENDMENT 7): every end is a drawn object or a rail point.
  // Spec 0066 (A · Soft arc, replacing spec 0063's ride along the middle):
  // every arrow is one smooth curve that rises off the table and comes
  // down onto the top of what it points at. An attack leaves its
  // attacker's edge facing the middle (on its frame, never inside its
  // picture); a stack card's arrow leaves its stud.
  const middle = g.height / 2;
  const gap = TIP_GAP * g.cardH;
  const facing = (id: string): Port | null => {
    const p = positions.get(id);
    return p ? facingPort(p.box, p.origin, middle, 0, shownShare(result.slots, p.item)) : null;
  };
  // A life circle: the arc stops a hair off its rim, never over the total.
  const lifeR = LIFE_R * g.height;
  // Spec 0066: never across a player's picture, name or tiles.
  const plates = plateRects(g);
  const onto = (
    from: Port | null,
    to: TargetRef,
    clear?: { top: number; bottom: number },
    fromCard?: Box,
  ): Route | null => {
    if (!from) return null;
    // Spec 0069, item 3 -- a spell at a player: the beam onto that player's
    // life shield, one gentle arc from the stack card's best edge.
    if ("player" in to && fromCard)
      return beamToBanner(fromCard, playerPoint(to.player, viewerSeat, where), lifeR + gap);
    if ("player" in to)
      return arcToRing(
        from,
        playerPoint(to.player, viewerSeat, where),
        lifeR + gap,
        g.cardH,
        clear,
        plates,
      );
    const p = positions.get(to.object);
    return p ? arc(from, topOf(p.box, p.origin, gap), g.cardH, undefined, clear) : null;
  };
  // The stack, drawn as cards at the right edge of the play area.
  const strips = Math.max(1, slots - 1);
  const strip = stripStep(g, stackCount, stackScale);
  const overStack = (x: number, y: number): boolean => {
    const boxes = [
      ...(ref.current?.querySelectorAll(".bf-stack-slot, .bf-stack-tag, .bf-stack-more") ?? []),
    ].map((el) => el.getBoundingClientRect());
    return boxes.some((b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom);
  };
  // Spec 0245 -- every entry has its box; past what fits the strips roll.
  const places = stackPlaces(g, (stack ?? []).length, stackScale, rolled.roll, stackHigh);
  const spot = places.boxes;
  // Spec 0082 -- the copies on their way, each card beside the entry it
  // copies; every copy on it (and the card) answers to "where is it".
  const waitingAt = waitingBoxes(copying, stack ?? [], spot);
  const waitingBox = new Map<string, Box>();
  for (const w of copying) {
    const box = waitingAt.get(w.id);
    if (!box) continue;
    for (const id of [w.id, ...(w.members ?? [])]) waitingBox.set(id, box);
  }
  // One line per DRAWN thing, not per object: a pile of 300 Goblin tokens
  // attacking is one card on the table, so it is one fire line (owner
  // report 2026-10-23: 300 lines, each blurred and fanned into its own
  // lane, buried the screen and stalled the page).
  const drawn = (id: string) => positions.get(id)?.item ?? id;
  const byKey = new Map<string, Line>();
  const add = (
    kind: LineKind,
    from: string,
    to: string,
    route: Route | null,
    aim?: { at: Point; r: number },
  ) => {
    if (!route) return;
    const key = `${kind}:${drawn(from)}:${to.startsWith("player:") || to.startsWith("pile:") ? to : drawn(to)}`;
    const same = byKey.get(key);
    if (same) same.count += 1;
    else
      byKey.set(key, {
        key,
        kind,
        from,
        to,
        route,
        count: 1,
        ...(aim ? { aim } : {}),
      });
  };
  // Spec 0069 -- where a pointer's ripple is: round a player's life shield
  // (never over the number); on a card, on its picture.
  const aimOf = (to: TargetRef, route: Route | null): { at: Point; r: number } | undefined => {
    if (!route) return undefined;
    if ("player" in to) return { at: playerPoint(to.player, viewerSeat, where), r: lifeR + gap };
    // On the card's picture, clear of its name and its type line.
    const p = positions.get(to.object);
    if (!p) return undefined;
    return { at: pointOn(p.box, p.origin, 0.5, 0.42), r: g.cardH * 0.1 };
  };
  // Spec 0037 — a blocked attacker hits its blockers, not the player.
  // Phase 10 A-12: a blocker standing facing its attacker needs no block
  // line to it (one blocking several has lines to the others).
  const blockedIds = new Set((combat?.blocks ?? []).map((b) => b.attacker));
  const faced = new Map<string, string>();
  for (const slot of result?.slots ?? []) {
    if (slot.faces) for (const id of slot.ids) faced.set(id, slot.faces);
  }
  // Spec 0254, items 1-2 (Decision 120) -- ONE fire arrow per place
  // attacked, from every unblocked attacker going there (one stud each, a
  // pile one card), their lines joined into one with one head. Spec 0066,
  // item 4: a blocked one has none -- its fights are tied by the blue tether
  // (spec 0188). It shows as the attack is declared, then fades; pointing at
  // (focusing, tapping) one of its attackers shows it again (spec 0059 item
  // 9). Spec 0069: an attack at a planeswalker or battle shows all the time
  // -- it is the unusual one, and the count at the player does not cover it.
  const strikeNow = performance.now();
  const groups = new Map<string, { to: TargetRef; ids: string[] }>();
  for (const a of combat?.attackers ?? []) {
    if (blockedIds.has(a.id) || !positions.has(a.id)) continue;
    const key = refKey(a.target);
    const group = groups.get(key) ?? { to: a.target, ids: [] };
    group.ids.push(a.id);
    groups.set(key, group);
  }
  for (const [to, group] of groups) {
    const shown =
      "object" in group.to ||
      group.ids.some(
        (id) => drawn(id) === aimed || strikeNow - (struck.get(id) ?? -Infinity) < ATTACK_SHOWN_MS,
      );
    if (!shown) continue;
    const sources = [...new Set(group.ids.map(drawn))];
    const target = "object" in group.to ? positions.get(group.to.object) : undefined;
    const end =
      "player" in group.to
        ? { ring: playerPoint(group.to.player, viewerSeat, where), r: lifeR + gap }
        : target && { card: target, gap };
    const fire =
      end &&
      fireArrow(
        sources.map((id) => positions.get(id)!),
        end,
        g.cardH,
      );
    if (!fire) continue;
    const key = `attack:${to}`;
    byKey.set(key, {
      key,
      kind: "attack",
      from: sources.join(" "),
      to,
      route: fire.trunk,
      count: group.ids.length,
      fire,
    });
  }
  // Spec 0186 (Decision 51 D8b) -- each blocked attacker is tied to the
  // blockers standing in line with it (Phase 10 A-12); since spec 0188
  // (Decision 56) by a blue tether (below), which replaced 0186's clasp and
  // spec 0069's shield-and-swords marks. Gone when combat ends. A blocker not
  // in line with its attacker (one blocking several) keeps its block line.
  const lined = new Map<string, string[]>();
  const blockPairs = new Set<string>();
  for (const b of combat?.blocks ?? []) {
    if (!positions.has(b.attacker) || !positions.has(b.blocker)) continue;
    // One per drawn pair (a pile's copies are one card on the table).
    const pair = `${drawn(b.attacker)}:${drawn(b.blocker)}`;
    if (blockPairs.has(pair)) continue;
    blockPairs.add(pair);
    if (faced.get(b.blocker) === drawn(b.attacker)) {
      const list = lined.get(drawn(b.attacker)) ?? [];
      if (!list.some((id) => drawn(id) === drawn(b.blocker))) list.push(b.blocker);
      lined.set(drawn(b.attacker), list);
      continue;
    }
    add("block", b.blocker, b.attacker, onto(facing(b.blocker), { object: b.attacker }));
  }
  // The y of a card's edge facing the middle, at x (tilt included).
  const edgeYAt = (id: string, x: number) => {
    const p = positions.get(id)!;
    const below = centreOf(p.box, p.origin).y > middle;
    const a = pointOn(p.box, p.origin, 0, below ? 0 : 1);
    const b = pointOn(p.box, p.origin, 1, below ? 0 : 1);
    return a.y + ((b.y - a.y) * (x - a.x)) / Math.max(1e-6, b.x - a.x);
  };
  const bounds = (id: string) => {
    const p = positions.get(id)!;
    const xs = [0, 1].map((fx) => pointOn(p.box, p.origin, fx, 0.5).x);
    return { x0: Math.min(...xs), x1: Math.max(...xs) };
  };
  // Spec 0188 (Decision 56, Canvas 14 A) -- the blue tether of each fight: a
  // short blue line from the foot of each blocker curving to its attacker,
  // the lines of one fight meeting at one small blue shield in the gap just
  // above the attacker. The shield sits in the gap, touching neither card
  // (never a name, never a bottom line). Same for one, two or three
  // blockers, either side.
  const blockTethers = [...lined].map(([attacker, blockers]) => {
    const a = bounds(attacker);
    const r = Math.max(5, g.cardW * 0.094); // Canvas 14: 9 px on a 96 px card
    const halo = r + Math.max(1, g.cardW * 0.021); // the dark ring round it
    const w = Math.max(1.5, g.cardW * 0.031); // Canvas 14: 3 px
    // Each blocker's foot: the middle of its edge facing the attacker.
    const feet = blockers
      .map((id) => {
        const d = bounds(id);
        const x = (d.x0 + d.x1) / 2;
        return { id, x, y: edgeYAt(id, x), ...d };
      })
      .sort((u, v) => u.x - v.x);
    const mean = feet.reduce((n, f) => n + f.x, 0) / feet.length;
    const cx = Math.min(Math.max(mean, a.x0 + halo), a.x1 - halo);
    const ay = edgeYAt(attacker, cx);
    // Towards the attacker: +1 when it stands below its blockers.
    const s = Math.sign(ay - feet[0]!.y) || 1;
    // The lower cards (their names face the gap): the attacker below, or
    // the blockers below it. The shield's ring stays above all of them.
    const lower = s > 0 ? [{ id: attacker, ...a }] : feet;
    const upper = s > 0 ? feet : [{ id: attacker, ...a }];
    const edge = (cards: typeof lower, pick: (u: number, v: number) => number, none: number) => {
      let y = NaN;
      for (const c of cards)
        for (const x of [cx - halo, cx, cx + halo])
          if (x >= c.x0 && x <= c.x1)
            y = Number.isNaN(y) ? edgeYAt(c.id, x) : pick(y, edgeYAt(c.id, x));
      return Number.isNaN(y) ? none : y;
    };
    const floor = edge(lower, Math.min, s > 0 ? ay : Math.min(...feet.map((f) => f.y)));
    const ceiling = edge(upper, Math.max, s > 0 ? Math.max(...feet.map((f) => f.y)) : ay);
    // Spec 0188 (owner 2026-12-11): centred in the gap, which opens while
    // blocks are set (layout's FIGHT_GAP), one pixel clear of both cards (a
    // tapped card leans, and its edge with it); where the gap is too narrow,
    // clear of the lower card's name first.
    const cy = Math.min(Math.max((floor + ceiling) / 2, ceiling + halo + 1), floor - halo - 1);
    const lines = feet.map((f) => {
      // From the blocker's edge (its round cap just touching it) to the shield.
      const y0 = f.y + s * (w / 2);
      const k = Math.max(4, Math.abs(cy - y0) * 0.6);
      return {
        id: f.id,
        d:
          `M${f.x.toFixed(1)} ${y0.toFixed(1)}` +
          `C${f.x.toFixed(1)} ${(y0 + s * k).toFixed(1)} ` +
          `${cx.toFixed(1)} ${(cy - s * k).toFixed(1)} ` +
          `${cx.toFixed(1)} ${cy.toFixed(1)}`,
      };
    });
    const fight = `${attacker}:${feet.map((f) => drawn(f.id)).join("+")}`;
    return {
      // The key carries where it is drawn: a table that moves under a
      // fight fades the old tether out and the new one in (nothing jumps).
      key: `${fight}@${Math.round(cx)},${Math.round(cy)}`,
      fight,
      attacker,
      blockers: feet.map((f) => f.id),
      lines,
      cx,
      cy,
      r,
      halo,
      w,
    };
  });
  // Spec 0043: every object, a "×9" card counting nine.
  // Spec 0086, Amendment 3 (owner 2026-11-14) -- the Next label tells only
  // the cards that have landed there: one still held for the
  // fights, rising out of its card or sliding in is not "next" yet. Its
  // words come when it lands (a click hurries its arrival, and so them).
  const landed = (stack ?? []).filter((s) => !stackWaiting(s));
  // Spec 0181 (E3 A, E4 a) -- the stack's words: who is who, what is what.
  const speaker: Speaker = {
    viewerSeat,
    viewerName,
    nameOf: (seat) => (seat === viewerSeat ? viewerName : opponentName),
  };
  const nameOfTarget = (id: string): Named | null => {
    const card = byId.get(id);
    if (card) return { name: card.name, seat: card.seat };
    const entry = (stack ?? []).find((e) => e.id === id);
    if (entry) return { name: entry.name, seat: entry.seat, copy: entry.copy };
    const pile = piled?.get(id);
    return pile ? { name: pile.faceDown ? "a face-down card" : pile.name, seat: pile.seat } : null;
  };
  // Spec 0245 (Decision 107 S8) -- past what fits even as name bars (spec 0181
  // counted them, "+N"): an arrow mark at each end that has more, its count on
  // it, gold when one of them can be chosen, ringed when one is aimed at.
  const rollMarks = (["above", "below"] as const).flatMap((side) => {
    const count = places[side];
    if (count === 0) return [];
    const place = side === "above" ? places.slots - 1 : 1;
    const beside = (stack ?? []).findIndex(
      (_, i) => places.place[i] === place && !places.covered[i],
    );
    const acts = (stack ?? [])
      .filter((_, i) => places.covered[i] && places.place[i]! > 0 === (side === "above"))
      .map((s) => act([s.id]));
    const box = spot[beside];
    return box
      ? [
          {
            side,
            count,
            at: stackMarkAt(
              box,
              g,
              (40 * g.height) / UI_BASE_HEIGHT,
              stack?.[beside]?.count ? String(stack[beside].count).length : 0,
            ),
            choose: acts.some((a) => a.breathing),
            aimed: acts.find((a) => a.targeted),
          },
        ]
      : [];
  });
  const focus = stackFocus(stack, pointedOnStack ?? pointedStack);
  const shown = (stack ?? []).filter((s) => s.id === focus);
  // Spec 0100, item 5 -- the cards the focused entry aims at in a pile,
  // peeking out of their tiles (face up only), with their corners.
  const peeking = shown
    .filter((s) => !stackWaiting(s))
    .flatMap((s) =>
      s.targets.flatMap((t) => {
        const card =
          "object" in t && !positions.has(t.object) && !fanBoxesNow.has(t.object)
            ? piled?.get(t.object)
            : undefined;
        if (!card || card.faceDown) return [];
        const side: Side = card.seat === viewerSeat ? "viewer" : "opponent";
        return [{ card, side, theirs: s.seat !== undefined && s.seat !== viewerSeat }];
      }),
    );
  // Side by side, past that side's fan (spec 0256); the front spell's
  // graveyard targets beside it instead (spec 0258 item 6).
  const beside = withSpellBoxes(g, (stack ?? []).length, withSpell.length);
  const inStrip = peeking.filter((p) => !withSpell.includes(p.card.id));
  // (They stand by the front spell while another item is pointed at too.)
  const front = stack?.[0];
  const byFront = withSpell.flatMap((id) => {
    const card = piled?.get(id);
    if (!card || !front || peeking.some((p) => p.card.id === id)) return [];
    const side: Side = card.seat === viewerSeat ? "viewer" : "opponent";
    return [{ card, side, theirs: front.seat !== undefined && front.seat !== viewerSeat }];
  });
  const peeks = [...peeking, ...byFront].map((p) => {
    const k = withSpell.indexOf(p.card.id);
    const tile = where[`${p.side}:${p.card.zone}`];
    if (k >= 0 && beside[k]) {
      const before = k > 0 ? piled?.get(withSpell[k - 1]!) : undefined;
      const labelled = beside[k].labelled || before?.pile !== p.card.pile;
      return { ...p, tile, box: beside[k].box, label: labelled ? (p.card.pile ?? null) : null };
    }
    const i = inStrip.indexOf(p);
    const taken = inStrip.slice(0, i).filter((q) => q.side === p.side).length;
    const box = peekBox(p.side, taken, fans.filter((c) => c.side === p.side).length, g);
    return { ...p, tile, box, label: undefined };
  });
  // Spec 0190 (Phase 12 Decision 62, Canvas 18 D) -- no beam from a stack
  // card to what it targets (spec 0069's look, every item's since spec
  // 0181): its targets wear the pointer instead (TargetPointer, `targeted`),
  // and the words under the stack say what it aims at. So no stud either
  // (spec 0066 item 2: where the beams left). Kicked, overloaded and evoked
  // are said in the stack card's close-up (SpellMarks' words); a share of
  // divided damage stands beside its target's pointer.
  // Spec 0082 -- a card of copies on its way aims from where it waits,
  // once it has peeled on (the target being picked shows no line yet).
  for (const w of copying) {
    const box = waitingAt.get(w.id);
    if (!box || w.targets.length === 0 || (arriving.current.get(w.id) ?? 0) > performance.now())
      continue;
    const start: Port = {
      at: { x: box.x - box.h * 0.02, y: box.y + box.h * STUD_AT },
      out: { x: -1, y: 0 },
    };
    for (const t of w.targets) {
      const route = onto(start, t, undefined, box);
      add("target", w.id, refKey(t), route, aimOf(t, route));
    }
  }
  // Spec 0189 (Decision 61) -- no thread back to the permanent it came from
  // (specs 0028, 0066, 0181c): pointing at the stack card lights that card.
  const lines = [...byKey.values()];
  // Spec 0063 (R2) -- each player attacked by unblocked attackers: how many.
  const underAttack: { seat: number; at: Point; count: number; hot: boolean }[] = [];
  for (const a of combat?.attackers ?? []) {
    if (blockedIds.has(a.id) || !("player" in a.target)) continue;
    const seat = a.target.player;
    let u = underAttack.find((x) => x.seat === seat);
    if (!u) {
      u = { seat, at: playerPoint(seat, viewerSeat, where), count: 0, hot: false };
      underAttack.push(u);
    }
    u.count += 1;
    if (aimed !== null && drawn(a.id) === aimed) u.hot = true;
  }

  return (
    <div
      ref={ref}
      className={`bf-board${veilHand ? " bf-veil-hand" : ""}`}
      data-testid="battlefield"
      // Spec 0083 (18 B) -- a split-second spell on the stack: the other
      // player's hand dims (battlefield.css) until it resolves.
      data-split-second={splitLock ?? undefined}
      // Spec 0245 -- the wheel anywhere over the stack (its cards, their
      // badges, the marks); and the click that ends a drag chooses nothing.
      onWheel={(event) => {
        if (places.above + places.below > 0 && overStack(event.clientX, event.clientY))
          rolled.wheel(event);
      }}
      onClickCapture={(event) => {
        if (rolled.wasDrag()) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <div className="bf-felt-edge" style={{ width: g.play.w }} />
      {wash && (
        // Spec 0083 (14 C) -- the dusk or dawn wash, across the table.
        <div
          key={wash.key}
          className={`bf-wash bf-wash-${wash.to}`}
          data-wash={wash.to}
          onAnimationEnd={(event) => {
            if ((event.target as HTMLElement).classList.contains("bf-wash-tint")) setWash(null);
          }}
        >
          {wash.to === "night" && <span className="bf-wash-dark" />}
          <span className="bf-wash-tint" />
        </div>
      )}
      <div className="bf-divider" style={{ top: g.height / 2, width: g.play.w }} />
      <aside
        className="bf-rail"
        style={{
          left: g.rail.x,
          width: g.rail.w,
          // The canvas draws the rail on a 900-pixel-high board; its
          // blocks scale with the board, so the zones cards fly to and
          // from (motion.ts anchors) are where they are drawn.
          ["--rail-scale" as string]: String(g.height / 900),
        }}
      >
        {rail}
        {/* Spec 0256 item 1 -- what resolves next, under the act button. */}
        {landed[0] && <NextLabel {...nextSaid(landed[0], nameOfTarget, speaker)} />}
      </aside>
      {top && (
        <div
          className="bf-top"
          style={{ width: g.play.w, ["--rail-scale" as string]: String(g.height / 900) }}
        >
          {top}
        </div>
      )}
      {state && (
        <div
          className="bf-gamestate"
          style={{ width: g.play.w, ["--rail-scale" as string]: String(g.height / 900) }}
        >
          {state}
        </div>
      )}
      <div
        ref={cardsRef}
        className={`bf-cards${asking ? " bf-asking" : ""}`}
        style={{
          ["--card-h" as string]: `${g.cardH}px`,
          // Spec 0168 (Q5 A) -- the table's size against a 1080-high screen:
          // its faces (the stack's "cast by") are the standard size at 1080
          // and grow with it.
          ["--bf-table-scale" as string]: String(g.height / UI_BASE_HEIGHT),
          // CSS settles only what is not a journey (a hand card rising);
          // journeys are Glide, run by glide().
          // Spec 0106 -- the canvas's time: the sheet paces it (--pa-pace), so
          // reduce motion's pace of 1 (game.css) reaches it too.
          ["--move-ms" as string]: `${Math.round(SETTLE_MS / PACE)}ms`,
          ["--move-easing" as string]: SETTLE_EASING,
        }}
      >
        {drawnItems.map((item) => (
          <SlotView
            key={item.id}
            id={item.id}
            box={item.box}
            origin={item.origin}
            z={zOf(item)}
            cardW={g.cardW}
            cardH={g.cardH}
            landing={(item.id === flyingOnto || item.id === castFromHand) && item.ids.length === 1}
            register={registerSlot}
          >
            {item.content}
          </SlotView>
        ))}
        {reading && <ReadingCard reading={reading} />}
        {/* Spec 0087 -- the cards you (or they) may still use from a pile, in
            the fan beside that pile's plate. */}
        {fans.map((card) => {
          const box = fanBoxesNow.get(card.id);
          if (!box) return null;
          const a = act([card.id], true);
          return (
            <FanCardView
              key={`fan:${card.id}`}
              card={card}
              box={box}
              className={a.className}
              breathes={a.breathing && !a.pay && !a.still}
              sight={a.targeted ? (a.theirs ? "theirs" : "mine") : null}
              data={a.data}
              handlers={a.handlers}
              face={
                <CardFace
                  name={card.name}
                  look={lookOf(card.kind, card.types)}
                  type={shortType(card.types)}
                  pt={card.known ? figure(card) : ""}
                  art={card.art ? artUrl(card.art) : null}
                  crop={card.crop ? artUrl(card.crop) : null}
                  faceDown={card.faceDown}
                  known={card.known}
                  // Spec 0106 Amendment 1 (owner 2026-11-19, "drop the cost"):
                  // the whole name, no mana cost (the close-up and the cast
                  // show it); smaller until it fits, as a stack card's.
                  fit
                />
              }
            />
          );
        })}
        {(splits ?? []).map((split) => {
          // Spec 0107 -- on its attacker, as drawn now; spec 0256 (item 17): over its
          // picture, no wider than it (its side tabs show), below the names of its line and
          // above its attack sign.
          const at = positions.get(split.attacker);
          if (!at) return null;
          const box = at.box;
          return (
            <button
              key={`split:${split.actionId}`}
              type="button"
              className="bf-split"
              data-split={split.attacker}
              style={{
                left: box.x + box.w / 2,
                top: box.y + g.cardH * 0.2,
                zIndex: LEVEL.stackSplit,
                fontSize: Math.max(12, g.cardH * 0.088),
              }}
              onClick={() => onSplit?.(split.actionId)}
            >
              {SPLIT_ICON}
              <span>Change Split</span>
            </button>
          );
        })}
        {fanMoreNow.map((more) => (
          <FanMoreView
            key={`fan-more:${more.side}`}
            more={more}
            onOpen={onFanMore ? (m) => onFanMore(m.side, m.zone) : undefined}
          />
        ))}
        {/* Spec 0203 (Decision 72) -- a tax's pips at the foot of the
            creature paid for: the coins go with their card (spec 0066). */}
        {payFoot && !!stackPay && stackPay.length > 0 && (
          <div
            key="pay-foot"
            className="bf-owe-foot"
            data-pay-for={stackPayAt ?? undefined}
            style={{
              left: payFoot.x,
              top: payFoot.y + payFoot.h,
              width: payFoot.w,
              zIndex: LEVEL.stackSplit,
            }}
          >
            <PayPips pips={stackPay} />
          </div>
        )}
        {!payFoot &&
          ((!payCard &&
            (stack ?? []).length === 0 &&
            stackPayLive &&
            !!stackPay &&
            stackPay.length > 0) ||
            (!!payCard && !!payHeld && payHeld.pips.length > 0 && !payLanded)) &&
          (() => {
            const pips = payCard && payHeld ? payHeld.pips : stackPay!;
            // Spec 0062 -- an ability is on the stack only once it is paid:
            // its pips stand where it will go. Spec 0184 (E7 b) -- an
            // activated ability: its own card there, paid like a spell at
            // ABILITY_PAY_SCALE; its stack card rises from here (payRise).
            // Spec 0254 -- over a stack that is not empty too, where a spell
            // being cast waits (castingStackBox), never on another card.
            const paying = payCard;
            const box = paying
              ? abilityPayBox(
                  g,
                  stackCount,
                  Math.max(0, ...(stack ?? []).map((s) => (s.count ? String(s.count).length : 0))),
                )
              : stackSpotBoxes(g, 1, stackScale, stackHigh)[0]!;
            if (paying) payRise.current = { source: paying.id, box, at: performance.now() };
            const source = paying ? byId.get(paying.id) : undefined;
            return (
              <div
                key="stack-spot:paying"
                className="bf-slot bf-stack-slot bf-stack-paying"
                style={{
                  width: g.cardW,
                  height: g.cardH,
                  transformOrigin: "0 0",
                  transform: `translate3d(${box.x}px, ${box.y}px, 0) scale(${box.scale})`,
                  zIndex: LEVEL.stackFront,
                  pointerEvents: "none",
                  ["--stack-scale" as string]: String(box.scale),
                }}
              >
                {paying ? (
                  <AbilityPaying
                    ability={{
                      id: paying.id,
                      name: source?.name ?? paying.name,
                      art: source?.art ?? null,
                      // Its sparks in the colours of the cost being paid.
                      manaCost: pips.map((p) => `{${p.symbol}}`).join(""),
                      keyword: paying.keyword,
                    }}
                    theirs={!!paying.theirs}
                    artUrl={artUrl}
                    face={
                      <CardFace
                        name={source?.name ?? paying.name}
                        look="artifact"
                        type={paying.keyword ?? "Ability"}
                        pt=""
                        art={null}
                        crop={null}
                        faceDown={false}
                        known={false}
                        cost={null}
                        fit
                      />
                    }
                    pips={<PayPips pips={pips} />}
                  />
                ) : (
                  <PayPips pips={pips} />
                )}
              </div>
            );
          })()}
        {[
          ...(stack ?? []).map((s, i) => ({ s, i, box: spot[i]! })),
          ...copying.flatMap((s) => {
            const box = waitingAt.get(s.id);
            return box ? [{ s, i: -1, box }] : [];
          }),
        ].map(({ s, i, box }) => {
          const a = act([s.id]);
          // Spec 0082 -- a card of copies on its way: not on the stack yet.
          const waiting = i < 0;
          // Spec 0245 -- out of sight right behind the card that covers it.
          const covered = !waiting && places.covered[i] === true;
          const rk = keyOf(s);
          // Spec 0028: whose (gold yours, red theirs), its place in the
          // order (1 resolves next), its caster's picture; pointing at it
          // shows its line and fades the rest.
          const whose =
            s.seat === undefined
              ? ""
              : s.seat === viewerSeat
                ? " bf-stack-mine"
                : " bf-stack-theirs";
          // Spec 0100, item 9 (combat Q3 C) -- pointing at one no longer fades
          // the others: nothing dims; its source and targets lift instead.
          // W-20: the whole card, readable, when it has a picture this
          // viewer may see; a trigger or ability with its own words on it.
          const whole = drawnWhole(s, box.scale);
          const kind = STACK_KIND[s.kind ?? "spell"] ?? "Spell";
          // Spec 0105 -- resting, nobody able to answer: how long its ring runs here.
          const ringMs = restRing(s, i);
          return (
            <div
              key={`stack-spot:${rk}`}
              ref={(element) => {
                if (element) {
                  stackEls.current.set(s.id, element);
                  stackEls.current.set(rk, element);
                } else {
                  stackEls.current.delete(s.id);
                  stackEls.current.delete(rk);
                }
              }}
              className={`bf-slot bf-stack-slot${waiting ? " bf-stack-waiting" : ""}`}
              data-waiting={waiting ? "true" : undefined}
              data-rolled={covered ? "true" : undefined}
              onPointerDown={
                waiting
                  ? undefined
                  : (event) => {
                      const size = event.currentTarget.getBoundingClientRect().height / box.h;
                      rolled.press(event, s.id, places.place[i]!, strip * size);
                    }
              }
              data-rising={rose.current.has(s.id) ? "true" : undefined}
              style={{
                width: g.cardW,
                height: g.cardH,
                transformOrigin: "0 0",
                transform: `translate3d(${box.x}px, ${box.y}px, 0) scale(${box.scale})`,
                // Spec 0179 (Decision 46 E2 B, Standard 5 item 4) -- pointing
                // brings nothing forward: each card keeps its place in the
                // pile (a pointed card lower in the stack used to jump to the
                // front, and back when the pointer moved on).
                // Spec 0082: copies on their way are in front of it all.
                zIndex: waiting ? LEVEL.stackWaiting : LEVEL.stackFront - i,
                ["--stack-scale" as string]: String(box.scale),
                // Spec 0267 (A-02, A-04, A-05) -- the share of it that shows: its note,
                // keyboard ring and Tab place go by it.
                ...(waiting ? {} : { ["--stack-band" as string]: places.band[i]!.toFixed(4) }),
                ...(rolled.mine ? { ["--move-ms" as string]: "var(--t-200)" } : {}),
                // Spec 0170 (Standard 1, item 6) -- hidden under its own flight,
                // it takes no clicks until it lands (F-LAY-11).
                ...(hiddenStack === s.id ? { opacity: 0, pointerEvents: "none" as const } : {}),
                // Spec 0174 (Gate 7a E0 0.1) -- its flight has landed on it:
                // shown whole at once, under the flight still there (no
                // 160 ms fade-in from nothing after the flight has gone).
                ...(justLanded === s.id ? { transitionProperty: "transform" } : {}),
                // Spec 0184 (E5 A) -- an entry just left: the rest move down
                // once it has lifted off (RESOLVE_MS), not under it.
                ...(stackLeftNow && !waiting
                  ? { transitionDelay: `calc(${RESOLVE_MS}ms * var(--pa-catch-up, 1))` }
                  : {}),
                ...(quietStack?.has(s.id) ||
                rose.current.has(s.id) ||
                (s.copy && s.copyOf) ||
                (seenStack !== null && (s.members ?? []).some((id) => seenStack.has(id)))
                  ? { animation: "none" }
                  : {}),
              }}
            >
              {/* Spec 0190 -- a spell a spell targets (Counterspell's) wears the pointer too, above it
                  (spec 0212 left the pile's case as it was, Decision 66). */}
              {a.targeted && (
                <TargetPointer
                  theirs={a.theirs}
                  share={a.share}
                  scale={box.scale}
                  inside={false}
                  // Spec 0264 item 5e -- under the card in front: its strip in sight.
                  shown={i > 0 && !covered && box.h > 0 ? strip / box.h : undefined}
                />
              )}
              {/* Spec 0175 (Decision 36) -- a spell chosen as a target: its gold gem. */}
              {a.gem !== undefined && <PickGem n={a.gem} />}
              <button
                type="button"
                className={`bf-card bf-stack-card bf-look-artifact${i === 0 ? " bf-stack-top" : ""}${whose}${a.className}${a.breathing && !a.pay && !a.still ? " bf-breathes" : ""}`}
                data-object-id={s.id}
                data-zone="stack"
                // Spec 0088 (Q1 A) -- a spell's own triggers (cascade) lift off it.
                data-rise-from={s.kind === "spell" && s.card ? `spell:${s.card}` : undefined}
                data-order={i + 1}
                data-copy={s.copy ? "true" : undefined}
                data-count={s.count}
                // Spec 0082 -- the copies this card draws, for the jump check
                // (one still peeling onto it is drawn by its own peel).
                data-members={
                  s.things
                    ? s.things.filter((t) => !peeling.current.has(t)).join(" ") || undefined
                    : // Spec 0083 (L2) -- an "xN" card of identical triggers draws
                      // each of them: the next takes over as the one leading resolves.
                      s.members && s.members.length > 1
                      ? s.members.join(" ")
                      : undefined
                }
                {...a.data}
                {...a.handlers}
                // Spec 0265 (Decision 133) -- pointing at it (or Tab) opens its popup: what it is,
                // whose (the Next label's words), and the game's words for it or its chosen modes.
                {...cardNoteAttrs({
                  kicker: kind === "Spell" ? null : kind,
                  name: nextSaid(s, nameOfTarget, speaker).name.text,
                  seat: s.seat,
                  line: kind === "Spell" ? modeLines(s.modes) : (s.does ?? null),
                })}
                onPointerEnter={() => setPointedOnStack(s.id)}
                onPointerLeave={() => setPointedOnStack((now) => (now === s.id ? null : now))}
                onFocus={() => setPointedOnStack(s.id)}
                onBlur={() => setPointedOnStack((now) => (now === s.id ? null : now))}
              >
                {whole ? (
                  <>
                    <SharpCard
                      low={artUrl(s.art)}
                      high={closeUpOf(artUrl(s.art))}
                      className={`bf-stack-whole${s.flipped ? " bf-scan-flipped" : ""}`}
                    />
                  </>
                ) : (
                  <CardFace
                    name={s.name}
                    look="artifact"
                    type={kind}
                    pt=""
                    art={s.art ? artUrl(s.art) : null}
                    crop={s.crop ? artUrl(s.crop) : null}
                    faceDown={s.name === "Face-down"}
                    known={false}
                    cost={s.manaCost ?? null}
                    // Spec 0230 (Decision 100) -- a spell whose picture is missing or failed: its words.
                    text={s.art ? null : (s.rulesText ?? null)}
                    flipped={s.flipped}
                    fit
                  />
                )}
                {s.copy && <CopyMark onPicture={whole} />}
                {/* Spec 0083 (18 B) -- what the spell is: split second's
                    stopwatch, can't be countered's seal. */}
                {(s.splitSecond || s.cantBeCountered) && (
                  <SpellMark splitSecond={!!s.splitSecond} above={!!s.copy} />
                )}
              </button>
              {a.breathing && !a.pay && !a.still && <Breath />}
              {/* Spec 0100, item 1 (round 2 Q1 B) -- the X its caster paid, a gold
                  medallion on the card's top-right corner while it is on the stack. */}
              {s.x !== undefined && <XMedallion x={s.x} right={xmedRight(g, box)} />}
              {/* Spec 0083 (18 B) -- split second: a gold ring closes round
                  the card while it is on the stack (nobody may answer). */}
              {s.splitSecond && !waiting && (
                <span className="bf-split-ring" data-split-ring={s.id} />
              )}
              {/* Spec 0105 (owner Q2 B) -- the act button's "Resolves in" coin
                  on the card's corner, no words and nothing to click: its gold
                  ring empties until the game resolves it. */}
              {ringMs !== null && (
                <span
                  key={`rest-${restPause.epoch}`}
                  className={`bf-stack-rest gs-coin-timer${restPause.held ? " bf-stack-rest-held" : ""}`}
                  data-rest-ring={s.id}
                  data-rest-ms={Math.round(ringMs)}
                  style={{
                    width: g.cardW * REST_RING,
                    height: g.cardW * REST_RING,
                    left: g.cardW * (REST_RING_X - REST_RING / 2),
                    top: g.cardH * REST_RING_Y - (g.cardW * REST_RING) / 2,
                  }}
                >
                  <svg className="gs-coin-dial" viewBox="0 0 46 46">
                    <circle
                      className="gs-coin-ring"
                      cx="23"
                      cy="23"
                      r="20"
                      pathLength={100}
                      style={{ animationDuration: `${Math.round(ringMs)}ms` }}
                    />
                  </svg>
                  <i className="bf-stack-rest-dot" />
                  {restPause.held && <span className="bf-stack-rest-word">Paused</span>}
                </span>
              )}
              {/* Amendment 13 (item 8) -- paying for this one: what's still due,
                  under it, as on a card being cast (a trigger's own card). */}
              {i === 0 &&
                stackPay &&
                stackPay.length > 0 &&
                // Spec 0254 -- a tax's circles are at its creature's foot only.
                !stackPayAt &&
                // Spec 0184 (E7 b) -- the ability its own card was paid for:
                // its pips stay under it, as they were while it was paid.
                // Spec 0254 -- never under another card (the ability being paid
                // for has its own card at the stack's next spot).
                (!payCard ||
                  (payLanded &&
                    s.kind === "ability" &&
                    (s.source ?? s.leftFrom) === payCard.id &&
                    !payHeld?.before.has(s.id))) && <PayPips pips={stackPay} />}
              {/* Beside the card's name bar, so neither covers the name. */}
              <span className="bf-stack-tag">
                {!waiting && <span className="bf-stack-n">{i + 1}</span>}
                {s.caster && <img className="bf-stack-by" src={s.caster} alt="" />}
                {s.count && <span className="bf-stack-many">×{s.count}</span>}
              </span>
            </div>
          );
        })}
        {/* Spec 0245 -- the arrow marks: how many are out of sight at each end;
            a click rolls there, as the wheel and a drag do. */}
        {rollMarks.map((m) => (
          <button
            key={`stack-more:${m.side}`}
            type="button"
            className={`bf-stack-more${m.choose ? " bf-stack-more-pick" : ""}${m.aimed ? ` bf-stack-more-aimed${m.aimed.theirs ? " bf-stack-more-theirs" : ""}` : ""}`}
            data-stack-more={m.count}
            data-stack-side={m.side}
            style={{
              left: m.at.right,
              top: m.at.top,
              height: m.at.h,
              fontSize: g.cardH * 0.15,
              zIndex: LEVEL.stackMarks,
            }}
            onClick={() => rolled.by(m.side === "above" ? strips : -strips)}
          >
            <svg viewBox="0 0 10 8">
              <path d={m.side === "above" ? "M5 0.5 L9.6 7.5 H0.4 Z" : "M5 7.5 L9.6 0.5 H0.4 Z"} />
            </svg>
            {m.count} more
          </button>
        ))}
        {/* Spec 0063 (R2): an attacked player's life circle glows, with
            how many attack it; brighter while one of them is pointed at. */}
        {underAttack.map((u) => (
          <div
            key={u.seat}
            className={`bf-attacked-life${u.hot ? " bf-attacked-hot" : ""}`}
            data-attacked-player={u.seat}
            // The count sits on the side its arrows do not come from.
            data-count-side={u.at.y < middle ? "above" : "below"}
            style={{
              left: u.at.x,
              top: u.at.y,
              width: (lifeR + gap) * 2,
              height: (lifeR + gap) * 2,
              zIndex: LEVEL.attackedLife,
            }}
          >
            <span className="bf-attacked-count">{u.count} attacking</span>
          </div>
        ))}
        {peeks.map((p) => (
          <PeekCard
            key={`peek:${p.card.id}`}
            card={p.card}
            box={p.box}
            tile={p.tile}
            theirs={p.theirs}
            artUrl={artUrl}
            z={LEVEL.peek + p.box.z}
            label={p.label}
          />
        ))}
        <svg
          ref={linesRef}
          className="bf-lines"
          width={g.width}
          height={g.height}
          // Spec 0170 (Decision 21, place 2) -- the ONE arrow drawing, over
          // every card: the table's, the stack's, the fans' and the hand's;
          // under the casting card, pop-outs, notices and every window. Spec
          // 0066's routing round the stack stays (it was "under the stack"
          // until 0170). The aiming beam (AimPointer) draws in here too.
          style={{ zIndex: LAYER.arrows }}
        >
          <defs>
            <filter id="bf-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" />
            </filter>
          </defs>
          {lines.map((line) => {
            const still = reducedMotion();
            const route = line.route;
            // Spec 0254: an attack's ends are its first stud and its head's point.
            const first = line.fire?.studs[0] ?? route[0]!.start;
            const tip = line.fire?.tip ?? route[route.length - 1]!.end;
            const theme = LINE_THEME[line.kind];
            const w = sizes.line;
            const d = pathOf(route);
            // Spec 0063: a pile's one arrow says how many it stands for.
            const chip =
              line.fire && line.fire.studs.length === 1 && line.count > 1
                ? routeAt(route, 0.5)
                : null;
            return (
              <g
                key={line.key}
                className={`bf-line bf-line-${line.kind}`}
                data-key={line.key}
                data-line={line.kind}
                data-from={line.from}
                data-to={line.to}
                data-count={line.count > 1 ? line.count : undefined}
                data-start={`${first.x.toFixed(1)},${first.y.toFixed(1)}`}
                data-end={`${tip.x.toFixed(1)},${tip.y.toFixed(1)}`}
              >
                {line.fire ? (
                  // Spec 0254 (Decision 120, Canvas 51 look A): the fire arrow.
                  <FireArrow
                    shape={line.fire}
                    uid={lookId(line.key)}
                    tone="attack"
                    reduced={still}
                  />
                ) : line.kind === "target" ? (
                  // Spec 0069, items 2-4 (T4 · Beam, L3 · Ripple and sparks):
                  // the beam stops at the card's top edge, never over its name.
                  // Since spec 0190 only a card of copies on its way (spec 0082).
                  <TargetBeam route={route} aim={line.aim} w={w} reduced={still} />
                ) : (
                  // Spec 0069 -- the short bar of a blocker not facing its
                  // attacker: faint and dotted, no end. (Spec 0066's thread
                  // back to an ability's source went in spec 0189.)
                  <g className="bf-line-thread">
                    <path
                      d={d}
                      stroke={theme.aura}
                      strokeWidth={w * 1.4}
                      className="bf-line-thread-aura"
                      filter="url(#bf-glow)"
                    />
                    <path
                      d={d}
                      stroke={theme.body}
                      strokeWidth={w * 0.6}
                      strokeDasharray={`${w * 0.8} ${w * 1.7}`}
                    />
                  </g>
                )}
                {/* Spec 0063: a pile's one arrow says how many it stands for. */}
                {chip && (
                  <g className="bf-line-chip" data-chip={line.count}>
                    <circle
                      cx={chip.x}
                      cy={chip.y}
                      r={g.cardH * 0.085}
                      fill={COLOUR.red49c}
                      stroke={theme.core}
                      strokeWidth={w * 0.35}
                    />
                    <text
                      x={chip.x}
                      y={chip.y}
                      dy="0.35em"
                      textAnchor="middle"
                      fontSize={g.cardH * 0.085}
                      fontWeight={700}
                      fill={COLOUR.white}
                    >
                      ×{line.count}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
          {/* Spec 0188 (Decision 56) -- the blue tether of each fight: its
              lines under, its shield on top; pointing at one of its cards
              brightens it and dims the rest. */}
          {blockTethers.map((t) => {
            const hot =
              aimed !== null &&
              (aimed === drawn(t.attacker) || t.blockers.some((id) => drawn(id) === aimed));
            const dim = aimed !== null && !hot;
            const q = t.r * 0.62;
            return (
              <g
                key={`block-tether:${t.key}`}
                className={`bf-block-tether${hot ? " bf-block-tether-hot" : ""}${dim ? " bf-block-tether-dim" : ""}`}
                data-key={`block-tether:${t.key}`}
                data-block-tether={t.fight}
                data-attacker={t.attacker}
                data-blockers={t.blockers.join(" ")}
              >
                <g className="bf-block-tether-in">
                  {t.lines.map((l) => (
                    <path
                      key={`glow:${l.id}`}
                      className="bf-block-tether-glow"
                      d={l.d}
                      stroke={COLOUR.block}
                      strokeWidth={t.w * 2.2}
                      filter="url(#bf-glow)"
                    />
                  ))}
                  {t.lines.map((l) => (
                    <path
                      key={l.id}
                      className="bf-block-tether-line"
                      data-blocker={l.id}
                      d={l.d}
                      stroke={COLOUR.block}
                      strokeWidth={t.w}
                    />
                  ))}
                  <g
                    className="bf-block-tether-shield"
                    data-cx={t.cx.toFixed(1)}
                    data-cy={t.cy.toFixed(1)}
                  >
                    <circle cx={t.cx} cy={t.cy} r={t.halo} fill={COLOUR.blue12} />
                    <circle
                      className="bf-block-tether-rim"
                      cx={t.cx}
                      cy={t.cy}
                      r={t.r}
                      fill={COLOUR.blue20}
                      stroke={COLOUR.block}
                      strokeWidth={Math.max(1, t.w * 0.67)}
                    />
                    <path
                      d={
                        `M${t.cx.toFixed(1)} ${(t.cy - q).toFixed(1)}` +
                        `l${(q * 0.83).toFixed(1)} ${(q * 0.33).toFixed(1)}` +
                        `v${(q * 0.58).toFixed(1)}` +
                        `c0 ${(q * 0.58).toFixed(1)} ${(-q * 0.42).toFixed(1)} ${(q * 0.92).toFixed(1)} ${(-q * 0.83).toFixed(1)} ${(q * 1.08).toFixed(1)}` +
                        `c${(-q * 0.42).toFixed(1)} ${(-q * 0.17).toFixed(1)} ${(-q * 0.83).toFixed(1)} ${(-q * 0.5).toFixed(1)} ${(-q * 0.83).toFixed(1)} ${(-q * 1.08).toFixed(1)}` +
                        `v${(-q * 0.58).toFixed(1)}z`
                      }
                      fill={COLOUR.blockInk}
                    />
                  </g>
                </g>
              </g>
            );
          })}
          {/* Spec 0063: a line that goes fades out here (never just vanishes). */}
          <g ref={leavingRef} className="bf-lines-leaving" />
          <g ref={setAimLayer} className="bf-lines-aim" />
        </svg>
        {/* A stack object is "where" its spot is: a spell cast flies there (spec 0044). */}
        <AimLayerContext.Provider value={aimLayer}>
          {overlay?.(overlayAt, g)}
        </AimLayerContext.Provider>
        {marks
          .filter((m) => m.kind === "dim")
          .map((m) => (
            <FightMarkView
              key={m.key}
              mark={m}
              done={() => setMarks((list) => list.filter((x) => x.key !== m.key))}
            />
          ))}
        <div className="bf-effects" style={{ zIndex: LEVEL.effectsBox }}>
          {marks
            .filter((m) => m.kind !== "dim")
            .map((m) => (
              <FightMarkView
                key={m.key}
                mark={m}
                done={() => setMarks((list) => list.filter((x) => x.key !== m.key))}
              />
            ))}
          {effects.map((effect) =>
            effect.kind === "spark" ? (
              <div
                key={effect.key}
                className="bf-spark"
                data-spark={effect.target}
                style={{
                  left: effect.at.x,
                  top: effect.at.y,
                  ["--dx" as string]: `${(effect.to?.x ?? effect.at.x) - effect.at.x}px`,
                  ["--dy" as string]: `${(effect.to?.y ?? effect.at.y) - effect.at.y}px`,
                  ["--spark-ms" as string]: `${RESOLVE_MS}ms`,
                }}
              />
            ) : (
              <div
                key={effect.key}
                className="bf-number"
                data-damage-number={effect.target}
                style={{
                  left: effect.at.x,
                  top: effect.at.y,
                  fontSize: sizes.number,
                  ["--fx-delay" as string]: `${effect.delay}ms`,
                }}
              >
                −{effect.amount}
              </div>
            ),
          )}
        </div>
        {tethers.length > 0 && (
          // A-08: the gold line a stolen creature is pulled along.
          <svg
            className="bf-tethers"
            width={g.width}
            height={g.height}
            style={{
              ["--tether-ms" as string]: `${TETHER_MS}ms`,
              ["--pull-ms" as string]: `${PULL_MS}ms`,
            }}
          >
            {tethers.map((t) => (
              <path
                key={t.key}
                // Gone when its own fade ends -- on the animation clock, so
                // a hurry or a slowed clock keeps the line and the card it
                // pulls together.
                onAnimationEnd={(event) => {
                  if (event.animationName === "bf-tether-fade")
                    setTethers((list) => list.filter((x) => x.key !== t.key));
                }}
                pathLength={1}
                d={`M${t.from.x} ${t.from.y} Q ${(t.from.x + t.to.x) / 2} ${Math.min(t.from.y, t.to.y) - g.cardH * 0.6} ${t.to.x} ${t.to.y}`}
              />
            ))}
          </svg>
        )}
        {sweep !== null && (
          // A-07: a board wipe's flash across the table.
          <div
            key={sweep}
            className="bf-sweep"
            style={{ ["--sweep-ms" as string]: `${SWEEP_MS}ms` }}
            onAnimationEnd={() => setSweep(null)}
          />
        )}
        {fusions.map((f) => (
          // A-10: the table dims; at the slam, a white flash with rays,
          // sparks and a ring in the merge's colour (CSS, delayed to the slam).
          <div
            key={f.key}
            className="bf-merge"
            data-merge={f.kind}
            style={{
              ["--merge-ms" as string]: `${MERGE_MS}ms`,
              ["--merge-slam" as string]: `${MERGE_PULL_MS}ms`,
              ["--merge-flash-ms" as string]: `${MERGE_FLASH_MS}ms`,
              ["--merge-ring-ms" as string]: `${MERGE_RING_MS}ms`,
              ["--merge-dim" as string]: String(MERGE_DIM),
              ["--merge-colour" as string]: MERGE_COLOUR[f.kind],
              ["--merge-w" as string]: `${f.size}px`,
            }}
            // Gone when its flash, the last of it, ends -- on the animation
            // clock, so a hurry or a slowed clock keeps it all together.
            onAnimationEnd={(event) => {
              if (event.animationName === "bf-merge-flash")
                setFusions((list) => list.filter((x) => x.key !== f.key));
            }}
          >
            <span className="bf-merge-dim" style={{ zIndex: LEVEL.dim }} />
            <span
              className="bf-merge-burst"
              style={{ left: f.at.x, top: f.at.y, zIndex: LEVEL.mergeBurst }}
            >
              <span className="bf-merge-flash" />
              <span className="bf-merge-ring" />
              {MERGE_SPARKS.map((s, i) => (
                <span
                  key={i}
                  className={`bf-merge-spark${s.white ? " bf-merge-spark-white" : ""}`}
                  style={{
                    ["--dx" as string]: `${s.dx * f.size}px`,
                    ["--dy" as string]: `${s.dy * f.size}px`,
                    ["--spark-ms" as string]: `${s.ms}ms`,
                  }}
                />
              ))}
            </span>
          </div>
        ))}
        {ghosts.map((ghost) => (
          <GhostCard
            key={ghostKey(ghost)}
            ghost={ghost}
            cardW={g.cardW}
            cardH={g.cardH}
            done={() => setGhosts((list) => list.filter((x) => x !== ghost))}
          />
        ))}
        {returnMarks.map((m) => (
          <ReturnMarkView
            key={m.key}
            mark={m}
            done={() => setReturnMarks((list) => list.filter((x) => x.key !== m.key))}
          />
        ))}
        {fizzles.map((f) => (
          <FizzleView
            key={f.key}
            fizzle={f}
            width={g.width}
            height={g.height}
            done={() => setFizzles((list) => list.filter((x) => x.key !== f.key))}
          />
        ))}
        {strikes.map((s) => (
          <StrikeView
            key={s.key}
            strike={s}
            width={g.width}
            height={g.height}
            k={g.height / CANVAS_H}
            done={() => setStrikes((list) => list.filter((x) => x.key !== s.key))}
          />
        ))}
      </div>
    </div>
  );
}
