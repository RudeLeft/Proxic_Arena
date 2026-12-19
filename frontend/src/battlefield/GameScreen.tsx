// The game screen — PHASE_07 §7.60, over the board (Parts II-V).
//
// During a match the battlefield takes the whole window: the board, the
// right-hand column (both players, the turn's steps between them, the act
// button), the stack drawn as cards on the board, and whatever Forge is
// asking. It replaces
// Phase 6's text match panel; the questions are the same questions, the
// answers the same server-issued actionIds (§7.24).
//
// Nothing here decides a rule. The board draws the snapshot (§7.34); a
// click becomes an answer only through interaction.ts's rules over the
// options Forge sent; what a viewer may not see was never sent (§7.45).

import { useFocusBy, useKeyOwner } from "./keys";
import { useGoneAfter } from "./goneAfter";
import { ENTER_ORDER, ESCAPE_ORDER, SPACE_ORDER } from "./layers";
import { PopOut } from "./PopOut";
import { AimPointer } from "./AimPointer";
import { ReportButton, whoseTurnWords, type ReportGame } from "../ReportDialog";
import {
  memo,
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { useShownPlate } from "./lifeTicks";
import { useQuestionState } from "./questionState";
import { PoisonBadge, poisonOf } from "./PoisonBadge";
import { PreventBadge } from "./PreventBadge";
import { DayMedallion } from "./DayMedallion";
import libraryArt from "../assets/zones/library.webp";
import graveyardArt from "../assets/zones/graveyard.webp";
import exileArt from "../assets/zones/exile.webp";
import { useLobbyConnection } from "../shell/LobbyConnection";
import { Avatar, avatarUrl } from "../avatars";
import { GameChat, type AwayMark } from "./GameChat";
import { avatarOf, holdsBelt, rankOf, roomOf } from "../lobbyView";
import { PICTURE_M, inRail, type PictureSize } from "../pictureSizes";
import { ownVoice, type OwnVoiceMode } from "../voice";
import { BeltMark } from "../BeltMark";
import { FitName, useFit } from "../FitName";
import { TargetPointer } from "./TargetPointer";
import { extraWords } from "./SpellMarks";
import { ControlNotes, countNote, noteAttrs } from "./ControlNote";
import {
  andList,
  capital,
  capitalNumber,
  countWords,
  manaTextWords,
  numberWord,
  ordinalWord,
} from "../words";
import {
  EMPTY_MATCH,
  settleCatchUp,
  concessionText,
  awayEndText,
  awayEndReport,
  connectMatch,
  type Decision,
  type DecisionOption,
  type MatchSocket,
  type MatchState,
  type NotNowRow,
  type Snapshot,
  type SnapshotPassing,
  type SnapshotCard,
  type SnapshotPlayer,
  type SnapshotReveal,
  targetKey,
} from "../match";
import { abandonMatch, stillInGame, type MatchView } from "../lobby";
import { endEarlyGame, takeEarlyGame } from "../early";
import {
  cancelWords,
  headingFor,
  headingOf,
  matchUrl,
  optionalCostTitle,
  resultText,
  SERVER_UPDATE_LINE,
  SERVER_UPDATE_TITLE,
  SERVER_UPDATE_WORDS,
  serverWasUpdated,
  targetTitle,
} from "../matchText";
import { Board, type PiledCard } from "./Board";
import { boardFromSnapshot, exilePile, keepCards, type BoardData } from "./fromSnapshot";
import { fanCards, pileGlows } from "./pileFan";
import { sameProps } from "./sameProps";
import { preparedMarkBox } from "./copies";
import { clickOn, PRIORITY_KIND, questionOf, type Question } from "./interaction";
import { DISCARD_KIND, discardCount, discardWords, togglePick } from "./discard";
import {
  NO_MARKS,
  PAY_HOLD_MS,
  payMarks,
  paysMana,
  withPick,
  withoutPick,
  type PayMark,
} from "./payPicks";
import { GemTone, PickGem } from "./PickGem";
import { labelOf } from "./noLabel";
import { DealWindow } from "./DealWindow";
import {
  dealClick,
  dealIds,
  dealingOf,
  dealReady,
  dealSteps,
  dealTakeBack,
  dealtCounts,
} from "./dealing";
import {
  actCancel,
  cancelsCast,
  doneOption,
  gemNumbers,
  isWrongClick,
  keyButton,
  notePlace,
  targetTakeBack,
  WRONG_NOTE_MS,
  nothingWords,
  wrongWords,
} from "./choosing";
import { BURST_MS, LoadingRing, useVortexHandover } from "./LoadingRing";
import { STACK_READ_SCALE, stackSpotBoxes } from "./effects";
import { payingAbility } from "./leaving";
import { OPPONENT_HAND_ORIGIN, type Box, type Geometry } from "./layout";
import { PACE, paced, anchors, boxAt } from "./motion";
import {
  castCancelled,
  castOrigin,
  freeCast,
  hiddenInHand,
  preparedOn,
  type CastOrigin,
} from "./theirCast";
import { theirRing } from "./theirRing";
import type { TheirGlide } from "./CastingCard";
import { cardOf } from "./windowParts";
import {
  actingMs,
  asideOffset,
  nextRun,
  offsetAt,
  type Acting,
  type AsideRun,
  type Offset,
} from "./stepAside";
import {
  CastingCard,
  CastingFlight,
  castingStackBox,
  FLIP_MS,
  FLY_MS,
  HOLD_MS as REVEAL_HOLD_MS,
  owingSymbols,
  keepPaying,
  costPips,
  type Paying,
} from "./CastingCard";
import {
  BALLS_LONGEST_MS,
  ManaBalls,
  PILL_HOLD_MS,
  assignBalls,
  latestPayment,
  newLedger,
  paymentFor,
  pending,
  type PayPip,
} from "./manaBalls";
import {
  ChoiceWindow,
  ListTray,
  LookingWindow,
  NameWindow,
  NUMBER_KINDS,
  NumberWindow,
  TableQuestionWindow,
  payTitle,
  sourceOf,
  targetsTitle,
} from "./QuestionWindows";
import { REPLAY_RING_C, RevealTray } from "./RevealTray";
import { openReports } from "./reports";
import { carryMoments } from "./carry";
import {
  RESTART_HOLD_MS,
  RESTART_WAIT_MS,
  afterSweep,
  betweenGames,
  heldBoard,
  isRestart,
  restartedBy,
  sweepDone,
} from "./restart";
import { LibraryTop, libraryTopBox } from "./LibraryTop";
import { listedName, REBALANCED_LINE } from "../cardNames";
import { StatusTray, openStatusList } from "./StatusTray";
import { PlayerFlights } from "./flights";
import { FaceMarks, useHurry } from "./playerMarks";
import { reducedMotion } from "./reducedMotion";
import { PlateSigils, plateSaid, plateWho, type Who } from "./PlayerSigils";
import { Rolling, TurnSweep, usePlateLight } from "./turnStart";
import {
  BANNER_AT,
  BANNER_MS,
  BREAK_AT,
  BREAK_MS,
  CRACK_IN_MS,
  DIM_MS,
  END_WAIT_MAX_MS,
  FLARE_AT,
  FLARE_MS,
  GLOW_MS,
  SHARD_CLIPS,
  dimAt,
  endReady,
  endingOf,
  flareFrames,
  shardFrames,
  type EndHow,
  type Ending,
} from "./gameEnd";
import { lifeLanded, useLifeLanded } from "./lifeTicks";
import { AwayWindow } from "./AwayWindow";
import { PauseAct, PauseWindow, droppedWord, usePauseLook, type PlateLink } from "./pause";
import { CATCH_UP_RATE, quicken, useCatchUp } from "./catchUp";
import {
  CrankWindow,
  DICE_KINDS,
  DiceWindow,
  DungeonWindow,
  ModesWindow,
  ROLL_LINGER_MS,
  RollsOverlay,
  SectorWindow,
  SprocketWindow,
  binaryTitle,
} from "./DiceWindows";
import { StickerNameWindow, StickerWindow } from "./StickerWindows";
import {
  PeekFoot,
  WindowActions,
  WindowButton,
  WindowFacts,
  WindowHead,
  WindowShell,
  type Anchor,
} from "./GameWindow";
import { handSubjectId, subjectOf, windowAsk, type PointAsk } from "./pointing";
import { ConfirmWindow, CopyTargetWindow, OrderTray } from "./TriggerWindows";
import { HiddenZoneTray, OrderCardsTray, PilesTray, RowsTray, SplitTray } from "./CardTrays";
import { orderSteps, stepAnswer, trayOf, type PlanStep } from "./cardPlans";
import {
  afterAuto,
  autoAnswer,
  copiesOf,
  endsCopies,
  isCopyTarget,
  PASS_ANSWER,
  sameTrigger,
  stackWords,
  yesNo,
  type Copies,
} from "./triggers";
import { holdActive } from "../activity";
import { useSettled } from "../useSettled";
import { NoticeStack } from "../NoticeStack";
import { inArrival, type Notice } from "../notices";
import { usePageNotices } from "../shell/PageNotices";
import { SharpCard, closeUpOf, fetchAhead, pictureUrl } from "../closeUp";
import { CloseUpSections } from "./CloseUpSections";
import { ManaCost, ManaText, costChange, manaSymbols } from "./ManaCost";
import { RulesWords } from "./RulesWords";
import { usePictureFailures, withoutFailed } from "./artFailures";
import {
  combatPart,
  gameOverWords,
  owned,
  passWords,
  STEPS,
  totalPower,
  unblockedPower,
  waitingLine,
} from "./stops";
import { whoIsChoosing } from "./stackRead";
import { groupCopies, lookedOn, sinceThen, zoneNotes, type ZoneName } from "./zoneTray";
import { OpeningHand, OPENING_KINDS, optionFor } from "./OpeningHand";
import { KEEP_MS } from "./opening";
import { abilityParts } from "./abilities";
import { useBiggerText } from "./biggerText";
import { screenZoom, uiScaleStyle, unzoomRect, useUiScale } from "./uiScale";
import { ThisTurnCounts } from "./thisTurn";
import { KnownTop } from "./knownTop";
import { arrowKeys } from "../arrowKeys";
import { ReplayLayer, replayPairOf, type ReplayPair } from "./replay";
import {
  DECLARE_KINDS,
  combatTargets,
  joinable,
  planAnswer,
  planFor,
  toggleSelected,
  type CombatPlan,
} from "./combatPlan";
import { useVoiceClick } from "../voiceClick";
import "./game.css";
import { COLOUR, tint } from "./colours";
import { CLOSE_PATH, CloseMark } from "./CloseMark";
import { EYE_PATH } from "./iconPaths";
import { DROP, EASE, SHADOW, SPACE, T } from "./lookValues";

/** Spec 0005 — the response window on your own spell or trigger (spec 0035, owner 2026-10-29: 5 s). */
const RESPONSE_WINDOW_MS = T[5000]; // not paced: a wait (spec 0106)
/** Spec 0105 -- a beat after the other player's card lands on the stack, before the board may move on. */
export const LANDING_BEAT_MS = T[250]; // not paced: a wait (spec 0106)
/**
 * How long an opponent's spell nobody could answer stays on screen (owner
 * 2026-10-22). Spec 0105: derived from the flight it must cover -- their
 * card's flip, face-up hold and flight to the stack (CastingCard.tsx) plus a
 * landing beat -- never a fixed number shorter than the flight (it was 1500
 * against a 1630 ms flight, so the card never reached the stack). With the
 * worker's stack rest the next board comes later anyway; this matters for a
 * board that arrives without one (a Lab game, "Let it all resolve").
 */
export const THEIR_SPELL_HOLD_MS = FLIP_MS + REVEAL_HOLD_MS + FLY_MS + LANDING_BEAT_MS;
/**
 * Spec 0100 item 8 (owner 2026-11-18), as spec 0190 left it -- how long a
 * board whose spell changed target is held, so its target pointer is seen on
 * the new target before the spell resolves on the next board (it was held
 * for the beam's swing, at most 1500 ms; Decision 62 took the beam away).
 */
export const RETARGET_HOLD_MS = 1200; // not paced: a limit (spec 0106)

/** Spec 0100, item 8 -- a stack entry on both boards aims at something new (as many targets, one changed). */
export function retargeted(was: Snapshot, now: Snapshot): boolean {
  return now.stack.some((entry) => {
    const before = was.stack.find((b) => b.id === entry.id);
    if (!before || entry.targets.length === 0 || before.targets.length !== entry.targets.length)
      return false;
    return entry.targets.some((t, i) => targetKey(t) !== targetKey(before.targets[i]!));
  });
}
/** Spec 0131 -- no card lit (W-17): one set, so a new question shows it without a new object. */
const NONE_LIT: ReadonlySet<string> = new Set();
/** Spec 0131 -- no card picked to discard. */
const NO_PICKS: string[] = [];

export function GameScreen({
  match,
  me,
  onLeave,
  watching = false,
  onSpectateAnother = null,
}: {
  match: MatchView;
  me: string;
  /** Back to the lobby, once the game is over. */
  onLeave: () => void;
  /** Spec 0047 -- a spectator: the public table, never asked, nothing to send. */
  watching?: boolean;
  /** Spec 0067 -- a spectator's "Spectate another game", when one is running; null when none. */
  onSpectateAnother?: (() => void) | null;
}) {
  const mine = match.participants.find((seat) => seat.userId === me);
  const [game, setGame] = useState<MatchState>(EMPTY_MATCH);
  const socketRef = useRef<MatchSocket | null>(null);
  // LAUNCHING counts as live: the mulligans come before the match row
  // turns RUNNING (Phase 6's three-layer deadlock).
  const live = match.status === "RUNNING" || match.status === "LAUNCHING";
  // Spec 0067 -- a spectator is told the end on this socket (MATCH_ENDED),
  // not by the lobby: the result, by seat. A spectator's socket the server
  // closed for good with no word (a server restarted under it) is over too.
  const ended = watching ? (game.ended ?? null) : null;
  const lostTouch = watching && game.connection === "closed" && !ended;
  const result: MatchView = ended
    ? { ...match, status: ended.status, failureCode: ended.failureCode, outcome: ended.outcome }
    : match;
  // Spec 0056 — the server stopped under the game (an update): over, and
  // said plainly, from the server's word on this socket or the match's end.
  const updated = serverWasUpdated(result, game.serverStopping === true);
  const finished =
    result.outcome !== null ||
    result.status === "FAILED_RUNTIME" ||
    updated ||
    ended !== null ||
    lostTouch;
  const sentence = updated
    ? SERVER_UPDATE_WORDS
    : resultText(
        result,
        mine?.seatNumber ?? null,
        watching ? (seat) => game.board?.players.find((p) => p.seat === seat)?.name : null,
      );
  // W-24 — the result banner put away, to look at how the game ended.
  const [resultAside, setResultAside] = useState(false);
  // Spec 0103, item 6 (Q7 A) -- "Bigger text", from this browser (proxic.biggerText).
  const [bigger, setBigger] = useBiggerText();
  // Spec 0212 (Decision 86 F-D) -- the screen's one scale: height / 1080, never under 1.
  const uiScale = useUiScale();
  // Spec 0171 -- the keyboard ring on a typing box waits for the Tab key.
  useFocusBy();
  // Shown only when it lasts: a refresh or a blip is not news (owner 2026-10-24).
  // P11-D6 (spec 0119; owner answer 4) -- or an open connection silent for
  // 5 s (match.ts SILENCE_MS): the notice after the same settle, ~6.5 s.
  const reconnecting = useSettled(
    game.connection === "reconnecting" || game.stalled === true,
    1500,
  );
  // Spec 0050 — the page's notices, top right of the table. Spec 0124 (owner
  // 2026-11-27, Q4 "Remove both"): the game's own grey "GAME" notices are
  // gone; what the game tells a player is a report window.
  const pageNotices = usePageNotices();
  const tableOrder = useRef(new Map<string, number>());
  const connection: Notice[] = [];
  if (live && reconnecting && !finished) {
    connection.push({
      key: "game-reconnecting",
      tone: "blue",
      label: "Connection",
      title: "Reconnecting to the game…",
      // Spec 0067 -- a spectator's hiccup: the game carries on, and so do they.
      // Spec 0120 -- a player's own line down pauses the game for everyone.
      line: watching
        ? "The game carries on. You'll be back in a moment."
        : "The game is paused until you're back.",
      actions: [],
    });
  }
  if (live && game.connection === "closed" && !finished) {
    connection.push({
      key: "game-lost",
      tone: "red",
      label: "Connection",
      title: "You're no longer connected to the game",
      line: "The game is still running and nothing has been answered for you.",
      actions: [{ label: "Reload", primary: true, run: () => window.location.reload() }],
    });
  }
  const tableNotices = inArrival([...pageNotices, ...connection], tableOrder.current);

  // Spec 0122 -- the page's own leave, for a game found over as it loads.
  const leaveRef = useRef(onLeave);
  leaveRef.current = onLeave;
  useEffect(() => {
    // Spec 0122 -- a game that is over takes no early connection: let it go.
    if (!live) {
      endEarlyGame();
      return undefined;
    }
    setGame(EMPTY_MATCH);
    const socket = connectMatch(
      matchUrl(match.matchId),
      (apply) => setGame(apply),
      undefined,
      undefined,
      {
        // Spec 0122 (P11-E12) -- the connection the page opened beside "who am I", if any.
        first: (_url, own) =>
          takeEarlyGame({
            matchId: match.matchId,
            watching: !!watching,
            own,
            // 4003 "no game": the game ended while the page loaded. A player asks
            // again and, in no game now, goes to the lobby (a spectator is told
            // the end on its own connection, as before).
            ...(watching
              ? {}
              : {
                  noGame: () =>
                    void stillInGame(match.matchId).then((still) => {
                      if (still === false) leaveRef.current();
                    }),
                }),
          }),
      },
    );
    socketRef.current = socket;
    return () => {
      socketRef.current = null;
      socket.close();
    };
  }, [match.matchId, live, watching]);

  // Owner 2026-10-22: a spell the other player cast, that you could not
  // answer, resolved before it was ever drawn -- it read as being skipped.
  // A board that shows it on the stack is held THEIR_SPELL_HOLD_MS before the next is
  // drawn, unless a question for you arrives first (then you see it on
  // the question's board anyway).
  // P11-D6 (spec 0119) -- after a stall, the boards missed are replayed at
  // 3x (or the table goes straight to now past the limit): the board drawn
  // meanwhile. `game.board` stays the newest for everything that answers.
  // Spec 0221 (Phase 12 Decision 95 S7) -- past the limit, the missed moves
  // go into the play log: it opens at the first, marked "While you were away".
  const [awayMark, setAwayMark] = useState<AwayMark | null>(null);
  const catchUp = useCatchUp(game.catchUp, game.playLog, game.board, {
    motionOff: reducedMotion,
    settled: (count, jumped) => setGame((previous) => settleCatchUp(previous, count, jumped)),
    live: () => socketRef.current?.caughtUp(),
    away: (lines) => setAwayMark({ from: lines[0]!.n, count: lines.length }),
  });
  const catching = catchUp.catching;
  const catchingRef = useRef(catching);
  catchingRef.current = catching;
  const latest = catchUp.shown ?? game.board;
  const screenRef = useRef<HTMLElement>(null);
  // P11-D6 (spec 0119, Q3 A) -- a click on the table or the act button skips
  // to now (the Board hurries whatever is moving on the same click).
  const skipCatchUp = catchUp.skip;
  useEffect(() => {
    const root = screenRef.current;
    if (!catching || !root) return undefined;
    const skip = () => skipCatchUp();
    root.addEventListener("pointerdown", skip, true);
    return () => root.removeEventListener("pointerdown", skip, true);
  }, [catching, skipCatchUp]);
  // P11-D6 -- every animation started while catching up plays at 3x.
  useEffect(() => {
    const root = screenRef.current;
    if (!catching || !root || typeof requestAnimationFrame !== "function") return undefined;
    const seen = new WeakSet<Animation>();
    let frame = 0;
    const step = () => {
      quicken(root, seen);
      frame = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(frame);
  }, [catching]);
  // Spec 0015 — the close-ups of the cards in view, fetched ahead so a
  // zoom is sharp at once. Each picture is fetched once per tab -- and,
  // at its one address (spec 0052), once per browser across games.
  useEffect(() => {
    if (!latest) return;
    const cards = [...latest.hand, ...latest.battlefield, ...latest.otherHands, ...latest.stack];
    fetchAhead(cards.flatMap((card) => (card.art ? [closeUpOf(pictureUrl(card.art))] : [])));
  }, [latest]);
  const [held, setHeld] = useState<Snapshot | null>(null);
  // P11-D6 -- a question waits until the table is live again (spec 0119).
  const askedNow = !finished && game.decision !== null && !catching;
  // Spec 0009 — a player the game is asking is not away.
  useEffect(() => {
    holdActive(askedNow);
    return () => holdActive(false);
  }, [askedNow]);
  const spotlight = game.spotlight;
  const askedRef = useRef(askedNow);
  askedRef.current = askedNow;
  useEffect(() => {
    // Only when you are not asked: a question shows the stack itself.
    // P11-D6 -- nor while catching up: the replay holds each board itself.
    if (spotlight && !askedRef.current && !catchingRef.current) setHeld(spotlight);
  }, [spotlight]);
  useEffect(() => {
    if (catching) setHeld(null);
  }, [catching]);
  useEffect(() => {
    if (askedNow) setHeld(null);
  }, [askedNow]);
  useEffect(() => {
    if (!held) return undefined;
    const timer = window.setTimeout(() => setHeld(null), THEIR_SPELL_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [held]);

  // The snapshot before this one, for where arriving cards came from.
  /** Spec 0103, item 3 -- the board pair the newest report arrived with, while the table still shows it. */
  const replayPair = useRef<ReplayPair | null>(null);
  const frames = useRef<{ current: Snapshot | null; previous: Snapshot | null }>({
    current: null,
    previous: null,
  });
  // Spec 0067 (checklist 7) -- "Switch sides": a spectator looks from the
  // other player's side. The public view is the same for both (no hand,
  // nothing face down is named), so this only turns the table round.
  const [flipped, setFlipped] = useState(false);
  // The turn: the table fades to the felt, turns round under it, and fades
  // back while the plates glide to their new ends (P10-R1: nothing jumps).
  const [turning, setTurning] = useState(0);
  const switchSides = useCallback(() => {
    // Spec 0238 -- with reduced motion there is no fade to turn under: at once.
    if (reducedMotion()) {
      setFlipped((was) => !was);
      return;
    }
    setTurning((n) => n + 1);
    window.setTimeout(() => setFlipped((was) => !was), SWITCH_SIDES_MS / 2);
  }, []);
  useEffect(() => {
    if (turning === 0) return undefined;
    const timer = window.setTimeout(() => setTurning(0), SWITCH_SIDES_MS);
    return () => window.clearTimeout(timer);
  }, [turning]);
  // Spec 0100, item 8 (owner 2026-11-18) -- a spell's target changed: that
  // board is held RETARGET_HOLD_MS, so its pointer is seen on the new target
  // before the spell resolves on the next board (spec 0190: no swing now;
  // held with motion turned down too -- the pointer is still drawn).
  const [retargetHeld, setRetargetHeld] = useState<Snapshot | null>(null);
  const lastLatest = useRef<Snapshot | null>(null);
  useEffect(() => {
    const was = lastLatest.current;
    lastLatest.current = latest;
    if (was && latest && !catchingRef.current && retargeted(was, latest)) {
      // It is newer than any board still held for a spell to be seen.
      setHeld(null);
      setRetargetHeld(latest);
    }
  }, [latest]);
  useEffect(() => {
    if (!retargetHeld) return undefined;
    const timer = window.setTimeout(() => setRetargetHeld(null), RETARGET_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [retargetHeld]);
  // Spec 0102, item 1 (owner, round 2 Q6 B) -- Karn restarted the game. Game
  // 1's last board is kept drawn (its restarting ability resolved) while the
  // other player's report window is open -- at most RESTART_HOLD_MS -- and
  // only then does the sweep play: to the empty table between the games (the
  // worker's own board of it when it sent one, else game 2's board with its
  // hands and piles back in the libraries). Then game 2's board, with its
  // deal. Whoever restarted it (no window) sweeps at once. Never with motion
  // turned down: the window, and game 2's table as it is.
  const restartRef = useRef<RestartHold | null>(null);
  const plainRef = useRef<Snapshot | null>(null);
  const [, restartBump] = useReducer((n: number) => n + 1, 0);
  if (
    !restartRef.current &&
    latest &&
    plainRef.current &&
    latest !== plainRef.current &&
    !reducedMotion() &&
    isRestart(plainRef.current, latest)
  ) {
    const from = plainRef.current;
    restartRef.current = {
      from,
      held: heldBoard(from),
      restarter: from.spectator === true || restartedBy(from) === from.seat,
      mid: null,
      first2: null,
      go: false,
      windowAt: null,
      sweep: null,
      started: Date.now(),
    };
  }
  const restarting = restartRef.current;
  if (restarting) {
    if (latest && latest.gameEpoch === restarting.from.gameEpoch && latest.turn === 0)
      restarting.mid = latest;
    const game2 = latest && latest.gameEpoch > restarting.from.gameEpoch ? latest : null;
    if (game2 && !restarting.first2) restarting.first2 = game2;
    // Game 2's own moves (its deal, Karn's cards out of exile) came with its
    // first board; a board after it while held carries none.
    if (!restarting.sweep && (restarting.restarter || restarting.go))
      restarting.sweep =
        game2 && restarting.first2
          ? betweenGames({ ...game2, moves: restarting.first2.moves ?? [] })
          : restarting.mid;
  } else {
    plainRef.current = latest;
  }
  const latestRef = useRef(latest);
  latestRef.current = latest;
  /** Spec 0102, item 1 -- game 2's board after the sweep, with its first board's moves (the deal). */
  const dealRef = useRef<{ of: Snapshot; board: Snapshot } | null>(null);
  const restartDone = useCallback(() => {
    const now = restartRef.current;
    if (!now?.sweep) return;
    const last = latestRef.current;
    dealRef.current =
      now.first2 &&
      last &&
      last !== now.first2 &&
      last.turn === 0 &&
      last.gameEpoch === now.first2.gameEpoch
        ? { of: last, board: { ...last, moves: now.first2.moves ?? [] } }
        : null;
    restartRef.current = null;
    plainRef.current = null;
    restartBump();
  }, []);
  if (dealRef.current && dealRef.current.of !== latest) dealRef.current = null;
  // The sweep's end is the Board's word (onRestartSwept); this is only in
  // case it never comes (a hidden tab, no animation clock).
  const sweepShown = restarting?.sweep ?? null;
  useEffect(() => {
    if (!sweepShown) return undefined;
    const cards =
      (restartRef.current?.from.battlefield.length ?? 0) +
      (restartRef.current?.from.hand.length ?? 0) +
      (restartRef.current?.from.players.reduce((n, p) => n + p.handCount, 0) ?? 0) +
      6;
    const timer = window.setTimeout(restartDone, sweepDone(cards) + 1500);
    return () => window.clearTimeout(timer);
  }, [sweepShown, restartDone]);
  const shownBoard = restarting
    ? (restarting.sweep ?? restarting.held)
    : // Spec 0131 -- a held spell is never drawn once you are asked or the
      // table catches up (the effects above drop it a render later).
      (dealRef.current?.board ?? retargetHeld ?? (held && !askedNow && !catching ? held : latest));
  // Spec 0230 (Phase 12 Decision 100) -- a picture that would not load is
  // taken off every card wearing it, so each draws its words instead.
  const pictureFailures = usePictureFailures();
  const board = useMemo(() => {
    const round = turnedRound(shownBoard, watching && flipped);
    return pictureFailures > 0 ? withoutFailed(round) : round;
  }, [shownBoard, watching, flipped, pictureFailures]);
  // Spec 0039 — what a report sent from here knows about this moment.
  const reportGame = useMemo<ReportGame | undefined>(() => {
    if (!board) return undefined;
    const them = board.players.find((p) => p.seat !== board.seat);
    const names = [...board.battlefield, ...board.hand, ...board.stack]
      .map((card) => card.name)
      .filter((name) => name && name !== "Face-down");
    return {
      matchId: match.matchId,
      opponent: them?.name ?? "your opponent",
      turn: board.turn,
      // Spec 0114 W2-080: never the raw phase, never "their's turn".
      whose: whoseTurnWords(board.activeSeat === board.seat, them?.name),
      step: STEPS.find((s) => s.phases.includes(board.phase))?.label ?? "",
      cards: [...new Set(names)].sort(),
    };
  }, [board, match.matchId]);
  if (board && board !== frames.current.current) {
    // Spec 0067 -- a spectator's table turned round is not a move: nothing
    // flies from where it was drawn on the other side (the turn is a fade).
    const turned = frames.current.current !== null && frames.current.current.seat !== board.seat;
    // Spec 0103, item 3 (Decided 5) -- the pair the newest report came with;
    // any other board drops it (the table is no longer what it showed).
    replayPair.current = restarting || turned ? null : replayPairOf(frames.current.current, board);
    // Spec 0102, item 1 -- game 2's board after the sweep's empty table is
    // compared as game 2's start (its deal, Karn's cards out of exile).
    frames.current = {
      current: board,
      previous: turned ? null : afterSweep(frames.current.current, board),
    };
  }
  // Spec 0103, item 3 (Q3 A) -- the replay playing (the pair, and how far it
  // is); it ends the moment another board is drawn.
  const [replaying, setReplaying] = useState<{ pair: ReplayPair; n: number } | null>(null);
  const replayNow = replaying && replaying.pair.next === board ? replaying : null;
  useEffect(() => {
    if (replaying && replaying.pair.next !== board) setReplaying(null);
  }, [replaying, board]);
  const replayN = useRef(0);
  // Fixed while building spec 0102 (carry.ts) -- the boards this seat was
  // sent: one never drawn (skipped while another was held) gives its
  // one-time moments to the board that is.
  const received = useRef<readonly Snapshot[]>([]);
  received.current = game.recent ?? [];
  // Spec 0096 -- the cards nothing happened to stay the same objects (keepCards).
  const dataBefore = useRef<BoardData | null>(null);
  const data = useMemo(() => {
    if (!board) return null;
    const before = frames.current.previous;
    const skipped = received.current.filter(
      (s) => !before || s.gameEpoch !== before.gameEpoch || s.stateRevision > before.stateRevision,
    );
    // Spec 0106 Amendment 1 (found building it) -- a step the game passed
    // through (MATCH_STEP) re-sends the board already drawn, its revision
    // unchanged: its moves were played with it, so they are not played
    // again (Glimpse's ten-card mill streamed four times, 0.4 s apart, over
    // the fan that had risen after the first).
    // (The very same list: MATCH_STEP copies the board it steps.)
    const again =
      before !== null &&
      before.gameEpoch === board.gameEpoch &&
      before.stateRevision === board.stateRevision &&
      before.moves === board.moves &&
      (board.moves ?? []).length > 0;
    const next = keepCards(
      boardFromSnapshot(carryMoments(again ? { ...board, moves: [] } : board, skipped), before),
      dataBefore.current,
    );
    dataBefore.current = next;
    return next;
  }, [board]);
  // Spec 0087 -- every card in a graveyard or an exile now (a card that
  // leaves its fan but stays there sinks back into its tile).
  const pileCards = useMemo(
    () => new Set(board ? [...board.graveyard, ...board.exile].map((card) => card.id) : []),
    [board],
  );
  // Spec 0100, item 5 -- where each of those lies, and its picture: a spell
  // aiming at one draws its beam to the tile, the card peeking out of it.
  const piled = useMemo(() => {
    const out = new Map<string, PiledCard>();
    if (!board) return out;
    for (const [zone, cards] of [
      ["graveyard", board.graveyard],
      ["exile", exilePile(board)],
    ] as const) {
      for (const card of cards)
        out.set(card.id, {
          id: card.id,
          seat: card.seat,
          zone,
          name: card.name,
          art: card.art,
          crop: card.crop ?? null,
          faceDown: card.faceDown && !card.known,
          look: card.kind,
        });
    }
    return out;
  }, [board]);
  // Spec 0100, item 9 -- the stack entry whose beams show (the Board says):
  // the life shields follow it, not the front of the stack.
  const [stackFocusId, setStackFocusId] = useState<string | null>(null);
  // Spec 0100, item 5 -- what it aims at in the piles: the opened pile's
  // cards wear its corners.
  const aimedInPiles = useMemo(() => {
    if (!board) return null;
    const entry = board.stack.find((e) => e.id === stackFocusId) ?? board.stack[0];
    if (!entry) return null;
    const ids = new Set(
      entry.targets.flatMap((t) => ("object" in t && pileCards.has(t.object) ? [t.object] : [])),
    );
    if (ids.size === 0) return null;
    const mine = board.spectator ? -1 : board.seat;
    return { ids, theirs: entry.controller !== null && entry.controller !== mine };
  }, [board, stackFocusId, pileCards]);
  // Spec 0064 -- the play log only as far as the board on the table: a line
  // that came with a board still held back (a spell shown for a moment) waits
  // for it (HID-005: never ahead of the table).
  const shownRevision = board?.stateRevision ?? -1;
  const playLog = useMemo(
    () => (game.playLog ?? []).filter((line) => line.rev <= shownRevision),
    [game.playLog, shownRevision],
  );
  // The loading ring only once loading takes a moment: a refreshed game
  // draws its board in a few hundredths of a second, and the ring
  // flashing first looked like a hiccup (owner 2026-10-24).
  // Spec 0067 (checklist 8): a spectator's page has shown the swirl since
  // the click, so it carries straight on -- one loading screen, not two.
  const ringWait = useSettled(!(data && board), 400);
  const ringDue = ringWait || (watching && !(data && board));
  // Spec 0013 — the corner icons wait for the board. A start that hangs
  // must still be abandonable, so after a long wait the gear comes back.
  const longLoad = useSettled(!(data && board), 20_000);
  const drawn = Boolean(data && board);
  // Spec 0065 -- the loading screen stays on past the board's arrival for
  // its burst (BURST_MS), over the table, which is drawn at once.
  const vortex = useVortexHandover(drawn, ringDue);
  // W-24 — said once: the banner, and the column's button under it. A
  // spectator is nobody's "you"; a spectator goes back to the lobby, a
  // player to their room, which is open again with both still seated.
  const over: GameOver | null = finished
    ? {
        ...(lostTouch && !updated
          ? { word: "Game over", sub: "", turn: "" }
          : endingWords(result, board, updated, sentence)),
        won: Boolean(
          !updated && board && !board.spectator && result.outcome?.winningSeat === board.seat,
        ),
        aside: resultAside,
        leaveWord: watching ? "Back to the lobby" : "Back to the room",
        onShow: () => setResultAside(false),
      }
    : null;

  // Spec 0089 (Q1 A) -- the end of the game: the banner waits until the last
  // hit has landed and the count reads what the game says; then the loser's
  // shield breaks (or the poison ring closes, or a conceding plate dims), the
  // winner's plate flares, and the banner fades in. `endStart`: when the end
  // began (ms, the page's clock), -1 when it shows at once (a game over
  // before its table was drawn, reduce motion, no winner), null while held.
  const ending = finished && !updated ? endingOf(result.outcome, board) : null;
  const landed = useLifeLanded(ending !== null);
  const [endStart, setEndStart] = useState<number | null>(null);
  useEffect(() => {
    if (!finished) {
      if (endStart !== null) setEndStart(null);
      return undefined;
    }
    if (endStart !== null) return undefined;
    if (!ending || reducedMotion()) {
      setEndStart(-1);
      return undefined;
    }
    // Asked now, not as drawn: the board's clocks start in its layout
    // effects, after this screen was drawn with the new board.
    if (board && endReady(ending, board, landed && lifeLanded())) {
      setEndStart(performance.now());
      return undefined;
    }
    // Never held for a board that does not come.
    const late = window.setTimeout(
      () => setEndStart((s) => s ?? performance.now()),
      END_WAIT_MAX_MS,
    );
    return () => window.clearTimeout(late);
  }, [finished, ending?.loser, ending?.how, landed, board, endStart]); // eslint-disable-line react-hooks/exhaustive-deps
  const end = ending && endStart !== null ? { ending, start: endStart } : null;
  const bannerDue = !finished || endStart !== null;

  // Everything the board draws that an option may name.
  // P11-C4 -- the same set while the same things are on view, so the
  // question (and all that is worked out from it) stays the same object
  // across boards that only moved or tapped what was already there.
  const visibleBefore = useRef<ReadonlySet<string>>(new Set());
  const visible = useMemo(() => {
    const ids = new Set<string>();
    if (!board) return keptSet(visibleBefore, ids);
    for (const card of [...board.battlefield, ...board.hand]) ids.add(card.id);
    // Spec 0088 (Q4 C) -- a library's top card on its tile is clicked as a card.
    for (const card of board.libraryTop ?? []) ids.add(card.id);
    // Spec 0087 Amendment 3 (owner 2026-11-15) -- a card in a fan beside a
    // plate is clicked as a card, like a hand card: its options are the
    // fan card's, so your move opens no window for it. A pile card the fan
    // does not draw (look-only) stays listed.
    // Spec 0106 Amendment 1 (owner 2026-11-19) -- one behind a fan's "+N"
    // too: it is played from the pile viewer the "+N" opens, so it opens
    // no window either.
    for (const card of fanCards(board)) ids.add(card.id);
    for (const entry of board.stack) ids.add(entry.id);
    for (const player of board.players) ids.add(`player:${player.seat}`);
    // Spec 0215 (Decision 90, S2 B) -- a companion beside its plate is clicked as
    // a card: paying {3} for it opens no "Your move" window.
    for (const card of board.companions ?? []) ids.add(card.id);
    return keptSet(visibleBefore, ids);
  }, [board]);

  // Spec 0102, item 1 -- no question over a held or sweeping table: game 2's
  // first questions (the mulligan) wait for its board and deal (PROTO-002 is
  // kept: the state is there, only drawn late).
  // P11-D6 (spec 0119) -- set aside while the table catches up; shown (and
  // any countdown started) once it is live.
  // Spec 0230 -- and a question's own cards (a scry's, a search's): their words too.
  const decisionNow = finished || restarting || catching ? null : game.decision;
  const decision = useMemo(
    () => (pictureFailures > 0 ? withoutFailed(decisionNow) : decisionNow),
    [decisionNow, pictureFailures],
  );
  const question = useMemo(
    () => (decision ? questionOf(decision, visible) : null),
    [decision, visible],
  );
  const choosable = useMemo(() => new Set(question?.onBoard.keys() ?? []), [question]);
  // Spec 0106 Amendment 1 -- the fan's cards this player may play now (not
  // dimmed): in the pile viewer they breathe and a click plays them.
  const viewerCastable = useMemo(() => {
    const out = new Set<string>();
    if (!board) return out;
    for (const card of fanCards(board)) {
      const options = question?.onBoard.get(card.id) ?? [];
      if (options.some((o) => o.payable !== false)) out.add(card.id);
    }
    return out;
  }, [board, question]);
  const chosenTargets = useMemo(() => new Set(question?.chosen ?? []), [question]);
  // Spec 0070 -- the cards picked so far to pay a cost: marked, and a click takes one back.
  // Held between a pick and the next question (payPicks.ts PAY_HOLD_MS).
  // Spec 0131 -- "none" is always the one NO_MARKS, and the question's own
  // marks are worked out once per question: setting them from the effect
  // changes nothing when no cost is being paid (no second render), and
  // while one is, the marks drawn are the same object (nothing redrawn).
  const [heldPicks, setHeldPicks] = useState<ReadonlyMap<string, PayMark>>(NO_MARKS);
  const askedMarks = useMemo(() => payMarks(decision), [decision]);
  useEffect(() => {
    if (decision) {
      setHeldPicks(askedMarks);
      return;
    }
    const timer = window.setTimeout(() => setHeldPicks(NO_MARKS), PAY_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [decision, askedMarks]);
  // Once answered (awaiting its receipt) the held marks show: the card just
  // clicked is marked at once.
  const answeredPick = decision !== null && game.awaiting === decision.decisionId;
  const payPicks = decision && !answeredPick ? askedMarks : heldPicks;
  // Owner 2026-10-21: what each hand card's cast costs right now.
  // Spec 0058, item 2: from every snapshot of your hand (`costNow`), not only
  // the options of a "what will you play" question -- so the cost stays
  // reduced while you pay, target, wait, and on the other player's turn.
  const handCosts = useMemo(() => {
    const costs = new Map<string, string>();
    for (const card of board?.hand ?? []) if (card.costNow) costs.set(card.id, card.costNow);
    return costs;
  }, [board]);
  // Spec 0058, item 2 -- and the card being cast keeps the cost it had in
  // the hand until the game says what is being paid (items 6-7).
  const lastHandCosts = useRef(new Map<string, string>());
  for (const [id, cost] of handCosts) lastHandCosts.current.set(id, cost);
  const unpayable = useMemo(() => {
    const dim = new Set<string>();
    for (const [id, options] of question?.onBoard ?? []) {
      if (options.every((o) => !o.payable)) dim.add(id);
    }
    return dim;
  }, [question]);

  // Spec 0131 -- the card selected and what it offers belong to one
  // question: a new one is drawn without them from its first render.
  const asking = decision?.decisionId ?? null;
  const [selected, setSelected] = useQuestionState<string | null>(asking, null);
  const [offer, setOffer] = useQuestionState<DecisionOption[] | null>(asking, null);
  // B7 (owner 2026-10-21): a card clicked that cannot act now says why,
  // briefly, beside it -- not a window.
  // Phase 9 W-16: in the ability panel, until clicked away (it faded).
  const [why, setWhy] = useState<{ objectId: string; text: string } | null>(null);
  // Spec 0058, item 4 -- a click that only selects (the blue ring): a note
  // by the card that fades. `n` counts clicks, so each one shows it again.
  const [nothing, setNothing] = useState<{ objectId: string; n: number; text: string } | null>(
    null,
  );
  // Spec 0222 (F-LAY-14) -- gone in its time, whether or not its fade ran.
  useGoneAfter(nothing, NOTHING_NOTE_MS, setNothing);
  // Spec 0176 (Decision 40) -- a wrong click while the game asks for a choice:
  // the card shakes, then the game's reason sits at it for about 3 s. `n`
  // counts clicks, so each shakes again; nothing chosen so far changes.
  const [wrong, setWrong] = useState<{ objectId: string; text: string; n: number } | null>(null);
  useEffect(() => {
    if (!wrong) return undefined;
    const timer = window.setTimeout(() => setWrong(null), WRONG_NOTE_MS);
    return () => window.clearTimeout(timer);
  }, [wrong]);
  const [inspecting, setInspecting] = useState<string | null>(null);
  // Spec 0215 -- a companion beside a plate draws its picture and opens its close-up.
  const companionTools = useMemo(() => ({ artUrl: pictureUrl, onInspect: setInspecting }), []);
  const [viewer, setViewer] = useState<{
    seat: number;
    zone: ZoneName;
  } | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  // The chat icon flashes when somebody ELSE says something while the
  // chat is closed (owner 2026-10-21). By the line's id, not a count: the
  // log keeps only the latest lines, so its length stops growing.
  const { lobby } = useLobbyConnection();
  // Spec 0054 (owner 2026-11-03) — the other player has been away as long
  // as the server's away setting (game.awayMinutes, from the greeting): the
  // one still here may keep waiting, or end the game as the other's
  // concession. The server checks the time again; this only says when to
  // offer it. Spec 0120 (D8): "away" is the GAME connection's drop
  // (MATCH_PAUSED), no longer the lobby's presence; the budget may open it
  // sooner (MATCH_PAUSED's awayAt).
  const theirId = match.participants.find((seat) => seat.userId !== me)?.userId ?? null;
  const theirSeat = match.participants.find((seat) => seat.userId !== me)?.seatNumber ?? null;
  const theirName =
    lobby.players.find((p) => p.userId === theirId)?.displayName ?? "The other player";
  // Spec 0127 -- the game refused the ending "End the game" sent: told to
  // this player (the one who pressed it) in the report window; none once the
  // result is on screen (it says the game is over), none for a spectator.
  const awayRefusal = watching || finished ? null : awayEndReport(game.awayEnd);
  // Spec 0120 -- the pause: who dropped, and how this page shows it (pause.tsx).
  const seatName = (seat: number) =>
    game.board?.players.find((p) => p.seat === seat)?.name ??
    lobby.players.find(
      (p) => p.userId === match.participants.find((m) => m.seatNumber === seat)?.userId,
    )?.displayName ??
    "The other player";
  const pause = usePauseLook(
    game.paused,
    game.resumed,
    watching ? null : (mine?.seatNumber ?? null),
    seatName,
  );
  const gamePaused = live && Object.keys(game.paused ?? {}).length > 0;
  const theirPause = !watching && pause.dropped?.seat === theirSeat ? pause.dropped : null;
  // Which drop (the server's own time for it): OK and Keep waiting are for this drop.
  const goneSince = live && theirPause ? theirPause.at.key : null;
  const [keptWaiting, setKeptWaiting] = useState<number | null>(null);
  // Answer 2 -- the pause window, once per drop: OK closes it for this drop.
  const [pauseOk, setPauseOk] = useState<number | null>(null);
  // Spec 0128 -- the first turn has begun: before it, End the game ends the
  // game with no winner (the away window says so).
  const started = (game.board?.turn ?? 0) > 0;
  const awayLong =
    !watching &&
    live &&
    theirPause !== null &&
    pause.now >= theirPause.at.awayAt &&
    keptWaiting !== goneSince;
  const pauseWindowShown =
    !watching &&
    live &&
    theirPause !== null &&
    pause.shown &&
    !awayLong &&
    pauseOk !== goneSince &&
    keptWaiting !== goneSince;
  // The plate (answer 4; canvas "Q1" B, "Bob's return", "Q4" B): on every
  // dropped seat's plate but this page's own.
  const plateLink = (seat: number): PlateLink | null => {
    if (!live) return null;
    if (pause.goesOn?.seat === seat) return { word: "Back", ok: true, grey: false, glow: true };
    if (pause.dropped?.seat !== seat || !pause.shown) return null;
    if (pause.dropped.at.back) return { word: "Catching up", ok: true, grey: false, glow: false };
    return {
      word: droppedWord(pause.now - pause.dropped.at.since),
      ok: false,
      grey: true,
      glow: false,
    };
  };
  // Spec 0120 (D10) -- a resting spell's ring: stopped while paused, whole again after.
  const resumedAt = game.resumed?.at ?? 0;
  const restPause = useMemo(
    () => ({ held: gamePaused, epoch: resumedAt }),
    [gamePaused, resumedAt],
  );
  // Spec 0120 -- the act button while paused: this page's own line down
  // (Bob's screen), another seat dropped, or "is back" for 1 s.
  const pauseActNode =
    !live || finished ? null : !watching && reconnecting ? (
      <PauseAct look={pause} mine />
    ) : pause.goesOn && !watching ? (
      <PauseAct look={pause} onEnd={pause.endLook} />
    ) : pause.dropped && pause.shown ? (
      <PauseAct look={pause} onPoke={watching ? undefined : pause.poke} />
    ) : null;
  // Spec 0120 (G3) -- while paused a move is refused here as well as by the
  // server (G1 is the gate; this is only the look): the card shakes, the act
  // button nudges, and the look shows at once. Refs, so `answer` is stable.
  const pausedRef = useRef(false);
  pausedRef.current = gamePaused && !watching;
  const pokeRef = useRef(pause.poke);
  pokeRef.current = pause.poke;
  const pressed = useRef<{ element: Element; at: number } | null>(null);
  useEffect(() => {
    const down = (event: PointerEvent) => {
      const element = (event.target as Element | null)?.closest?.(
        ".bf-slot, .bf-card, .gs-hand-card, .gs-life, .gs-win-btn, button",
      );
      pressed.current = element ? { element, at: Date.now() } : null;
    };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, []);
  const refusedWhilePaused = useCallback(() => {
    if (!pausedRef.current) return false;
    pokeRef.current();
    const hit = pressed.current;
    if (
      hit &&
      Date.now() - hit.at < 1_000 &&
      typeof hit.element.animate === "function" &&
      !reducedMotion()
    ) {
      hit.element.animate(PAUSE_SHAKE_FRAMES, { duration: PAUSE_SHAKE_MS, easing: "ease-out" });
    }
    return true;
  }, []);
  // Spec 0028 — each stack object with its caster's picture.
  const stackShown = useMemo(
    () =>
      (data?.stack ?? []).map((entry) => {
        const userId = match.participants.find((p) => p.seatNumber === entry.seat)?.userId;
        return { ...entry, caster: userId ? avatarUrl(avatarOf(lobby, userId)) : null };
      }),
    [data, match.participants, lobby],
  );
  // A new question (or none) starts without what the last one had picked
  // (spec 0131: kept with its question, not cleared a render late).
  const [listOpen, setListOpen] = useQuestionState(asking, false);

  // PHASE_09 W-06 (owner 2026-10-30) -- what the player chose to answer
  // once for many copies of one trigger: one target for them all, and "Yes
  // to all". Spec 0172 (Decision 32): no tick box -- the target chosen aims
  // every copy unless the player chose "Choose each one".
  const [copies, setCopies] = useState<Copies | null>(null);
  // Spec 0172 -- "Choose each one", for this first copy's question alone
  // (kept with its question, spec 0131).
  const [eachCopy, setEachCopy] = useQuestionState(asking, false);
  // The last question answered, by the player or for them: never twice
  // (until its answer is known not to have taken: `untaken`, below).
  const answered = useRef<number | null>(null);

  /** Whether it was sent: false while paused, or for a question already answered. */
  const answer = useCallback(
    (actionId: string | null): boolean => {
      if (!decision) return false;
      // Spec 0239 (G8) -- its answer is on the way: a second click is not another.
      if (answered.current === decision.decisionId) return false;
      // Spec 0120 -- the game is paused: nothing is sent (the server would refuse it).
      if (refusedWhilePaused()) return false;
      answered.current = decision.decisionId;
      // Amendment 13 (item 1): a pause lasts until the player passes --
      // resolving the spell, or moving on.
      if (actionId === null && decision.kind === "chooseSpellAbilityToPlay") setPaused(false);
      // W-07 -- Brainstorm: a card from the hand to the top, numbered in
      // the order clicked.
      if (
        actionId &&
        decision.kind === "chooseEntitiesForEffect" &&
        decision.arrange?.to === "top"
      ) {
        const card = decision.options.find((o) => o.actionId === actionId)?.objectId;
        if (card) setHandOrder((list) => [...list, card]);
      }
      // The first copy's target, however it was chosen (window or battlefield).
      if (actionId && isCopyTarget(decision) && (decision.about?.copy ?? 1) === 1) {
        const chosen = decision.options.find((o) => o.actionId === actionId);
        const declined = actionId === decision.arrange?.targets?.cancel;
        setCopies({
          name: decision.about!.name,
          target: eachCopy || declined ? null : (chosen?.objectId ?? null),
          yesLeft: 0,
          noLeft: 0,
          // Spec 0172 -- "Don't ..." on the first copy declines them all.
          ...(declined && !eachCopy ? { decline: true } : {}),
        });
      }
      // §6.132: the question stays on screen until the server says it was
      // taken; a refusal puts the player back where they were.
      setGame((previous) => ({ ...previous, awaiting: decision.decisionId, notice: null }));
      setSelected(null);
      setOffer(null);
      socketRef.current?.answer(decision.decisionId, actionId);
      return true;
    },
    [decision, eachCopy, refusedWhilePaused, setSelected, setOffer],
  );

  // PHASE_09 W-05, W-06 -- answers the player already gave: the same
  // target again, yes again, the rest of an order they clicked. Once per
  // question; a question of another card ends them.
  const [orderQueue, setOrderQueue] = useState<string[]>([]);
  // Phase 9 Amendment 21 -- the modes ticked in one window, still to give
  // the game's one-mode-at-a-time questions; [] then means "no more".
  // Kept across the other questions casting asks between them (a cost);
  // the next priority question ends it.
  const [modeQueue, setModeQueue] = useState<string[] | null>(null);
  // Phase 9 W-15 -- the cards still to put back, or to begin in play
  // (then no more), clicked at once and asked one at a time.
  // Spec 0089 (Q2 A) -- the opening window held after its question was
  // answered: waiting for the next one (a mulligan, a put-back), or closing
  // after Keep (KEEP_MS). Gone with the next question of another kind, or
  // once the game has begun.
  const [openingHeld, setOpeningHeld] = useState<{
    decision: Decision;
    mode: "waiting" | "closing";
  } | null>(null);
  useEffect(() => {
    if (!openingHeld) return undefined;
    // Closing plays out whatever comes next (Keep is often the game's start).
    if (openingHeld.mode === "waiting" && game.board && game.board.turn > 0) {
      setOpeningHeld(null);
      return undefined;
    }
    if (openingHeld.mode === "waiting" && game.decision && !OPENING_KINDS.has(game.decision.kind)) {
      setOpeningHeld(null);
      return undefined;
    }
    return undefined;
  }, [openingHeld, game.board, game.decision]);
  // Kept: the window goes once the hand has glided down (KEEP_MS), boards or not.
  // (From when the window is closing: the question it answered gone.)
  const closingSince =
    openingHeld?.mode === "closing" && !(game.decision && OPENING_KINDS.has(game.decision.kind))
      ? openingHeld
      : null;
  useEffect(() => {
    if (!closingSince) return undefined;
    const done = window.setTimeout(() => setOpeningHeld(null), KEEP_MS);
    return () => window.clearTimeout(done);
  }, [closingSince]);
  const [openingQueue, setOpeningQueue] = useState<{
    kind:
      | "tuckCardsViaMulligan"
      | "chooseSaToActivateFromOpeningHand"
      // Spec 0061, item 3 -- the rest of the cards picked to discard.
      | typeof DISCARD_KIND;
    cards: string[];
  } | null>(null);
  // PHASE_09 group 3 (W-07..W-10) -- the answers a card tray gave for the
  // game's one-card-at-a-time questions still to come (cardPlans.ts),
  // and Brainstorm's cards clicked in the hand, in the order they go on
  // top. A question a step does not fit ends the plan.
  const [plan, setPlan] = useState<PlanStep[]>([]);
  const [handOrder, setHandOrder] = useState<string[]>([]);
  // Spec 0043 -- "Let it all resolve": the stack objects there when it was
  // pressed. The page passes while only those are left; anything new on
  // the stack, or an empty one, ends it.
  const [resolveAll, setResolveAll] = useState<Set<string> | null>(null);

  // Spec 0042 -- the spell being cast floats on its own (CastingCard):
  // it rises from where it was clicked, and when it is cast (or cancelled)
  // flies to where it went. `atRef` is the board's latest "where is it".
  //
  // Spec 0044 -- an optional cost (Bargain, kicker) is asked while the
  // card is still in the hand: it floats for that question too. The
  // opponent's spell shows its back until it is on the stack.
  //
  // Spec 0068 -- always in one place; spec 0110: the stack's next slot
  // (castingStackBox), never the middle of the screen.
  const optionalSource =
    board && decision?.kind === "chooseOptionalCosts" && !board.casting.length
      ? sourceOf(board, decision)
      : null;
  const optionalFromHand =
    optionalSource && board?.hand.some((card) => card.id === optionalSource.id)
      ? optionalSource
      : null;
  // Spec 0081 -- a spell cast with no payment step (Memnite, a cascade) is
  // never in `casting`: the game shows it first on the stack. Read once, on
  // the board it first appears on, it rises as a cast spell does (spec
  // 0072's Glide to the middle), then goes on to the stack as one that was
  // paid for; its stack card waits for it. Not under reduce motion (it
  // simply appears there, as before).
  const freeSeen = useRef<Snapshot | null>(null);
  const free = useRef<{ card: SnapshotCard; done: boolean } | null>(null);
  const [, setFreeRisen] = useState(0);
  if (board && board !== freeSeen.current) {
    freeSeen.current = board;
    const found = reducedMotion() ? null : freeCast(board, frames.current.previous);
    if (found) free.current = { card: found, done: false };
  }
  const freeCasting = free.current && !free.current.done ? free.current.card : null;
  const freeRisen = useCallback(() => {
    if (free.current && !free.current.done) {
      free.current.done = true;
      setFreeRisen((n) => n + 1);
    }
  }, []);
  useEffect(() => {
    if (!freeCasting) return undefined;
    // In case the rise never reports (nothing drew it): never stuck there.
    const timer = window.setTimeout(freeRisen, FREE_RISE_CAP_MS);
    return () => window.clearTimeout(timer);
  }, [freeCasting, freeRisen]);
  const lastCasting = useRef<{
    card: SnapshotCard;
    hidden: boolean;
    handCount: number;
    /** Spec 0072 -- the other player's: where it was cast from (null: yours). */
    origin: CastOrigin | null;
    libraryCount: number;
    /** The battlefield while it was being cast: what is new after is it. */
    battlefield: Set<string>;
  } | null>(null);
  const [flight, setFlight] = useState<{
    card: SnapshotCard;
    /** The opponent's spell: turns face up (committed) or stays down (cancelled). */
    reveal: boolean;
    hidden: boolean;
    key: number;
    battlefield: Set<string>;
    /** Spec 0091 Amendment 1 -- it sets off from its step aside, to this spot when nothing else holds the spell. */
    from?: Offset | null;
    spot?: Box | null;
    /**
     * Spec 0174 (Gate 7a E0 0.1) -- it has landed: its stack card is drawn,
     * solid, under it (no longer `hiddenStack`), and the flight goes only
     * once that has been painted (`afterPaint`).
     */
    landed?: boolean;
  } | null>(null);
  // Spec 0174 (Gate 7a E0 0.4, Decisions 35 and 47) -- a spell from your hand
  // whose modes are asked before it is cast (Abrade's "Choose one": the game
  // asks before the card moves, so there is no `casting` entry yet) is the
  // big casting card from that question on, as the optional cost's is: the
  // worker names it (`about.card`, spec 0173). Kept between the mode
  // questions on the same board (Fiery Confluence asks three times; an
  // answer clears the question before the next board comes).
  const announcedNow = announcedFromHand(board, decision);
  const announcedOn = useRef<{ board: Snapshot; card: SnapshotCard } | null>(null);
  if (announcedNow && board) announcedOn.current = { board, card: announcedNow };
  else if (announcedOn.current && announcedOn.current.board !== board) announcedOn.current = null;
  const announced =
    announcedNow ?? (announcedOn.current?.board === board ? announcedOn.current.card : null);
  // It waits while the spell before it still has its card on screen: lingering
  // there (`lastCasting`), or flying to the stack or turning face up
  // (`flight`) at the same place. Seen in the real game: Pat's Counterspell,
  // resolved, turned face up where it waited just as Abrade's big card rose
  // there, and was drawn over it (Abrade looked like a magenta card).
  const announcedClear =
    (!lastCasting.current || lastCasting.current.card.id === announced?.id) &&
    (!flight || !!flight.landed || flight.hidden);
  const castingNow =
    board?.casting[0] ?? optionalFromHand ?? (announcedClear ? announced : null) ?? freeCasting;
  // Spec 0174 (E0 0.4) -- that card, still in the hand on the board, is not
  // drawn there while it floats as the casting card: one card, one place.
  const castFromHand =
    castingNow && board?.hand.some((card) => card.id === castingNow.id) ? castingNow.id : null;
  // Spec 0062 -- the balls: which steps flew, which landed (manaBalls). A
  // landing re-draws the page (the cast card may then go).
  const balls = useRef(newLedger());
  const [, setBallsLanded] = useState(0);
  const ballsLanded = useCallback(() => setBallsLanded((n) => n + 1), []);
  const payments = board?.payments;
  // Spec 0062 -- the last mana's ball flies after the card is cast: the card
  // stays exactly where it is until every ball for it has landed (P10-R1:
  // its pips must still be there to light), then flies as before. Bounded
  // by BALLS_LONGEST_MS, whatever the balls do.
  const lingerSince = useRef<{ id: string; at: number } | null>(null);
  // Spec 0091 -- the casting card's step aside, while a card under it is
  // spent or tapped to pay: one run at a time (stepAside.ts), planned once
  // per board in the overlay (where the board says where each card was).
  const asideRun = useRef<AsideRun | null>(null);
  // The board's latest "where is it" and its size (set as it draws).
  const atRef = useRef<((objectId: string) => Box | null) | null>(null);
  const geometryRef = useRef<Geometry | null>(null);
  const asideSeen = useRef<Snapshot | null>(null);
  // Amendment 1 -- a step cut short: where the card was and where it flies.
  const asideCut = useRef<{
    card: string;
    from: Offset;
    spot: Box | null;
    stackId: string;
    ms: number;
    board: Snapshot;
  } | null>(null);
  const [, setAsideOver] = useState(0);
  const asideDone = useCallback((key: string) => {
    if (asideRun.current?.key !== key || asideRun.current.done) return;
    asideRun.current.done = true;
    setAsideOver((n) => n + 1);
  }, []);
  const wasCasting = lastCasting.current;
  // Once per board: the cards under the casting card spent (folding and
  // going) or tapped (its ball flying) to pay, where the board drew them
  // just before. The card being cast, or the one just cast (Village Rites'
  // creature is sacrificed as it goes on the stack): any of them under it,
  // it steps aside, and is held until it is back in the middle.
  if (board && data && board !== asideSeen.current) {
    asideSeen.current = board;
    const before = frames.current.previous;
    const atBefore = atRef.current;
    // Amendment 1 (owner, 2026-11-15) -- the card just cast, held aside for
    // its step, whose spell leaves the stack now (it resolved first): the
    // step is cut short and the card flies from where it is to the spell's
    // spot there, whose stack card waits unseen until it has landed. Never
    // two of it on screen, never a fade in the middle.
    const held = asideRun.current;
    if (!castingNow && wasCasting && held && !held.done && held.card === wasCasting.card.id) {
      const was = before?.stack.find((entry) => spellOf(entry, held.card));
      if (was && !board.stack.some((entry) => spellOf(entry, held.card))) {
        asideCut.current = {
          card: held.card,
          from: offsetAt(held, performance.now()),
          spot: atBefore?.(was.id) ?? null,
          stackId: was.id,
          ms: (wasCasting.hidden ? FLIP_MS + REVEAL_HOLD_MS : 0) + FLY_MS,
          board,
        };
        held.done = true;
      }
    }
    const shown = castingNow ?? wasCasting?.card ?? null;
    const g = geometryRef.current;
    if (shown && before && atBefore && g) {
      const acting: Acting[] = [];
      for (const id of data.moments?.spent ?? []) {
        const box = atBefore(id);
        if (box) acting.push({ id, box, kind: "spent" });
      }
      const untapped = new Set(before.battlefield.filter((c) => !c.tapped).map((c) => c.id));
      for (const card of board.battlefield) {
        if (!card.tapped || !untapped.has(card.id)) continue;
        const box = atBefore(card.id);
        if (box) acting.push({ id: card.id, box, kind: "tapped" });
      }
      const to = asideOffset(
        g,
        castingStackBox(
          g,
          stackUnder(board, shown.id),
          // Spec 0179 -- where it is drawn: beside the readable stack (CAST_PLACE).
          CAST_PLACE,
        ),
        acting,
      );
      if (to) {
        const lastN = Math.max(0, ...(before.payments ?? []).map((p) => p.n));
        const mana = (board.payments ?? [])
          .filter((p) => p.n > lastN)
          .reduce((n, p) => n + p.mana.length, 0);
        asideRun.current = nextRun(
          asideRun.current,
          `${board.gameEpoch}:${board.stateRevision}`,
          shown.id,
          to,
          actingMs(data.moments?.spent.size ?? 0, mana),
          performance.now(),
          reducedMotion(),
        );
      }
    }
  }
  const lingerFor =
    !castingNow &&
    wasCasting &&
    ((payments ?? []).some((p) => p.for === wasCasting.card.id && pending(balls.current, p.n)) ||
      // Spec 0091 -- and back in the middle before it flies (it sets off
      // from there): until its step's animation says so, on the animation
      // clock (a slowed clock slows it too), within BALLS_LONGEST_MS.
      (asideRun.current?.card === wasCasting.card.id && !asideRun.current.done))
      ? wasCasting.card
      : null;
  if (lingerFor && lingerSince.current?.id !== lingerFor.id) {
    lingerSince.current = { id: lingerFor.id, at: Date.now() };
  }
  if (!lingerFor) lingerSince.current = null;
  const lingering =
    lingerFor && lingerSince.current && Date.now() - lingerSince.current.at < BALLS_LONGEST_MS
      ? lingerFor
      : null;
  useEffect(() => {
    if (!lingering) return undefined;
    const timer = window.setTimeout(ballsLanded, BALLS_LONGEST_MS);
    return () => window.clearTimeout(timer);
  }, [lingering, ballsLanded]);
  const casting = castingNow ?? lingering;
  // Spec 0091 -- in case the step's animation never reports (nothing drew
  // it): the card goes on, as it does for balls that never land.
  useEffect(() => {
    const run = asideRun.current;
    if (!lingering || !run || run.done || run.card !== lingering.id) return undefined;
    const timer = window.setTimeout(() => asideDone(run.key), BALLS_LONGEST_MS);
    return () => window.clearTimeout(timer);
  }, [lingering, asideDone]);
  // Spec 0062 -- this cast's payment: its steps since the card appeared (an
  // earlier cast of the same card, cancelled, is not this one).
  const castSince = useRef<{ id: string; n: number } | null>(null);
  if (casting && castSince.current?.id !== casting.id) {
    castSince.current = {
      id: casting.id,
      n: (payments ?? []).reduce((most, p) => Math.max(most, p.n), 0),
    };
  }
  const castPaid = casting
    ? paymentFor(
        payments,
        casting.id,
        castSince.current?.id === casting.id ? castSince.current.n : 0,
      )
    : null;
  // Spec 0058, items 6-7 -- the cost under the card being cast: the cost
  // being PAID (the first payment question's "still owing": mutate's
  // {2}{B/G}{B/G}, an evoke or a reduced cost), and the last "still owing"
  // kept between payment questions, so nothing flashes back to unpaid.
  // Before the first payment (a target is asked first), the cost it had in
  // the hand, reduced or not.
  const paying = useRef<Paying | null>(null);
  paying.current = keepPaying(
    paying.current,
    casting?.id ?? null,
    decision?.kind === "applyManaToCost"
      ? owingSymbols(
          decision.owing,
          decision.options.map((o) => o.label),
        )
      : null,
  );
  // Spec 0062 -- the cost the game says this payment began with (convoke's
  // whole {4}{W}, not what was left for the lands) comes first.
  const castCost =
    (castPaid?.cost ? manaSymbols(castPaid.cost) : null) ??
    paying.current?.cost ??
    (casting ? manaSymbols(lastHandCosts.current.get(casting.id) ?? casting.manaCost) : null);
  const castOwing = paying.current?.owing ?? null;
  // Spec 0062 -- "Still to pay" for an ability or trigger: every symbol of
  // its cost kept, each lit as it is paid. The payer's while asked (until
  // the first step, the cost asked is all there is); anyone's -- the other
  // player sees it too: an ability is public -- while its balls fly, and a
  // moment after (PILL_HOLD_MS), so the last symbol is seen lit.
  const newest = latestPayment(payments);
  const abilityPay = newest && newest.kind !== "cast" ? newest : null;
  const abilityFlying = abilityPay?.steps.some((n) => pending(balls.current, n)) ?? false;
  const abilityLanded = abilityPay
    ? Math.max(0, ...abilityPay.steps.map((n) => balls.current.landed.get(n) ?? 0))
    : 0;
  const abilityHeld =
    !abilityFlying && abilityLanded > 0 && Date.now() - abilityLanded < PILL_HOLD_MS;
  useEffect(() => {
    if (!abilityHeld) return undefined;
    const timer = window.setTimeout(ballsLanded, PILL_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [abilityHeld, abilityLanded, ballsLanded]);
  const owingNow =
    decision?.kind === "applyManaToCost" && !casting
      ? owingSymbols(
          decision.owing,
          decision.options.map((o) => o.label),
        )
      : null;
  let stackPay: PayPip[] | null = null;
  if (owingNow) {
    // This payment's steps, if the game has told any: the newest payment,
    // this player's, owing what the question says.
    const same =
      abilityPay?.cost &&
      abilityPay.seat === board?.seat &&
      manaSymbols(abilityPay.owing).join() === owingNow.join();
    stackPay = same
      ? assignBalls(costPips(manaSymbols(abilityPay.cost), owingNow), abilityPay.mana)
      : assignBalls(costPips(owingNow, null), []);
  } else if (abilityPay?.cost && (abilityFlying || abilityHeld)) {
    stackPay = assignBalls(
      costPips(manaSymbols(abilityPay.cost), manaSymbols(abilityPay.owing)),
      abilityPay.mana,
    );
  }
  // Spec 0068 -- one place, for every question and between them: no
  // sliding aside, no docking, no remembered spot (the old castingSpot /
  // docks / heldSpot). Spec 0110 (owner 2026-11-20) -- that place is the
  // stack's next slot, big, for either seat's spell: keyed on the board's
  // `casting` entry and the stack under it, never on the question.
  // Spec 0174 (Gate 7a E0 0.3) placed the other player's card beside the
  // readable stack. Spec 0179 (Decision 47 E1 A+, Decision 46 E2 B) -- every
  // casting card, yours too: the stack keeps one size, so a spell cast while
  // others are on the stack (an answer: Counterspell at Pat's Shock) waits
  // beside it, never over the spell it answers or its caption; onto an empty
  // stack it waits at the next slot, where it will land.
  const castBox = (geometry: Geometry, card: SnapshotCard): Box =>
    castingStackBox(geometry, stackUnder(board, card.id), CAST_PLACE);
  const castingAt = (geometry: Geometry): Box | null =>
    casting ? castBox(geometry, casting) : null;
  // Spec 0072 -- the other player's spell (to a spectator, either
  // player's): where it was cast from, read once, on the board where it
  // first appears being cast (theirCast.ts). A card that was face up there
  // (flashback from the graveyard) is shown face up the whole way.
  // Spec 0081: and your own free spell cast from a pile (your cascade): it
  // rises from that pile the same way (nothing was clicked to rise from).
  // Spec 0082: and a prepared spell's cast copy, yours too: it rises out of
  // the gold square on its creature (nothing was clicked to rise from).
  const theirCast =
    casting &&
    board &&
    (casting.seat !== board.seat ||
      board.spectator ||
      casting.id === freeCasting?.id ||
      preparedOn(casting, frames.current.previous ?? board) !== null)
      ? casting
      : null;
  const originOf = useRef<{ id: string; origin: CastOrigin } | null>(null);
  if (!casting) originOf.current = null;
  if (theirCast && board && originOf.current?.id !== theirCast.id) {
    originOf.current = {
      id: theirCast.id,
      origin: castOrigin(theirCast, board, frames.current.previous),
    };
  }
  const theirOrigin =
    theirCast && originOf.current?.id === theirCast.id ? originOf.current.origin : null;
  // Spec 0083 (L3, checked live) -- your own spell cast from your graveyard
  // or exile (flashback, escape, an adventure's creature, aftermath) is
  // chosen from the question's list: nothing on the table was clicked, so
  // it rose from nowhere. It rises out of the pile it was in, as the other
  // player's does (spec 0072), with its pips as your own casts have.
  // Spec 0087 -- from its place in the fan, when it stood there (the replay,
  // or a cast chosen from the question's list rather than clicked).
  const ownPileRise = (card: SnapshotCard, geometry: Geometry): Box | null => {
    if (!board || board.spectator || card.seat !== board.seat || theirCast) return null;
    const zone = castOrigin(card, board, frames.current.previous).zone;
    // Spec 0088 (Q4 C) -- cast from the top of the library (Bolas's
    // Citadel): it rises from the small card on the tile, as from a fan.
    // Spec 0099 (Q1) -- any other library cast (one found by a search,
    // Panglacial Wurm) rises from the Library tile, as the other player's
    // does (`placeOf`'s tile fallback), never from nowhere.
    if (zone === "library")
      return (frames.current.previous?.libraryTop ?? []).some((c) => c.id === card.id)
        ? libraryTopBox(geometry, "viewer")
        : boxAt(anchors(geometry)["viewer:library"], geometry);
    if (zone !== "graveyard" && zone !== "exile") return null;
    return atRef.current?.(card.id) ?? boxAt(anchors(geometry)[`viewer:${zone}`], geometry);
  };
  // Spec 0216 (Phase 12 Decision 91 Q1 F5/F6) -- a cast card whose spell
  // left before this screen saw it on the stack glides to where its card is
  // now: its owner's graveyard or exile tile, as the board says (castGoneTile).
  const goneTile = (card: SnapshotCard, geometry: Geometry): Box | null =>
    board ? castGoneTile(card, board, geometry) : null;
  const castingHiddenBy =
    theirCast && board && !theirOrigin?.faceUp
      ? (board.players.find((p) => p.seat === theirCast.seat)?.name ?? "Your opponent")
      : null;
  // Spec 0072, item 1 -- where it glides from: the middle back of their fan
  // as it was drawn (the board before this one), a card of theirs you were
  // shown, or a pile. Chosen once, as the card first appears.
  const riseFrom = useRef<{ id: string; glide: TheirGlide } | null>(null);
  if (!casting) riseFrom.current = null;
  const lastFan = useRef<{ hidden: Box[]; shown: Map<string, Box> }>({
    hidden: [],
    shown: new Map(),
  });
  // Spec 0072, item 3 -- their spell cancelled: back where it came from, at
  // once, in the same frame the cast card goes (decided here, while the
  // board is drawn, not after it). Their hidden hand's new back makes the
  // same Glide from the middle, fading in.
  const theirBack = useRef<{
    id: string;
    key: number;
    card: SnapshotCard;
    origin: CastOrigin;
    faceUp: boolean;
    backId: string | null;
  } | null>(null);
  const [, setBackDone] = useState(0);
  {
    const gone = lastCasting.current;
    if (
      gone?.origin &&
      board &&
      gone.card.id !== casting?.id &&
      theirBack.current?.id !== gone.card.id &&
      castCancelled(gone.card, gone.origin, gone, board)
    ) {
      const hiddenNow = hiddenInHand(board, gone.card.seat);
      theirBack.current = {
        id: gone.card.id,
        key: Date.now(),
        card: gone.card,
        origin: gone.origin,
        faceUp: !gone.hidden,
        backId:
          gone.origin.zone === "hand" &&
          gone.origin.side === "opponent" &&
          !gone.origin.shown &&
          hiddenNow > 0
            ? `hidden-hand:${gone.card.seat}:${hiddenNow - 1}`
            : null,
      };
    }
  }
  // W-17 -- the cards lit while a sector or sprocket choice is pointed at.
  // Spec 0131 -- kept with its question: a new one starts with none lit.
  const [lit, setLit] = useQuestionState<ReadonlySet<string>>(asking, NONE_LIT);
  const lightCards = useCallback((ids: readonly string[]) => setLit(new Set(ids)), [setLit]);
  // W-17 -- the dice rolled: each tumbles once, when first seen; the ones
  // rolled before this page opened (a reload, a late join) don't.
  const rollsBefore = useRef<number | null>(null);
  const rollsArrived = useRef(new Map<number, number>());
  const [rollsNow, setRollsNow] = useState(() => Date.now());
  useEffect(() => {
    if (!board) return undefined;
    const rolls = board.rolls ?? [];
    if (rollsBefore.current === null) {
      rollsBefore.current = rolls.reduce((most, roll) => Math.max(most, roll.n), 0);
    }
    let fresh = false;
    for (const roll of rolls) {
      if (rollsArrived.current.has(roll.n)) continue;
      rollsArrived.current.set(roll.n, Date.now());
      fresh = true;
    }
    if (fresh) setRollsNow(Date.now());
    // Again once the newest linger is over, so a resolved roll's die goes
    // even when no new board comes.
    const newest = Math.max(0, ...rollsArrived.current.values());
    const left = newest + ROLL_LINGER_MS + 700 - Date.now();
    if (left <= 0) return undefined;
    const later = window.setTimeout(() => setRollsNow(Date.now()), left);
    return () => window.clearTimeout(later);
  }, [board]);
  // Owner 2026-11-01 (item 2) -- the spell being flown already resolved
  // onto the battlefield (nothing answered it): the flight lands on its
  // place there, and the board shows the card only once it has.
  const castFrom = useRef<{ id: string; box: Box } | null>(null);
  const handCountOf = (seat: number) => board?.players.find((p) => p.seat === seat)?.handCount ?? 0;
  // Spec 0174 (Gate 7a E0 0.1) -- the flight landed: first its stack card is
  // drawn under it, then, a painted frame later, the flight goes. Before,
  // both happened in one render and the stack card faded in from nothing.
  const landFlight = useCallback((key: number) => {
    setFlight((now) => (now && now.key === key ? { ...now, landed: true } : now));
    afterPaint(() => setFlight((now) => (now && now.key === key ? null : now)));
  }, []);
  // The battlefield as it is while a spell is being cast, read on every
  // board: the last one before it is paid is what "new" is measured from.
  const fieldWhileCasting = useRef<Set<string>>(new Set());
  // Not while it lingers for its balls (spec 0062): by then the spell may
  // already be on the battlefield.
  if (castingNow && board)
    fieldWhileCasting.current = new Set(board.battlefield.map((card) => card.id));
  // Chosen once per flight, then kept: the newest card of that name, that
  // player's, not there while it was being cast.
  const landingChoice = useRef<{ key: number; id: string } | null>(null);
  // Spec 0072 -- their spell cancelled into their hand lands on its place
  // there: a card of theirs you were shown, or the fan's new last back. That
  // card is not drawn until it has landed, then is, exactly there: one card
  // at a time, never two pictures overlapping.
  let flyingOnto: string | null =
    theirBack.current?.origin.shown ?? theirBack.current?.backId ?? null;
  // Spec 0062 -- lingering for its balls, a spell already resolved is not
  // drawn on the battlefield yet either: the flight still lands there.
  const going =
    flight && !flight.hidden
      ? flight
      : lingering && lastCasting.current
        ? { key: -1, card: lingering, battlefield: lastCasting.current.battlefield }
        : null;
  if (going && board && !board.stack.some((entry) => spellOf(entry, going.card.id))) {
    if (landingChoice.current?.key === going.key) {
      flyingOnto = landingChoice.current.id;
    } else {
      const fresh = board.battlefield
        .filter(
          (card) =>
            !going.battlefield.has(card.id) &&
            card.name === going.card.name &&
            card.seat === going.card.seat,
        )
        .sort((a, b) => Number(b.id.replace(/\D/g, "")) - Number(a.id.replace(/\D/g, "")));
      if (fresh[0]) {
        flyingOnto = fresh[0].id;
        landingChoice.current = { key: going.key, id: fresh[0].id };
      }
    }
  }
  useEffect(() => {
    const before = lastCasting.current;
    // Spec 0072 -- the other player's spell, cancelled, is already gliding back (theirBack).
    if (before && before.card.id !== casting?.id && theirBack.current?.id !== before.card.id) {
      // The opponent's card is a back to this viewer: cancelled, it went
      // back to their hand (one more card there); otherwise it was cast --
      // it may be on the stack, or already resolved, before this frame.
      const cancelled = handCountOf(before.card.seat) > before.handCount;
      const cut = asideCut.current?.card === before.card.id ? asideCut.current : null;
      setFlight({
        card: before.card,
        reveal: before.hidden && !cancelled,
        hidden: before.hidden && cancelled,
        key: Date.now(),
        battlefield: before.battlefield,
        from: cut?.from ?? null,
        spot: cut?.spot ?? null,
      });
    }
    // Lingering for its balls: what it was while cast is kept (a cancel is
    // read from the hand count before).
    if (lingering) return;
    lastCasting.current = casting
      ? {
          card: casting,
          hidden: castingHiddenBy !== null,
          handCount: handCountOf(casting.seat),
          origin: theirCast ? theirOrigin : null,
          libraryCount: board?.players.find((p) => p.seat === casting.seat)?.libraryCount ?? 0,
          battlefield: fieldWhileCasting.current,
        }
      : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handCountOf reads this board
  }, [casting, castingHiddenBy, lingering]);
  // Amendment 13 (item 2) -- while your cast card is in the air, the spell
  // is not also drawn on the stack: it shows there only once the card has
  // flown there, and a spell that resolves first never shows there at all.
  // Read in render (not an effect), so the first frame after the cast is
  // covered too, before the flight exists. Spec 0066, item 1: the other
  // player's card too, while it turns over, is held and flies (a reveal
  // flight) -- never a second copy waiting on the stack with its arrow.
  // Spec 0081: a free spell is on the stack already while it rises.
  const castNow =
    freeCasting?.id ??
    castOnItsWay(
      flight,
      lingering?.id ?? null,
      lastCasting.current?.card.id ?? null,
      casting?.id ?? null,
    );
  const hiddenStack = castNow
    ? (board?.stack.find((entry) => spellOf(entry, castNow))?.id ?? null)
    : null;
  // Spec 0179 (Decision 47 E1 A+) -- one card, one journey: on the board that
  // ends a cast, the card is no longer being cast, and its journey (`flight`)
  // is set only once that board has been drawn. For that drawing the same
  // card stays, exactly as it was (`going`), so it is never taken away and
  // drawn again. Not a cancelled back going home (theirBack, or a hidden
  // card back in its owner's hand: CastingFlight's).
  const goneNow = lastCasting.current;
  const departingHidden = !!goneNow?.hidden;
  const departing =
    goneNow &&
    goneNow.card.id !== casting?.id &&
    (!flight || flight.card.id !== goneNow.card.id) &&
    theirBack.current?.id !== goneNow.card.id &&
    !(goneNow.hidden && handCountOf(goneNow.card.seat) > goneNow.handCount)
      ? goneNow.card
      : null;
  // A card cast again before its journey ended (cancelled, then cast at
  // once): the cast card is the one drawn; the old journey is over.
  useEffect(() => {
    if (flight && !flight.hidden && casting?.id === flight.card.id) setFlight(null);
  }, [flight, casting]);
  // A stack card first drawn under a flight does not slide in again later.
  const quietStack = useRef(new Set<string>());
  if (hiddenStack) quietStack.current.add(hiddenStack);
  // Spec 0105 -- the top of the stack resting, nobody asked about it, its
  // card landed: the act button says "Resolving. Nobody can respond." and
  // (spec 0181b) the plaque's move line says the same, from this one fact.
  const restingNow = !!board?.stack[0]?.rest && board.stack[0].id !== hiddenStack;
  const arrived = useRef<number | null>(null);
  // Spec 0131 (the "Yes to all" blink) -- the copy the page answered itself
  // stays answered for you until the game takes the answer. After the last
  // copy the count is 0 (afterAuto), so autoAnswer no longer says so, and
  // for the few ms until the receipt the yes/no bubble was drawn again for
  // a question already answered yes.
  const [copyAnswered, setCopyAnswered] = useState<number | null>(null);
  // Spec 0239 (G5) -- "Yes to all" and "No to all" are for the copies that were
  // waiting: once none of yours is on the stack, what is left of it is spent.
  useEffect(() => {
    if (!board || !copies || copies.yesLeft + copies.noLeft <= 0) return;
    const waiting = board.stack.some(
      (s) => s.kind === "trigger" && s.name === copies.name && s.controller === board.seat,
    );
    if (!waiting) setCopies(null);
  }, [board, copies]);
  useEffect(() => {
    if (!decision) return;
    // Whether a question ends the player's choice is decided once, as it
    // arrives -- answering the first copy must not end the choice it made.
    if (arrived.current !== decision.decisionId) {
      arrived.current = decision.decisionId;
      if (endsCopies(decision, copies)) {
        setCopies(null);
        return;
      }
    }
    if (answered.current === decision.decisionId) return;
    // Spec 0239 (G1) -- paused: no step is used up, they go on once the game does.
    if (gamePaused) return;
    // W-07..W-10 -- the next answer the player's tray gave, if it fits.
    if (plan.length > 0) {
      const reply = stepAnswer(plan[0]!, decision);
      if (reply !== undefined) {
        setPlan(plan.slice(1));
        answer(reply);
        return;
      }
      setPlan([]);
    }
    // W-07 -- Brainstorm's order is the order its cards were clicked in.
    const toTop = decision.kind === "chooseEntitiesForEffect" && decision.arrange?.to === "top";
    if (!toTop && handOrder.length > 0) {
      const same =
        decision.kind === "orderMoveToZoneList" &&
        decision.arrange?.to === "top" &&
        decision.looking.length === handOrder.length &&
        decision.looking.every((card) => handOrder.includes(card.id));
      setHandOrder([]);
      if (same) {
        setPlan(orderSteps(decision.kind, handOrder));
        return;
      }
    }
    if (openingQueue) {
      if (decision.kind !== openingQueue.kind) {
        setOpeningQueue(null);
      } else {
        const [first, ...rest] = openingQueue.cards;
        const next = first ? optionFor(decision, { id: first } as SnapshotCard) : undefined;
        // Spec 0239 (G16) -- the last ticked card given, the empty queue stays:
        // it is what answers "Any more?".
        const more =
          rest.length > 0 || (!!next && openingQueue.kind === "chooseSaToActivateFromOpeningHand");
        setOpeningQueue(more ? { ...openingQueue, cards: rest } : null);
        // Beginning in play: once the ticked ones are in, no more.
        if (next) answer(next.actionId);
        else if (!first && openingQueue.kind === "chooseSaToActivateFromOpeningHand") answer(null);
        return;
      }
    }
    if (decision.kind === "chooseModeForAbility" && modeQueue !== null) {
      if (modeQueue.length === 0) {
        setModeQueue(null);
        if (!decision.mandatory) answer(null);
        return;
      }
      const next = decision.options.find((o) => o.label === modeQueue[0]);
      setModeQueue(next ? modeQueue.slice(1) : null);
      if (next) answer(next.actionId);
      return;
    }
    if (decision.kind === "chooseSpellAbilityToPlay" && modeQueue !== null) setModeQueue(null);
    if (decision.kind === "orderSimultaneousAbilities" && orderQueue.length > 0) {
      const next = decision.options.find((o) => o.label === orderQueue[0]);
      setOrderQueue(next ? orderQueue.slice(1) : []);
      if (next) answer(next.actionId);
      return;
    }
    if (decision.kind !== "orderSimultaneousAbilities" && orderQueue.length > 0) setOrderQueue([]);
    const auto = autoAnswer(decision, copies, board?.stack);
    if (auto !== null && copies) {
      setCopies(afterAuto(decision, copies));
      setCopyAnswered(decision.decisionId);
      answer(auto);
    }
  }, [
    decision,
    copies,
    board?.stack,
    orderQueue,
    modeQueue,
    openingQueue,
    plan,
    handOrder,
    answer,
    gamePaused,
  ]);
  // W-14 -- the plan the page is answering combat from (below).
  const planRef = useRef<CombatPlan | null>(null);
  const answeredForYou =
    !!decision &&
    (autoAnswer(decision, copies, board?.stack) !== null ||
      (copyAnswered === decision.decisionId && game.awaiting === decision.decisionId) ||
      (decision.kind === "orderSimultaneousAbilities" && orderQueue.length > 0) ||
      (decision.kind === "chooseModeForAbility" &&
        modeQueue !== null &&
        (modeQueue.length === 0
          ? !decision.mandatory
          : decision.options.some((o) => o.label === modeQueue[0]))) ||
      (!!openingQueue && decision.kind === openingQueue.kind) ||
      (plan.length > 0 && stepAnswer(plan[0]!, decision) !== undefined) ||
      (handOrder.length > 0 &&
        decision.kind === "orderMoveToZoneList" &&
        decision.looking.every((card) => handOrder.includes(card.id))) ||
      // W-14: the game's "What does X attack?" while a plan answers it.
      (planRef.current !== null && !DECLARE_KINDS.has(decision.kind)));
  // Spec 0177 (Decision 38) -- damage dealt by clicking (dealing.ts): the
  // points given so far, in click order. Kept by what is being dealt (not
  // the question), so a split the game refuses comes back with its gems.
  const dealing = useMemo(
    () => (board && !board.spectator && !answeredForYou ? dealingOf(decision, board) : null),
    [decision, board, answeredForYou],
  );
  // Spec 0239 (G14) -- the step too: a double striker's two deals are two.
  const dealKey = dealing
    ? `${board?.turn}:${board?.phase}:${dealing.kind}:${dealing.attacker ?? ""}:${[...dealIds(dealing)].join(",")}`
    : "";
  const [dealt, setDealt] = useState<{ key: string; clicks: string[] }>({ key: "", clicks: [] });
  const dealClicks = useMemo(
    () =>
      dealing && dealt.key === dealKey && dealt.clicks.length <= dealing.total ? dealt.clicks : [],
    [dealing, dealt, dealKey],
  );
  // Spec 0239 (G14) -- another question: that deal was taken, and its gems go
  // with it. (Refused, the game asks the same question again, at once.)
  const dealtKind = useRef<string | null>(null);
  useEffect(() => {
    if (!decision) return;
    if (dealing) dealtKind.current = dealing.decisionKind;
    else if (dealtKind.current !== null && decision.kind !== dealtKind.current) {
      dealtKind.current = null;
      setDealt({ key: "", clicks: [] });
    }
  }, [decision, dealing]);
  const dealGems = useMemo(() => (dealing ? dealtCounts(dealClicks) : null), [dealing, dealClicks]);
  const dealDone = useCallback(() => {
    if (!dealing || !dealReady(dealing, dealClicks) || refusedWhilePaused()) return;
    setPlan(dealSteps(dealing, dealClicks));
  }, [dealing, dealClicks, refusedWhilePaused]);
  // Spec 0069, items 5 and 7 -- while you choose targets the beam follows
  // your pointer from the card it is for (the card being cast, or the card
  // whose ability it is, or the front stack card); an Aura or Equipment
  // shows no line, only the tab it will sit in on the creature pointed at.
  const aiming =
    decision?.kind === "chooseTargetsFor" && !answeredForYou && !!board && !board.spectator;
  const aimCard = casting && board && casting.seat === board.seat ? casting : null;
  // Spec 0082 -- a copy asked "new target?" aims from its card, waiting
  // beside the spell it copies.
  const aimCopy = aiming ? (board?.copying?.find((entry) => entry.aiming) ?? null) : null;
  const aimSource =
    !aimCard && decision?.about?.card
      ? (board?.battlefield.find((c) => c.id === decision.about?.card) ?? null)
      : null;
  const aimAttach = !aiming
    ? null
    : aimCard && /\bAura\b/.test(aimCard.types)
      ? aimCard.name
      : aimSource &&
          decision.about?.kind === "ability" &&
          /\b(Equipment|Fortification)\b/.test(aimSource.types)
        ? aimSource.name
        : null;

  // Phase 9 W-14 (owner 2026-11-03, Amendment 11) -- select several, then
  // point. A click on your creature selects it (a pile, one more each
  // click); a click on what to attack or block sends every selected one
  // there. The page then answers the game's own questions one creature at
  // a time from the plan, each checked by the game, and stops at the first
  // one it does not offer: the rest stay selected, with why.
  const [marked, setMarked] = useState<string[]>([]);
  // Spec 0061, item 3 -- the hand cards picked to discard, not yet confirmed.
  const [discardPicked, setDiscardPick] = useState<string[]>([]);
  const [combatNote, setCombatNote] = useState<string | null>(null);
  const planHandled = useRef<number | null>(null);
  const declaring = decision && DECLARE_KINDS.has(decision.kind) ? decision : null;
  const aimAt = useMemo(
    () => (declaring && board && marked.length > 0 ? combatTargets(declaring, board) : null),
    [declaring, board, marked.length],
  );
  // W-12 (Amendment 16): the cards this question may name glow; a click
  // looks the name up and answers with it.
  const nameable = useMemo(
    () =>
      decision?.kind === "chooseCardName" && decision.arrange?.name
        ? new Set(decision.arrange.name.objects)
        : null,
    [decision],
  );
  // Spec 0131 -- a new question ends a look-up (kept with its question).
  const [naming, setNaming] = useQuestionState<string | null>(asking, null);
  // Set below, once the search it uses exists.
  const nameCardRef = useRef<(objectId: string) => void>(() => undefined);
  const boardChoosable = useMemo(() => {
    const base = aimAt ? new Set([...choosable, ...aimAt]) : choosable;
    return nameable ? new Set([...base, ...nameable]) : base;
  }, [aimAt, choosable, nameable]);
  // Spec 0177 -- dealing damage: its blockers or targets glow, while points are left.
  const dealChoosable = useMemo(
    () =>
      dealing && dealClicks.length < dealing.total
        ? new Set([...boardChoosable, ...dealIds(dealing)])
        : boardChoosable,
    [dealing, dealClicks, boardChoosable],
  );
  // Between two questions there is a moment with none: only a question of
  // another kind (and no plan running) ends the selection.
  useEffect(() => {
    if (decision && !planRef.current && !DECLARE_KINDS.has(decision.kind)) {
      setMarked([]);
      setCombatNote(null);
    }
  }, [decision]);
  // What is still selected and still on the board (a creature can leave).
  useEffect(() => {
    if (!board || marked.length === 0) return;
    const here = marked.filter((id) => board.battlefield.some((c) => c.id === id));
    if (here.length !== marked.length) setMarked(here);
  }, [board, marked]);

  // Spec 0061, item 3 -- the picks belong to one discard: another question
  // ends them, and a card no longer offered is no longer picked.
  const discarding = decision?.kind === DISCARD_KIND ? decision : null;
  // Spec 0131 -- what is drawn is worked out from the question on screen,
  // so the picks never outlast their discard by a paint; the effect below
  // only tidies what is kept.
  const discardPick = useMemo(() => {
    if (!discarding) return discardPicked.length === 0 ? discardPicked : NO_PICKS;
    const kept = discardPicked.filter((id) => discarding.options.some((o) => o.objectId === id));
    return kept.length === discardPicked.length ? discardPicked : kept;
  }, [discarding, discardPicked]);
  useEffect(() => {
    if (!discarding) {
      setDiscardPick((picked) => (picked.length > 0 ? [] : picked));
      return;
    }
    setDiscardPick((picked) => {
      const kept = picked.filter((id) => discarding.options.some((o) => o.objectId === id));
      return kept.length === picked.length ? picked : kept;
    });
  }, [discarding]);
  const pickedNow = useMemo(() => new Set(discardPick), [discardPick]);
  // Spec 0175 (Decision 36) -- the gold gems: the targets chosen, the cards
  // picked (held between a pick and the next question, as their signs are)
  // and the cards picked to discard, numbered in the order chosen. Spec 0176
  // (Standard 4 item 2) -- and the attackers or blockers selected, not yet
  // sent (combat keeps its own gold ring; Board draws no gold edge on them).
  const gems = useMemo(
    () =>
      // Spec 0177 -- while damage is dealt, the gems are its points (orange).
      // Spec 0183 -- lands tapped for mana (TAP, a click takes one back) are not numbered.
      // Spec 0210 -- read from each mark, not the question on screen: the held
      // marks keep it while the answer travels and after the payment ends.
      dealGems ??
      gemNumbers([
        ...chosenTargets,
        ...[...payPicks].filter(([, mark]) => !mark.mana).map(([id]) => id),
        ...discardPick,
        ...marked,
      ]),
    [dealGems, chosenTargets, payPicks, discardPick, marked],
  );
  const discardButton =
    discarding && board && !answeredForYou
      ? {
          heading: headingFor(DISCARD_KIND),
          ...discardWords(
            discardPick.map((id) => nameOf(board, id)),
            discardCount(discarding),
          ),
        }
      : null;
  const confirmDiscard = useCallback(() => {
    if (!discarding) return;
    const [first, ...rest] = discardPick
      .map((id) => discarding.options.find((o) => o.objectId === id))
      .filter((o): o is DecisionOption => !!o);
    // Paused, or on its way: the picks stay as they are.
    if (!first || !answer(first.actionId)) return;
    setDiscardPick([]);
    // The game asks one card at a time: the rest as it asks for them.
    if (rest.length > 0) {
      setOpeningQueue({ kind: DISCARD_KIND, cards: rest.map((o) => o.objectId!) });
    }
  }, [discarding, discardPick, answer]);

  const lastTarget = useRef<string | null>(null);
  const pick = useCallback(
    (objectId: string, members?: readonly string[]) => {
      // Spec 0239 (G8) -- the answer is on its way: the table holds too.
      if (decision && answered.current === decision.decisionId) return;
      // Spec 0177 (Decision 38) -- dealing damage: a blocker, a target or a
      // life total clicked gets 1 more, while any is left.
      if (dealing) {
        const ids = dealIds(dealing);
        const hit = [objectId, ...(members ?? [])].find((id) => ids.has(id));
        if (hit) {
          setDealt({ key: dealKey, clicks: dealClick(dealing, dealClicks, hit) });
          setSelected(null);
          setOffer(null);
          setWhy(null);
          setWrong(null);
          return;
        }
      }
      // Spec 0070 -- a card picked to pay a cost, clicked again: taken back.
      const back = payPicks.get(objectId);
      if (back) {
        setHeldPicks(withoutPick(payPicks, objectId));
        setSelected(null);
        setOffer(null);
        setWhy(null);
        answer(back.actionId);
        return;
      }
      // Spec 0176 (Decision 36) -- a chosen target clicked again: taken back.
      const untarget = targetTakeBack(
        decision,
        members && members.length > 0 ? members : [objectId],
      );
      if (untarget) {
        setSelected(null);
        setOffer(null);
        setWhy(null);
        setWrong(null);
        answer(untarget);
        return;
      }
      // Spec 0061, item 3 -- discarding to hand size: a click only picks
      // the card (red outline); the act button discards it.
      if (decision?.kind === DISCARD_KIND && question?.onBoard.has(objectId)) {
        setDiscardPick((picked) => togglePick(picked, objectId, discardCount(decision)));
        setSelected(null);
        setOffer(null);
        setWhy(null);
        return;
      }
      if (decision?.kind === "chooseCardName" && decision.arrange?.name) {
        nameCardRef.current(objectId);
        return;
      }
      if (decision && DECLARE_KINDS.has(decision.kind) && !planRef.current) {
        const ids = members && members.length > 0 ? members : [objectId];
        // Pointed at a target: the selection goes there.
        if (aimAt && ids.some((id) => aimAt.has(id))) {
          const targets = ids.filter((id) => aimAt.has(id));
          // Spec 0239 (G1) -- paused, or the last answer still on its way: stay selected.
          if (answered.current === decision.decisionId || refusedWhilePaused()) return;
          planRef.current = planFor(decision, marked, targets);
          planHandled.current = null;
          setMarked([]);
          setCombatNote(null);
          setSelected(null);
          setOffer(null);
          const move = planAnswer(decision, planRef.current);
          planRef.current = move.plan;
          if (move.plan) planHandled.current = decision.decisionId;
          if (move.left.length > 0) {
            setMarked(move.left);
            setCombatNote(
              move.why ?? `${nameOf(board, move.left[0]!)} can't go there. Still chosen.`,
            );
          }
          if (move.answer) answer(move.answer);
          return;
        }
        const next = toggleSelected(decision, ids, marked);
        if (next) {
          setMarked(next);
          setCombatNote(null);
          setSelected(null);
          setOffer(null);
          setWhy(null);
          return;
        }
      }
      // Amendment 13 (item 3) -- a cost asked right after a target (Wirewood
      // Symbiote: untap a creature, then return an Elf): a click on a pile
      // takes another of its cards than the one just targeted, when it can.
      if (
        decision?.kind.startsWith("Cost") &&
        members &&
        members.length > 1 &&
        objectId === lastTarget.current
      ) {
        const other = members.find((id) => id !== objectId && question?.onBoard.has(id));
        if (other) objectId = other;
      }
      if (decision?.kind === "chooseTargetsFor") lastTarget.current = objectId;
      // Spec 0042: where a card rose from, if this click casts it.
      const box = atRef.current?.(objectId);
      if (box) castFrom.current = { id: objectId, box };
      const result = clickOn(question, objectId, decision?.notNow?.[objectId]?.length ?? 0);
      // Spec 0005: a card you could play pauses the response window.
      if (result.kind !== "select" && decision?.window) setPaused(true);
      const reason = result.kind === "select" ? decision?.unavailable[objectId] : undefined;
      setWhy(reason ? { objectId, text: reason } : null);
      if (result.kind === "answer") {
        // Spec 0070: the card picked is marked at once, before the game asks again.
        const pickedId = decision?.options.find((o) => o.actionId === result.actionId)?.objectId;
        if (decision?.picking && pickedId) {
          setHeldPicks(withPick(payPicks, decision.picking, pickedId, paysMana(decision)));
        }
        answer(result.actionId);
        return;
      }
      // Spec 0028 — a stack card with nothing to do opens its close-up.
      if (result.kind === "select" && objectId.startsWith("stack:")) {
        setInspecting(objectId);
        return;
      }
      // Spec 0176 (Decision 40) -- the game is asking for a choice and this
      // is not one: a shake, then the game's reason at the card; the picks
      // so far are kept and nothing is answered.
      if (result.kind === "select" && isWrongClick(decision, question?.onBoard, objectId)) {
        setSelected(null);
        setOffer(null);
        setWhy(null);
        setNothing(null);
        setWrong((previous) => ({
          objectId,
          text: wrongWords(decision, objectId),
          n: (previous?.n ?? 0) + 1,
        }));
        return;
      }
      // A card with nothing to do is only highlighted: no window
      // (AMENDMENT 12). Right-click is the close look (§7.30).
      setSelected(objectId);
      setOffer(result.kind === "offer" ? result.options : null);
      // Spec 0058, item 4 -- and says so, briefly, when nothing else will
      // (no reason to show, no greyed abilities).
      // Spec 0189 (Decision 59) -- its words say whose move it is: the
      // other player's when nothing is asked of you and your own turn is not
      // passing for you (the act button's "Bob's move", ActBar `waiting`).
      const theirMove =
        !decision &&
        !!board &&
        !board.spectator &&
        !(passingOf(board, board.seat) && !othersMove(board, board.seat, game.asking));
      setNothing(
        result.kind === "select" && !reason && (decision?.notNow?.[objectId]?.length ?? 0) === 0
          ? (previous) => ({
              objectId,
              n: (previous?.n ?? 0) + 1,
              text: nothingWords(decision, objectId, theirMove),
            })
          : null,
      );
    },
    [
      refusedWhilePaused,
      question,
      answer,
      decision,
      marked,
      aimAt,
      board,
      game.asking,
      payPicks,
      setSelected,
      setOffer,
      dealing,
      dealKey,
      dealClicks,
    ],
  );
  // Spec 0177 -- the − on a damage gem takes one point back (before the
  // card's own click, which would give one more).
  useEffect(() => {
    if (!dealing) return;
    const onMinus = (event: MouseEvent) => {
      const minus = (event.target as Element | null)?.closest?.(".bf-gem-minus");
      // On a life total the gem is inside it; on a card, beside it (Board).
      const gem = minus?.closest(".bf-gem");
      const owner =
        minus?.closest("[data-object-id]") ??
        gem?.parentElement?.querySelector(":scope > [data-object-id]");
      const id = owner?.getAttribute("data-object-id");
      if (!minus || !id) return;
      event.stopPropagation();
      event.preventDefault();
      setDealt({ key: dealKey, clicks: dealTakeBack(dealClicks, id) });
    };
    document.addEventListener("click", onMinus, true);
    return () => document.removeEventListener("click", onMinus, true);
  }, [dealing, dealKey, dealClicks]);

  // P11-C4 -- the gear's callbacks, the same on every board.
  const toggleList = useCallback(() => setListOpen((open) => !open), [setListOpen]);
  const concede = useCallback(() => {
    setGame((previous) => ({ ...previous, concession: null }));
    socketRef.current?.concede();
  }, []);
  // P11-C4 -- a card named in the play log opens its close-up while it is on
  // the board now (the board read when clicked, so the chat is not drawn
  // again for a new board alone).
  const boardRef = useRef(board);
  boardRef.current = board;
  const inspectFromLog = useCallback((id: string) => {
    const now = boardRef.current;
    if (!now || !cardOf(now, id)) return false;
    setInspecting(id);
    return true;
  }, []);
  // P11-C4 -- the same function on every board (it calls the newest pick), so
  // a part that is handed it is not drawn again for a new board alone.
  const pickRef = useRef(pick);
  pickRef.current = pick;
  const pickLatest = useCallback(
    (objectId: string, members?: readonly string[]) => pickRef.current(objectId, members),
    [],
  );

  // "All attack" selects every creature that can attack; you then point.
  const selectAll = useCallback(() => {
    if (decision) setMarked(joinable(decision));
  }, [decision]);

  // The plan answers each question the game asks next.
  useEffect(() => {
    const plan = planRef.current;
    if (!plan || !decision || game.awaiting !== null || gamePaused) return;
    // The same question back means the game refused the last answer (`untaken` stops the plan).
    if (planHandled.current === decision.decisionId) return;
    planHandled.current = decision.decisionId;
    const move = planAnswer(decision, plan);
    planRef.current = move.plan;
    if (!move.plan && move.left.length > 0) {
      setMarked(move.left);
      setCombatNote(
        move.why ?? `${nameOf(board, move.left[0]!)} can't go there. The rest are still chosen.`,
      );
    }
    if (move.answer) answer(move.answer);
  }, [decision, game.awaiting, answer, board, gamePaused]);

  // Spec 0239 (G1) -- an answer did not take (refused, or lost with the
  // connection and asked again): the question is the player's, and what the
  // page still meant to answer after it goes. Never sent again by itself.
  const untaken = game.untaken ?? 0;
  const untakenSeen = useRef(untaken);
  const [, showAgain] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (untakenSeen.current === untaken) return;
    untakenSeen.current = untaken;
    answered.current = null;
    planHandled.current = null;
    setPlan([]);
    setHandOrder([]);
    setOrderQueue([]);
    setModeQueue(null);
    setOpeningQueue(null);
    setOpeningHeld(null);
    setCopies(null);
    setCopyAnswered(null);
    setResolveAll(null);
    const left = planRef.current;
    planRef.current = null;
    // Combat: the creatures not yet sent are selected again, to be pointed again.
    if (left && decision && DECLARE_KINDS.has(decision.kind)) {
      const can = joinable(decision);
      setMarked(left.steps.map((s) => s.creature).filter((id) => can.includes(id)));
    }
    showAgain();
  }, [untaken, decision]);

  // Esc unselects everything -- last in the Escape order (spec 0170, Decision
  // 22, keys.ts): only when nothing above it is open.
  useKeyOwner("Escape", ESCAPE_ORDER.unselect, marked.length > 0, () => {
    setMarked([]);
    setCombatNote(null);
  });

  // Esc backs out of a target, a payment or an ability choice (owner
  // 2026-10-22). Spec 0170 (Decision 22): fifth in the Escape order, so an
  // open close-up, the game menu, a plate pop-out or the action pop-up takes
  // the press instead (keys.ts decides; typing never reaches here).
  // Spec 0175 (Decision 37): only where backing out is legal, never beside a "may"'s decline.
  const cancellable =
    !!decision &&
    !!question &&
    actCancel(decision, cancelKind(decision) && question.canPass) &&
    game.awaiting === null;
  // Spec 0176 (Decision 41) -- and Esc presses a window's decline or Start
  // over (its button marked data-key="esc"), at the same place in the order:
  // a window never shows a decline beside the act button's Cancel.
  const asked = !!decision && game.awaiting === null;
  useKeyOwner(
    "Escape",
    ESCAPE_ORDER.cancel,
    asked,
    () => {
      const button = keyButton(document, "Escape");
      // Amendment 17: a target question's own cancel, else a pass.
      if (button) button.click();
      else answer(question?.cancel ?? null);
    },
    () => cancellable || keyButton(document, "Escape") !== null,
  );
  // Spec 0176 (Decision 41) -- Enter presses the window's gold (main) button
  // when it is lit; a focused button keeps its own Enter (but not a card or
  // a life total just clicked on the table: that Enter would click it again,
  // found on stack B), and there are no number keys.
  useKeyOwner(
    "Enter",
    ENTER_ORDER.window,
    asked,
    () => keyButton(document, "Enter")?.click(),
    (event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("button, a, [role=button]") && !target.closest(".bf-card, .gs-life"))
        return false;
      return keyButton(document, "Enter") !== null;
    },
  );

  // Spec 0005 — the response window. Your own spell or trigger is on top:
  // the act button counts down and, if you let it run out, your page passes
  // (Phase 8 Amendment 4). Anything that shows you are acting or reading
  // pauses it for good: an ordinary question from then on.
  const windowId =
    decision?.window && question?.context === "priority" && game.awaiting === null
      ? decision.decisionId
      : null;
  // A pause holds until the player passes (answer, above): not tied to one
  // question or one stack entry, which the game may change under it (CI
  // 2026-11-03: a paused countdown ran out twice, once after the pause was
  // keyed to the question and the stack's top). Amendment 13, item 1.
  const [paused, setPaused] = useState(false);
  const windowPaused = windowId !== null && paused;
  // Spec 0174 (Gate 7a E0 0.2) -- the board says whether the stack's front
  // card is still on its way (rising, sliding in, or just under its flight).
  const [frontArriving, setFrontArriving] = useState(false);
  // Owner 2026-11-04: only the tab in front counts down. A hidden tab (a
  // second one, forgotten) never resolves anything for the player; back
  // in front, its countdown starts again from 5.
  const [hidden, setHidden] = useState(() => document.hidden);
  useEffect(() => {
    const changed = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", changed);
    return () => document.removeEventListener("visibilitychange", changed);
  }, []);
  // Spec 0120 (D10) -- paused: the countdown stops, and starts again at 5 when the game goes on.
  const windowOpen = windowId !== null && !paused && !hidden && !gamePaused;
  // Spec 0174 (Gate 7a E0 0.2, Decision 47 E1) -- the 5 s and its ring start
  // when the stack card has landed on this screen (its flight or rise over,
  // as the rest ring does), never while it is still in the air unseen: the
  // film found 2.2-2.3 s of it gone when the card first showed. Only the
  // page's own auto-pass waits; the game waits for the answer either way,
  // and the answer can be given (Space, the act button) all the while.
  const counting = windowOpen && hiddenStack === null && !frontArriving;
  const pauseWindow = useCallback(() => {
    if (windowId !== null) setPaused(true);
  }, [windowId]);
  const [countdown, setCountdown] = useState<number | null>(null);
  // The latest answer, so a question updated mid-countdown never restarts it.
  const answerRef = useRef(answer);
  answerRef.current = answer;
  useEffect(() => {
    if (!counting) {
      setCountdown(null);
      return undefined;
    }
    const ends = Date.now() + RESPONSE_WINDOW_MS;
    setCountdown(Math.ceil(RESPONSE_WINDOW_MS / 1000));
    const timer = window.setInterval(() => {
      const left = ends - Date.now();
      if (left <= 0) {
        window.clearInterval(timer);
        setCountdown(null);
        answerRef.current(null);
        return;
      }
      setCountdown(Math.ceil(left / 1000));
    }, 100);
    return () => window.clearInterval(timer);
  }, [counting, windowId]);
  // Reading a card or a list pauses it: you are thinking.
  useEffect(() => {
    if (windowOpen && (inspecting || viewer)) pauseWindow();
  }, [windowOpen, inspecting, viewer, pauseWindow]);
  // Space resolves now: before Peek, after typing (spec 0170, Decision 22; keys.ts).
  useKeyOwner(
    "Space",
    SPACE_ORDER.resolveNow,
    windowOpen,
    () => answer(null),
    (event) => {
      // A focused button is its own click -- except the act button itself,
      // still focused from the last answer.
      const target = event.target as HTMLElement | null;
      const onAct = !!target?.closest(".gs-act");
      return onAct || !(target && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName));
    },
  );

  const decisionId = decision?.decisionId ?? null;
  const search = useCallback(
    (query: string) => {
      if (decisionId !== null) socketRef.current?.search(decisionId, query);
    },
    [decisionId],
  );

  // W-12 (Amendment 16): a card clicked to name it. Its exact name is
  // searched, and the result with that name is the answer (below): the
  // answer is always one the game sent. A card on the table it may not
  // name says why.
  const nameCard = useCallback(
    (objectId: string) => {
      if (!board || !decision?.arrange?.name) return;
      const card = [...board.battlefield, ...board.graveyard, ...board.exile].find(
        (c) => c.id === objectId,
      );
      if (!card) return;
      if (!nameable?.has(objectId)) {
        if (board.battlefield.some((c) => c.id === objectId)) {
          const asker = decision.about?.name ?? "This card";
          setSelected(objectId);
          // Spec 0239 (G17) -- the game says which cards, not why: no guess here.
          setWhy({ objectId, text: `${asker} can't name that card.` });
        }
        return;
      }
      setWhy(null);
      // Spec 0245 -- a rebalanced card is another name here: the window lists it as a deck does.
      setNaming(listedName(card));
      search(listedName(card));
    },
    [board, decision, nameable, search, setSelected, setNaming],
  );
  nameCardRef.current = nameCard;
  useEffect(() => {
    if (!naming || decision?.results?.query !== naming.slice(0, 64)) return;
    const exact = decision.results.options.find((o) => o.label === naming);
    setNaming(null);
    if (exact) answer(exact.actionId);
  }, [naming, decision, answer, setNaming]);

  // Spec 0043 -- while "Let it all resolve" holds: pass each time the
  // player is asked whether to respond, until the stack is empty or holds
  // something that was not there when it was pressed.
  useEffect(() => {
    if (!resolveAll || !board) return;
    const ids = board.stack.map((entry) => entry.id);
    if (ids.length === 0 || ids.some((id) => !resolveAll.has(id))) {
      setResolveAll(null);
      return;
    }
    if (decision?.kind === "chooseSpellAbilityToPlay" && game.awaiting === null) answer(null);
  }, [resolveAll, board, decision, game.awaiting, answer]);

  const busy = game.awaiting !== null;

  // Spec 0045 -- the cards Forge last showed this player, until closed.
  // Spec 0104: the worker keeps sending them past the turn line until this
  // player closes the window (closeReports' message closes the reveal too).
  const [closedReveal, setClosedReveal] = useState<string | null>(null);
  // Spec 0088 (Q2 A, Q3 C) -- the newest stamp this player has closed: every
  // report up to it is gone from the window at once (the worker drops them
  // from the next boards too). Kept for the match's game across a reload,
  // since the server replays the last board it sent.
  // Spec 0102, item 1 -- while game 1's table is held, the window is game
  // 2's (the restart's report comes with game 2's board).
  const restartGame2 =
    restarting && !restarting.sweep && latest && latest.gameEpoch > restarting.from.gameEpoch
      ? latest
      : null;
  const reportBoard = restartGame2 ?? board;
  const closedKey = `proxic:reports-closed:${match.matchId}:${reportBoard?.gameEpoch ?? 1}`;
  const [closedUpTo, setClosedUpTo] = useState<{ key: string; upTo: number }>({
    key: "",
    upTo: 0,
  });
  const closedNow =
    closedUpTo.key === closedKey
      ? closedUpTo.upTo
      : (() => {
          try {
            return Number(window.sessionStorage.getItem(closedKey) ?? 0) || 0;
          } catch {
            return 0;
          }
        })();
  // PHASE_09 group 3 -- a tray that shows the revealed cards itself (a
  // hand to choose from, Fact or Fiction's five) takes the reveal's place.
  const trayShowsReveal =
    !!decision &&
    (trayOf(decision) === "split" || trayOf(decision) === "piles" || trayOf(decision) === "hidden");
  // Spec 0172 -- the column's "N earlier · in the play log" opens the log.
  const [logAsk, setLogAsk] = useState(0);
  // Spec 0088 (Q3 C) -- the reports not closed yet: the newest, and the
  // older ones gathered with it (each its own stamp).
  const openAction = openReports(reportBoard?.action ?? null, closedNow);
  // Phase 9 Amendment 12 -- a report of who did what, or a plain reveal:
  // whichever came last.
  const latestTray =
    openAction &&
    (!reportBoard?.reveal || (openAction.stamp ?? 0) >= (reportBoard.reveal.stamp ?? 0))
      ? openAction
      : (reportBoard?.reveal ?? null);
  const latestReveal =
    latestTray &&
    latestTray.key !== closedReveal &&
    // A reveal shares the reports' stamps: one closed with them stays closed.
    (!latestTray.stamp || latestTray.stamp > closedNow) &&
    !trayShowsReveal
      ? latestTray
      : null;
  // Spec 0085 Amendment 1 (owner, 2026-11-14) -- the report comes up at once; no wait for the board.
  // Spec 0169 (B4) -- when the game ends, any open report closes: it stayed
  // open across turns (spec 0088) and sat over the result's buttons. The
  // report is still in the play log.
  const reveal = finished ? null : latestReveal;
  // Spec 0102, item 1 -- the restart's window holds the table until it is
  // closed, or RESTART_HOLD_MS (then the sweep plays; the window stays).
  const holdingWindow = restartGame2 && reveal ? reveal.key : null;
  if (restarting && holdingWindow && restarting.windowAt === null) restarting.windowAt = Date.now();
  useEffect(() => {
    const now = restartRef.current;
    if (!now || now.sweep || now.restarter) return undefined;
    const go = () => {
      now.go = true;
      restartBump();
    };
    if (!restartGame2) {
      // Game 2's board has not come yet (the restarter is answering Forge).
      const timer = window.setTimeout(
        go,
        Math.max(0, RESTART_WAIT_MS - (Date.now() - now.started)),
      );
      return () => window.clearTimeout(timer);
    }
    if (!holdingWindow) {
      go();
      return undefined;
    }
    const timer = window.setTimeout(
      go,
      Math.max(0, RESTART_HOLD_MS - (Date.now() - (now.windowAt ?? Date.now()))),
    );
    return () => window.clearTimeout(timer);
  }, [restartGame2, holdingWindow]);
  /** Spec 0088 (Q3 C) -- closing the window clears the gathered set, here and in the game. */
  const closeReports = (shown: SnapshotReveal) => {
    setClosedReveal(shown.key);
    const upTo = Math.max(
      closedNow,
      shown.stamp ?? 0,
      ...(shown.gathered ?? []).map((r) => r.stamp ?? 0),
    );
    if (upTo <= closedNow) return;
    setClosedUpTo({ key: closedKey, upTo });
    try {
      window.sessionStorage.setItem(closedKey, String(upTo));
    } catch {
      // Private window: the worker forgets them all the same.
    }
    if (!board?.spectator) socketRef.current?.reportsClosed(upTo);
  };
  // Phase 9 Amendment 12 -- a report's acting player: their picture and
  // name. Spec 0088 (Q3 C) -- each gathered row has its own (smaller).
  // Spec 0168: the acting player M 56, a gathered row's XS 28 (QuestionWindows).
  const actingAs = (actingSeat: number | null, size: PictureSize = PICTURE_M) => {
    const actingUser = match.participants.find((p) => p.seatNumber === actingSeat)?.userId ?? null;
    return actingSeat
      ? {
          name:
            actingSeat === board?.seat && !board?.spectator
              ? "You"
              : (board?.players.find((p) => p.seat === actingSeat)?.name ?? "Your opponent"),
          face: (
            <span className="gs-reveal-face">
              <Avatar
                avatar={actingUser ? avatarOf(lobby, actingUser) : null}
                size={size}
                rank={actingUser ? rankOf(lobby, actingUser) : undefined}
                noted
              />
            </span>
          ),
        }
      : null;
  };
  const actingSeat = reveal?.by ?? null;
  const acting = actingAs(actingSeat);
  // Spec 0103, item 3 (Q3 A, Decided 5) -- the newest report may be played
  // again while the table is unchanged since it: its pair is the board drawn.
  const pairNow = replayPair.current;
  const replayOffered =
    !!reveal &&
    // Spec 0124 -- the game's own report (the ante cards) moved nothing on the table.
    !reveal.byWords &&
    !replayNow &&
    !reducedMotion() &&
    !!pairNow &&
    pairNow.next === board &&
    pairNow.key === reveal.key;
  const startReplay = () => {
    const pair = replayPair.current;
    if (!pair || pair.next !== board || replaying || reducedMotion()) return;
    replayN.current += 1;
    setReplaying({ pair, n: replayN.current });
  };
  const replayKey = useRef<() => void>(() => {});
  replayKey.current = () => {
    if (replayOffered && !decision?.searchable) startReplay();
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "r" && event.key !== "R") return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      // Never while typing: the chat box, a card's name, any text field.
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      )
        return;
      replayKey.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // PHASE_09 group 1 -- the questions in the W-00 frame: a yes/no, a
  // trigger's target for many copies, different triggers to order. The
  // old question bar steps aside for them, and while the page answers for
  // the player; "List choices" still lists every option (§7.29).
  //
  // PHASE_09 group 2 -- every other question too (W-01, W-02), and "List
  // choices" as the tray (W-03). Combat is the act button (owner 2026-10-22).
  // Spec 0222 (Decision 95 S9, F-WIN-05) -- the old question bar is retired:
  // naming a card with no name layout, cards you are looking at with no tray
  // of their own, and your move with a refusal to show have the standard
  // windows (questionWindow). Only your move with nothing to list and
  // nothing to say has no window -- the table and the act button are the
  // question (AMENDMENT 12) -- and a screen reader is still told whose move
  // it is (YourMoveSaid).
  const quietMove =
    !!decision &&
    !!question &&
    !listOpen &&
    question.context === "priority" &&
    question.listed.length === 0 &&
    !game.notice &&
    !decision.prompt;
  const noWindow = !!decision && !listOpen && (quietMove || COMBAT_KINDS.has(decision.kind));
  const windowed = !!decision && (answeredForYou || !noWindow);
  const artUrl = pictureUrl;
  // Phase 9 W-15 -- the start of the game, the opening hand laid out.
  // Spec 0089 (Q2 A) -- its own slot beside the other windows, so the one
  // window lasts the whole opening (and its Keep can close while the game's
  // first question is already up).
  const openingWindow = (geometry: Geometry) => {
    // Spec 0089 (Q2 A) -- between the opening's questions (the new seven
    // being dealt, the put-back), and closing after Keep: the same window.
    if (
      openingHeld &&
      board &&
      (board.turn === 0 || openingHeld.mode === "closing") &&
      (!decision || !OPENING_KINDS.has(decision.kind) || answeredForYou)
    ) {
      return (
        <OpeningHand
          key="opening"
          area={{ x: geometry.play.x, w: geometry.play.w, h: geometry.height }}
          delay={vortex.show ? BURST_MS : 0}
          decision={openingHeld.decision}
          board={board}
          busy
          artUrl={pictureUrl}
          onAnswer={() => undefined}
          onPutBack={() => undefined}
          onBegin={() => undefined}
          waiting={openingHeld.mode === "waiting"}
          closing={openingHeld.mode === "closing"}
        />
      );
    }
    if (!decision || !question || !board || answeredForYou || !OPENING_KINDS.has(decision.kind))
      return null;
    // Spec 0089 (Q2 A) -- one window for the whole opening (its key), so
    // the cards it deals, sweeps back and puts back are its own; after a
    // mulligan or a put-back it stays for the next question, after Keep it
    // closes with the hand gliding down (openingHeld).
    const hold = (mode: "waiting" | "closing") => setOpeningHeld({ decision, mode });
    return (
      <OpeningHand
        key="opening"
        area={{ x: geometry.play.x, w: geometry.play.w, h: geometry.height }}
        delay={vortex.show ? BURST_MS : 0}
        decision={decision}
        board={board}
        busy={busy}
        artUrl={artUrl}
        onAnswer={(actionId) => {
          if (answer(actionId) && decision.kind === "mulliganKeepHand")
            hold(actionId === "mulligan:again" ? "waiting" : "closing");
        }}
        onPutBack={(cards) => {
          const [first, ...rest] = cards;
          const now = first ? optionFor(decision, { id: first } as SnapshotCard) : undefined;
          if (!now || !answer(now.actionId)) return;
          if (rest.length > 0) setOpeningQueue({ kind: "tuckCardsViaMulligan", cards: rest });
          hold("waiting");
        }}
        onBegin={(cards) => {
          const [first, ...rest] = cards;
          const now = first ? optionFor(decision, { id: first } as SnapshotCard) : undefined;
          if (!answer(now?.actionId ?? null)) return;
          hold("closing");
          // The rest as asked, then "no more" (an empty queue).
          if (now) setOpeningQueue({ kind: "chooseSaToActivateFromOpeningHand", cards: rest });
        }}
      />
    );
  };
  const gameWindow = (geometry: Geometry) => (
    <>
      {openingWindow(geometry)}
      {questionWindow(geometry)}
    </>
  );
  // Spec 0173 (Decision 35) -- the other player's hand backs, for the
  // windows' step 3 ("the rest"): covered only when nothing better fits.
  const theirHand = (): Box[] =>
    (data?.opponentHand ?? [])
      .map((card) => atRef.current?.(card.id) ?? null)
      .filter((b): b is Box => b !== null);
  // Spec 0173 (Decision 35) -- the request for the question's window: its
  // subject, what it keeps clear, and what it may cover when it must.
  const questionAsk = (geometry: Geometry): PointAsk => {
    const at = atRef.current;
    const casting = castingAt(geometry);
    return windowAsk({
      subject: decision && board ? subjectOf(decision, board, at, casting, castFromHand) : null,
      question,
      board: board!,
      geometry,
      at,
      casting,
      extra: theirHand(),
    });
  };
  const questionWindow = (geometry: Geometry) => {
    if (!decision || !question || !board || answeredForYou) return null;
    // Spec 0173 (Decision 35) -- ONE anchor for every pointing window: the
    // card the question is about (the resolving stack card, the card the
    // game names -- in the hand or on the battlefield, a trigger's source
    // included -- or the casting card), and what the window keeps clear.
    const anchor: Anchor = questionAsk(geometry);
    const common = {
      decision,
      question,
      board,
      geometry,
      anchor,
      busy,
      notice: game.notice,
      heading:
        decision.actedForSeat !== mine?.seatNumber
          ? playingFor(board, decision.actedForSeat)
          : decision.kind === "chooseOptionalCosts"
            ? optionalCostTitle(decision)
            : (voteTitle(decision, board) ??
              decision.about?.title ??
              payTitle(decision) ??
              binaryTitle(decision) ??
              targetsTitle(
                decision,
                // Spec 0055: the action ("Deal 1 damage"), when the card's words say;
                // spec 0172: an equip's "Equip Bonesplitter".
                targetTitle(decision) ?? headingOf(decision) ?? headingFor(decision.kind),
              )),
      passWord: passWordFor(decision, question, listOpen),
      artUrl,
      onAnswer: answer,
      // Spec 0112 -- the earlier sacrifices' medallions, as the reports draw them.
      whoOf: actingAs,
      // Spec 0172 (Decision 31) -- the window's small picture opens the close-up.
      onInspect: setInspecting,
    };
    // W-12 (Amendment 16): naming a card, beside the card asking. Spec 0222
    // (F-WIN-05) -- also with no name layout from the game, list or no list.
    if (decision.searchable && (decision.kind === "chooseCardName" || !decision.arrange?.name)) {
      return <NameWindow key={decision.decisionId} {...common} onSearch={search} naming={naming} />;
    }
    if (listOpen && !decision.searchable) {
      return <ListTray key={decision.decisionId} {...common} onClose={() => setListOpen(false)} />;
    }
    // Spec 0061, item 3 -- the discard is the act button and the hand.
    if (decision.kind === DISCARD_KIND) return null;
    // Phase 9 W-15 -- the opening is its own window (openingWindow, above).
    if (OPENING_KINDS.has(decision.kind)) return null;
    // W-17 (Amendment 19) -- dice, sectors, sprockets, cranking.
    if (DICE_KINDS.has(decision.kind) && decision.arrange?.dice) {
      return <DiceWindow key={decision.decisionId} {...common} />;
    }
    if (decision.kind === "chooseSector") {
      return <SectorWindow key={decision.decisionId} {...common} onLight={lightCards} />;
    }
    if (decision.kind === "chooseSprocket") {
      return <SprocketWindow key={decision.decisionId} {...common} onLight={lightCards} />;
    }
    // Spec 0218 (Decision 92, Q1 A / Q2 A) -- the sticker sheets; a name's new place.
    if (decision.kind === "chooseSticker" && decision.arrange?.stickers) {
      return <StickerWindow key={decision.decisionId} {...common} />;
    }
    if (decision.kind === "chooseStickerNamePosition") {
      return <StickerNameWindow key={decision.decisionId} {...common} />;
    }
    // Amendment 21 -- several modes: tick them, then Done.
    // "Choose one" stays one click (the general window).
    const modes = decision.arrange?.modes;
    if (
      decision.kind === "chooseModeForAbility" &&
      modes &&
      (modes.num > 1 || modes.budget != null)
    ) {
      return (
        <ModesWindow
          key={decision.decisionId}
          {...common}
          onDone={(labels) => {
            // Spec 0239 (G6) -- none of "any number": no more, at once.
            if (labels.length === 0) {
              answer(null);
              return;
            }
            const [first, ...rest] = labels;
            const now = decision.options.find((o) => o.label === first);
            if (now && answer(now.actionId)) setModeQueue(rest);
          }}
        />
      );
    }
    // Amendment 20 -- which dungeon: each with its rooms.
    if (decision.kind === "chooseSingleCardFace" && decision.arrange?.dungeons) {
      return <DungeonWindow key={decision.decisionId} {...common} />;
    }
    if (decision.kind === "chooseContraptionsToCrank") {
      return <CrankWindow key={decision.decisionId} {...common} />;
    }
    // Spec 0177 (Decision 38) -- damage dealt by clicking: the window points
    // at the attacker (combat) or the spell (divided), the points are gems.
    if (dealing) {
      const at = atRef.current;
      const attackerBox = dealing.attacker && at ? at(dealing.attacker) : null;
      return (
        <DealWindow
          key={dealKey}
          dealing={dealing}
          clicks={dealClicks}
          from={
            dealing.attacker
              ? nameOf(board, dealing.attacker)
              : (decision.about?.name ?? "Divide as you choose")
          }
          anchor={
            attackerBox
              ? windowAsk({
                  subject: { id: dealing.attacker!, box: attackerBox, inHand: false },
                  question,
                  board,
                  geometry,
                  at,
                  casting: castingAt(geometry),
                  extra: theirHand(),
                })
              : anchor
          }
          geometry={geometry}
          busy={busy}
          onStartOver={() => setDealt({ key: dealKey, clicks: [] })}
          onDone={dealDone}
        />
      );
    }
    // PHASE_09 group 3 -- the card trays (W-07..W-10).
    const tray = trayOf(decision);
    if (tray) {
      const trayProps = {
        decision,
        board,
        geometry,
        busy,
        artUrl,
        onAnswer: answer,
        onPlan: (steps: PlanStep[]) => {
          if (!refusedWhilePaused()) setPlan(steps);
        },
      };
      if (tray === "order") return <OrderCardsTray key={decision.decisionId} {...trayProps} />;
      if (tray === "rows") return <RowsTray key={decision.decisionId} {...trayProps} />;
      if (tray === "hidden") return <HiddenZoneTray key={decision.decisionId} {...trayProps} />;
      if (tray === "split") return <SplitTray key={decision.decisionId} {...trayProps} />;
      return <PilesTray key={decision.decisionId} {...trayProps} />;
    }
    // W-11 -- one number, on the dial (Amendment 14).
    if (NUMBER_KINDS.has(decision.kind) && decision.arrange?.number) {
      return <NumberWindow key={decision.decisionId} {...common} />;
    }
    if (yesNo(decision)) {
      return (
        <ConfirmWindow
          key={decision.decisionId}
          decision={decision}
          board={board}
          anchor={anchor}
          geometry={geometry}
          busy={busy}
          artUrl={artUrl}
          onInspect={setInspecting}
          onAnswer={(id) => answer(id === PASS_ANSWER ? null : id)}
          onYesToAll={(count, actionId) => {
            if (!answer(actionId === PASS_ANSWER ? null : actionId)) return;
            setCopies((previous) => ({
              name: decision.about?.name ?? "",
              target: previous?.target ?? null,
              yesLeft: count - 1,
              noLeft: 0,
              on: copiesOf(board.stack, decision.about?.name ?? "").map((s) => s.id),
            }));
          }}
          onSkipAll={(count, actionId) => {
            if (!answer(actionId === PASS_ANSWER ? null : actionId)) return;
            setCopies((previous) => ({
              name: decision.about?.name ?? "",
              target: previous?.target ?? null,
              yesLeft: 0,
              noLeft: count - 1,
              on: copiesOf(board.stack, decision.about?.name ?? "").map((s) => s.id),
            }));
          }}
        />
      );
    }
    if (isCopyTarget(decision)) {
      return (
        <CopyTargetWindow
          key={decision.decisionId}
          decision={decision}
          board={board}
          anchor={anchor}
          geometry={geometry}
          busy={busy}
          each={eachCopy}
          artUrl={artUrl}
          onEach={() => setEachCopy(true)}
          onAnswer={answer}
          onDeclineAll={answer}
          onDone={answer}
          onInspect={setInspecting}
        />
      );
    }
    if (decision.kind === "orderSimultaneousAbilities") {
      return (
        <OrderTray
          key={decision.decisionId}
          decision={decision}
          board={board}
          geometry={geometry}
          busy={busy}
          artUrl={artUrl}
          onDone={(order) => {
            if (answer(order[0]!.actionId)) setOrderQueue(order.slice(1).map((o) => o.label ?? ""));
          }}
        />
      );
    }
    // Spec 0222 (F-WIN-05) -- no window: your move with nothing to say, and combat.
    if (noWindow) return null;
    // Spec 0222 (F-WIN-05) -- cards you are looking at with no tray of their
    // own: the standard tray, the cards as cards.
    if (decision.looking.length > 0) {
      return <LookingWindow key={decision.decisionId} {...common} />;
    }
    // Spec 0222 (F-WIN-05) -- your move with a refusal to show: the standard
    // bubble says it (WindowFacts), beside the card asking.
    if (question.context === "priority" && question.listed.length === 0) {
      return <TableQuestionWindow key={decision.decisionId} {...common} />;
    }
    const onBoardCount = [...question.onBoard.values()].reduce((n, list) => n + list.length, 0);
    // Everything asked is on the table (a target, a land to tap): a
    // bubble asking, the table is the answer (W-01).
    if (question.listed.length <= 3 && onBoardCount > 0) {
      return <TableQuestionWindow key={decision.decisionId} {...common} />;
    }
    // Spec 0175 (Decision 37) -- the count reached, waiting for Done: the same
    // window as the picks before it, while they are on the table (targets, and
    // cards picked on the battlefield); a tray's picks keep their tray.
    if (
      doneOption(decision) &&
      question.listed.length === 0 &&
      (decision.kind === "chooseTargetsFor" ||
        (decision.picking?.picked ?? []).every((p) =>
          board.battlefield.some((c) => c.id === p.objectId),
        ))
    ) {
      return <TableQuestionWindow key={decision.decisionId} {...common} />;
    }
    return <ChoiceWindow key={decision.decisionId} {...common} />;
  };
  const objectName = (id: string) => nameOf(board, id);

  // Spec 0047 -- who sits where, for the plates' pictures. Spec 0177 -- while
  // damage is dealt, every gem is the orange damage gem. Spec 0225 (fix 3): the
  // two providers here, not in a component of their own drawn every update.
  return (
    <SeatsContext.Provider value={match.participants}>
      <GemTone.Provider value={dealing ? "damage" : "gold"}>
        <section
          ref={screenRef}
          className={`gs-screen${bigger ? " gs-bigger" : ""}`}
          // Spec 0106 -- the style sheets' movements read the table's pace from here.
          // P11-D6 (spec 0119) -- three times as fast while catching up.
          // Spec 0212 (Decision 86 F-D) -- the whole screen at height / 1080 (uiScale.ts).
          style={{
            ["--pa-pace" as string]: String(catching ? PACE / CATCH_UP_RATE : PACE),
            ...uiScaleStyle(uiScale),
          }}
          data-ui-scale={uiScale === 1 ? undefined : String(uiScale)}
          data-catching-up={catching ? "true" : undefined}
          // P11-D6 -- the board drawn now, by revision (tests read what a replay has reached).
          data-drawn={board ? `${board.gameEpoch}.${board.stateRevision}` : undefined}
          aria-label={watching ? "The game" : "Your game"}
        >
          <h1 className="pa-visually-hidden">{watching ? "The game" : "Your game"}</h1>
          {data && board ? (
            <Board
              battlefield={data.battlefield}
              hand={data.hand}
              opponentHand={data.opponentHand}
              opponentName={board.players.find((p) => p.seat !== board.seat)?.name}
              viewerName={
                board.spectator
                  ? (board.players.find((p) => p.seat === board.seat)?.name ?? null)
                  : null
              }
              onOpponentHand={
                data.opponentHand.some((card) => card.shown) ||
                // Spec 0245 -- or it was seen earlier: the list as it was then.
                (board.seenHands ?? []).length > 0
                  ? () => {
                      const them = board.players.find((p) => p.seat !== board.seat);
                      if (them) setViewer({ seat: them.seat, zone: "hand" });
                    }
                  : undefined
              }
              onFanMore={(side, zone) => {
                // Spec 0106 -- a fan's "+N" opens that side's pile in the viewer.
                const seat =
                  side === "viewer"
                    ? board.seat
                    : board.players.find((p) => p.seat !== board.seat)?.seat;
                if (seat !== undefined) setViewer({ seat, zone });
              }}
              viewerSeat={board.seat}
              artUrl={pictureUrl}
              arrivals={data.arrivals}
              departures={data.departures}
              merges={data.merges}
              returns={data.returns}
              tileMoves={data.tileMoves}
              countered={data.countered}
              leftBy={data.leftBy}
              fizzled={data.fizzled}
              survive={data.survive}
              opening={data.opening ?? null}
              openingDelay={vortex.show ? BURST_MS : 0}
              restart={data.restart ?? null}
              onRestartSwept={restartDone}
              veilHand={
                !!board &&
                ((board.turn === 0 &&
                  !!decision &&
                  OPENING_KINDS.has(decision.kind) &&
                  decision.kind !== "chooseStartingPlayer") ||
                  (!!openingHeld && (board.turn === 0 || openingHeld.mode === "closing")))
              }
              moments={data.moments}
              castCover={casting ? stackUnder(board, casting.id) : null}
              castCoverSeen={CAST_PLACE}
              landingOnStack={
                asideCut.current?.board === board
                  ? { id: asideCut.current.stackId, ms: asideCut.current.ms }
                  : null
              }
              fans={data.fans}
              companions={companionSides(board)}
              pileCards={pileCards}
              piled={piled}
              onStackFocus={setStackFocusId}
              flyingOnto={flyingOnto}
              castFromHand={castFromHand}
              handLeft={
                theirOrigin?.zone === "hand" && theirOrigin.side === "opponent"
                  ? theirOrigin.back
                  : null
              }
              hiddenStack={hiddenStack}
              restPause={restPause}
              stackPay={stackPay}
              stackPayLive={owingNow !== null}
              // Spec 0184 (E7 b) -- an activated ability, paid like a spell.
              stackPayCard={payingAbility(owingNow !== null, decision?.about)}
              // Spec 0203 (Decision 72) -- a tax: its coins at the creature's foot
              // (the payer's question, or the other player's payment as it flies),
              // and its source lit.
              stackPayAt={
                owingNow !== null && decision?.about?.kind === "tax"
                  ? (decision.about.card ?? null)
                  : owingNow === null && abilityPay?.kind === "tax"
                    ? abilityPay.for
                    : null
              }
              sourceLight={
                owingNow !== null && decision?.about?.kind === "tax"
                  ? (decision.about.sources ?? null)
                  : null
              }
              quietStack={quietStack.current}
              combat={data.combat}
              stack={stackShown}
              copying={data.copying}
              clock={counting && windowId !== null ? String(windowId) : null}
              // Spec 0181 (Decision 47 E4 a) -- the plaque's "whose move".
              stackMove={{
                mine: !board.spectator && question?.context === "priority",
                // The other player by name (a spectator: either); never your own name.
                name:
                  board.prioritySeat !== null &&
                  board.prioritySeat !== undefined &&
                  (board.spectator || board.prioritySeat !== board.seat)
                    ? (board.players.find((p) => p.seat === board.prioritySeat)?.name ?? null)
                    : null,
                countdown,
                resting: restingNow,
                // Spec 0202 (Decision 70) -- while the resolving entry asks its
                // question, who is choosing (the side panel's fact), not who
                // passed last.
                choosing: whoIsChoosing(
                  board.spectator ? null : board.seat,
                  game.asking,
                  decision
                    ? { resolving: decision.resolving, priority: question?.context === "priority" }
                    : null,
                  (seat) => board.players.find((p) => p.seat === seat)?.name ?? null,
                ),
              }}
              onFrontArriving={setFrontArriving}
              clockMs={RESPONSE_WINDOW_MS}
              handCosts={handCosts}
              damage={data.damage}
              life={data.life}
              sizeChanges={data.sizes}
              dayTime={board.dayTime}
              pulse={board.pulse ?? null}
              onPick={pick}
              onInspect={setInspecting}
              // Spec 0107 -- "Change split" under each blocked trampler, while asked.
              splits={busy || watching ? undefined : question?.splits}
              onSplit={(actionId) => answer(actionId)}
              choosable={dealChoosable}
              marked={marked}
              picked={pickedNow}
              liftHand={
                // Spec 0173 (Decision 35) -- the hand card a window is about rises.
                windowed && !answeredForYou && decision?.kind !== PRIORITY_KIND
                  ? handSubjectId(decision, board, castFromHand)
                  : null
              }
              chosenTargets={chosenTargets}
              gems={gems}
              shake={wrong}
              payPicks={payPicks}
              turnNow={{ turn: board.turn, activeSeat: board.activeSeat, phase: board.phase }}
              lit={lit}
              unpayable={unpayable}
              selected={selected}
              asking={question?.context === "choose"}
              top={
                <>
                  {turning > 0 && <div key={turning} className="gs-turning" aria-hidden="true" />}
                  {/* Spec 0120 -- the quiet dim over the table (not the rail); players only. */}
                  {!watching && !finished && pause.dropped && pause.shown && (
                    <div className="gs-pause-dim" aria-hidden="true" />
                  )}
                  <KeptNoticeStack notices={tableNotices} place="table" />
                </>
              }
              // Spec 0170 (Standard 1, move 3) -- the result and the pause window
              // at the game-state layer, with the away window (spec 0169's B4 made
              // structural).
              state={
                <>
                  {over && !over.aside && bannerDue && (
                    <EndEnter start={end?.start ?? -1}>
                      {watching ? (
                        <SpectatorOver
                          over={over}
                          onLeave={onLeave}
                          onAnother={onSpectateAnother}
                        />
                      ) : (
                        <ResultBanner
                          over={over}
                          sentence={sentence}
                          onLeave={onLeave}
                          onAside={() => setResultAside(true)}
                        />
                      )}
                    </EndEnter>
                  )}
                  {pauseWindowShown && !finished && theirPause && (
                    // Spec 0120 (answers 1, 2) -- beside their plate, once per drop.
                    <PauseWindow
                      name={theirPause.name}
                      face={
                        <Avatar
                          avatar={theirId ? avatarOf(lobby, theirId) : null}
                          size={PICTURE_M}
                          rank={theirId ? rankOf(lobby, theirId) : undefined}
                          noted
                        />
                      }
                      onOk={() => setPauseOk(goneSince)}
                    />
                  )}
                </>
              }
              rail={
                <CompanionContext.Provider value={companionTools}>
                  <Rail
                    catchingUp={
                      catching ? { progress: catchUp.progress, onSkip: catchUp.skip } : null
                    }
                    stackFocus={stackFocusId}
                    stackHidden={hiddenStack}
                    link={plateLink}
                    pauseAct={pauseActNode}
                    end={end}
                    board={board}
                    question={question}
                    refused={question?.context === "priority" ? (decision?.refused ?? null) : null}
                    aim={aimAt}
                    dealGems={dealing ? (dealGems ?? null) : null}
                    dealable={
                      dealing && dealClicks.length < dealing.total ? dealIds(dealing) : null
                    }
                    actingSeat={actingSeat}
                    mySeat={board.seat}
                    asking={
                      // Spec 0173 -- their spell still shown as its back (cast from
                      // the hand, being paid for) is not named in the waiting line.
                      game.asking?.subject === "casting" && castingHiddenBy !== null
                        ? { ...game.asking, subject: null }
                        : game.asking
                    }
                    busy={busy}
                    onPick={pickLatest}
                    onPass={() => answer(null)}
                    combat={
                      decision && question && COMBAT_KINDS.has(decision.kind) && !listOpen
                        ? {
                            kind: decision.kind,
                            heading:
                              decision.actedForSeat === mine?.seatNumber
                                ? (headingOf(decision) ?? headingFor(decision.kind))
                                : playingFor(board, decision.actedForSeat),
                            ...combatWords(decision.kind, board, board.seat),
                            // W-14: "All attack" selects; you then point.
                            onAll:
                              decision.options.some((o) => o.actionId === ALL_ATTACK) &&
                              joinable(decision).some((id) => !marked.includes(id))
                                ? selectAll
                                : null,
                            marked: marked.length,
                            canPass: question.canPass,
                            // Spec 0097, item 5 -- an attack or a block the rules
                            // refused: said here, where the player acted.
                            notice: game.notice ?? combatNote ?? decision.refused ?? null,
                          }
                        : null
                    }
                    cancel={
                      decision &&
                      question &&
                      // Spec 0175 (Decision 37): one "no", and Cancel only where legal.
                      actCancel(decision, cancelKind(decision) && question.canPass) &&
                      !listOpen
                        ? { ...cancelWords(decision.about), answer: question.cancel }
                        : null
                    }
                    onAnswer={answer}
                    countdown={countdown}
                    windowPaused={windowPaused}
                    onPauseWindow={pauseWindow}
                    onResolveAll={() => {
                      if (answer(null)) setResolveAll(new Set(board.stack.map((e) => e.id)));
                    }}
                    resting={restingNow}
                    onView={setViewer}
                    over={over}
                    onLeave={onLeave}
                    watching={game.watching}
                    watchers={game.watchers ?? []}
                    placing={
                      placingTriggers(decision) ? (answeredForYou ? "answering" : "asking") : null
                    }
                    discard={discardButton}
                    onDiscard={confirmDiscard}
                  />
                </CompanionContext.Provider>
              }
              overlay={(at, geometry) => {
                atRef.current = at;
                geometryRef.current = geometry;
                const aside =
                  casting && asideRun.current?.card === casting.id ? asideRun.current : null;
                // Spec 0072 -- their fan as drawn now; the casting card, first
                // seen, rises from the fan as it was drawn just before.
                const fan = { hidden: [] as Box[], shown: new Map<string, Box>() };
                for (const card of data.opponentHand) {
                  const box = at(card.id);
                  if (!box) continue;
                  if (card.shown) fan.shown.set(card.id, box);
                  else fan.hidden.push(box);
                }
                if (theirCast && theirOrigin && riseFrom.current?.id !== theirCast.id) {
                  riseFrom.current = {
                    id: theirCast.id,
                    glide: placeOf(theirOrigin, lastFan.current, geometry, at, theirCast.id),
                  };
                }
                lastFan.current = fan;
                return (
                  <>
                    {/* P11-C4 -- only once a roll has been made since the page opened. */}
                    {board && rollsSince(board, rollsBefore.current) && (
                      <KeptRollsOverlay
                        rolls={board.rolls ?? []}
                        stack={board.stack}
                        since={rollsBefore.current ?? Number.MAX_SAFE_INTEGER}
                        arrived={rollsArrived.current}
                        now={rollsNow}
                        at={at}
                        spot={stackSpotBoxes(geometry, 1)[0] ?? null}
                      />
                    )}
                    {/* Spec 0086 -- the crown, the initiative, emblems, the Ring,
                    energy's sparks and mana coming in, flying (flights.tsx);
                    and, when the turn becomes yours, the band of light. */}
                    {board && <KeptPlayerFlights board={board} />}
                    {board && <KeptTurnSweep board={turnOf(board)} geometry={geometry} />}
                    {board && (
                      <KeptManaBalls
                        payments={board.payments ?? NO_PAYMENTS}
                        at={at}
                        geometry={geometry}
                        ledger={balls.current}
                        onLanded={ballsLanded}
                        aside={aside}
                      />
                    )}
                    {aiming && (
                      <AimPointer
                        key={decision.decisionId}
                        geometry={geometry}
                        from={
                          aimCopy && at(aimCopy.id)
                            ? at(aimCopy.id)
                            : aimCard
                              ? castBox(geometry, aimCard)
                              : aimSource
                                ? at(aimSource.id)
                                : board?.stack[0]
                                  ? at(board.stack[0].id)
                                  : null
                        }
                        attach={aimAttach}
                      />
                    )}
                    {/* Spec 0179 (Decision 47 E1 A+, Decision 46 E6 C) -- one card, one
                      journey: the card cast (or cancelled) goes on as the SAME
                      element, keyed by its card, from its place to where it
                      went; never replaced by a second drawing. One list, so the
                      key carries the element from "being cast" to "on its way". */}
                    {[
                      ...(flight && !flight.hidden && flight.card.id !== casting?.id
                        ? [flight.card]
                        : []
                      )
                        .concat(departing && departing.id !== flight?.card.id ? [departing] : [])
                        .map((card) => {
                          const journey = flight && flight.card.id === card.id ? flight : null;
                          const onStack = journey
                            ? board?.stack.find((entry) => spellOf(entry, card.id))
                            : undefined;
                          return (
                            <CastingCard
                              key={card.id}
                              card={card}
                              geometry={geometry}
                              box={castBox(geometry, card)}
                              from={null}
                              owing={null}
                              artUrl={artUrl}
                              hiddenBy={
                                (journey ? journey.reveal : departingHidden)
                                  ? (board?.players.find((p) => p.seat === card.seat)?.name ??
                                    "Your opponent")
                                  : null
                              }
                              aside={asideRun.current?.card === card.id ? asideRun.current : null}
                              onAsideDone={asideDone}
                              going={!journey}
                              leave={
                                journey
                                  ? {
                                      key: journey.key,
                                      to:
                                        at(onStack?.id ?? flyingOnto ?? card.id) ??
                                        journey.spot ??
                                        null,
                                      reveal: journey.reveal,
                                      landing: flyingOnto !== null && !onStack,
                                      fromOffset: journey.from ?? null,
                                      x: onStack?.x,
                                      gone: goneTile(card, geometry),
                                      onDone: () => landFlight(journey.key),
                                    }
                                  : null
                              }
                            />
                          );
                        }),
                      casting && (
                        <CastingCard
                          key={casting.id}
                          card={casting}
                          geometry={geometry}
                          box={castBox(geometry, casting)}
                          from={
                            castFrom.current?.id === casting.id
                              ? castFrom.current.box
                              : ownPileRise(casting, geometry)
                          }
                          owing={castOwing}
                          cost={castCost}
                          paid={castPaid?.mana ?? null}
                          artUrl={artUrl}
                          hiddenBy={castingHiddenBy}
                          asking={decision?.decisionId ?? null}
                          theirs={
                            theirCast && riseFrom.current?.id === theirCast.id
                              ? riseFrom.current.glide
                              : null
                          }
                          onRisen={casting.id === freeCasting?.id ? freeRisen : undefined}
                          aside={aside}
                          onAsideDone={asideDone}
                        />
                      ),
                    ]}
                    {theirBack.current &&
                      (() => {
                        const going = theirBack.current;
                        const place = placeOf(going.origin, fan, geometry, at);
                        const own = going.backId ? at(going.backId) : null;
                        const shown = going.origin.shown ? at(going.origin.shown) : null;
                        return (
                          <CastingFlight
                            key={`back:${going.key}`}
                            card={going.card}
                            geometry={geometry}
                            box={castBox(geometry, going.card)}
                            to={null}
                            artUrl={artUrl}
                            hidden={!going.faceUp}
                            back={{
                              box: own ?? shown ?? place.box,
                              origin: place.origin,
                              // Into their hand it lands as the card there (the
                              // fan's new back, turning round on the way to face
                              // him as his backs do); into a pile, it shrinks and
                              // fades there, as a spell going to the stack.
                              opacity: going.origin.zone === "hand" ? 1 : 0.3,
                              turn: own !== null,
                            }}
                            onDone={() => {
                              if (theirBack.current?.key === going.key) theirBack.current = null;
                              setBackDone((n) => n + 1);
                            }}
                          />
                        );
                      })()}
                    {/* A hidden card going home (a cancelled cast seen as a back): its own drawing. */}
                    {flight?.hidden && (
                      <CastingFlight
                        key={flight.key}
                        card={flight.card}
                        geometry={geometry}
                        box={castBox(geometry, flight.card)}
                        to={at(flyingOnto ?? flight.card.id) ?? flight.spot ?? null}
                        gone={goneTile(flight.card, geometry)}
                        fromOffset={flight.from ?? null}
                        artUrl={artUrl}
                        onDone={() => landFlight(flight.key)}
                        hidden
                      />
                    )}
                    {/* Spec 0103, item 3 -- the replay's layer, over the table. */}
                    {replayNow && (
                      <ReplayLayer
                        key={replayNow.n}
                        pair={replayNow.pair}
                        playW={geometry.play.w}
                        artUrl={artUrl}
                        onProgress={replayRing}
                        onDone={() => setReplaying(null)}
                      />
                    )}
                    {/* Spec 0127 -- "End the game" refused by the game: the report window, until closed. */}
                    {awayRefusal && (
                      <RevealTray
                        reveal={awayRefusal}
                        geometry={geometry}
                        atTop={windowed}
                        artUrl={artUrl}
                        onClose={() => setGame((previous) => ({ ...previous, awayEnd: null }))}
                      />
                    )}
                    {/* P11-D6 -- reports gather while the table catches up, and open once it is live. */}
                    {reveal && !catching && !awayRefusal && (
                      <RevealTray
                        viewerSeat={board?.seat ?? 0}
                        replay={
                          replayOffered || (replayNow && replayNow.pair.key === reveal.key)
                            ? {
                                key: reveal.key,
                                offered: replayOffered,
                                playing: !!replayNow,
                                onReplay: startReplay,
                              }
                            : null
                        }
                        reveal={reveal}
                        who={acting}
                        whoOf={actingAs}
                        geometry={geometry}
                        atTop={windowed}
                        artUrl={artUrl}
                        onClose={() => closeReports(reveal)}
                        onEarlier={() => {
                          setChatOpen(true);
                          setLogAsk((n) => n + 1);
                        }}
                        drainMs={holdingWindow === reveal.key ? RESTART_HOLD_MS : null}
                      />
                    )}
                    {/* Amendment 22: every window shows a refusal, and who it answers for. */}
                    <WindowFacts.Provider
                      value={{
                        notice: game.notice,
                        actingFor:
                          decision && mine && decision.actedForSeat !== mine.seatNumber
                            ? playingFor(board, decision.actedForSeat)
                            : decision
                              ? voteLine(decision, board)
                              : null,
                      }}
                    >
                      {gameWindow(geometry)}
                    </WindowFacts.Provider>
                    {awayLong && !finished && (
                      // W-26 (Amendment 20): a game window beside their plate.
                      // Spec 0128 (owner 2026-11-29): in front of this player's
                      // own windows (the opening questions), so End the game can
                      // be pressed without answering first; Keep waiting puts it
                      // away and their question is in front again. Its own layer,
                      // placed as the table's top layer (.bf-top) is.
                      <div
                        className="gs-away-front"
                        style={{
                          width: geometry.play.w,
                          ["--rail-scale" as string]: String(geometry.height / 900),
                        }}
                      >
                        <AwayWindow
                          name={theirName}
                          face={
                            <Avatar
                              avatar={theirId ? avatarOf(lobby, theirId) : null}
                              size={PICTURE_M}
                              rank={theirId ? rankOf(lobby, theirId) : undefined}
                              noted
                            />
                          }
                          minutes={game.awayMinutes}
                          note={awayEndText(game.awayEnd, theirName, game.awayMinutes, started)}
                          sent={game.awayEnd === "SENT"}
                          started={started}
                          onWait={() => setKeptWaiting(goneSince)}
                          onEnd={() => {
                            setGame((previous) => ({ ...previous, awayEnd: null }));
                            socketRef.current?.endForAway();
                          }}
                        />
                      </div>
                    )}
                    {(() => {
                      // Spec 0173 (Decision 39) -- the card the other player is
                      // choosing for, ringed on this screen (only what the
                      // server says everyone can see; never a hidden card).
                      // Spec 0189 (Decision 57) -- red, theirs; none on a
                      // card shown on the stack (it wears its own outline) or
                      // on the card being cast (it shows big, floating).
                      const ring = board ? theirRing(game.asking, board) : null;
                      if (!ring) return null;
                      const { subject } = ring;
                      const box = at(subject);
                      return box ? (
                        <span
                          key={`their-ring-${subject}`}
                          className={`gs-asking-ring gs-their-ring${ring.theirs ? "" : " gs-their-ring-mine"}`}
                          data-subject={subject}
                          aria-hidden="true"
                          style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
                        />
                      ) : null;
                    })()}
                    {handOrder.map((id, i) => {
                      const box = at(id);
                      return box ? (
                        <span
                          key={id}
                          className="gs-hand-num"
                          aria-label={handNumberWords(i + 1)}
                          style={{ left: box.x + box.w / 2, top: box.y }}
                        >
                          {i + 1}
                        </span>
                      ) : null;
                    })}
                    {wrong &&
                      (() => {
                        // Spec 0176 (Decision 40) -- the reason, after the shake.
                        const box = at(wrong.objectId);
                        return box ? <WrongNote key={wrong.n} box={box} text={wrong.text} /> : null;
                      })()}
                    {nothing &&
                      nothing.objectId === selected &&
                      !offer &&
                      (() => {
                        const box = at(selected);
                        return box ? (
                          <NothingNote
                            key={nothing.n}
                            box={box}
                            text={nothing.text}
                            onDone={() => setNothing(null)}
                          />
                        ) : null;
                      })()}
                    {selected &&
                    (offer || why || (decision?.notNow?.[selected]?.length ?? 0) > 0) ? (
                      // Phase 9 W-16: one panel -- what it can do, cost first;
                      // what it can't do now, greyed with why; or, for a card
                      // that can't be played, the reason, until clicked away.
                      <ActionPopup
                        anchor={(() => {
                          // Spec 0173 (Decision 43) -- beside its card, like every window.
                          const box = at(selected);
                          const casting = castingAt(geometry);
                          return windowAsk({
                            subject: box
                              ? {
                                  id: selected,
                                  box,
                                  inHand: !!board?.hand.some((c) => c.id === selected),
                                }
                              : null,
                            question: null,
                            board,
                            geometry,
                            at,
                            casting,
                            extra: theirHand(),
                            choosable: false,
                          });
                        })()}
                        geometry={geometry}
                        name={objectName(selected)}
                        card={board ? cardOf(board, selected) : null}
                        artUrl={pictureUrl}
                        options={offer ?? []}
                        notNow={decision?.notNow?.[selected] ?? []}
                        why={why && why.objectId === selected ? why.text : null}
                        busy={busy}
                        onChoose={answer}
                        onInspect={() => setInspecting(selected)}
                        onClose={() => {
                          setSelected(null);
                          setOffer(null);
                          setWhy(null);
                        }}
                      />
                    ) : null}
                  </>
                );
              }}
            />
          ) : null}
          {/* Spec 0065 -- the mana vortex while the table is coming, and its
        burst played over the table once it is here (never holding it up). */}
          {vortex.show && (
            <LoadingRing
              words={
                finished
                  ? "The game is over."
                  : reconnecting
                    ? "Reconnecting to the game…"
                    : watching
                      ? SPECTATE_LOADING_WORDS
                      : match.status === "LAUNCHING"
                        ? "Setting up the table…"
                        : "Shuffling up and dealing…"
              }
              ready={vortex.ready}
              onDone={vortex.done}
            />
          )}

          {/* Spec 0170 (Standard 1, move 2) -- where the plate pop-outs draw (PopOut.tsx). */}
          <div className="gs-popouts" />
          {/* Spec 0234 (Decision 101 S2 A) -- the one hover note (ControlNote.tsx). */}
          <ControlNotes />
          <div className="gs-corner">
            {/* Spec 0067 (item 10, B) -- what a spectator is watching, and how
          to leave it, in one place: "Spectating Alice vs Bob · Stop". */}
            {watching && board && drawn && (
              <SpectatingChip
                names={[...board.players].sort((a, b) => a.seat - b.seat).map((p) => p.name)}
                onStop={onLeave}
              />
            )}
            {/* Spec 0065 (owner 2026-11-07): no logo in the corner; nothing
          replaces it. The game's state is still said to a screen reader. */}
            <p className="gs-status pa-visually-hidden" role="status">
              {finished
                ? updated
                  ? SERVER_UPDATE_WORDS
                  : "Game over."
                : match.status === "LAUNCHING"
                  ? game.decision
                    ? "Setting up the game. It needs an answer from you."
                    : "Starting the game."
                  : "The game is running."}
            </p>
          </div>

          {/* Owner 2026-10-21: the game's controls at the bottom left, where no
        card is drawn -- a gear (Bigger text, Join voice when the table has a channel, Concede,
        Abandon; spec 0035 took Stops out). The chat opens
        from its tab on the left edge, which pulses for a new message
        (owner 2026-10-28: no chat icon here). */}
          <div className="gs-dock-anchor" hidden={!drawn && !longLoad}>
            {/* Spec 0047 -- a spectator concedes nothing: they can only leave
          (the chip, top left) or, spec 0067, turn the table round. */}
            {watching ? (
              board && (
                <SwitchSides
                  from={board.players.find((p) => p.seat === board.seat)?.name ?? null}
                  onSwitch={switchSides}
                />
              )
            ) : (
              <KeptGameMenu
                match={match}
                report={reportGame}
                live={live && !finished}
                choices={decision ? decision.options.length - (question?.cancel ? 1 : 0) : null}
                listOpen={listOpen}
                onList={toggleList}
                concession={finished ? null : concessionText(game.concession)}
                bigger={bigger}
                onBigger={setBigger}
                opponent={board?.players.find((p) => p.seat !== mine?.seatNumber)?.name ?? null}
                onConcede={concede}
                voiceUrl={ownVoice(lobby, roomOf(lobby.rooms, me)?.roomId)?.url ?? null}
                voiceMode={ownVoice(lobby, roomOf(lobby.rooms, me)?.roomId)?.mode ?? null}
              />
            )}
          </div>

          {decision && question && quietMove && !answeredForYou && (
            <YourMoveSaid
              kind={decision.kind}
              heading={
                decision.actedForSeat === mine?.seatNumber
                  ? (headingOf(decision) ?? headingFor(decision.kind))
                  : playingFor(board, decision.actedForSeat)
              }
            />
          )}

          {inspecting && board && board.stack.some((entry) => entry.id === inspecting) && (
            <StackInspect
              board={board}
              id={inspecting}
              mySeat={mine?.seatNumber ?? null}
              artUrl={pictureUrl}
              onClose={() => setInspecting(null)}
            />
          )}

          {viewer && board && (
            <ZoneViewer
              board={board}
              seat={viewer.seat}
              zone={viewer.zone}
              mySeat={board.spectator ? -1 : board.seat}
              artUrl={pictureUrl}
              onZone={setViewer}
              onInspect={setInspecting}
              nameable={nameable}
              onName={nameCard}
              aimed={aimedInPiles}
              castable={viewerCastable}
              onCast={(id) => {
                // Spec 0106 Amendment 1 -- played from the viewer as from the
                // table (the same click), and the viewer gets out of the way.
                setViewer(null);
                pick(id);
              }}
              onClose={() => setViewer(null)}
            />
          )}

          {/* A stack object that has resolved is gone, and so is its close-up.
          After the zone viewer, so a card opened from it is on top
          (Phase 9 W-19: it opened behind the list). */}
          {inspecting && board && !inspecting.startsWith("stack:") && (
            <Inspect
              card={cardOf(board, inspecting)}
              name={objectName(inspecting)}
              costNow={cardOf(board, inspecting)?.costNow ?? null}
              artUrl={pictureUrl}
              board={board}
              mySeat={board.spectator ? -1 : board.seat}
              onClose={() => setInspecting(null)}
            />
          )}

          {/* A game that ended before the table was drawn: the result alone. */}
          {over && !over.aside && !drawn && (
            <ResultBanner over={over} sentence={sentence} onLeave={onLeave} onAside={null} />
          )}

          {/* Spec 0067 (checklist 5) -- a spectator reads the public play log,
        read-only: no chat, no box to type in. */}
          {drawn && board && (
            <KeptGameChat
              open={chatOpen}
              onToggle={setChatOpen}
              me={me}
              matchId={match.matchId}
              lines={playLog}
              players={board.players}
              mySeat={board.spectator ? -1 : board.seat}
              handCount={board.hand.length}
              logOnly={watching}
              onInspect={inspectFromLog}
              logAsk={logAsk}
              away={awayMark}
            />
          )}
        </section>
      </GemTone.Provider>
    </SeatsContext.Provider>
  );
}

/**
 * P11-C4 -- the overlay's parts, drawn again only when what they are given
 * changed: not for the board's own marks and ghosts coming and going. The
 * dice and the turn's sweep by what they show (the sweep by whose turn it
 * is); the flights and the mana balls on every new board, as before (each
 * compares the board with the last, or notes where the pool's mana is).
 */
const KeptRollsOverlay = memo(RollsOverlay, sameProps);
const KeptPlayerFlights = memo(PlayerFlights);
const KeptTurnSweep = memo(TurnSweep, sameProps);
const KeptManaBalls = memo(ManaBalls);
const NO_PAYMENTS: NonNullable<Snapshot["payments"]> = [];
/** P11-C4 -- the question's bar, drawn again only when what it shows changed. */

/** P11-C4 -- [next], or the set kept in [before] when it holds the same ids. */
function keptSet(before: { current: ReadonlySet<string> }, next: Set<string>): ReadonlySet<string> {
  const was = before.current;
  if (was.size === next.size && [...next].every((id) => was.has(id))) return was;
  before.current = next;
  return next;
}

/** P11-C4 -- what the turn's sweep reads from the board (turnBecameYours). */
function turnOf(board: Snapshot) {
  return {
    spectator: board.spectator === true,
    gameEpoch: board.gameEpoch,
    turn: board.turn,
    activeSeat: board.activeSeat,
    seat: board.seat,
  };
}

/** P11-C4 -- a roll has been made since this page opened ([since]: the newest before it). */
function rollsSince(board: Snapshot, since: number | null): boolean {
  const newest = since ?? Number.MAX_SAFE_INTEGER;
  return (board.rolls ?? []).some((roll) => roll.n > newest);
}

/** P11-C4 -- the table's notices, drawn again only when they changed. */
const KeptNoticeStack = memo(NoticeStack, sameProps);

/** P11-C4 -- the gear and its menu, drawn again only when what they show changed. */
const KeptGameMenu = memo(GameMenu, sameProps);

/** P11-C4 -- the chat and play log, drawn again only when what they show changed. */
const KeptGameChat = memo(GameChat, sameProps);

/**
 * Spec 0047 -- who sits where, for the plates' pictures: the match on the
 * screen, which a spectator has although the lobby holds no match of theirs.
 */
const SeatsContext = createContext<MatchView["participants"] | null>(null);

// --- helpers -----------------------------------------------------------------------

function nameOf(board: Snapshot | null, id: string): string {
  if (!board) return id;
  if (id.startsWith("player:")) {
    const seat = Number(id.slice("player:".length));
    return board.players.find((p) => p.seat === seat)?.name ?? "the other player";
  }
  const stackEntry = board.stack.find((entry) => entry.id === id);
  if (stackEntry) return stackEntry.name;
  const card = cardOf(board, id);
  if (!card) return "That card";
  return card.faceDown && !card.known ? "Face-down card" : card.name;
}

// --- the turn ladder ------------------------------------------------------------------

/** Spec 0034 (M2) — how long the gem takes to sweep to a new step, however far. */
const SWEEP_MS = paced(T[450]);
/** Spec 0034 (M4) — how long the steps dim at a new turn before the gem starts again. */
const HANDOFF_MS = paced(T[220]);
/** The ladder's row pitch: a 20px row and a 2px gap (game.css). */
const ROW_PX = 22;

/** P11-C4 -- what the step ladder reads from the board. */
interface LadderBoard {
  phase: string;
  turn: number;
  gameEpoch: number;
  activeSeat: number;
  spectator: boolean;
  /** A spectator's ladder names whose turn it is. */
  activeName: string | null;
  dayTime: Snapshot["dayTime"];
  /** Spec 0213 -- the steps skipped this turn, by their ladder label, with the note's words. */
  skipped: readonly SkippedRow[];
}

/** Spec 0213 (Decision 87, Canvas 36 Q5 3 A) -- a step skipped this turn, on the ladder. */
export interface SkippedRow {
  label: string;
  title: string;
  line: string;
}

/**
 * Spec 0213 -- the board's skipped steps as the ladder's rows: each step's
 * label (Forge's phase names fold into the eight, as STEPS says), "Upkeep
 * skipped" and, when the game named the card, "From Eon Hub: players skip
 * their upkeep steps." Never a step the board did not send.
 */
export function skippedRows(board: Pick<Snapshot, "skipped">): SkippedRow[] {
  const rows: SkippedRow[] = [];
  for (const s of board.skipped ?? []) {
    const label = STEPS.find((step) => step.phases.includes(s.step))?.label;
    if (!label || rows.some((r) => r.label === label)) continue;
    const says = s.says ? `${s.says.charAt(0).toLowerCase()}${s.says.slice(1)}` : null;
    rows.push({
      label,
      title: `${label} skipped`,
      line: s.from
        ? says
          ? `From ${s.from}: ${says}`
          : `From ${s.from}.`
        : "An effect skipped it this turn.",
    });
  }
  return rows;
}

function ladderOf(board: Snapshot): LadderBoard {
  return {
    phase: board.phase,
    turn: board.turn,
    gameEpoch: board.gameEpoch,
    activeSeat: board.activeSeat,
    spectator: board.spectator === true,
    activeName: board.players.find((p) => p.seat === board.activeSeat)?.name ?? null,
    dayTime: board.dayTime,
    skipped: skippedRows(board),
  };
}

/**
 * Spec 0030 — the turn's steps, top to bottom, between the plates. It
 * replaced the bar over the board. Spec 0034 — a gem for each step on a
 * rail (S1); the glowing gem sweeps to the step the game is in (M2), and
 * at a new turn the steps dim and it starts again from the top (M4).
 */
function StepLadderView({
  board,
  mySeat,
  watching = 0,
  watchers = [],
}: {
  board: LadderBoard;
  mySeat: number;
  /** Spec 0047 -- how many people are watching this game. */
  watching?: number;
  /** Spec 0067 -- who, by name: pointing at the count lists them. */
  watchers?: readonly string[];
}) {
  const target = STEPS.findIndex((step) => step.phases.includes(board.phase));
  // Spec 0170 -- the watching list is a pop-out (PopOut.tsx) placed from the
  // ladder's rectangle, opened by pointing at (or focusing) the pill.
  const [watchingOpen, setWatchingOpen] = useState(false);
  const pill = useRef<HTMLSpanElement | null>(null);
  // Spec 0213 -- the skipped step pointed at (mouse or pen), for its note.
  const [skipNote, setSkipNote] = useState<{ el: HTMLElement; row: SkippedRow } | null>(null);
  // Owner 2026-10-22: steps nobody stops at went by in one jump, and the
  // game felt fast-forwarded. The gem sweeps over every step passed, the
  // passed gems filling as it goes. It only shows; the game is never held
  // for it. `from`: where this sweep started; `still`: placed, not swept.
  const [shown, setShown] = useState({ index: target, from: target, still: true, dim: false });
  const was = useRef({ turn: board.turn, index: target, epoch: board.gameEpoch });
  // A hand-off under way: the step it sweeps to when it is done. A new
  // turn comes as several boards in quick succession (Untap, then Main 1),
  // and the later ones only move where the hand-off ends.
  const handoff = useRef<{ target: number; timers: number[] } | null>(null);
  useEffect(() => () => handoff.current?.timers.forEach((t) => window.clearTimeout(t)), []);
  useEffect(() => {
    const before = was.current;
    was.current = { turn: board.turn, index: target, epoch: board.gameEpoch };
    if (target < 0) return;
    if (handoff.current && board.turn >= before.turn) {
      handoff.current.target = target;
      return;
    }
    if (board.turn === before.turn && target >= before.index) {
      setShown((s) => ({ index: target, from: s.index, still: false, dim: false }));
      return;
    }
    if (board.turn > before.turn) {
      setShown((s) => ({ ...s, dim: true }));
      const run = { target, timers: [] as number[] };
      handoff.current = run;
      run.timers.push(
        window.setTimeout(
          () => setShown({ index: 0, from: 0, still: true, dim: false }),
          HANDOFF_MS,
        ),
        window.setTimeout(
          () => {
            handoff.current = null;
            setShown({ index: run.target, from: 0, still: false, dim: false });
          },
          HANDOFF_MS + paced(T[40]),
        ),
      );
      return;
    }
    // Spec 0089 (Q3 A) -- back up the same turn: an extra combat after the
    // second main phase (Relentless Assault). The gem glides back up to
    // Combat (its sweep), never jumps.
    if (board.turn === before.turn && board.gameEpoch === before.epoch && target < before.index) {
      setShown((s) => ({ index: target, from: s.index, still: false, dim: false }));
      return;
    }
    // An earlier turn (a restart): placed.
    handoff.current?.timers.forEach((t) => window.clearTimeout(t));
    handoff.current = null;
    setShown({ index: target, from: target, still: true, dim: false });
  }, [board.turn, board.gameEpoch, target]);
  const now = shown.index;
  const mine = board.activeSeat === mySeat;
  // Owner 2026-10-29: "Your turn" and "Opponent's turn", not a name --
  // except to a spectator (spec 0047), whose turn it is nobody's.
  // Spec 0169 (B1): "Your opponent's turn" (spec 0113, W1-351) did not fit
  // the head's line at 1920x1080 and was cut to "YOUR OPPONENT'S T" with no
  // sign; the approved words are back (Phase 12 Canvas 3, Decision 17).
  const whose = board.spectator
    ? board.activeName
      ? `${board.activeName}'s turn`
      : "Their turn"
    : mine
      ? "Your turn"
      : "Opponent's turn";
  const part = combatPart(board.phase);
  // The passed gems fill in order as the gem goes over them.
  const delayOf = (i: number) =>
    !shown.still && i > shown.from && i <= now && now > shown.from
      ? `${Math.round(((i - shown.from) / (now - shown.from)) * SWEEP_MS * 0.8)}ms`
      : undefined;
  return (
    <div className={`gs-ladder${shown.dim ? " gs-ladder-dim" : ""}`}>
      <div className="gs-ladder-head">
        {/* Phase 9 W-15: before the first turn there is no turn 0, and it
            is nobody's turn yet. */}
        {board.turn === 0 ? (
          <span className="gs-turn">Before the game</span>
        ) : (
          <span className="gs-turn" aria-label={`Turn ${board.turn}`}>
            Turn <Rolling className="gs-turn-value" value={String(board.turn)} />
            {board.dayTime && (
              <span className="gs-day"> · {board.dayTime === "night" ? "Night" : "Day"}</span>
            )}
            {/* §6.70 — after a restart, say which game this is, or "turn 1"
              reads as the game having gone backwards. */}
            {board.gameEpoch > 1 && (
              <span
                className="gs-day gs-game"
                {...noteAttrs(
                  `Game ${board.gameEpoch}`,
                  "The game was restarted. Turn 1 is this game's first turn.",
                )}
                data-game={board.gameEpoch}
              >
                {" "}
                (Game {board.gameEpoch})
              </span>
            )}
          </span>
        )}
        {board.turn > 0 && (
          <span className={`gs-whose${mine ? " gs-whose-mine" : ""}`}>
            {/* Spec 0086 (10 B) -- the words roll over with the number. */}
            <Rolling value={whose} />
          </span>
        )}
      </div>
      {/* Spec 0083 (14 C) -- the sun/moon medallion beside the ladder's steps
          (the head's words keep their room): turns over as day becomes night
          (or back), and stays as the mark of which it is. */}
      {board.dayTime && board.turn > 0 && <DayMedallion night={board.dayTime === "night"} />}
      {/* Spec 0047 -- players see how many are watching (spec 0067 item 2:
          a spectator no longer sees "You are watching"; the chip says it).
          Its own line, so whose turn it is keeps the head. Spec 0067 --
          pointing at it lists who. */}
      {!board.spectator && watching > 0 && (
        <span
          ref={pill}
          className="gs-watching"
          role="status"
          tabIndex={0}
          onMouseEnter={() => setWatchingOpen(true)}
          onMouseLeave={() => setWatchingOpen(false)}
          onFocus={() => setWatchingOpen(true)}
          onBlur={() => setWatchingOpen(false)}
          aria-label={
            watchers.length > 0
              ? `${capitalNumber(watching)} watching: ${andList(watchers)}`
              : `${capitalNumber(watching)} watching`
          }
        >
          {`${capitalNumber(watching)} watching`}
        </span>
      )}
      {/* Spec 0067 -- pointing at (or focusing) the pill opens who, beside
          the column over the table's edge, so the ladder stays readable. */}
      {!board.spectator && watching > 0 && watchers.length > 0 && watchingOpen && (
        <PopOut
          anchor={(pill.current?.offsetParent as HTMLElement | null) ?? pill.current}
          corner="top-right"
          dx={-(7.4 + 14)}
          dy={-40}
        >
          <div className="gs-watching-list" aria-hidden="true" data-testid="watching-list">
            <span className="gs-status-pointer gs-watching-pointer" />
            <p className="gs-watching-head">Watching</p>
            <ul>
              {watchers.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </div>
        </PopOut>
      )}
      {/* data-step: the step the game is IN; the highlight may still be
          walking towards it. */}
      <div className={`gs-steps-rail${shown.still ? " gs-steps-still" : ""}`}>
        <span
          className="gs-gem"
          aria-hidden="true"
          style={{
            transform: `translateY(${Math.max(0, now) * ROW_PX}px) rotate(45deg)`,
            visibility: now < 0 ? "hidden" : undefined,
          }}
        />
        <ol className="gs-steps" aria-label="Steps of the turn" data-step={STEPS[target]?.label}>
          {STEPS.map((step, i) => {
            const skip = board.skipped.find((r) => r.label === step.label);
            return (
              <li
                key={step.label}
                className={`gs-step${i === now ? " gs-step-now" : i < now ? " gs-step-past" : ""}${skip ? " gs-step-skipped" : ""}`}
                aria-current={i === now ? "step" : undefined}
                aria-label={skip ? `${skip.title}. ${skip.line}` : undefined}
                data-skipped={skip ? "" : undefined}
                style={{ transitionDelay: delayOf(i) }}
                {...(skip
                  ? {
                      onPointerEnter: (event: ReactPointerEvent<HTMLLIElement>) => {
                        if (event.pointerType === "touch") return;
                        setSkipNote({ el: event.currentTarget, row: skip });
                      },
                      onPointerLeave: () => setSkipNote(null),
                    }
                  : {})}
              >
                <span
                  className="gs-step-dot"
                  aria-hidden="true"
                  style={{ transitionDelay: delayOf(i) }}
                />
                <span className="gs-step-name">{step.label}</span>
                {/* Spec 0213 (Decision 87, Canvas 36 Q5 3 A) -- struck, with "Skipped". */}
                {skip && (
                  <span className="gs-step-skip" aria-hidden="true">
                    Skipped
                  </span>
                )}
                {i === now && i === target && part && !skip && (
                  <span className="gs-step-part">{part}</span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      {skipNote && board.skipped.some((r) => r.label === skipNote.row.label) && (
        // Beside the ladder over the table's edge (the rail is the screen's right edge), as
        // the watchers' list opens.
        <PopOut anchor={skipNote.el} corner="top-right" dx={-(7.4 + 14)} dy={-8}>
          <div className="bf-sigil-note gs-skip-note" role="tooltip" data-skip-note="">
            <span className="bf-sigil-note-words">
              <b>{skipNote.row.title}</b>
              <span>{skipNote.row.line}</span>
            </span>
          </div>
        </PopOut>
      )}
    </div>
  );
}

/** P11-C4 -- the ladder, drawn again only on a step, a turn or a watcher. */
const StepLadder = memo(StepLadderView, sameProps);

// --- the right-hand column ------------------------------------------------------------

/**
 * Spec 0081 -- a free spell's rise reports when it lands (CastingCard's
 * onRisen); in case nothing ever draws it, it goes on after this long (four
 * Glides) all the same.
 */
const FREE_RISE_CAP_MS = 1_800; // not paced: a limit (spec 0106)

/**
 * Spec 0110 -- how many stack entries the card being cast ([card]) waits
 * over: everything on the stack but its own spell (which is there already
 * once it is cast, while it lingers or settles), so its place stays the same
 * slot from the hand to the stack.
 */
export function stackUnder(
  board: { stack: readonly { source?: string | null; kind?: string }[] } | null | undefined,
  card: string,
): number {
  return (board?.stack ?? []).filter((entry) => !spellOf(entry, card)).length;
}

/**
 * Spec 0066 -- the stack object that IS the spell cast from this card: its
 * source is the card, and it is a spell -- not a trigger of the permanent
 * it became (Wasteland Strangler's "When it enters..." has the same
 * source), which rises from the card on the table instead.
 */
export function spellOf(entry: { source?: string | null; kind?: string }, card: string): boolean {
  return entry.source === card && (entry.kind ?? "spell") === "spell";
}

/**
 * Amendment 13 (item 2), spec 0066 item 1 -- the card whose spell is still on
 * its way to the stack, so its stack card (and its arrows) wait: a cast
 * card in the air -- yours, or the other player's turning over, held and
 * flying (a reveal flight) -- or lingering for its balls, or cast this very
 * frame (before its flight exists). Null for none. (A cancelled hidden cast
 * goes back to a hand: no stack card has it as its source.)
 */
/** Spec 0174 -- the longest `afterPaint` waits when no frame comes (a hidden tab). */
export const AFTER_PAINT_CAP_MS = 100; // not paced: a limit (spec 0106)

/**
 * Spec 0174 (Gate 7a E0 0.1) -- runs [then] once the frame being drawn now
 * has been painted: two animation frames (the first runs before that paint,
 * the second after it), or AFTER_PAINT_CAP_MS when no frame comes.
 */
export function afterPaint(then: () => void): void {
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    then();
  };
  window.setTimeout(once, AFTER_PAINT_CAP_MS);
  if (typeof window.requestAnimationFrame === "function")
    window.requestAnimationFrame(() => window.requestAnimationFrame(once));
}

/** Spec 0174 (E0 0.4) -- the questions that choose a modal spell's modes before it is cast. */
const ANNOUNCE_KINDS: ReadonlySet<string> = new Set(["chooseModeForAbility"]);

/**
 * Spec 0174 (Gate 7a E0 0.4) -- the spell in your hand a mode question is
 * about, before the game has made it a cast (no `casting` entry yet): the
 * card the worker names (`about.card`, spec 0173), a spell, in this hand.
 * Never a guess by name (PROTO-001), never another player's card.
 */
export function announcedFromHand(
  board: Snapshot | null,
  decision: Decision | null,
): SnapshotCard | null {
  if (!board || !decision || board.casting.length > 0 || board.spectator) return null;
  if (!ANNOUNCE_KINDS.has(decision.kind)) return null;
  const about = decision.about;
  if (!about || about.kind !== "spell" || !about.card) return null;
  return board.hand.find((card) => card.id === about.card) ?? null;
}

/**
 * Spec 0179 (Standard 5 items 3-4) -- the stack size every casting card is
 * placed for: the readable one, the stack's one size. (Spec 0174's `seenFor`
 * placed your own for the half size, over the stack it answered.)
 */
export const CAST_PLACE = STACK_READ_SCALE;

export function castOnItsWay(
  flight: { card: { id: string }; hidden: boolean; landed?: boolean } | null,
  lingering: string | null,
  lastCast: string | null,
  casting: string | null,
): string | null {
  // Spec 0174 (Gate 7a E0 0.1) -- landed: its stack card is shown, solid,
  // under it, for the frame before the flight goes.
  if (flight && !flight.hidden) return flight.landed ? null : flight.card.id;
  // (The other player's too, face down while its balls fly: spec 0066.)
  if (lingering !== null) return lingering;
  return lastCast !== null && lastCast !== casting ? lastCast : null;
}

/**
 * Spec 0216 (Phase 12 Decision 91 Q1 F5/F6) -- the graveyard or exile tile a
 * cast card's card went to, when the board puts it there: in a graveyard or
 * an exile the board lists, or moved there in this board. Its owner's side
 * of the table (`viewer` is this screen's seat, as castOrigin reads it); null
 * when the board puts it in neither (a cancelled cast going back to the hand).
 */
export function castGoneTile(card: SnapshotCard, board: Snapshot, geometry: Geometry): Box | null {
  const kept =
    board.graveyard.find((c) => c.id === card.id) ?? board.exile.find((c) => c.id === card.id);
  const move = (board.moves ?? []).find(
    (m) => m.card === card.id && (m.to.zone === "graveyard" || m.to.zone === "exile"),
  );
  const zone = kept
    ? board.graveyard.some((c) => c.id === card.id)
      ? "graveyard"
      : "exile"
    : (move?.to.zone as "graveyard" | "exile" | undefined);
  if (!zone) return null;
  const owner = kept?.seat ?? move?.to.seat ?? card.seat;
  const side = owner === board.seat ? "viewer" : "opponent";
  return boxAt(anchors(geometry)[`${side}:${zone}`], geometry);
}

/**
 * Spec 0216 (Phase 12 Decision 91 Q3 A) -- the combat act button's colour:
 * attack orange while choosing attackers, block blue while choosing blockers.
 */
export function combatTone(kind: string): "gs-act-attack" | "gs-act-block" {
  return kind === "declareAttackers" ? "gs-act-attack" : "gs-act-block";
}

/** Spec 0045 -- a library nearly empty ("low", 3 or fewer) or empty. */
export function libraryWarning(count: number): "low" | "empty" | null {
  return count === 0 ? "empty" : count <= 3 ? "low" : null;
}

/**
 * W-24 — the banner's words for a finished game. Spec 0056: a game the
 * server stopped under says so plainly, never a result and never "Game
 * over"; otherwise Forge's result, from the board when there is one.
 */
export function endingWords(
  match: MatchView,
  board: Snapshot | null,
  updated: boolean,
  sentence: string,
): { word: string; sub: string; turn: string } {
  if (updated) return { word: SERVER_UPDATE_TITLE, sub: SERVER_UPDATE_LINE, turn: "" };
  if (!board) return { word: "Game over", sub: sentence, turn: "" };
  return gameOverWords(
    board,
    board.spectator ? -1 : board.seat,
    match.outcome,
    match.status === "FAILED_RUNTIME",
  );
}

/** Spec 0113 (W1-287) -- a pile's size, said: "empty", "one card", "seven cards", "40 cards". */
export function pileWords(count: number): string {
  return count === 0 ? "empty" : countWords(count, "card");
}

/**
 * Spec 0113 (W1-307) -- who a plate is, said first: "Alice, you. It's your
 * turn and you can act." / "Bob, your opponent." / "Alice." (a spectator's).
 */
export function plateWords({
  name,
  who,
  active,
  priority,
}: {
  name: string;
  who: "you" | "opponent" | "player";
  active: boolean;
  priority: boolean;
}): string {
  const head =
    who === "you" ? `${name}, you.` : who === "opponent" ? `${name}, your opponent.` : `${name}.`;
  const subject = who === "you" ? "you" : "they";
  const turn =
    who === "you"
      ? "It's your turn"
      : who === "opponent"
        ? "It's their turn"
        : `It's ${name}'s turn`;
  const act = `${subject} can act`;
  if (active && priority) return `${head} ${turn} and ${act}.`;
  if (active) return `${head} ${turn}.`;
  if (priority) return `${head} ${capital(act)}.`;
  return head;
}

/**
 * Spec 0234 (Decision 101 S2 A) -- a graveyard or exile tile's note line: its
 * count in digits, how to look, and whether something there can be played.
 */
export function pileNote(count: number, playable: boolean): string {
  const look = count > 0 ? " Open it to look through them." : "";
  return `${countNote(count, "card")}.${look}${playable ? " You can play some of them from there." : ""}`;
}

/** Spec 0045 -- the warning in words; `whose` is null for your own library. */
export function libraryWords(count: number, whose: string | null): string | null {
  if (count === 0)
    return whose === null
      ? "Empty: you lose if you have to draw"
      : `Empty: ${whose} loses if they have to draw`;
  // Decision 102 (spec 0232; checked by spec 0234): "3 cards left", "2 cards left", "One card left".
  if (count <= 3)
    return `${capital(countWords(count, "card"))} left. Drawing from an empty library loses the game.`;
  return null;
}

/** Spec 0089 (Q1 A) -- what one plate plays at the end of the game, or null. */
interface PlateEnd {
  role: "lost" | "won";
  how: EndHow;
  /** When the end began (performance.now()), or -1: shown at once. */
  start: number;
}

function plateEnd(end: { ending: Ending; start: number } | null, seat: number): PlateEnd | null {
  if (!end) return null;
  const role = end.ending.loser === seat ? "lost" : end.ending.winner === seat ? "won" : null;
  return role ? { role, how: end.ending.how, start: end.start } : null;
}

/**
 * Spec 0089 (Q1 A) -- the result banner fades in once the plates have
 * played the end (BANNER_AT after it began); not clickable until it is in.
 * A click hurries it with everything else (A-00). `start` -1: at once.
 */
function EndEnter({ start, children }: { start: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [entering, setEntering] = useState(start >= 0);
  useHurry(ref, entering);
  useLayoutEffect(() => {
    const el = ref.current;
    if (start < 0 || !el || typeof el.animate !== "function") {
      setEntering(false);
      return undefined;
    }
    const wait = Math.max(0, BANNER_AT - (performance.now() - start));
    const animation = el.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: BANNER_MS,
      delay: wait,
      easing: EASE.cubicOut,
      fill: "backwards",
    });
    animation.onfinish = () => setEntering(false);
    animation.oncancel = () => setEntering(false);
    return () => {
      animation.onfinish = null;
      animation.oncancel = null;
    };
  }, [start]);
  return (
    <div
      ref={ref}
      className={`gs-over-enter${entering ? " gs-over-entering" : ""}`}
      data-entering={entering ? "true" : undefined}
    >
      {children}
    </div>
  );
}

/**
 * Spec 0089 (Q1 A) -- the plate's part in the end of the game, each a Web
 * Animation from the end's start (a click hurries it): the loser's shield
 * cracks apart and dims (poison: the ring closes and glows, the shield only
 * dims; a concession: it dims, nothing breaks), the loser's plate dims; the
 * winner's plate flares along its top edge, glows gold, its shield glows.
 * The end states are classes, so they stay (and simply show with reduce
 * motion); each animation holds the plate as it was until it starts.
 */
function usePlateEnd(
  end: PlateEnd | null,
  plate: { current: HTMLElement | null },
  shield: { current: HTMLElement | null },
  flare: { current: HTMLElement | null },
): void {
  useHurry(plate, end !== null && end.start >= 0);
  useLayoutEffect(() => {
    if (!end || end.start < 0) return;
    const el = plate.current;
    if (!el || typeof el.animate !== "function") return;
    const since = performance.now() - end.start;
    const at = (ms: number) => Math.max(0, ms - since);
    const life = shield.current;
    const play = (
      target: Element | null | undefined,
      frames: Keyframe[],
      delay: number,
      duration: number,
      easing = "linear",
    ) => target?.animate?.(frames, { duration, delay: at(delay), easing, fill: "backwards" });
    if (end.role === "lost") {
      const dim = dimAt(end.how);
      play(
        el,
        [{ filter: "brightness(1) saturate(1)" }, { filter: "brightness(0.58) saturate(0.35)" }],
        dim.plate,
        DIM_MS,
        EASE.cubicOut,
      );
      play(
        life?.querySelector(".gs-life-shield"),
        [{ filter: "grayscale(0) brightness(1)" }, { filter: "grayscale(0.85) brightness(0.55)" }],
        dim.shield,
        DIM_MS,
        EASE.cubicOut,
      );
      if (end.how === "life") {
        play(
          life?.querySelector(".gs-life-crack"),
          [{ opacity: 0 }, { opacity: 1 }],
          0,
          CRACK_IN_MS,
        );
        life
          ?.querySelectorAll(".gs-life-shard")
          .forEach((shard, i) => play(shard, shardFrames(i), BREAK_AT, BREAK_MS));
      }
      if (end.how === "poison")
        play(
          el.querySelector(".gs-poison"),
          [
            { filter: `drop-shadow(0 0 0 ${tint(COLOUR.green83, 0)})` },
            { filter: DROP.poisonClosed },
          ],
          BREAK_AT,
          T[400],
          EASE.cubicOut,
        );
      return;
    }
    // The winner: the light along the top edge, the plate's glow, the shield's.
    const width = el.offsetWidth || 216;
    play(flare.current, flareFrames(width), FLARE_AT, FLARE_MS);
    play(
      el,
      [
        {
          boxShadow: SHADOW.endPlate,
        },
        {
          boxShadow: SHADOW.seatWon,
        },
      ],
      FLARE_AT,
      GLOW_MS,
      EASE.cubicOut,
    );
    play(
      life?.querySelector(".gs-life-shield"),
      [{ filter: `drop-shadow(0 0 0 ${tint(COLOUR.gold87, 0)})` }, { filter: DROP.lifeShield2 }],
      FLARE_AT,
      GLOW_MS,
      EASE.cubicOut,
    );
    // Once per end: the plate plays it as it begins.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [end?.start, end?.role]);
}

/**
 * P11-C4 -- everything a plate reads from the board, worked out once per
 * board by the rail: the plate is drawn again only when one of these (or
 * one of its other props) changes, not on every board (a land tapping
 * elsewhere leaves both plates as they were).
 */
interface PlateFacts {
  spectator: boolean;
  active: boolean;
  priority: boolean;
  /** The stack entry in focus targets this player. */
  targeted: boolean;
  /**
   * Spec 0190 (Decision 62) -- whose that entry is, for its pointer's colour
   * above the life shield: "theirs" red, else gold (spec 0181's edges).
   */
  targetedBy: "mine" | "theirs";
  /** Spec 0100, item 4 -- this player's share of its divided damage. */
  targetShare: number | undefined;
  /** How many of this player's hand cards this viewer may see. */
  visibleHand: number;
  exiled: number;
  glows: ReturnType<typeof pileGlows>;
  libTop: SnapshotCard | null;
  known: readonly SnapshotCard[];
  /** The Curses on this player, each with the id of its trigger rising (if one is). */
  curses: readonly { card: SnapshotCard; glowing: string | null }[];
  /** Spec 0102 -- another player plays this turn: who, and the card that did it. */
  control: { by: number; name: string; from: SnapshotCard | null } | null;
  /** Spec 0086 -- the monarch's and the initiative's triggers on the stack. */
  holders: Snapshot["stack"];
  /** Spec 0086 (10 B) -- what says a turn began for this player. */
  turn: { gameEpoch: number; turn: number; activeSeat: number };
  /**
   * Spec 0125, item 2 -- a hit on this player stopped by "prevent the next N"
   * on this board: the damage wave's key and how much it stopped; else null.
   */
  preventSoaked: { key: string; prevented: number } | null;
  /** Spec 0185 -- who the plate's sigil notes are about, and to whom. */
  who: Who;
  /**
   * Spec 0215 (Decision 90, S3 A) -- this viewer's own sideboard, for the
   * Sideboard tile on its own plate; null on every other plate (the other
   * player's is never sent).
   */
  sideboard: readonly SnapshotCard[] | null;
  /** Spec 0215 (S2 B) -- this player's companion waiting beside the plate, seen by both. */
  companion: SnapshotCard | null;
}

function plateFacts(
  board: Snapshot,
  player: SnapshotPlayer,
  mine: boolean,
  stackFocus: string | null,
  stackHidden: string | null = null,
): PlateFacts {
  const seat = player.seat;
  // The stack entry in focus targets this player: their life total glows
  // (owner 2026-10-21), as a targeted card does on the board. Spec 0100,
  // item 9: the entry pointed at (the Board's focus), else the front one.
  // Spec 0190 -- never ahead of the table: not while its card is hidden on its way.
  const found = board.stack.find((e) => e.id === stackFocus) ?? board.stack[0];
  const focused = found && found.id !== stackHidden ? found : undefined;
  return {
    spectator: board.spectator === true,
    active: board.activeSeat === seat,
    priority: board.prioritySeat === seat,
    targeted: (focused?.targets ?? []).some((t) => "player" in t && t.player === seat),
    targetedBy:
      focused?.controller !== undefined &&
      focused.controller !== null &&
      focused.controller !== board.seat
        ? "theirs"
        : "mine",
    targetShare: focused?.shares?.[`player:${seat}`],
    visibleHand: board.otherHands.filter((card) => card.seat === seat).length,
    // Spec 0082 -- a spell prepared on a creature is drawn on it, not in the pile.
    exiled: exilePile(board).filter((card) => card.seat === seat).length,
    // Spec 0087 -- a tile glows gold while it holds a card someone may still
    // use from there (a suspended card, not playable yet, does not light it).
    glows: pileGlows(fanCards(board), mine ? "viewer" : "opponent"),
    // Spec 0088 (Q4 C) -- this library's top card, when the game lets this
    // viewer see it (public, or theirs to look at): small on the tile.
    libTop: (board.libraryTop ?? []).find((c) => c.seat === seat) ?? null,
    // Spec 0103, item 4 (Q4 A) -- the cards this viewer put on top of its own
    // library (sent to it alone), shown while it points at its Library tile.
    known:
      mine && !board.spectator
        ? (board.knownTop ?? []).filter((c) => (c.owner ?? c.seat) === seat)
        : [],
    curses: board.battlefield
      .filter((card) => card.attachedToPlayer === seat)
      .map((card) => ({
        card,
        glowing: board.stack.find((e) => e.kind === "trigger" && e.source === card.id)?.id ?? null,
      })),
    control:
      player.controlledBy === undefined
        ? null
        : {
            by: player.controlledBy,
            name:
              board.players.find((p) => p.seat === player.controlledBy)?.name ?? "another player",
            from: player.controlledFrom
              ? ([...board.graveyard, ...board.exile, ...board.battlefield].find(
                  (card) => card.id === player.controlledFrom,
                ) ?? null)
              : null,
          },
    holders: board.stack.filter((s) => s.from === "monarch" || s.from === "initiative"),
    turn: { gameEpoch: board.gameEpoch, turn: board.turn, activeSeat: board.activeSeat },
    preventSoaked: soakedOn(board, seat),
    who: plateWho(board, player, mine),
    sideboard: mine && !board.spectator && board.sideboard ? board.sideboard : null,
    companion: (board.companions ?? []).find((c) => (c.owner ?? c.seat) === seat) ?? null,
  };
}

/** Spec 0125 -- the hits on [seat] stopped by "prevent the next N" on this board, as one. */
function soakedOn(board: Snapshot, seat: number): { key: string; prevented: number } | null {
  const hits = (board.damage?.hits ?? []).filter(
    (h) => h.by === "prevent-next" && "player" in h.target && h.target.player === seat,
  );
  return hits.length > 0 && board.damage
    ? { key: board.damage.key, prevented: hits.reduce((n, h) => n + (h.prevented ?? 0), 0) }
    : null;
}

/** P11-C4 -- what the question (and W-14's selection) makes of a plate, as plain answers. */
function plateChoice(
  board: Snapshot,
  seat: number,
  question: Question | null,
  aim: ReadonlySet<string> | null | undefined,
  dealGems: ReadonlyMap<string, number> | null = null,
  dealable: ReadonlySet<string> | null = null,
): {
  choosable: boolean;
  chosenTarget: boolean;
  chosenGem: number | null;
  libTopChoosable: boolean;
  companionChoosable: boolean;
} {
  const id = `player:${seat}`;
  const libTop = (board.libraryTop ?? []).find((c) => c.seat === seat);
  const companion = (board.companions ?? []).find((c) => (c.owner ?? c.seat) === seat);
  const at = question?.chosen.indexOf(id) ?? -1;
  return {
    choosable: Boolean(question?.onBoard.has(id) || aim?.has(id) || dealable?.has(id)),
    chosenTarget: at >= 0,
    // Spec 0175 (Decision 36) -- its gold gem number (targets are numbered
    // first, choosing.ts); spec 0177 -- while dealing, the damage it takes.
    chosenGem: dealGems ? (dealGems.get(id) ?? null) : at >= 0 ? at + 1 : null,
    libTopChoosable: !!libTop && Boolean(question?.onBoard.has(libTop.id)),
    // Spec 0215 (S2 B) -- the companion's {3} is an option on its card.
    companionChoosable: !!companion && Boolean(question?.onBoard.has(companion.id)),
  };
}

/** Spec 0242 (Decision 105 S1 A) -- cards in hand: two cards, as the number beside it counts. */
function HandIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <g transform="rotate(-14 12 22)">
        <rect x="4" y="5" width="9" height="14" rx="1.5" />
      </g>
      <g transform="rotate(12 12 22)">
        <rect x="11" y="5" width="9" height="14" rx="1.5" />
      </g>
    </svg>
  );
}

/**
 * Spec 0120 (W-26) -- the pill under a player's name while their connection is
 * down or just back. Spec 0242: it shrinks to its room, as the name does
 * (spec 0041); beside the poison ring that room is smaller (game.css).
 */
function AwayPill({ link, poisoned }: { link: PlateLink; poisoned: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useFit(ref, `${link.word}${poisoned ? " beside the ring" : ""}`);
  return (
    <span ref={ref} className={`gs-seat-away${link.ok ? " gs-seat-away-ok" : ""}`}>
      {link.word}
    </span>
  );
}

function SeatBlockView({
  player,
  facts,
  mine,
  deciding = false,
  end = null,
  link = null,
  choosable,
  chosenTarget,
  chosenGem = null,
  libTopChoosable,
  companionChoosable = false,
  busy,
  onPick,
  onView,
}: {
  player: SnapshotPlayer;
  facts: PlateFacts;
  mine: boolean;
  /** Spec 0089 (Q1 A) -- this plate's part in the end of the game. */
  end?: PlateEnd | null;
  /** Spec 0120 (W-26's pill) -- this player's connection is down, or just back. */
  link?: PlateLink | null;
  /** W-25 — it is this player's move and you are waiting: the plate glows. */
  deciding?: boolean;
  /** The question (or W-14's selection) can point at this player. */
  choosable: boolean;
  /** Amendment 17: already chosen as a target of the spell being cast. */
  chosenTarget: boolean;
  /** Spec 0175 (Decision 36) -- that target's gold gem number. */
  chosenGem?: number | null;
  /** The library's top card on view can be chosen. */
  libTopChoosable: boolean;
  /** Spec 0215 -- the companion beside the plate can be paid for now. */
  companionChoosable?: boolean;
  busy: boolean;
  onPick: (id: string) => void;
  onView: (view: { seat: number; zone: ZoneName }) => void;
}) {
  const id = `player:${player.seat}`;
  const { active, priority, targeted, exiled, glows, libTop, known, spectator } = facts;
  // Spec 0013 (G1) — the player's own picture, beside their life total.
  const { lobby } = useLobbyConnection();
  const seats = useContext(SeatsContext) ?? lobby.match?.participants;
  const seatedAs = seats?.find((p) => p.seatNumber === player.seat)?.userId;
  const belt = holdsBelt(lobby, seatedAs);
  // Said to a screen reader only (owner 2026-10-28: the medallion shows
  // just the name and the Belt; the gold ring on the life says whose turn).
  // Spec 0067 -- a spectator is nobody's "you" or "opponent".
  // Spec 0092 -- who has priority is said here only: the dot under the name is gone.
  const said = plateWords({
    name: player.name,
    who: spectator ? "player" : mine ? "you" : "opponent",
    active,
    priority,
  });
  const [pointingLibrary, setPointingLibrary] = useState(false);
  // Spec 0215 (S3 A) -- once this game has shown your sideboard, its tile
  // stays (a wish can empty it; "0" then, not a plate that shrinks).
  const hadSideboard = useRef(false);
  if (facts.sideboard && facts.sideboard.length > 0) hadSideboard.current = true;
  const sideboardTile = mine && !spectator && hadSideboard.current;
  // Spec 0215 -- before the game (turn 0) a library may not be dealt yet: the
  // companion question comes before the opening hands, so "Empty: Pat loses if
  // they have to draw" would be untrue. No warning until the first turn.
  const libWarn = facts.turn.turn === 0 ? null : libraryWarning(player.libraryCount);
  // Spec 0234 -- the tiles' notes: "Your graveyard" / "Bob's graveyard".
  const whosePile = mine && !spectator ? "Your " : `${player.name}'s `;
  const firstBoard = useRef(true);
  useEffect(() => {
    firstBoard.current = false;
  });
  // Spec 0067, item 1 -- the life steps down at each blow of the fights
  // playing (lifeTicks), and settles on the board's when they end.
  // Spec 0077 -- every other life change steps too, and poison on its badge.
  const shown = useShownPlate(player.seat, player.life, poisonOf(player));
  const life = shown.life;
  const lifeRef = useRef<HTMLButtonElement>(null);
  // Spec 0086 (10 B) -- a turn begins for this player: the light runs along
  // the plate's top edge and the shield glows.
  const runRef = useRef<HTMLSpanElement>(null);
  usePlateLight(facts.turn, player.seat, runRef, lifeRef);
  // Spec 0089 (Q1 A) -- the end of the game, on this plate.
  const plateRef = useRef<HTMLDivElement>(null);
  const flareRef = useRef<HTMLSpanElement>(null);
  usePlateEnd(end, plateRef, lifeRef, flareRef);
  const broken = end?.role === "lost" && end.how === "life";
  const hitsSeen = useRef(shown.hits);
  useEffect(() => {
    if (shown.hits === hitsSeen.current) return;
    hitsSeen.current = shown.hits;
    const shield = lifeRef.current;
    if (!shield || typeof shield.animate !== "function" || reducedMotion()) return;
    // The canvas's A: a short red shake as the number drops.
    shield.animate(LIFE_HIT_FRAMES, { duration: LIFE_HIT_MS, easing: "ease-out" });
  }, [shown.hits]);
  return (
    // Spec 0029 — a raised plate: picture, name and Belt, life in a banner,
    // and a grid of tiles for the zones. Whose turn: the plate's top edge.
    <div
      ref={plateRef}
      className={`gs-seat gs-seat-${mine ? "viewer" : "opponent"}${active ? " gs-seat-active" : ""}${deciding ? " gs-seat-deciding" : ""}${end ? ` gs-seat-${end.role}` : ""}${link?.grey ? " gs-seat-dropped" : ""}${link?.glow ? " gs-seat-back" : ""}`}
      data-link={link ? link.word : undefined}
      data-seat={player.seat}
      data-end={end ? `${end.role}:${end.how}` : undefined}
      data-library={player.libraryCount}
      data-priority={priority ? "true" : undefined}
    >
      <span ref={runRef} className="gs-seat-run" aria-hidden="true" />
      {/* Spec 0100, item 6 (round 2 Q5 A) -- the Curses on this player. */}
      <CurseTabs curses={facts.curses} />
      {/* Spec 0185 (Decision 50 D6) -- the player sigils along the plate's top edge. */}
      <PlateSigils player={player} who={facts.who} onOpenKey={() => openStatusList(player.seat)} />
      {/* Spec 0102, item 2 (owner, missed Q7 A) -- another player plays this turn. */}
      {facts.control && <ControlChain control={facts.control} />}
      {/* Spec 0215 (Decision 90, S2 B) -- the companion waiting beside the plate. */}
      {facts.companion && (
        <CompanionCard
          card={facts.companion}
          mine={mine && !spectator}
          owner={player.name}
          choosable={companionChoosable}
          busy={busy}
          onPick={onPick}
        />
      )}
      {end?.role === "won" && <span ref={flareRef} className="gs-seat-flare" aria-hidden="true" />}
      <span className="pa-visually-hidden">
        {said} {life} life
        {shown.poison > 0 ? `, ${countWords(shown.poison, "poison counter")}` : ""}
        {(player.preventNext ?? 0) > 0 ? `, the next ${player.preventNext} damage prevented` : ""}
        {plateSaid(player.states, player.dungeonsCompleted)
          ? `, ${plateSaid(player.states, player.dungeonsCompleted)}`
          : ""}
        , {countWords(player.handCount, "card")} in hand, {countWords(player.libraryCount, "card")}{" "}
        in library, {countWords(player.graveyardCount, "card")} in graveyard and{" "}
        {countWords(exiled, "card")} in exile.
      </span>
      <div className="gs-seat-head">
        <span className="gs-life-face">
          {/* The lobby's gold, silver or bronze ring for a Hall place. */}
          <Avatar
            avatar={seatedAs ? avatarOf(lobby, seatedAs) : null}
            // Spec 0168 (Q3 A, Q5 A): M 56 at 1920x1080, growing with the table.
            size={inRail(PICTURE_M)}
            rank={seatedAs ? rankOf(lobby, seatedAs) : undefined}
            noted
          />
          {/* Spec 0120 -- the "dropped" sign on the picture while the connection is down. */}
          {link?.grey && (
            <span className="gs-seat-dropsign" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M9.5 14.5l-2.2 2.2a3 3 0 0 1-4.2-4.2l2.2-2.2M14.5 9.5l2.2-2.2a3 3 0 0 1 4.2 4.2l-2.2 2.2M9 3.5v2.5M3.5 9H6M15 20.5V18M20.5 15H18" />
              </svg>
            </span>
          )}
          {/* Spec 0086 (8) -- the crown on the monarch's face, the initiative on its corner. */}
          <FaceMarks
            seat={player.seat}
            designations={player.designations}
            stack={facts.holders}
            who={facts.who}
          />
        </span>
        <span className={`gs-seat-who${shown.poison > 0 ? " gs-seat-who-near" : ""}`}>
          {/* Spec 0041: 12 characters in full, smaller if need be. */}
          <FitName
            className="gs-seat-name"
            name={player.name}
            note={noteAttrs(player.name, mine && !spectator ? "That's you." : null)}
          />
          {/* Spec 0242 (Decision 105 S1 A) -- three lines at most, so the name stays on the plate.
              The second: this turn's counts (spec 0103: spells, life gained, a permanent left)
              or, while the game is paused and nothing changes, the connection's pill (spec 0120,
              answer 4: "Dropped", then "Away N min"; green "Catching up", "Back"). */}
          {link ? (
            <AwayPill link={link} poisoned={shown.poison > 0} />
          ) : (
            <ThisTurnCounts
              counts={player.thisTurn}
              name={player.name}
              mine={mine && !spectator}
              side={mine ? "viewer" : "opponent"}
            />
          )}
          {/* The third: what a spectator sees of the hand (spec 0047: how many cards it holds),
              then the Belt. Spec 0092 -- no priority dot: the name never moves as priority
              passes (the summary above says who has it). */}
          {(spectator || belt) && (
            <span className="gs-seat-marks">
              {spectator && (
                <span
                  className="gs-seat-hand"
                  {...noteAttrs("Hand", `${countNote(player.handCount, "card")} in hand.`)}
                >
                  <HandIcon />
                  {player.handCount}
                </span>
              )}
              {belt && (
                <BeltMark
                  note={noteAttrs(
                    "Champion's Belt",
                    `${mine && !spectator ? "You hold" : `${player.name} holds`} the Champion's Belt.`,
                  )}
                />
              )}
            </span>
          )}
        </span>
        <button
          type="button"
          ref={lifeRef}
          className={`gs-life${active ? " gs-life-active" : ""}${choosable ? " gs-choosable" : ""}${targeted ? " gs-targeted" : ""}${targeted && !chosenTarget && facts.targetedBy === "theirs" ? " gs-targeted-theirs" : ""}${chosenTarget ? " gs-chosen-target" : ""}${lifeIsLong(life) ? " gs-life-long" : ""}${broken ? " gs-life-broken" : ""}`}
          aria-label={`${player.name}, ${life} life${chosenTarget ? ", chosen as a target" : ""}${choosable ? ", can be chosen" : ""}`}
          data-life={life}
          data-object-id={id}
          data-choosable={choosable ? "true" : undefined}
          data-chosen-target={chosenTarget ? "true" : undefined}
          disabled={busy && choosable}
          onClick={() => onPick(id)}
        >
          {/* Spec 0089 (Q1 A) -- the shield itself (its picture), and, broken,
              its three pieces and the crack across them. */}
          <span className="gs-life-shield" aria-hidden="true">
            {broken &&
              SHARD_CLIPS.map((clip) => (
                <span key={clip} className="gs-life-shard" style={{ clipPath: clip }} />
              ))}
            {broken && (
              <svg className="gs-life-crack" viewBox="0 0 55 65" preserveAspectRatio="none">
                <g
                  fill="none"
                  stroke={COLOUR.orange96}
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M14 30 L22 27 L27 31 L33 25 L41 27" />
                  <path d="M27 31 L25 41 L29 50 L27 60" />
                  <path d="M22 27 L18 16 L20 8" />
                  <path d="M33 25 L38 14" />
                  <path d="M25 41 L16 47" />
                  <path d="M29 50 L37 54" />
                </g>
              </svg>
            )}
          </span>
          <span className="gs-life-n">{life}</span>
          {/* Spec 0190 (Decision 62, Canvas 18 D) -- a target of the stack item
              in focus, or one you have chosen: the pointer above the shield, in
              the item's owner's colour (one you chose is yours: gold). */}
          {(targeted || chosenTarget) && (
            <TargetPointer
              theirs={targeted && !chosenTarget && facts.targetedBy === "theirs"}
              share={targeted && !chosenTarget ? facts.targetShare : undefined}
            />
          )}
          {/* Spec 0175 (Decision 36) -- chosen: the gold gem, never a word tag. */}
          {/* Spec 0177 -- or, while damage is dealt, the damage it takes (orange). */}
          {chosenGem !== null ? (
            <PickGem n={chosenGem} />
          ) : (
            chosenTarget && (
              <span className="gs-life-target" aria-hidden="true">
                Target
              </span>
            )
          )}
        </button>
      </div>
      {/* Spec 0125, item 2 (A) -- "prevent the next N": the pale badge at the shield's lower right. */}
      <PreventBadge
        seat={player.seat}
        count={player.preventNext ?? 0}
        soaked={facts.preventSoaked}
        who={mine && !spectator ? "you" : player.name}
      />
      {/* Spec 0077 (A) -- poison: a round badge touching the shield's lower left. */}
      <PoisonBadge
        count={shown.poison}
        pulses={shown.poisonHits}
        closed={end?.role === "lost" && end.how === "poison"}
      />
      {/* Spec 0031 — the opponent's hand is drawn on the board, fanned down
          from the top edge; its count stays here for screen readers. */}
      {!mine && (
        <p className="pa-visually-hidden">
          {`${player.name}'s hand, ${pileWords(player.handCount)}${facts.visibleHand ? `, ${numberWord(facts.visibleHand)} visible to you` : ""}`}
        </p>
      )}
      <div className="gs-zones">
        {/* Spec 0045 -- gold when nearly empty, red when empty: a draw
            from an empty library loses the game (CR 704.5b). */}
        <div
          className={`gs-zone${libWarn ? ` gs-zone-${libWarn}` : ""}`}
          // Spec 0239 (G2) -- no note over the cards known on top: they open in
          // its place, and the count is on the tile. A warning still shows.
          {...(known.length > 0 && !libWarn
            ? {}
            : noteAttrs(
                `${whosePile}library`,
                (libWarn &&
                  libraryWords(player.libraryCount, mine && !spectator ? null : player.name)) ||
                  `${countNote(player.libraryCount, "card")}.`,
              ))}
          aria-label={`${player.name}'s library, ${pileWords(player.libraryCount)}${libWarn ? `. ${libraryWords(player.libraryCount, mine && !spectator ? null : player.name)}` : ""}`}
          data-warning={libWarn ?? undefined}
          data-zone-tile={`${mine ? "viewer" : "opponent"}:library`}
          onMouseEnter={mine && !spectator ? () => setPointingLibrary(true) : undefined}
          onMouseLeave={mine && !spectator ? () => setPointingLibrary(false) : undefined}
          // Spec 0239 (G22) -- the cards you know on top, by keyboard too.
          role={known.length > 0 ? "group" : undefined}
          tabIndex={known.length > 0 ? 0 : undefined}
          onFocus={known.length > 0 ? () => setPointingLibrary(true) : undefined}
          onBlur={known.length > 0 ? () => setPointingLibrary(false) : undefined}
        >
          <ZoneIcon zone="library" />
          <span className="gs-zone-n">{player.libraryCount}</span>
          <span className="gs-zone-key">
            {libWarn === "empty"
              ? libraryWords(0, mine && !spectator ? null : player.name)
              : "Library"}
          </span>
        </div>
        {pointingLibrary && <KnownTop cards={known} />}
        <LibraryTop
          card={libTop}
          owner={mine && !spectator ? "your" : `${player.name}'s`}
          choosable={libTopChoosable}
          busy={busy}
          quiet={firstBoard.current}
          onPick={onPick}
        />
        <button
          type="button"
          className={`gs-zone${glows.graveyard ? " gs-zone-playable" : ""}`}
          {...noteAttrs(`${whosePile}graveyard`, pileNote(player.graveyardCount, glows.graveyard))}
          aria-label={`${player.name}'s graveyard, ${pileWords(player.graveyardCount)}${glows.graveyard ? ", with cards that may be played from it" : ""}`}
          onClick={() => onView({ seat: player.seat, zone: "graveyard" })}
          data-zone-tile={`${mine ? "viewer" : "opponent"}:graveyard`}
          data-playable={glows.graveyard ? "true" : undefined}
          data-rise-from={`pile:${player.seat}:graveyard`}
        >
          <ZoneIcon zone="graveyard" />
          <span className="gs-zone-n">{player.graveyardCount}</span>
          <span className="gs-zone-key">Graveyard</span>
        </button>
        <button
          type="button"
          className={`gs-zone${glows.exile ? " gs-zone-playable" : ""}`}
          {...noteAttrs(`${whosePile}exile`, pileNote(exiled, glows.exile))}
          aria-label={`${player.name}'s exile, ${pileWords(exiled)}${glows.exile ? ", with cards that may be played from it" : ""}`}
          onClick={() => onView({ seat: player.seat, zone: "exile" })}
          data-zone-tile={`${mine ? "viewer" : "opponent"}:exile`}
          data-playable={glows.exile ? "true" : undefined}
          data-rise-from={`pile:${player.seat}:exile`}
        >
          <ZoneIcon zone="exile" />
          <span className="gs-zone-n">{exiled}</span>
          <span className="gs-zone-key">Exile</span>
        </button>
        {/* Spec 0215 (Decision 90, S3 A) -- your own sideboard's count, on your
            plate only; a click looks at it (nothing to choose). */}
        {sideboardTile && (
          <button
            type="button"
            className="gs-zone gs-zone-sideboard"
            {...noteAttrs(
              "Your sideboard",
              `${countNote(facts.sideboard?.length ?? 0, "card")}. Open it to look at them; nothing to choose.`,
            )}
            aria-label={`Your sideboard, ${pileWords(facts.sideboard?.length ?? 0)}`}
            onClick={() => onView({ seat: player.seat, zone: "sideboard" })}
            data-zone-tile="viewer:sideboard"
          >
            <span className="gs-zone-n">{facts.sideboard?.length ?? 0}</span>
            <span className="gs-zone-key">Sideboard</span>
            <span className="gs-zone-look" aria-hidden="true">
              look at them
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

/** P11-C4 -- a plate, drawn again only when what it shows changed. */
const SeatBlock = memo(SeatBlockView, sameProps);

/**
 * Spec 0215 (Phase 12 Decision 90, S2 B) -- a chosen companion waits face up
 * in its owner's command zone (CR 702.139a), drawn as a small card beside the
 * plate, seen by both players. While its owner may pay {3} to put it into
 * their hand (sorcery speed, the game's own option on its id), it glows gold
 * and a click pays; otherwise a click opens its close-up.
 */
function CompanionCard({
  card,
  mine,
  owner,
  choosable,
  busy,
  onPick,
}: {
  card: SnapshotCard;
  mine: boolean;
  owner: string;
  choosable: boolean;
  busy: boolean;
  onPick: (id: string) => void;
}) {
  const { artUrl, onInspect } = useContext(CompanionContext);
  const whose = mine ? "Your" : `${owner}'s`;
  return (
    <div className="gs-companion" data-companion={card.id}>
      <button
        type="button"
        className={`gs-companion-card${choosable ? " gs-castable" : ""}`}
        data-object-id={card.id}
        data-choosable={choosable ? "true" : undefined}
        disabled={busy && choosable}
        aria-label={`${whose} companion, ${card.name}${choosable ? ": pay 3 to put it into your hand" : ""}`}
        {...noteAttrs(
          card.name,
          `${whose} companion.${mine ? " Pay 3 mana to put it into your hand." : ""}`,
        )}
        onClick={() => (choosable ? onPick(card.id) : onInspect(card.id))}
      >
        {card.art ? (
          <img src={artUrl(card.art)} alt="" draggable={false} />
        ) : (
          <span className="gs-ztray-plain">
            <b>{card.name}</b>
          </span>
        )}
      </button>
      {/* Two short lines under a 64 px card: what it is, and (yours) its price. */}
      <span className="gs-companion-key" aria-hidden="true">
        Companion
        {mine && (
          <span className="gs-companion-pay">
            <ManaText text="Pay {3}" />
          </span>
        )}
      </span>
    </div>
  );
}

/**
 * Spec 0215 (Decision 90, S2 B) -- the sides with a companion waiting beside
 * their plate, and whether that plate has Curse tabs (which push it out):
 * the board keeps that side's column clear (companion.ts).
 */
export function companionSides(
  board: Pick<Snapshot, "seat" | "companions" | "battlefield">,
): Partial<Record<"viewer" | "opponent", { curses: boolean }>> {
  const out: Partial<Record<"viewer" | "opponent", { curses: boolean }>> = {};
  for (const card of board.companions ?? []) {
    const seat = card.owner ?? card.seat;
    out[seat === board.seat ? "viewer" : "opponent"] = {
      curses: board.battlefield.some((c) => c.attachedToPlayer === seat),
    };
  }
  return out;
}

/** Spec 0215 -- how a companion beside a plate draws its picture and opens its close-up. */
const CompanionContext = createContext<{
  artUrl: (art: string) => string;
  onInspect: (id: string) => void;
}>({ artUrl: (art) => art, onInspect: () => undefined });

/**
 * Spec 0100, item 6 (round 2 Q5 A) -- an Aura on a player (a Curse) stays
 * among its controller's cards; a small mirror picture tab of it unfolds on
 * the left of the cursed player's plate (0085's held-card tab look), and a
 * gold thread runs once from the card to the tab (about 1 s, then fades).
 * When a trigger from that card rises, the tab glows with it. Several
 * Curses, several tabs. Nothing here is a card on view: the card is on the
 * table; the tab is its mirror (no object id, nothing to click).
 */
function CurseTabs({ curses }: { curses: PlateFacts["curses"] }) {
  if (curses.length === 0) return null;
  return (
    <span className="gs-curse-tabs" data-curses={curses.length}>
      {curses.map(({ card, glowing }) => (
        <CurseTab key={card.id} card={card} glowing={glowing} />
      ))}
    </span>
  );
}

/** Spec 0222 -- a Curse's thread (game.css `.gs-curse-thread`, 1.2s at the table's pace). */
const CURSE_THREAD_MS = paced(T[1200]);

function CurseTab({ card, glowing }: { card: SnapshotCard; glowing: string | null }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [thread, setThread] = useState<string | null>(null);
  // Spec 0222 (F-LAY-14) -- gone in its time, whether or not its animation ran.
  useGoneAfter(thread, CURSE_THREAD_MS, setThread);
  // It unfolds once, as the Curse arrives, and the thread runs once.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== "function" || reducedMotion()) return undefined;
    const open = el.animate(
      [
        { transform: "scaleX(0)", opacity: 0 },
        { transform: "scaleX(1)", opacity: 1 },
      ],
      {
        duration: paced(T[300]),
        easing: "ease-out",
      },
    );
    // The thread, in the tab column's own units (the rail may be scaled):
    // from the Curse's card on the table to the middle of the tab.
    const from = document.querySelector(`.bf-board [data-object-id="${card.id}"]`);
    const box = el.parentElement;
    const a = from?.getBoundingClientRect();
    const c = box?.getBoundingClientRect();
    if (a && c && box && a.width > 0 && box.offsetWidth > 0) {
      const k = c.width / box.offsetWidth || 1;
      const sx = (a.x + a.width / 2 - c.x) / k;
      const sy = (a.y + a.height - c.y) / k;
      const ex = el.offsetLeft + el.offsetWidth / 2;
      const ey = el.offsetTop + el.offsetHeight / 2;
      setThread(
        `M${sx.toFixed(1)} ${sy.toFixed(1)} C ${sx.toFixed(1)} ${((sy + ey) / 2).toFixed(1)}, ${(ex - 160).toFixed(1)} ${(ey - 160).toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`,
      );
    }
    return () => open.cancel();
  }, [card.id]);
  // The tab glows as a trigger from its card rises.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!glowing || !el || typeof el.animate !== "function" || reducedMotion()) return undefined;
    const glow = el.animate(
      [
        { boxShadow: SHADOW.curseTab },
        { boxShadow: SHADOW.triggerTabGlow, offset: 0.5 },
        { boxShadow: SHADOW.curseTab },
      ],
      { duration: paced(T[600]), easing: "ease-in-out" },
    );
    return () => glow.cancel();
  }, [glowing]);
  return (
    <>
      <span
        ref={ref}
        className={`gs-curse-tab${glowing ? " gs-curse-tab-glow" : ""}`}
        data-curse={card.id}
        data-glowing={glowing ? "true" : undefined}
        {...noteAttrs(card.name, "A Curse on this player.")}
      >
        <span
          className="gs-curse-pic"
          style={card.art ? { backgroundImage: `url(${pictureUrl(card.art)})` } : undefined}
        />
        <span className="gs-curse-name">{card.name}</span>
      </span>
      {thread && (
        <svg
          className="gs-curse-thread"
          data-thread-of={card.id}
          aria-hidden="true"
          onAnimationEnd={() => setThread(null)}
        >
          <path d={thread} className="gs-curse-thread-glow" />
          <path d={thread} className="gs-curse-thread-core" pathLength={1} />
        </svg>
      )}
    </>
  );
}

/** Spec 0029 — the zone tiles' icons; the word is beside them (and read aloud). */
/** Spec 0031 — the owner's pictures, drawn faded behind each tile's count. */
const ZONE_ART = { library: libraryArt, graveyard: graveyardArt, exile: exileArt };

function ZoneIconView({ zone }: { zone: keyof typeof ZONE_ART }) {
  return <img className="gs-zone-art" src={ZONE_ART[zone]} alt="" draggable={false} />;
}

const ZoneIcon = memo(ZoneIconView);

/** Spec 0034 (B2, Seal) — the act button's coin: what pressing it does, as a picture. */
const EMBLEM = {
  next: "M5 12h14M13 6l6 6-6 6",
  end: "M5 6l6 6-6 6M12 6l6 6-6 6",
  resolve: "M12 4v11M7 10l5 5 5-5M6 20h12",
  sword: "M14.5 17.5L4 7V4h3l10.5 10.5M13 19l6-6M16 16l4 4",
  shield: "M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z",
  cancel: CLOSE_PATH,
  wait: "M7 4h10M7 20h10M8 4c0 5 8 5 8 8s-8 3-8 8M16 4c0 5-8 5-8 8s8 3 8 8",
  flag: "M6 21V4M6 4h11l-2.5 4L17 12H6",
  ask: "M12 19V6M6 11l6-6 6 6",
  leave: "M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3",
  // Amendment 13 (item 1) -- the countdown's pause, and resolving when paused.
  pause: "M9 5v14M15 5v14",
  play: "M8 5l11 7-11 7z",
} as const;

function passEmblem(word: string): keyof typeof EMBLEM {
  if (word === "Resolve") return "resolve";
  if (word === "End turn") return "end";
  if (word === "To blocks") return "shield";
  if (word === "To damage") return "sword";
  return "next";
}

/**
 * The coin; with `seconds`, the countdown's seconds inside a gold ring
 * that empties once over the response window (it starts when the
 * countdown button appears, as the countdown does).
 */
function CoinView({ emblem, seconds }: { emblem: keyof typeof EMBLEM; seconds?: number }) {
  if (seconds !== undefined) {
    return (
      <span className="gs-coin gs-coin-timer" aria-hidden="true">
        <svg className="gs-coin-dial" viewBox="0 0 46 46" width="46" height="46">
          <circle
            className="gs-coin-ring"
            cx="23"
            cy="23"
            r="20"
            pathLength={100}
            style={{ animationDuration: `${RESPONSE_WINDOW_MS}ms` }}
          />
        </svg>
        {/* Amendment 13 (item 1) -- a pause sign in the circle; the seconds
            are in the words beside it. */}
        <svg className="gs-coin-pause" viewBox="0 0 24 24" width="22" height="22">
          <path d={EMBLEM.pause} />
        </svg>
      </span>
    );
  }
  return (
    <span className="gs-coin" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="22" height="22">
        <path d={EMBLEM[emblem]} />
      </svg>
    </span>
  );
}

/** P11-C4 -- the act button's coin, drawn again only when it changes. */
export const Coin = memo(CoinView);

/** Spec 0002 — how long nobody must be asked before the rail says "Resolving…". */
const RESOLVING_AFTER_MS = T[500]; // not paced: a wait (spec 0106)

/**
 * Spec 0002 — true once nobody has been asked for [RESOLVING_AFTER_MS]:
 * questions follow each other in milliseconds, and saying "Resolving…"
 * for each gap would flicker.
 */
function useResolving(asking: { seat: number | null } | null): boolean {
  const nobody = asking !== null && asking.seat === null;
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    setQuiet(false);
    if (!nobody) return undefined;
    const timer = setTimeout(() => setQuiet(true), RESOLVING_AFTER_MS);
    return () => clearTimeout(timer);
  }, [nobody]);
  return nobody && quiet;
}

/**
 * P11-D6 (spec 0119, owner decision 5 Q3 A) -- the act button while the table
 * catches up: "Catching up… / Tap to skip", a fast-forward sign with a gold
 * ring turning round it, a thin gold bar filling (canvas catchup-1119.html,
 * "Q3" option A). The button itself skips, as a click on the table does.
 */
function CatchUpAct({ progress, onSkip }: { progress: number; onSkip: () => void }) {
  return (
    <button
      type="button"
      className="gs-waiting gs-catchup"
      aria-label="Catching up. Tap to skip"
      data-catching-up="true"
      onClick={onSkip}
    >
      <span className="gs-coin" aria-hidden="true">
        <svg className="gs-catchup-ff" viewBox="0 0 24 24" width="26" height="26">
          <path d="M3.5 6.2 L11.5 12 L3.5 17.8 Z M12 6.2 L20 12 L12 17.8 Z" />
        </svg>
        <svg className="gs-catchup-ring" viewBox="0 0 56 56">
          <circle cx="28" cy="28" r="25" />
        </svg>
      </span>
      <span className="gs-act-text">
        <span className="gs-waiting-name">Catching up…</span>
        <span className="gs-waiting-sub">Tap to skip</span>
      </span>
      <span className="gs-catchup-bar" aria-hidden="true">
        <i style={{ width: `${Math.round(progress * 100)}%` }} />
      </span>
    </button>
  );
}

/** Spec 0120 (canvas "Q1", 5.2 s) -- a move tried while paused: the card's little shake. */
const PAUSE_SHAKE_MS = T[360]; // not paced: a reply to a click
const PAUSE_SHAKE_FRAMES: Keyframe[] = [
  { transform: "translateX(0)" },
  { transform: `translateX(${SPACE.n5}px)` },
  { transform: `translateX(${SPACE[5]}px)` },
  { transform: `translateX(${SPACE.n3}px)` },
  { transform: "translateX(0)" },
];

/** Spec 0058, item 5 -- how long the act button holds its last state when nothing is asked. */
export const STEADY_MS = T[400]; // not paced: a wait (spec 0106)
/** Spec 0058, item 5 -- while triggers go on the stack, the gaps between their questions. */
export const PLACING_QUIET_MS = T[1500]; // not paced: a wait (spec 0106)
const PLACING_KINDS = new Set(["chooseTargetsFor", "confirmTrigger", "chooseModeForAbility"]);

/**
 * Spec 0058, item 5 -- a question asked while the game puts triggers on the
 * stack: their order, or a trigger's target, "use it?" or mode (each is
 * chosen as it goes on the stack, rule 603.3d).
 */
export function placingTriggers(decision: Decision | null): boolean {
  if (!decision) return false;
  if (decision.kind === "orderSimultaneousAbilities") return true;
  return PLACING_KINDS.has(decision.kind) && decision.about?.kind === "trigger";
}

/**
 * Spec 0058, item 5 -- the act button, steady. Each trigger going on the
 * stack is its own question; between them nothing is asked for a moment,
 * and the button cycled through several labels in a second and a half.
 * So: while [placing] (a trigger question the page answers itself), and in
 * the quiet after one, it says "One moment · Putting triggers on the stack";
 * any other quiet moment shows the last button, unclickable, for
 * [STEADY_MS] -- then what is true now.
 */
export function useSteadyAct(
  act: ReactNode,
  quiet: boolean,
  placing: "answering" | "asking" | null,
): ReactNode {
  const live = useRef<ReactNode>(null);
  const wasPlacing = useRef(false);
  const [since, setSince] = useState<number | null>(null);
  const [, setTick] = useState(0);
  if (!quiet) {
    live.current = act;
    wasPlacing.current = placing !== null;
  }
  useEffect(() => {
    if (!quiet) {
      setSince(null);
      return undefined;
    }
    setSince(Date.now());
    const timer = setTimeout(
      () => setTick((n) => n + 1),
      wasPlacing.current ? PLACING_QUIET_MS : STEADY_MS,
    );
    return () => clearTimeout(timer);
  }, [quiet]);
  const placingNode = (
    <div className="gs-waiting gs-waiting-placing" role="status">
      <Coin emblem="wait" />
      <span className="gs-act-text">
        <span className="gs-waiting-word">One moment</span>
        <span className="gs-waiting-sub">Putting triggers on the stack</span>
      </span>
    </div>
  );
  // A trigger question the page answers itself: no button of its own.
  if (!quiet) return placing === "answering" ? placingNode : act;
  const held = since === null ? 0 : Date.now() - since;
  if (wasPlacing.current && held < PLACING_QUIET_MS) return placingNode;
  if (live.current && held < STEADY_MS) {
    return (
      // A disabled fieldset: every button in it is disabled, clicked or not.
      <fieldset className="gs-act-held" disabled aria-hidden="true">
        {live.current}
      </fieldset>
    );
  }
  return act;
}

/**
 * Spec 0097, item 2 -- the viewer's own turn being passed for them, from the
 * board: only while it is still that turn and theirs. Null otherwise (a
 * spectator never).
 */
export function passingOf(board: Snapshot, mySeat: number): SnapshotPassing | null {
  const passing = board.passing;
  if (!passing || board.spectator) return null;
  return passing.turn === board.turn && board.activeSeat === mySeat ? passing : null;
}

/**
 * Spec 0124 (Q2 "Bob's move") -- the other player is acting during your turn:
 * they are being asked something, or something is on the stack (theirs, or
 * a trigger resolving). "Passing" then gives way to the waiting line.
 */
export function othersMove(
  board: Snapshot,
  mySeat: number,
  asking: { seat: number | null } | null,
): boolean {
  return board.stack.length > 0 || (asking?.seat != null && asking.seat !== mySeat);
}

/**
 * Spec 0061, item 3 (owner's way "a") -- the act button while discarding to
 * hand size: grey until the cards are picked ("Discard one · Click a card to
 * pick it"), then red and naming them ("Discard Elvish Warrior"); only it
 * discards.
 */
export function DiscardAct({
  discard,
  busy,
  onDiscard,
}: {
  discard: { heading: string; word: string; sub: string; ready: boolean };
  busy: boolean;
  onDiscard?: (() => void) | undefined;
}) {
  return (
    <div className="gs-act-group gs-discard" data-kind={DISCARD_KIND}>
      <h2 className="gs-question-title pa-visually-hidden">{discard.heading}</h2>
      <button
        type="button"
        className={`gs-act gs-act-discard${discard.ready ? "" : " gs-act-discard-idle"}`}
        disabled={busy || !discard.ready}
        onClick={onDiscard}
        aria-label={`${discard.word}. ${discard.sub}`}
      >
        <Coin emblem="cancel" />
        <span className="gs-act-text">
          <span className="gs-act-word">{discard.word}</span>
          <span className="gs-act-sub">{discard.sub}</span>
        </span>
      </button>
    </div>
  );
}

/** Spec 0002 — the last seat the server said was asked. */
function useLastAsked(asking: { seat: number | null } | null): number | null {
  const [last, setLast] = useState<number | null>(null);
  const seat = asking?.seat ?? null;
  useEffect(() => {
    if (seat !== null) setLast(seat);
  }, [seat]);
  return seat ?? last;
}

export function Rail({
  catchingUp = null,
  link = () => null,
  pauseAct = null,
  end = null,
  board,
  question,
  refused = null,
  aim = null,
  dealGems = null,
  dealable = null,
  actingSeat = null,
  mySeat,
  asking,
  busy,
  onPick,
  onPass,
  combat,
  cancel,
  onAnswer,
  countdown,
  windowPaused = false,
  onPauseWindow,
  onResolveAll,
  onView,
  over,
  onLeave,
  watching = 0,
  watchers = [],
  placing = null,
  discard = null,
  onDiscard,
  stackFocus = null,
  stackHidden = null,
  resting = false,
}: {
  /** P11-D6 (spec 0119, Q3 A) -- catching up after a stall: the sign, how far, and a skip. */
  catchingUp?: { progress: number; onSkip: () => void } | null;
  /** Spec 0105 -- the top of the stack is resting (nobody can answer it), its card landed here. */
  resting?: boolean;
  /** Spec 0100, item 9 -- the stack entry whose beams show (the Board's focus). */
  stackFocus?: string | null;
  /** Spec 0190 -- the stack card still hidden on its way: its target's pointer waits (HID-005). */
  stackHidden?: string | null;
  board: Snapshot;
  question: Question | null;
  /**
   * Spec 0206 -- why the game took back the spell just cast (a "must target
   * ... if able" rule broken): on your next priority, in the combat button's
   * note (spec 0097's refusal, the same look).
   */
  refused?: string | null;
  /** W-14 -- what the selected creatures can be pointed at. */
  aim?: ReadonlySet<string> | null;
  /** Spec 0177 -- dealing damage: the points each life total has (orange gems). */
  dealGems?: ReadonlyMap<string, number> | null;
  /** Spec 0177 -- dealing damage: the life totals a click gives a point to. */
  dealable?: ReadonlySet<string> | null;
  /** Spec 0120 -- each seat's plate while its connection is down or just back (W-26's pill). */
  link?: (seat: number) => PlateLink | null;
  /** Spec 0120 -- the act button while the game is paused (pause.tsx PauseAct), or null. */
  pauseAct?: ReactNode;
  /** Amendment 12 -- the seat whose action the open tray reports: it glows. */
  actingSeat?: number | null;
  mySeat: number;
  /** Spec 0002 — who the server says is being asked; null before it says. */
  asking: { seat: number | null } | null;
  busy: boolean;
  onPick: (id: string) => void;
  onPass: () => void;
  /** Declaring attackers or blockers: the act button is the combat button. */
  combat: CombatButton | null;
  /** A question whose "no" backs out (a target, a payment): what Cancel
   * says, and the answer it sends (null: a pass; Amendment 17: a target
   * question's own cancel, since there a pass can mean "no more"). */
  cancel: { word: string; sub: string; answer: string | null } | null;
  onAnswer: (actionId: string | null) => void;
  /** Spec 0005 — seconds left in a response window, or null when none is counting. */
  countdown: number | null;
  /** Amendment 13 (item 1) -- your own spell's countdown, paused by you. */
  windowPaused?: boolean;
  onPauseWindow?: () => void;
  /** Spec 0043 — "Let it all resolve": pass until the stack empties or grows. */
  onResolveAll: () => void;
  onView: (view: { seat: number; zone: ZoneName }) => void;
  /**
   * The game is over (W-24): who won and why, for the column; `aside`
   * once the banner is put away, when the button here leaves instead.
   */
  over: GameOver | null;
  /** Spec 0089 (Q1 A) -- the end of the game as the plates play it, once it may begin. */
  end?: { ending: Ending; start: number } | null;
  onLeave: () => void;
  /** Spec 0047 — how many people are watching. */
  watching?: number;
  /** Spec 0067 — who is watching, by name. */
  watchers?: readonly string[];
  /**
   * Spec 0058, item 5 -- the game is putting triggers on the stack: a
   * question about one the page answers itself, or the gap after one.
   */
  placing?: "answering" | "asking" | null;
  /** Spec 0061, item 3 -- discarding to hand size: what the button says, and whether it can. */
  discard?: { heading: string; word: string; sub: string; ready: boolean } | null;
  onDiscard?: () => void;
}) {
  const me = board.players.find((p) => p.seat === mySeat);
  const them = board.players.find((p) => p.seat !== mySeat);
  const top = board.stack[0];
  const resolving = useResolving(asking);
  const lastAsked = useLastAsked(asking);
  const myPriority = question?.context === "priority";
  const words = passWords(board, mySeat);
  // Spec 0097, item 2 (owner: A) -- your own turn passing for you, nothing
  // you can play: the act button says why, during that turn only (a step
  // moving on to the next turn takes it away before the next board does).
  // Spec 0124 (owner 2026-11-27, Q2 "Bob's move") -- while the other player
  // acts during it (being asked, or anything on the stack), the normal
  // waiting line ("Bob's move"); "Passing" is back once the stack is empty.
  const passing =
    !over && !combat && !cancel && !myPriority && !question && !othersMove(board, mySeat, asking)
      ? passingOf(board, mySeat)
      : null;
  // W-25 — whose move it is, when nothing is asked of you; their corner glows.
  const waiting =
    !over && !combat && !cancel && !myPriority && !question && !passing
      ? waitingLine(board, board.spectator ? -1 : mySeat, asking, lastAsked, resolving, resting)
      : null;
  const act = over?.aside ? (
    // W-24 — the banner put away to look at the board: this leaves.
    <div className="gs-act-group">
      <button type="button" className="gs-act gs-act-leave" onClick={onLeave}>
        <Coin emblem="leave" />
        <span className="gs-act-text">
          <span className="gs-act-word">{over.leaveWord}</span>
          <span className="gs-act-sub">{over.word}</span>
        </span>
      </button>
      {/* In "All attack"'s place, above the button. */}
      <ul className="gs-combat-options">
        <li>
          <button type="button" className="gs-act-all" onClick={over.onShow}>
            Show the result
          </button>
        </li>
      </ul>
    </div>
  ) : over ? (
    <div className="gs-waiting" role="status">
      <Coin emblem="flag" />
      <span className="gs-act-text">
        <span className="gs-waiting-word">{over.word}</span>
        {(over.sub || over.turn) && <span className="gs-waiting-sub">{over.sub || over.turn}</span>}
      </span>
    </div>
  ) : combat ? (
    // Owner 2026-10-22: combat on the act button, as MTG Arena has it --
    // no bar over the table. It says what pressing it does, and counts.
    <div className="gs-combat" data-kind={combat.kind}>
      <h2 className="gs-question-title pa-visually-hidden">{combat.heading}</h2>
      {combat.notice && (
        <p className="gs-combat-notice" role="alert">
          {combat.notice}
        </p>
      )}
      {combat.onAll && (
        <ul className="gs-combat-options">
          <li>
            <button type="button" className="gs-act-all" disabled={busy} onClick={combat.onAll}>
              {ATTACK_ALL_WORDS}
            </button>
          </li>
        </ul>
      )}
      {combat.marked > 0 ? (
        // W-14 (owner: the button locked) -- selected but not pointed:
        // nothing moves on until they are pointed or unselected.
        <button
          type="button"
          className={`gs-act gs-act-combat ${combatTone(combat.kind)} gs-act-waiting`}
          disabled
          aria-label={markedWords(combat.marked, combat.kind).aria}
        >
          <Coin emblem={combat.kind === "declareAttackers" ? "sword" : "shield"} />
          <span className="gs-act-text">
            <span className="gs-act-word">{markedWords(combat.marked, combat.kind).word}</span>
            <span className="gs-act-sub">{markedWords(combat.marked, combat.kind).sub}</span>
          </span>
        </button>
      ) : (
        <button
          type="button"
          className={`gs-act gs-act-combat ${combatTone(combat.kind)}`}
          disabled={busy || !combat.canPass}
          onClick={() => onAnswer(null)}
          aria-label={`Pass: ${combat.word}. ${combat.sub}`}
        >
          <Coin emblem={combat.kind === "declareAttackers" ? "sword" : "shield"} />
          <span className="gs-act-text">
            <span className="gs-act-word">{combat.word}</span>
            <span className="gs-act-sub">{combat.sub}</span>
          </span>
        </button>
      )}
    </div>
  ) : discard ? (
    // Spec 0061, item 3 (way a) -- pick, then confirm.
    <DiscardAct discard={discard} busy={busy} onDiscard={onDiscard} />
  ) : cancel ? (
    // Owner 2026-10-22: a misclick must be undoable where every other
    // answer is -- the act button. Esc does the same.
    <button
      type="button"
      className="gs-act gs-act-cancel"
      disabled={busy}
      onClick={() => onAnswer(cancel.answer)}
      aria-label={`${cancel.word}: ${cancel.sub}`}
      {...noteAttrs(cancel.word, `${cancel.sub} (Esc)`)}
    >
      <Coin emblem="cancel" />
      <span className="gs-act-text">
        <span className="gs-act-word">{cancel.word}</span>
        <span className="gs-act-sub">{cancel.sub} (Esc)</span>
      </span>
    </button>
  ) : myPriority && countdown !== null ? (
    // Spec 0005: your own spell or trigger is on top. It resolves when
    // the countdown runs out; clicking here resolves it now (spec 0035:
    // an ordinary Pass). Clicking a card you could play still pauses.
    <div className="gs-act-group">
      <button
        type="button"
        className="gs-act gs-act-window"
        disabled={busy}
        onClick={() => onAnswer(null)}
        aria-label={resolveWords(top?.name ?? null, countdown).aria}
      >
        {/* Keyed: a new spell on top starts its ring again. */}
        <Coin key={top?.id} emblem="resolve" seconds={countdown} />
        <span className="gs-act-text">
          <span className="gs-act-word">{resolveWords(top?.name ?? null, countdown).word}</span>
          <span className="gs-act-sub">{resolveWords(top?.name ?? null, countdown).sub}</span>
        </span>
      </button>
      {/* Amendment 13 (item 1) -- the circle pauses the countdown. Its own
              button over the coin: the words beside it still resolve now. */}
      {onPauseWindow && (
        <button
          type="button"
          className="gs-act-pause"
          aria-label="Pause the countdown"
          onClick={onPauseWindow}
        />
      )}
      {/* Spec 0043: pass until the stack is empty -- asked again if
              anything new is added to it. */}
      {board.stack.length > 1 && (
        <button type="button" className="gs-act-all" disabled={busy} onClick={onResolveAll}>
          Let it all resolve
        </button>
      )}
    </div>
  ) : myPriority && windowPaused ? (
    // Amendment 13 (item 1) -- paused: nothing resolves until you say.
    <button
      type="button"
      className="gs-act gs-act-window"
      disabled={busy}
      onClick={() => onAnswer(null)}
      aria-label={`Pass: Resolve ${top?.name ?? "it"}. Paused.`}
    >
      <Coin emblem="play" />
      <span className="gs-act-text">
        <span className="gs-act-word">Paused</span>
        <span className="gs-act-sub">Resolve when you're ready</span>
      </span>
    </button>
  ) : myPriority ? (
    <div className="gs-act-group">
      {/* Spec 0206 -- a spell the game took back says why, where the
              player acts (the combat button's note, spec 0097). */}
      {refused && (
        <p className="gs-combat-notice" role="alert">
          {refused}
        </p>
      )}
      {/* The same pass whatever it says (§7.53 extra): the words say
              what happens next, as MTG Arena's button does. Named "Pass"
              for a screen reader, whatever it shows. */}
      <button
        type="button"
        className="gs-act"
        disabled={busy}
        onClick={onPass}
        aria-label={`Pass: ${words.word}. ${words.sub}`}
      >
        <Coin emblem={passEmblem(words.word)} />
        <span className="gs-act-text">
          <span className="gs-act-word">{words.word}</span>
          <span className="gs-act-sub">{words.sub}</span>
        </span>
      </button>
      {board.stack.length > 1 && (
        <button type="button" className="gs-act-all" disabled={busy} onClick={onResolveAll}>
          Let it all resolve
        </button>
      )}
    </div>
  ) : passing ? (
    <div className="gs-waiting gs-passing" role="status" data-passing="true">
      <Coin emblem="wait" />
      <span className="gs-act-text">
        <span className="gs-waiting-word">Passing</span>
        <span className="gs-waiting-sub">Nothing to play: {passing.why}</span>
      </span>
    </div>
  ) : waiting ? (
    <div className="gs-waiting" role="status">
      {/* W-25: whose move, in plain letters, and what they are doing. */}
      <Coin emblem="wait" />
      <span className="gs-act-text">
        <span className="gs-waiting-name">{waiting.word}</span>
        {waiting.sub && <span className="gs-waiting-sub">{waiting.sub}</span>}
      </span>
    </div>
  ) : // Spec 0173 (Decision 41, D7) -- a window holds the answer: the action
  // button shows only Cancel where backing out is legal (the branch above),
  // otherwise nothing -- never words saying the choice is on the battlefield.
  null;
  // Spec 0058, item 5 -- nothing asked of you: the last button, for a moment.
  // Spec 0097, item 2 -- "Passing" is not held over the turn line: it goes as
  // the turn does.
  const wasPassing = useRef(false);
  const steadyAct = useSteadyAct(act, waiting !== null && !over && !wasPassing.current, placing);
  wasPassing.current = passing !== null;
  // Spec 0067 -- a spectator's "Switch sides": the plates swap ends with
  // the table, gliding there (P10-R1), each keyed by its seat so it is the
  // same plate that moves. Spec 0238 -- at once with reduced motion.
  const railRef = useRef<HTMLDivElement>(null);
  const plates = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const before = plates.current;
    const now = new Map<string, number>();
    for (const plate of rail.querySelectorAll<HTMLElement>(".gs-seat[data-seat]")) {
      const seat = plate.dataset["seat"] ?? "";
      // Spec 0212 -- in the screen's own units (its zoom undone).
      const top = plate.getBoundingClientRect().top / screenZoom(plate);
      now.set(seat, top);
      const was = before.get(seat);
      if (
        was !== undefined &&
        Math.abs(was - top) > 1 &&
        typeof plate.animate === "function" &&
        !reducedMotion()
      ) {
        plate.animate(
          [{ transform: `translateY(${was - top}px)` }, { transform: "translateY(0)" }],
          { duration: SWITCH_SIDES_MS * 0.6, easing: EASE.spark },
        );
      }
    }
    plates.current = now;
  }, [mySeat]);
  return (
    <div className="gs-rail" ref={railRef}>
      {them && (
        <StatusTray
          key={`tray-${them.seat}`}
          player={them}
          side="opponent"
          who={plateWho(board, them, false)}
          spectating={board.spectator === true}
          emblems={board.emblems ?? []}
          artUrl={pictureUrl}
        />
      )}
      {me && (
        <StatusTray
          key={`tray-${me.seat}`}
          player={me}
          side="viewer"
          who={plateWho(board, me, true)}
          spectating={board.spectator === true}
          emblems={board.emblems ?? []}
          artUrl={pictureUrl}
        />
      )}
      {them && (
        <SeatBlock
          key={`seat-${them.seat}`}
          player={them}
          facts={plateFacts(board, them, false, stackFocus, stackHidden)}
          mine={false}
          link={link(them.seat)}
          end={plateEnd(end, them.seat)}
          deciding={waiting?.seat === them.seat || actingSeat === them.seat}
          {...plateChoice(board, them.seat, question, aim, dealGems, dealable)}
          busy={busy}
          onPick={onPick}
          onView={onView}
        />
      )}

      <StepLadder board={ladderOf(board)} mySeat={mySeat} watching={watching} watchers={watchers} />

      {/* The act button keeps its canvas place. The stack is drawn as cards
          on the board (owner 2026-10-22: the column's Stack box is gone).
          Spec 0058, item 5: held steady between questions. */}
      {catchingUp ? (
        <CatchUpAct progress={catchingUp.progress} onSkip={catchingUp.onSkip} />
      ) : (
        (pauseAct ?? steadyAct)
      )}

      {me && (
        <SeatBlock
          key={`seat-${me.seat}`}
          player={me}
          facts={plateFacts(board, me, true, stackFocus, stackHidden)}
          mine
          link={link(me.seat)}
          end={plateEnd(end, me.seat)}
          deciding={actingSeat === me.seat}
          {...plateChoice(board, me.seat, question, null, dealGems, dealable)}
          busy={busy}
          onPick={onPick}
          onView={onView}
        />
      )}
    </div>
  );
}

// --- the question ----------------------------------------------------------------------

/** Spec 0102, item 1 -- a restart in progress, from game 1's last board. */
interface RestartHold {
  from: Snapshot;
  /** Game 1's last board as the window holds it (its restarting ability resolved). */
  held: Snapshot;
  /** This page restarted it (or watches): no window, the sweep at once. */
  restarter: boolean;
  /** The moment between the games, as the worker sent it (turn 0, the same epoch). */
  mid: Snapshot | null;
  /** Game 2's first board: its moves are the deal. */
  first2: Snapshot | null;
  /** The window has been closed or held long enough: sweep. */
  go: boolean;
  windowAt: number | null;
  /** The empty table being swept to; null while held. */
  sweep: Snapshot | null;
  started: number;
}

/**
 * Spec 0102, item 2 (owner, missed Q7 A, canvas deep3-missed-1117 "Q7" A) --
 * while another player controls this one (Mindslaver: `controlledBy`), a thin
 * gold chain runs round the plate, the card that did it in a gold-rimmed
 * square at its top-left corner (`controlledFrom`, when this viewer sees it).
 * It comes in as the turn begins and goes when control ends (CSS, so reduce
 * motion simply shows it).
 */
function ControlChain({ control }: { control: NonNullable<PlateFacts["control"]> }) {
  const { by: controlledBy, name: by, from } = control;
  const art = from?.crop ?? from?.art ?? null;
  return (
    <span className="gs-control" data-controlled-by={controlledBy}>
      <svg className="gs-control-chain" aria-hidden="true">
        <rect className="gs-control-under" x="0" y="0" width="100%" height="100%" rx="10" />
        <rect className="gs-control-links" x="0" y="0" width="100%" height="100%" rx="10" />
        <rect className="gs-control-shine" x="0" y="0" width="100%" height="100%" rx="10" />
      </svg>
      {from && (
        <span className="gs-control-sign" aria-hidden="true" data-card={from.id}>
          {art && <img src={pictureUrl(art)} alt="" draggable={false} />}
          <svg viewBox="0 0 24 24">
            <path
              d="M12 3 L20 7 V17 L12 21 L4 17 V7 Z"
              fill="none"
              stroke={COLOUR.white}
              strokeWidth="1.8"
            />
            <circle cx="12" cy="12" r="3" fill={COLOUR.white} />
          </svg>
        </span>
      )}
      <span className="pa-visually-hidden">
        {capital(by)} is playing this turn{from ? ` (${from.name})` : ""}.
      </span>
    </span>
  );
}

/**
 * Spec 0102, item 2 (owner, missed Q7 A) -- the heading of a window you
 * answer for another player (Mindslaver): their name, "Playing for Alice",
 * never a seat number no player knows.
 */
export function playingFor(
  board: { players: readonly { seat: number; name: string }[] } | null | undefined,
  seat: number,
): string {
  const name = board?.players.find((p) => p.seat === seat)?.name;
  return `Playing for ${name ?? "the other player"}`;
}

/** Spec 0243 (Decision 106, S7 A) -- a vote's title, from the seat whose vote it is: "Your vote", "Pat's vote". */
export function voteTitle(
  decision: Pick<Decision, "actedForSeat" | "about">,
  board: { players: readonly { seat: number; name: string }[] },
): string | null {
  const of = decision.about?.vote;
  if (of == null) return null;
  if (of === decision.actedForSeat) return "Your vote";
  return `${board.players.find((p) => p.seat === of)?.name ?? "The other player"}'s vote`;
}

/** The gold line under another player's vote (Illusion of Choice): why you are asked. */
export function voteLine(
  decision: Pick<Decision, "actedForSeat" | "about">,
  board: { players: readonly { seat: number; name: string }[] } | null | undefined,
): string | null {
  const of = decision.about?.vote;
  if (of == null || of === decision.actedForSeat) return null;
  return `You choose how ${board?.players.find((p) => p.seat === of)?.name ?? "the other player"} votes.`;
}

/**
 * Spec 0222 (F-WIN-05) -- your move with nothing to list and nothing to say:
 * no window over the table (AMENDMENT 12), but a screen reader is told whose
 * move it is. (What remains of the old question bar: words only, never seen.)
 */
function YourMoveSaid({ kind, heading }: { kind: string; heading: string }) {
  return (
    <div className="gs-your-move" data-kind={kind}>
      <h2 className="gs-question-title pa-visually-hidden">{heading}</h2>
    </div>
  );
}

/**
 * A window's "no": Pass where the rules allow one; none on your move (the
 * act button passes) or when the rules give no "no" (Phase 6). Backing out
 * of a target or a payment is the act button and Esc, not
 * the window (owner 2026-10-30) -- except in "List choices", which the act
 * button steps aside for.
 */
function passWordFor(decision: Decision, question: Question, inList: boolean): string | null {
  if (question.context === "priority" || !question.canPass) return null;
  // An optional cost's "no" casts the spell without it (spec 0042).
  if (decision.kind === "chooseOptionalCosts") return "No";
  if (!cancelKind(decision)) return "Pass";
  return inList ? cancelWords(decision.about).word : null;
}

/**
 * Questions whose "no" backs out of what was started -- a target, a
 * payment, which ability, a cost's counters (the hints say "cancel"). The
 * act button reads Cancel for them, and Esc does the same.
 */
const CANCEL_KINDS = new Set([
  "chooseTargetsFor",
  "getAbilityToPlay",
  "applyManaToCost",
  "chooseManaAbility",
  "CostPutCounter",
  "CostRemoveCounter",
  "CostTapType",
  "CostSacrifice",
  "CostDiscard",
  "CostExile",
  "CostReturn",
  "CostReveal",
  "CostExert",
  "CostBehold",
  "CostCollectEvidence",
  "CostBlight",
  "CostEnlist",
  "CostForage",
  "CostGainLife",
  "CostPutCardToLib",
  "CostUntapType",
  "CostRemoveAnyCounter",
  "CostExiledMoveToGrave",
  "CostUnattach",
  "CostExileFromStack",
]);

/** Spec 0180 -- a backing-out kind, or a spell's first "Choose one" that cancels it. */
function cancelKind(decision: Decision): boolean {
  return CANCEL_KINDS.has(decision.kind) || cancelsCast(decision);
}

/** The two combat questions, answered on the board and the act button. */
const COMBAT_KINDS = new Set(["declareAttackers", "declareBlockers"]);
/** Forge's "every creature still offered" (CombatChoices.ALL_ATTACK). */
const ALL_ATTACK = "attackers:all";

/**
 * Phase 9 W-24 (owner 2026-11-02, option B) — the result across the
 * table, said once; Look at the battlefield (spec 0221) puts it away and the column's
 * button leaves instead. The full sentence is what a screen reader hears.
 * `onAside` null: no table to look at.
 */
export function ResultBanner({
  over,
  sentence,
  onLeave,
  onAside,
}: {
  over: GameOver;
  sentence: string;
  onLeave: () => void;
  onAside: (() => void) | null;
}) {
  return (
    <WindowShell
      frame="over"
      className={`${over.won ? "gs-over-won" : ""}${onAside ? "" : " gs-over-alone"}`.trim()}
      modal={false}
      labelledBy="gs-over-title"
      describedBy="gs-over-text"
      peek={false}
    >
      <h2 id="gs-over-title" className="gs-over-title">
        {over.word}
      </h2>
      <p className="gs-over-why" aria-hidden="true">
        {overWhy(over.sub, over.turn)}
      </p>
      <p id="gs-over-text" className="pa-visually-hidden">
        {sentence}
      </p>
      <div className="gs-over-buttons">
        <WindowButton look="main" onClick={onLeave}>
          {over.leaveWord}
        </WindowButton>
        {onAside && (
          <WindowButton className="gs-over-aside" onClick={onAside}>
            Look at the battlefield
          </WindowButton>
        )}
      </div>
    </WindowShell>
  );
}

/** W-24 — the end of the game, as the banner and the column say it. */
export interface GameOver {
  word: string;
  sub: string;
  turn: string;
  /** You won: the banner is gold. */
  won: boolean;
  /** The banner is put away; the column's button leaves. */
  aside: boolean;
  leaveWord: string;
  onShow: () => void;
}

interface CombatButton {
  kind: string;
  heading: string;
  word: string;
  sub: string;
  /** "All attack": select every creature that can attack. */
  onAll: (() => void) | null;
  /** W-14 -- how many are selected and not yet pointed: the button waits. */
  marked: number;
  canPass: boolean;
  notice: string | null;
}

/** Spec 0113 (W1-045) -- the button that selects every creature that can attack. */
export const ATTACK_ALL_WORDS = "Attack with everything";

/** Spec 0113 (W1-042) -- the combat button while some are selected and not yet pointed. */
export function markedWords(
  marked: number,
  kind: string,
): { word: string; sub: string; aria: string } {
  const verb = kind === "declareAttackers" ? "attack" : "block";
  const word = `${capitalNumber(marked)} chosen`;
  return {
    word,
    sub: `Choose what they ${verb}, or press Esc to take them back`,
    aria: `${word}. Choose what they ${verb}, or press Escape to take them back.`,
  };
}

/**
 * Spec 0113 (W1-040, W1-292) -- your own spell's countdown on the act
 * button: the word keeps the ring's number ("Resolves in 3"); the line
 * under it, and what a screen reader hears, in words.
 */
export function resolveWords(
  name: string | null,
  countdown: number,
): { word: string; sub: string; aria: string } {
  return {
    word: `Resolves in ${countdown}`,
    sub: `${name ? owned("Your ", name) : "Yours"}. Choose it to resolve it now.`,
    aria: `Pass: Resolve ${name ?? "it"} now, or in ${countWords(countdown, "second")}.`,
  };
}

/** Spec 0113 (W1-308) -- a hand card's place in the order being chosen: "First in the order". */
export function handNumberWords(place: number): string {
  return `${capital(ordinalWord(place))} in the order`;
}

/**
 * What the combat button says (AMENDMENT 13, owner 2026-10-22): what
 * pressing it does, and how many are in -- "No attacks", then "Attack (2)"
 * as creatures are clicked; the same for blocks.
 */
export function combatWords(
  kind: string,
  board: Snapshot,
  mySeat: number,
): { word: string; sub: string } {
  if (kind === "declareAttackers") {
    const attacking = board.battlefield.filter((c) => c.attacking && c.seat === mySeat);
    // Spec 0034: and their total power.
    return attacking.length > 0
      ? {
          word: `Attack with ${numberWord(attacking.length)}`,
          sub: `${totalPower(attacking)} power. Choose more, or click one to take it back.`,
        }
      : { word: "No attacks", sub: "Choose attackers, then what they attack" };
  }
  const n = board.battlefield.filter((c) => c.blocking && c.seat === mySeat).length;
  const through = unblockedPower(board);
  return n > 0
    ? {
        word: `Block with ${numberWord(n)}`,
        sub:
          through === null
            ? "Choose more, or click a blocker to take it back"
            : `${through} power still gets through`,
      }
    : { word: "No blocks", sub: "Choose blockers, then what they block" };
}

/**
 * Phase 9 W-16 (owner 2026-11-03, option A) -- what a card can do: its
 * picture and name once; each ability with its cost first and large (a
 * green +1, a red -3, mana), then its words; the abilities it can't use
 * now greyed with why; and for a card that can't be played, the reason.
 * Each choice keeps the game's whole line for a screen reader.
 */
export function ActionPopup({
  anchor,
  geometry,
  name,
  card,
  artUrl,
  options,
  notNow,
  why,
  busy,
  onChoose,
  onInspect,
  onClose,
}: {
  /** Spec 0173 (Decision 43) -- its card and what it keeps clear (pointing.ts). */
  anchor: Anchor;
  geometry: Geometry;
  name: string;
  card: SnapshotCard | null;
  artUrl: (art: string) => string;
  options: DecisionOption[];
  notNow: NotNowRow[];
  why: string | null;
  busy: boolean;
  onChoose: (actionId: string) => void;
  onInspect: () => void;
  onClose: () => void;
}) {
  const first = useRef<HTMLButtonElement | null>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  const cost = (c: string | null, kind: string | null) =>
    c ? (
      <span className={`gs-ab-cost gs-ab-${kind ?? "mana"}`} aria-hidden="true">
        {kind === "mana" ? <ManaText text={c} /> : c.replace("-", "−")}
      </span>
    ) : (
      <span className="gs-ab-cost gs-ab-none" aria-hidden="true" />
    );
  return (
    // Amendment 22: Space or Peek fades the ability menu too (owner 2026-11-06).
    // Spec 0170 (Decision 22) -- Escape closes the pop-up, after a close-up, the
    // game menu and a plate pop-out. Spec 0173 (Decision 43, replacing the
    // owner's 2026-11-03 "centred over the card") -- a window like any other:
    // beside its card by Decision 35's order, its notch at the card with the
    // same gap, never off the table.
    <WindowShell
      frame="popup"
      label={`${name}: what it can do`}
      escape={{ rank: ESCAPE_ORDER.actionPopup, on: onClose }}
      pointer=""
      place={{ anchor, geometry, width: POPUP_W }}
    >
      <div className="gs-popup-head">
        {card?.art && !(card.faceDown && !card.known) && (
          <img className="gs-popup-pic" src={artUrl(card.art)} alt="" draggable={false} />
        )}
        <span>
          <span className="gs-popup-name">{name}</span>
          {card?.types && <span className="gs-popup-count">{card.types}</span>}
        </span>
      </div>
      {why && (
        <p className="gs-popup-why" role="status">
          <b>Not now.</b> <ManaText text={why} />
        </p>
      )}
      {(options.length > 0 || notNow.length > 0) && (
        <ul className="gs-popup-actions">
          {/* Spec 0061, item 1 -- the play this card can't make now, first and
              greyed, with why: its only choices throw it away. */}
          {notNow
            .filter((row) => row.use)
            .map((row) => (
              <li
                key={row.label}
                className="gs-ab-no gs-ab-use-no"
                data-use={row.use}
                aria-label={`${row.label}: ${row.why}`}
              >
                <span className="gs-ab-words">
                  <span className="gs-ab-said gs-ab-title">{row.label}</span>
                  <em className="gs-ab-why">{row.why}</em>
                </span>
              </li>
            ))}
          {playFirst(options).map((o, i) => {
            const use = o.use ?? null;
            if (use) {
              // Spec 0057, item 5 -- play it (gold, the main choice), or
              // throw it away for something (red: says what is lost).
              const plays = use.kind === "land" || use.kind === "spell";
              const price = use.cost ?? (plays ? o.cost : null);
              return (
                <li key={o.actionId}>
                  <button
                    ref={i === 0 ? first : undefined}
                    type="button"
                    className={`gs-option gs-ab gs-ab-use ${plays ? "gs-ab-play" : "gs-ab-discard"}${
                      o.payable ? "" : " gs-option-unpayable"
                    }`}
                    data-use={use.kind}
                    aria-label={`${use.title}${price ? ` ${price}` : ""}${use.line ? `. ${use.line}` : ""}${
                      o.payable ? "" : ", not enough mana right now"
                    }`}
                    disabled={busy}
                    onClick={() => onChoose(o.actionId)}
                  >
                    <span className="gs-ab-words">
                      <span className="gs-ab-said gs-ab-title">
                        <ManaText text={plays || !price ? use.title : `${use.title}: ${price}`} />
                        {plays && price && (
                          <span className="gs-ab-use-cost">
                            <ManaText text={price} />
                          </span>
                        )}
                      </span>
                      {use.line && (
                        <span className="gs-ab-line">
                          <ManaText text={use.line} />
                        </span>
                      )}
                      {!o.payable && <em className="gs-ab-why">Not enough mana right now</em>}
                    </span>
                  </button>
                </li>
              );
            }
            const parts = abilityParts(o.label ?? o.actionId, name);
            return (
              <li key={o.actionId}>
                <button
                  ref={i === 0 ? first : undefined}
                  type="button"
                  className={`gs-option gs-ab${o.payable ? "" : " gs-option-unpayable"}`}
                  aria-label={`${o.label ? manaTextWords(o.label) : labelOf(o, "getAbilityToPlay")}${o.payable ? "" : ", not enough mana right now"}`}
                  disabled={busy}
                  onClick={() => onChoose(o.actionId)}
                >
                  {cost(parts.cost, parts.kind)}
                  <span className="gs-ab-words">
                    {/* Amendment 13 (item 4) -- one paragraph, symbols inline. */}
                    <span className="gs-ab-said">
                      <ManaText text={parts.text} />
                    </span>
                    {!o.payable && <em className="gs-ab-why">Not enough mana right now</em>}
                  </span>
                </button>
              </li>
            );
          })}
          {notNow
            .filter((row) => !row.use)
            .map((row) => {
              const parts = abilityParts(row.label, name);
              return (
                <li
                  key={row.label}
                  className="gs-ab gs-ab-no"
                  aria-label={`${row.label}: ${row.why}`}
                >
                  {cost(parts.cost, parts.kind)}
                  <span className="gs-ab-words">
                    <span className="gs-ab-said">
                      <ManaText text={parts.text} />
                    </span>
                    <em className="gs-ab-why">{row.why}</em>
                  </span>
                </li>
              );
            })}
        </ul>
      )}
      <div className="gs-popup-foot">
        <WindowButton
          look="quiet"
          ref={options.length === 0 ? first : null}
          className="gs-btn-small"
          onClick={onInspect}
        >
          Look closer
        </WindowButton>
        <WindowButton look="quiet" className="gs-btn-small" onClick={onClose}>
          Close
        </WindowButton>
      </div>
    </WindowShell>
  );
}

/** Spec 0222 (F-LAY-14) -- the "nothing to do" note's time (game.css `.gs-nothing-note`, 2.7s). */
const NOTHING_NOTE_MS = 2700; // not paced: a limit (spec 0106)

/** Spec 0173 -- the action pop-up's width (game.css `.gs-popup`). */
const POPUP_W = 380;

/**
 * Spec 0058, item 4 -- the note by a clicked card that has nothing to do
 * right now (it keeps its blue ring); it fades after about two seconds.
 * Spec 0189 (Decision 59) -- its words from choosing.ts `nothingWords`.
 */
export function NothingNote({ box, text, onDone }: { box: Box; text: string; onDone: () => void }) {
  return (
    <p
      className="gs-nothing-note"
      role="status"
      style={{ left: Math.max(box.x + box.w / 2, 140), top: box.y - 8 }}
      onAnimationEnd={onDone}
    >
      {text}
    </p>
  );
}

/**
 * Spec 0176 (Decision 40) -- a wrong click's note: the game's reason (or,
 * spec 0189, choosing.ts `nothingWords`), at the card once it has
 * shaken, for about three seconds (GameScreen's `wrong`).
 */
export function WrongNote({ box, text }: { box: Box; text: string }) {
  const self = useRef<HTMLParagraphElement | null>(null);
  // Spec 0177 (the 0176 note fix) -- placed once measured: never over its
  // card or any gem (choosing.ts notePlace). Above the card until then.
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const note = self.current;
    // Spec 0212 -- in the screen's own units (its zoom undone).
    const z = screenZoom(note);
    const parent = (note?.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    const frame = parent ? unzoomRect(parent, z) : undefined;
    if (!note || !frame || frame.width === 0) return;
    const gems = [...document.querySelectorAll(".bf-gem")].map((g) => {
      const r = unzoomRect(g.getBoundingClientRect(), z);
      return { x: r.left - frame.left, y: r.top - frame.top, w: r.width, h: r.height };
    });
    setAt(
      notePlace(box, { w: note.offsetWidth, h: note.offsetHeight }, gems, {
        x: 0,
        y: 0,
        w: frame.width,
        h: frame.height,
      }),
    );
  }, [box]);
  return (
    <p
      ref={self}
      className="gs-nothing-note gs-wrong-note"
      role="status"
      data-wrong-note=""
      data-placed={at ? "true" : undefined}
      style={
        at
          ? { left: at.x, top: at.y, transform: "none" }
          : { left: Math.max(box.x + box.w / 2, 140), top: box.y - 8 }
      }
    >
      {text}
    </p>
  );
}

/** Spec 0057, item 5 -- the card's play first, then the rest in the game's order. */
export function playFirst(options: DecisionOption[]): DecisionOption[] {
  const plays = (o: DecisionOption) => o.use?.kind === "land" || o.use?.kind === "spell";
  return [...options.filter(plays), ...options.filter((o) => !plays(o))];
}

// --- looking at things --------------------------------------------------------------------

export function Inspect({
  card,
  name,
  costNow,
  artUrl,
  board,
  mySeat,
  onClose,
}: {
  card: SnapshotCard | null;
  name: string;
  /** What its cast costs right now, when Forge has said. */
  costNow: string | null;
  artUrl: (art: string) => string;
  board: Snapshot;
  /** -1 for a spectator: nobody's "yours". */
  mySeat: number;
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement | null>(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  const hidden = card && card.faceDown && !card.known;
  // Spec 0187 (Decision 49 D8) -- a two-faced card's other face, when its
  // deck brought that face's picture (`backArt`).
  const [turned, setTurned] = useState(false);
  const shownArt = card && turned && card.backArt ? card.backArt : card?.art;
  // Turned over, the title is the other face's name (the sections still
  // describe the face that is up: the game sends no other).
  const shownName =
    card && turned && card.backArt && card.faces?.length === 2
      ? (card.faces.find((f) => f !== card.name) ?? name)
      : name;
  return (
    // Amendment 18 -- Space or Peek fades this window too. Spec 0170 (Decision
    // 22) -- a close-up owns Escape first. Spec 0222 (F-LAY-12) -- a close-up
    // holds the keyboard: Tab stays inside it.
    <WindowShell
      frame="closeUp"
      modal
      label={`${name}, close up`}
      holds="closeUp"
      escape={{ rank: ESCAPE_ORDER.closeUp, on: onClose }}
      backdrop={onClose}
    >
      {shownArt && !hidden ? (
        // The close-up copy (AMENDMENT 8): the table's copy is 384 px
        // wide, and this is drawn at up to 300 px times the screen's
        // scaling. The table's copy shows until it is whole (spec 0015).
        <SharpCard
          key={shownArt}
          // Spec 0230 (Decision 100) -- a flipped card: its own card upside down (Turn over shows it unflipped).
          className={`gs-inspect-art${card?.flipped && !(turned && card.backArt) ? " bf-scan-flipped" : ""}`}
          low={artUrl(shownArt)}
          high={closeUpOf(artUrl(shownArt))}
          alt=""
        />
      ) : (
        <div
          className={`gs-inspect-art gs-inspect-noart${card && !hidden ? " gs-inspect-words" : ""}`}
        >
          {hidden ? (
            "Face down"
          ) : !card ? (
            "No picture"
          ) : (
            // Spec 0220 (Decision 95 S4 A) -- no picture: the card's name,
            // type and rules text, with mana symbols, in the picture's place.
            <>
              <b className="gs-inspect-words-name">{shownName}</b>
              <i className="gs-inspect-words-type">{card.types}</i>
              {card.rulesText && <RulesWords text={card.rulesText} />}
            </>
          )}
        </div>
      )}
      <div className="gs-inspect-text">
        <h2 className="gs-inspect-name">
          {shownName}
          {card && !hidden && (costNow ?? card.manaCost) && (
            <ManaCost
              cost={(costNow ?? card.manaCost)!}
              change={costChange(costNow, card.manaCost)}
            />
          )}
        </h2>
        {card && !hidden && (
          <>
            <p className="gs-inspect-types">{card.types}</p>
            {card.rebalanced && (
              <p className="gs-inspect-rebalanced" data-rebalanced="">
                {REBALANCED_LINE}
              </p>
            )}
            {/* Spec 0058, item 2 -- why it costs what it does now. */}
            {card.costWhy && (
              <p className="gs-inspect-costwhy">
                <ManaText text={card.costWhy} />
              </p>
            )}
            {/* Spec 0058, item 8 -- a mutated creature: the cards in it, top first. */}
            {card.merged && card.merged.length > 1 && (
              <>
                <p className="gs-inspect-merged">
                  <b>Cards in this creature:</b>{" "}
                  {card.merged.map((p, i) => (i === 0 ? `${p.name} (top)` : p.name)).join(", ")}
                </p>
                <p className="gs-inspect-merged-note">
                  A mutated creature has every ability of its cards.
                </p>
              </>
            )}
            <InspectFacts card={card} />
            {/* Spec 0187 (Decision 50 D5) -- the fixed sections, one item per line. */}
            <CloseUpSections card={card} board={board} mySeat={mySeat} artUrl={artUrl} />
            <InspectChips card={card} thisTurn={card.seat === board.activeSeat} />
          </>
        )}
        {/* Spec 0057, item 2 -- Peek and "or hold Space" left, Close right. */}
        <PeekFoot className="gs-inspect-foot">
          {card?.backArt && !hidden && (
            <WindowButton
              className="gs-inspect-turn"
              aria-pressed={turned}
              onClick={() => setTurned(!turned)}
            >
              Turn over
            </WindowButton>
          )}
          <WindowButton ref={close} className="gs-inspect-close" onClick={onClose}>
            Close
          </WindowButton>
        </PeekFoot>
      </div>
    </WindowShell>
  );
}

/**
 * Phase 9 W-19 -- in exile, why it is there and whether you may play it.
 * Spec 0187: whose it is, what is attached to it and its pair are the
 * close-up's own sections now (CloseUpSections), one item per line.
 */
function InspectFacts({ card }: { card: SnapshotCard }) {
  const rows: [string, string][] = [];
  if (card.exiledBy) rows.push(["Exiled by", card.exiledBy]);
  if (card.playable) rows.push(["You may", "play it from exile"]);
  if (rows.length === 0) return null;
  return (
    <dl className="gs-inspect-facts">
      {rows.map(([k, v]) => (
        <Fragment key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

/** Phase 9 W-19 -- its state now, as chips. */
function InspectChips({ card, thisTurn }: { card: SnapshotCard; thisTurn: boolean }) {
  const chips = [
    // Spec 0187 -- tapped, attacking, blocking, the Ring, a sector and a
    // sprocket are sigils: the close-up's "Sigils on this card" says them.
    // Spec 0239 (G17) -- on the other player's turn it may have come in turns ago.
    card.sick && (thisTurn ? "New this turn: can't attack yet" : "Can't attack yet"),
    card.token && "Token",
  ].filter((c): c is string => typeof c === "string");
  if (chips.length === 0) return null;
  return (
    <ul className="gs-inspect-chips">
      {chips.map((chip) => (
        <li key={chip}>{chip}</li>
      ))}
    </ul>
  );
}

/**
 * Spec 0045 -- a stack object, close up: the card it came from, large,
 * beside what it does, why it triggered, what it targets, whose it is,
 * its place in the order and how many copies of it wait together.
 */
export function StackInspect({
  board,
  id,
  mySeat,
  artUrl,
  onClose,
}: {
  board: Snapshot;
  id: string;
  mySeat: number | null;
  artUrl: (art: string) => string;
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement | null>(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  const at = board.stack.findIndex((entry) => entry.id === id);
  const entry = board.stack[at]!;
  const source = entry.source ? cardOf(board, entry.source) : null;
  const art = source?.art && !(source.faceDown && !source.known) ? source.art : entry.art;
  let copies = 1;
  while (board.stack[at + copies] && sameTrigger(entry, board.stack[at + copies]!)) copies++;
  const whose =
    entry.controller === mySeat
      ? "Yours"
      : (board.players.find((p) => p.seat === entry.controller)?.name ?? "Theirs");
  const targets = entry.targets.map((t) => {
    const name =
      "player" in t
        ? t.player === mySeat
          ? "you"
          : (board.players.find((p) => p.seat === t.player)?.name ?? "a player")
        : nameOf(board, t.object);
    // Spec 0100, item 4 -- its share of the damage the caster divided.
    const share = entry.shares?.[targetKey(t)];
    return share !== undefined ? `${name} (${share} damage)` : name;
  });
  const kind =
    entry.kind === "trigger" ? "Triggered ability" : entry.kind === "ability" ? "Ability" : "Spell";
  return (
    // Amendment 18, spec 0170, spec 0222 -- as the card's close-up.
    <WindowShell
      frame="closeUp"
      modal
      label={`${entry.name}, on the stack, close up`}
      holds="closeUp"
      escape={{ rank: ESCAPE_ORDER.closeUp, on: onClose }}
      backdrop={onClose}
    >
      {art ? (
        <SharpCard
          className="gs-inspect-art"
          low={artUrl(art)}
          high={closeUpOf(artUrl(art))}
          alt=""
        />
      ) : (
        <div className="gs-inspect-art gs-inspect-noart">{entry.name}</div>
      )}
      <div className="gs-inspect-text">
        <h2 className="gs-inspect-name">
          {entry.name}
          {entry.manaCost && <ManaCost cost={entry.manaCost} />}
        </h2>
        <p className="gs-inspect-types">{kind}, on the stack</p>
        <dl className="gs-inspect-facts">
          {/* A trigger's and an ability's words are the game's own. */}
          {entry.kind !== "spell" && (
            <>
              <dt>Does</dt>
              <dd>
                <ManaText text={stackWords(entry.description, entry.name)} />
              </dd>
            </>
          )}
          {/* Spec 0100 -- a spell: what its caster chose (X, the modes,
                the extra costs), in words. */}
          {entry.x !== undefined && (
            <>
              <dt>X</dt>
              <dd data-close-x={entry.x}>X is {entry.x}</dd>
            </>
          )}
          {entry.modes && entry.modes.length > 0 && (
            <>
              <dt>Modes</dt>
              <dd>
                <ul className="gs-inspect-modes">
                  {entry.modes.map((mode, i) => (
                    <li
                      key={i}
                      className={mode.chosen ? "gs-mode-on" : "gs-mode-off"}
                      data-mode={mode.chosen ? "chosen" : "not-chosen"}
                    >
                      {mode.chosen ? "" : <span className="pa-visually-hidden">Not chosen: </span>}
                      {mode.text}
                    </li>
                  ))}
                </ul>
              </dd>
            </>
          )}
          {extraWords(entry.extra, entry.kicks).length > 0 && (
            <>
              <dt>Cast</dt>
              <dd data-close-extra={entry.extra?.join(" ")}>
                {extraWords(entry.extra, entry.kicks).join(", ")}
              </dd>
            </>
          )}
          {entry.why && (
            <>
              <dt>Why</dt>
              <dd>{entry.why}</dd>
            </>
          )}
          {targets.length > 0 && (
            <>
              <dt>{targets.length === 1 ? "Target" : "Targets"}</dt>
              <dd>{targets.join(", ")}</dd>
            </>
          )}
          <dt>Whose</dt>
          <dd>{whose}</dd>
          <dt>Order</dt>
          <dd>{at === 0 ? "Resolves next" : `Resolves ${ordinalWord(at + 1)}`}</dd>
          {copies > 1 && (
            <>
              <dt>Copies</dt>
              <dd>{capitalNumber(copies)} copies, resolving one after another</dd>
            </>
          )}
        </dl>
        {/* Spec 0057, item 2 -- Peek and "or hold Space" left, Close right. */}
        <PeekFoot className="gs-inspect-foot">
          <WindowButton ref={close} className="gs-inspect-close" onClick={onClose}>
            Close
          </WindowButton>
        </PeekFoot>
      </div>
    </WindowShell>
  );
}

/**
 * Phase 9 W-18 (owner 2026-11-02, option A) -- a graveyard or exile as the
 * card tray: the cards as pictures, newest first, copies as one "×N";
 * tabs for each player's graveyard and exile. In exile a card says why it
 * is there (what exiled it, a suspend's time counters) and whether you may
 * play it from there. A card opens its close-up, on top.
 */
export function ZoneViewer({
  board,
  seat,
  zone,
  mySeat,
  artUrl,
  onZone,
  onInspect,
  onClose,
  nameable = null,
  onName,
  aimed = null,
  castable = null,
  onCast,
}: {
  /**
   * Spec 0106 Amendment 1 (owner 2026-11-19, "cast from the viewer") -- the
   * cards here this player may play now (the game's options, as the fan
   * offers them): they breathe as on the table, and a click plays it.
   */
  castable?: ReadonlySet<string> | null;
  onCast?: (id: string) => void;
  board: Snapshot;
  seat: number;
  zone: ZoneName;
  /**
   * Spec 0100, item 5 -- the cards here the stack entry in focus aims at
   * (they wear its corners, as on the table), and whether it is the other
   * player's.
   */
  aimed?: { ids: ReadonlySet<string>; theirs: boolean } | null;
  /** W-12: while a card is being named, the cards here it may name, and naming one. */
  nameable?: ReadonlySet<string> | null;
  onName?: (id: string) => void;
  /** -1 for a spectator: every pile is somebody else's. */
  mySeat: number;
  artUrl: (art: string) => string;
  onZone: (view: { seat: number; zone: ZoneName }) => void;
  onInspect: (id: string) => void;
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement | null>(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  // Spec 0113 (W1-288): "Their graveyard" when the name is missing, never "Their's".
  const whose = (s: number) => {
    if (s === mySeat) return "Your";
    const name = board.players.find((p) => p.seat === s)?.name;
    return name ? `${name}'s` : "Their";
  };
  const seenHand = (s: number) => (board.seenHands ?? []).find((h) => h.seat === s);
  const pile = (s: number, z: ZoneName) =>
    (z === "graveyard"
      ? board.graveyard
      : z === "exile"
        ? exilePile(board)
        : z === "sideboard"
          ? // Spec 0215 -- your own sideboard (the other player's is never sent).
            s === mySeat
            ? (board.sideboard ?? [])
            : []
          : (seenHand(s)?.cards ?? board.otherHands)
    ).filter((c) => (z === "sideboard" ? true : c.seat === s));
  // Spec 0245 (Decision 107 S9) -- a hand this player looked at and can't be
  // sure of any more: the list as it was seen, in the order it was shown.
  const asSeen = zone === "hand" ? seenHand(seat) : undefined;
  const cards = groupCopies(
    asSeen
      ? asSeen.cards
      : pile(seat, zone)
          .slice()
          // Newest first: Forge's timestamp is when it arrived where it is.
          .sort((a, b) => (b.enteredAt ?? 0) - (a.enteredAt ?? 0)),
    castable ?? undefined,
  );
  const count = pile(seat, zone).length;
  const title = asSeen
    ? `${whose(seat)} hand, as you saw it`
    : zone === "hand"
      ? `${whose(seat)} hand: the cards you can see`
      : `${whose(seat)} ${zone}`;
  // Spec 0215 -- the sideboard has no "newest": cards wait there from the start.
  const sorted = zone === "sideboard" ? "kept outside the game" : "newest first";
  // Your piles first, then theirs; a hand only when it is the one open.
  const seats = [...board.players]
    .sort((a, b) => Number(b.seat === mySeat) - Number(a.seat === mySeat))
    .map((p) => p.seat);
  const tabs = seats.flatMap((s) =>
    (["graveyard", "exile"] as ZoneName[]).map((z) => ({ seat: s, zone: z })),
  );
  if (zone === "hand") tabs.push({ seat, zone });
  // Spec 0215 -- your sideboard's tab, while you have one.
  if (mySeat >= 0 && (board.sideboard ?? []).length > 0)
    tabs.push({ seat: mySeat, zone: "sideboard" });
  else if (zone === "sideboard") tabs.push({ seat, zone });
  return (
    // Amendment 18, spec 0170, spec 0222 -- as a close-up: Peek fades it,
    // Escape and a click beside it close it, Tab stays inside it.
    <WindowShell
      frame="zone"
      modal
      label={title}
      holds="closeUp"
      escape={{ rank: ESCAPE_ORDER.closeUp, on: onClose }}
      backdrop={onClose}
    >
      <div className="gs-ztray-head">
        <h2 className="gs-viewer-title">{title}</h2>
        <span className="gs-ztray-count">
          {asSeen
            ? lookedOn(asSeen)
            : count === 0
              ? "Empty"
              : `${capital(countWords(count, "card"))}, ${sorted}`}
        </span>
        <button
          ref={close}
          type="button"
          className="gs-ztray-close"
          aria-label="Close"
          onClick={onClose}
        >
          <CloseMark />
        </button>
      </div>
      <div
        className="gs-ztray-tabs"
        role="tablist"
        aria-label={title}
        onKeyDown={arrowKeys("across")}
      >
        {tabs.map((t) => {
          const on = t.seat === seat && t.zone === zone;
          const n = pile(t.seat, t.zone).length;
          return (
            // Spec 0242 (Decision 105 S5 B) -- the game's button look, the open tab softly tinted.
            <WindowButton
              key={`${t.seat}:${t.zone}`}
              look="quiet"
              role="tab"
              aria-selected={on}
              className={`gs-btn-small gs-ztray-tab${on ? " gs-ztray-tab-on" : ""}`}
              onClick={() => onZone(t)}
            >
              {t.zone === "hand"
                ? seenHand(t.seat)
                  ? "Hand as seen"
                  : "Hand"
                : `${whose(t.seat)} ${t.zone}`}{" "}
              · {n}
            </WindowButton>
          );
        })}
      </div>
      {asSeen && asSeen.since.length > 0 && (
        <p className="gs-ztray-since">
          <b>Since then:</b> {sinceThen(asSeen)}
        </p>
      )}
      {cards.length === 0 && <p className="gs-viewer-empty">Nothing here.</p>}
      <ul className={`gs-ztray-cards${zone === "hand" ? " board-other-hand" : ""}`}>
        {cards.map(({ card, copies }) => {
          const notes = zoneNotes(card, zone);
          const naming = !!nameable?.has(card.id);
          const casts = !naming && !!castable?.has(card.id) && !!onCast;
          return (
            <li key={card.id}>
              <button
                type="button"
                className={`gs-viewer-card gs-ztray-card${naming ? " gs-nameable" : ""}${casts ? " gs-castable" : ""}`}
                data-aimed={aimed?.ids.has(card.id) ? "true" : undefined}
                data-object-id={card.id}
                data-choosable={casts ? "true" : undefined}
                aria-label={[
                  `${card.name}${copies > 1 ? `, ${numberWord(copies)} copies` : ""}`,
                  card.types,
                  ...notes,
                  casts ? "you may play it now" : "",
                ]
                  .filter(Boolean)
                  .join(", ")}
                onClick={() =>
                  naming && onName
                    ? onName(card.id)
                    : casts
                      ? onCast?.(card.id)
                      : onInspect(card.id)
                }
              >
                {card.art && !(card.faceDown && !card.known) ? (
                  <img src={artUrl(card.art)} alt="" draggable={false} />
                ) : (
                  <span className="gs-ztray-plain">
                    <b>{card.faceDown && !card.known ? "Face down" : card.name}</b>
                    <span>{card.types}</span>
                  </span>
                )}
                {copies > 1 && <span className="gs-ztray-many">×{copies}</span>}
                {aimed?.ids.has(card.id) && <TargetPointer theirs={aimed.theirs} />}
              </button>
              {notes.length > 0 && <span className="gs-ztray-note">{notes.join(", ")}</span>}
            </li>
          );
        })}
      </ul>
      {/* Spec 0057, item 2 -- Peek and "or hold Space", clear of the close. */}
      <PeekFoot className="gs-ztray-foot" />
    </WindowShell>
  );
}

/**
 * Spec 0103, item 3 -- the medallion's ring, filled to [progress] (0..1) as
 * the replay plays: set on the ring itself, so the screen is not redrawn for it.
 */
function replayRing(progress: number) {
  const ring = document.querySelector<SVGCircleElement>(".gs-reveal-replaying .gs-reveal-ring-pg");
  if (ring) ring.style.strokeDashoffset = String(REPLAY_RING_C * (1 - progress));
}

// --- the game menu and the chat drawer ------------------------------------------------------

/**
 * Spec 0242 (Decision 105 S2 A) -- "Concede this game?" and "End this match for
 * both players?", in the shared game window beside the gear. Escape, Enter and
 * the gold button all keep playing; ending takes the plain button. Tab stays
 * inside and Peek fades it, as in every window (spec 0231).
 */
export function EndAsk({
  what,
  opponent,
  busy,
  onEnd,
  onKeep,
}: {
  what: "concede" | "abandon";
  /** Who wins if you concede; null before the game has said. */
  opponent: string | null;
  /** The match is being ended: nothing more to press. */
  busy: boolean;
  onEnd: () => void;
  onKeep: () => void;
}) {
  const concede = what === "concede";
  const title = concede ? "Concede this game?" : "End this game for both players?";
  const keep = () => {
    if (!busy) onKeep();
  };
  // Enter is this question's before the game's own (a focused button keeps its own).
  useKeyOwner("Enter", ENTER_ORDER.gameMenu, true, keep, (event) => {
    const at = event.target as HTMLElement | null;
    return !at?.closest("button, a, [role=button]") || !!at.closest(".bf-card, .gs-life");
  });
  return (
    <WindowShell
      frame="bubble"
      className="gs-end-ask"
      label={title}
      escape={{ rank: ESCAPE_ORDER.gameMenu, on: keep }}
    >
      <WindowHead from={concede ? "Concede" : "Abandon game"} title={title} />
      <p className="gs-question-prompt">
        {concede
          ? `${opponent ?? "Your opponent"} wins, and it can't be undone.`
          : "Nobody wins, and it can't be resumed."}
      </p>
      <WindowActions>
        <WindowButton look="quiet" disabled={busy} onClick={onEnd}>
          {concede ? "Concede" : "End the game"}
        </WindowButton>
        <WindowButton look="main" disabled={busy} onClick={keep}>
          Keep playing
        </WindowButton>
      </WindowActions>
    </WindowShell>
  );
}

function GameMenu({
  match,
  report,
  live,
  choices,
  listOpen,
  onList,
  concession,
  opponent,
  onConcede,
  bigger,
  onBigger,
  voiceUrl,
  voiceMode,
}: {
  /** Spec 0155 -- this table's Discord voice channel; null: no "Join voice". */
  voiceUrl: string | null;
  /** Spec 0156 -- what Join voice does: "move" (the bot moves you in), "in" (there already) or "open". */
  voiceMode: OwnVoiceMode | null;
  /** Spec 0103, item 6 -- the "Bigger text" switch, and turning it. */
  bigger: boolean;
  onBigger: (on: boolean) => void;
  match: MatchView;
  /** Spec 0039 — what a report from here knows about the game. */
  report: ReportGame | undefined;
  live: boolean;
  /** How many options the question on screen has, or null for none. */
  choices: number | null;
  listOpen: boolean;
  onList: () => void;
  /** Where a concession stands, in words (§7.55). */
  concession: string | null;
  /** Spec 0242 -- the other player's name: who wins if you concede. */
  opponent: string | null;
  onConcede: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  // Spec 0156 -- moved into the table's voice on the click, when the bot can.
  const voice = useVoiceClick(
    voiceUrl ? { url: voiceUrl, mode: voiceMode ?? "open" } : null,
    voiceUrl,
  );
  // §7.55: Concede is a real loss, Forge's; Abandon is for a stuck or
  // broken game and has no winner. Each asks first, and only one asks
  // at a time.
  const [confirming, setConfirming] = useState<"concede" | "abandon" | null>(null);
  const [abandoning, setAbandoning] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const dock = useRef<HTMLDivElement | null>(null);
  // The gear's menu closes on a click anywhere else, or Escape (second in
  // the Escape order, after a close-up: spec 0170, Decision 22).
  useKeyOwner("Escape", ESCAPE_ORDER.gameMenu, menuOpen, () => setMenuOpen(false));
  useEffect(() => {
    if (!menuOpen) return undefined;
    const away = (event: MouseEvent) => {
      if (dock.current && !dock.current.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [menuOpen]);
  const abandon = async () => {
    setAbandoning(true);
    const result = await abandonMatch(match.matchId);
    setAbandoning(false);
    setConfirming(null);
    if (!result.ok) setFailure(result.failure.detail);
  };
  const choose = (what: "concede" | "abandon") => {
    setMenuOpen(false);
    setConfirming(what);
  };
  return (
    <div className="gs-dock" ref={dock}>
      {/* Above the icons, opening upwards: the menu, the panels it opens,
          and what became of a concession or an abandon. */}
      <div className="gs-dock-pop">
        {live && menuOpen && (
          <div className="gs-dock-menu" role="group" aria-label="Game menu">
            {/* Spec 0103, item 6 (Q7 A) -- "Bigger text": the menu stays open. */}
            <button
              type="button"
              role="switch"
              aria-checked={bigger}
              className="gs-dock-item gs-dock-item-switch"
              onClick={() => onBigger(!bigger)}
            >
              <span className="gs-dock-item-name">
                Bigger text
                <span
                  className={`gs-dock-switch${bigger ? " gs-dock-switch-on" : ""}`}
                  aria-hidden="true"
                />
              </span>
              <span className="gs-dock-item-what">
                Power and toughness, counters and life totals 25% larger.
              </span>
            </button>
            {/* Spec 0155 -- the table's own Discord voice channel, when there is one. */}
            {voiceUrl && (
              <a
                className="gs-dock-item gs-dock-item-voice"
                href={voiceUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={voice.onClick(() => setMenuOpen(false))}
                data-voice={voice.plan ?? undefined}
              >
                <span className="gs-dock-item-name">
                  {voice.inVoice ? "In voice" : "Join voice"}
                </span>
                <span className="gs-dock-item-what">
                  {voice.inVoice
                    ? "You're in the voice chat for your table."
                    : voice.failed
                      ? "Couldn't move you. Click again to open Discord."
                      : "Talk with your table in Discord."}
                </span>
              </a>
            )}
            {/* Spec 0013 — each option says what it does. */}
            <button type="button" className="gs-dock-item" onClick={() => choose("concede")}>
              <span className="gs-dock-item-name">Concede</span>
              <span className="gs-dock-item-what">End the game now; your opponent wins.</span>
            </button>
            <button
              type="button"
              className="gs-dock-item gs-dock-item-warn"
              onClick={() => choose("abandon")}
            >
              <span className="gs-dock-item-name">Abandon game</span>
              <span className="gs-dock-item-what">
                For a stuck game: it ends for both of you with no winner.
              </span>
            </button>
          </div>
        )}
        {live && confirming && (
          <EndAsk
            what={confirming}
            opponent={opponent}
            busy={abandoning}
            onEnd={() => {
              if (confirming === "abandon") return void abandon();
              setConfirming(null);
              onConcede();
            }}
            onKeep={() => setConfirming(null)}
          />
        )}
        {concession && (
          <span className="gs-menu-failure" role="status">
            {concession}
          </span>
        )}
        {failure && (
          <span className="gs-menu-failure" role="alert">
            {failure}
          </span>
        )}
      </div>
      <div className="gs-dock-row">
        {live && (
          <button
            type="button"
            className="gs-icon-button"
            aria-label="Game menu"
            aria-expanded={menuOpen}
            {...noteAttrs(
              "Game menu",
              `${andList(["Bigger text", ...(voiceUrl ? ["Join voice"] : []), "Concede", "Abandon game"])}.`,
            )}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <GearIcon />
          </button>
        )}
        {/* Spec 0039 — a problem or an idea, beside the gear. */}
        <ReportButton place="game" {...(report ? { game: report } : {})} />
        {choices !== null && choices > 0 && (
          // §7.29 and the keyboard: every answer, as a plain list, from
          // anywhere -- the board is the quick way, never the only way.
          <WindowButton
            look="quiet"
            className="gs-list-choices"
            aria-expanded={listOpen}
            onClick={onList}
          >
            List choices ({choices})
          </WindowButton>
        )}
      </div>
    </div>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M10.3 2h3.4l.5 2.6c.7.2 1.3.5 1.9.9l2.3-1.4 2.4 2.4-1.4 2.3c.4.6.7 1.2.9 1.9l2.6.5v3.4l-2.6.5c-.2.7-.5 1.3-.9 1.9l1.4 2.3-2.4 2.4-2.3-1.4c-.6.4-1.2.7-1.9.9l-.5 2.6h-3.4l-.5-2.6c-.7-.2-1.3-.5-1.9-.9l-2.3 1.4-2.4-2.4 1.4-2.3c-.4-.6-.7-1.2-.9-1.9L1 13.7v-3.4l2.6-.5c.2-.7.5-1.3.9-1.9L3.1 5.6 5.5 3.2l2.3 1.4c.6-.4 1.2-.7 1.9-.9L10.3 2ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"
      />
    </svg>
  );
}

// --- spectating (spec 0067) -----------------------------------------------------------

/** What the one loading screen says while a spectator's game comes (WatchPage too). */
export const SPECTATE_LOADING_WORDS = "Finding the game…";

/** How long the table and the plates take to turn round (Switch sides): fade out, turn, fade in. */
const SWITCH_SIDES_MS = paced(T[700]);

/** Spec 0067, item 1 -- the shield's short red shake as a blow lands (the canvas's A). */
const LIFE_HIT_MS = paced(T[320]);
const LIFE_HIT_FRAMES: Keyframe[] = [
  { transform: "translateX(0)", filter: DROP.lifeHit },
  { transform: `translateX(${SPACE[3]}px)`, offset: 0.17 },
  { transform: `translateX(${SPACE["n2-5"]}px)`, offset: 0.33 },
  { transform: `translateX(${SPACE[2]}px)`, offset: 0.5 },
  { transform: `translateX(${SPACE.n1}px)`, offset: 0.67 },
  { transform: "translateX(0)", filter: `drop-shadow(0 0 0 ${tint(COLOUR.red57, 0)})` },
];

/** Spec 0067, item 8 (A) -- three characters ("-12", "100"): the shield's number shrinks to fit. */
export function lifeIsLong(life: number): boolean {
  return String(life).length >= 3;
}

/**
 * Spec 0067 (checklist 7) -- the public view from the other player's side:
 * the same board, drawn with the other seat at the bottom. Nothing is
 * added or uncovered (a spectator is only ever sent public cards).
 */
export function turnedRound(board: Snapshot | null, flip: boolean): Snapshot | null {
  if (!board || !flip || !board.spectator) return board;
  const other = board.players.find((p) => p.seat !== board.seat);
  return other ? { ...board, seat: other.seat } : board;
}

const EYE = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d={EYE_PATH} />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

/** Spec 0067 (item 10, B) -- top left: "Spectating Alice vs Bob · Stop". */
function SpectatingChip({ names, onStop }: { names: string[]; onStop: () => void }) {
  return (
    <span className="gs-spectating" data-testid="spectating-chip">
      <span className="gs-spectating-eye">{EYE}</span>
      <span>
        Spectating <b>{names.join(" vs ")}</b>
      </span>
      <WindowButton
        look="quiet"
        className="gs-btn-chip"
        onClick={onStop}
        aria-label="Stop spectating"
      >
        Stop
      </WindowButton>
    </span>
  );
}

/** Spec 0067 (checklist 7) -- bottom left: which side you look from, and the switch. */
function SwitchSides({ from, onSwitch }: { from: string | null; onSwitch: () => void }) {
  return (
    <span className="gs-spectating gs-switch-sides">
      <span>
        {from ? (
          <>
            From <b>{from}</b>'s side
          </>
        ) : (
          "From this side"
        )}
      </span>
      <WindowButton look="quiet" className="gs-btn-chip" onClick={onSwitch}>
        Switch sides
      </WindowButton>
    </span>
  );
}

/**
 * Spec 0067 (item 9, B) -- the game is over, for a spectator: one slim card
 * over the final board -- who won and why, Back to the lobby, and Spectate
 * another game when one is running.
 */
export function SpectatorOver({
  over,
  onLeave,
  onAnother,
}: {
  over: GameOver;
  onLeave: () => void;
  onAnother: (() => void) | null;
}) {
  return (
    <WindowShell
      frame="spectatorOver"
      modal={false}
      labelledBy="gs-spectator-over-title"
      data={{ "data-testid": "spectator-over" }}
      peek={false}
    >
      <h2 id="gs-spectator-over-title" className="gs-spectator-over-title">
        {over.word}
      </h2>
      <p className="gs-spectator-over-why">{overWhy(over.sub, over.turn)}</p>
      <div className="gs-spectator-over-buttons">
        <WindowButton look="main" onClick={onLeave}>
          Back to the lobby
        </WindowButton>
        {onAnother && (
          <WindowButton className="gs-spectate-another" onClick={onAnother}>
            {EYE}
            Spectate another game
          </WindowButton>
        )}
      </div>
    </WindowShell>
  );
}

/**
 * Spec 0072 -- where the other player's spell was cast from, on the table:
 * the back that left their fan (as it was drawn), a card of theirs you were
 * shown, their hand's place (a spectator's bottom player, whose hand is not
 * drawn), or their pile's tile.
 */
function placeOf(
  origin: CastOrigin,
  fan: { hidden: readonly Box[]; shown: ReadonlyMap<string, Box> },
  g: Geometry,
  at?: (objectId: string) => Box | null,
  card?: string,
): TheirGlide {
  const where = anchors(g);
  // Spec 0087 -- a card cast from a fan beside a plate (Light Up the
  // Stage's, a foretold card, a suspended one at 0) rises from where it
  // stood there, as one cast from the hand does.
  // Spec 0088 (Q4 C) -- one cast from the top of a library its viewer saw
  // on the tile (Future Sight's) rises from the small card there.
  if (origin.zone === "library" && origin.faceUp)
    return { box: libraryTopBox(g, origin.side), origin: { x: 0, y: 0 } };
  if ((origin.zone === "graveyard" || origin.zone === "exile") && card && at) {
    const stood = at(card);
    if (stood) return { box: stood, origin: { x: 0, y: 0 } };
  }
  // Spec 0082 -- out of the prepared mark on its creature.
  if (origin.zone === "prepared") {
    const creature = origin.on && at ? at(origin.on) : null;
    if (creature)
      return { box: preparedMarkBox(creature, g.cardW, g.cardH), origin: { x: 0, y: 0 } };
    return { box: boxAt(where[`${origin.side}:exile`], g), origin: { x: 0.5, y: 0.5 } };
  }
  if (origin.zone === "hand") {
    if (origin.side === "opponent") {
      const box =
        (origin.shown ? fan.shown.get(origin.shown) : undefined) ??
        (origin.back !== null ? fan.hidden[origin.back] : undefined);
      if (box) return { box, origin: OPPONENT_HAND_ORIGIN };
    }
    const at = where[`${origin.side}:hand`];
    return {
      box: {
        x: at.x - g.cardW / 2,
        y: at.y - g.cardH / 2,
        w: g.cardW,
        h: g.cardH,
        scale: 1,
        rotation: 0,
        z: 0,
      },
      origin: { x: 0.5, y: 0.5 },
    };
  }
  return { box: boxAt(where[`${origin.side}:${origin.zone}`], g), origin: { x: 0.5, y: 0.5 } };
}

/**
 * Spec 0172 (Decision 29) -- the Game over banner's line under the result:
 * why, then the turn, as sentences ("Bob conceded. Turn 7."); no middle dot
 * (that is WHO · CARD's alone).
 */
export function overWhy(sub: string, turn: string): string {
  const said = sub && !/[.!?]$/.test(sub) ? `${sub}.` : sub;
  return [said, turn ? `${turn}.` : ""].filter(Boolean).join(" ");
}
