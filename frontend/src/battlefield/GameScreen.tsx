// The game screen, over the board.
//
// During a match the battlefield takes the whole window: the board, the
// right-hand column (both players, the turn's steps between them, the act
// button), the stack drawn as cards on the board, and whatever Forge is
// asking. The answers are the server-issued actionIds.
//
// Nothing here decides a rule. The board draws the snapshot; a
// click becomes an answer only through interaction.ts's rules over the
// options Forge sent; what a viewer may not see was never sent.

import { orderKept, ordersKey } from "./windows/keptOrders";
import { ONE_ANSWER_MS, oneAnswer } from "./casting/oneAnswer";
import { useTokenLanding } from "./casting/tokenLanding";
import type { TrayBeside } from "./windows/GameWindow";
import { useFocusBy, useKeyOwner } from "./windows/keys";
import { useGoneAfter } from "./motion/goneAfter";
import { ENTER_ORDER, ESCAPE_ORDER, SPACE_ORDER } from "./look/layers";
import { type ReportGame, whoseTurnWords } from "../report/ReportDialog";
import { memo, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useQuestionState } from "./windows/questionState";
import { useLobbyConnection } from "../shell/LobbyConnection";
import { Avatar, avatarUrl } from "../ui/avatars";
import { type AwayMark, GameChat } from "./windows/GameChat";
import { avatarOf, rankOf, roomOf } from "../lobby/lobbyView";
import { PICTURE_M, PICTURE_XL, type PictureSize } from "../ui/pictureSizes";
import { ownVoice } from "../lobby/voice";
import { ControlNotes } from "./sigils/ControlNote";
import { PointedCard } from "./windows/PointedCard";
import { mainWords } from "../base/words";
import { type Snapshot, type SnapshotCard, type SnapshotReveal, targetKey } from "../match/board";
import type { Decision, DecisionOption } from "../match/decision";
import { abandonText, awayEndReport, concessionText } from "../match/words";
import { useAbandonShown } from "./windows/AbandonWindow";
import { EMPTY_MATCH, type MatchState } from "../match/state";
import { settleCatchUp } from "../match/catchUpQueue";
import { type MatchSocket } from "../match/connection";
import { type MatchView, THE_COMPUTERS } from "../lobby/state";
import { resultText, SERVER_UPDATE_WORDS, serverWasUpdated } from "../match/resultWords";
import { headingFor, headingOf, optionalCostTitle } from "../match/questionWords";
import { cancelWords } from "../match/cancelWords";
import { targetTitle } from "../match/targetWords";
import { Board } from "./board/Board";
import { type PiledCard } from "./board/boardTypes";
import { acrossPlayer, aroundOf } from "./board/around";
import { type People, peopleOf } from "./board/people";
import { boardFromSnapshot, keepCards } from "./board/fromSnapshot";
import { useAcross } from "./board/useAcross";
import { WingViews } from "./board/WingViews";
import { exilePile } from "./board/handCards";
import type { BoardData } from "./board/boardData";
import { fanCards } from "./board/pileFan";
import { sameProps } from "./board/sameProps";
import { PRIORITY_KIND, questionOf } from "./board/interaction";
import { DISCARD_KIND, discardCount, discardWords } from "./casting/discard";
import { NO_MARKS, PAY_HOLD_MS, type PayMark, payMarks, withPick } from "./casting/payPicks";
import { nextOfPile } from "./casting/payPile";
import { holdEnds, holdFrom, type PassHold } from "./plate/passUntil";
import { GemTone } from "./casting/PickGem";
import {
  dealIds,
  dealingOf,
  dealReady,
  dealStart,
  dealSteps,
  dealTakeBack,
  dealtCounts,
} from "./casting/dealing";
import { actCancel, gemNumbers, keyButton, NO_TRAY, WRONG_NOTE_MS } from "./casting/choosing";
import { BURST_MS, LoadingRing, useVortexHandover } from "./windows/LoadingRing";
import { payingAbility, watchedAbility } from "./casting/leaving";
import type { Box, Geometry } from "./board/layoutTypes";
import { anchors, boxAt, PACE } from "./motion/motion";
import {
  castCancelled,
  castOrigin,
  type CastOrigin,
  freeCast,
  hiddenInHand,
  preparedOn,
} from "./casting/theirCast";
import {
  FLIP_MS,
  FLY_MS,
  HOLD_MS as REVEAL_HOLD_MS,
  type TheirGlide,
} from "./casting/castingTimes";
import { cardOf } from "./windows/windowParts";
import { type AsideRun, type Offset } from "./casting/stepAside";
import { castOutline, castPlace } from "./casting/stepAside";
import { costPips, keepPaying, owingSymbols, type Paying } from "./casting/costPips";
import {
  assignBalls,
  BALLS_LONGEST_MS,
  latestPayment,
  newLedger,
  paymentFor,
  type PayPip,
  pending,
  PILL_HOLD_MS,
} from "./casting/manaBalls";
import { payTitle, sourceOf, targetsTitle } from "./windows/questionWords";
import { openReports } from "./board/reports";
import { useFoldedReports } from "./board/foldReports";
import { WindowButton } from "./windows/GameWindow";
import { carryMoments } from "./board/carry";
import {
  afterSweep,
  betweenGames,
  heldBoard,
  isRestart,
  RESTART_HOLD_MS,
  RESTART_WAIT_MS,
  restartedBy,
  sweepDone,
} from "./windows/restart";
import { libraryTopBox } from "./windows/LibraryTop";
import { listedName } from "../cards/cardNames";
import { reducedMotion } from "./motion/reducedMotion";
import { END_WAIT_MAX_MS, endingOf, endReady } from "./motion/gameEnd";
import { lifeLanded, useLifeLanded } from "./motion/lifeTicks";
import { OutWindow } from "./windows/OutWindow";
import { droppedWord, PauseAct, PauseWindow, type PlateLink, usePauseLook } from "./windows/pause";
import { CATCH_UP_RATE, quicken, useCatchUp } from "./board/catchUp";
import { binaryTitle, ROLL_LINGER_MS } from "./windows/DiceWindows";
import { AskedTitle } from "./windows/GameWindow";
import { stackKeep, handSubjectId, type PointAsk, subjectOf, windowAsk } from "./casting/pointing";
import { type PlanStep, stepAnswer, trayOf } from "./casting/cardPlans";
import { afterAuto, autoAnswer, type Copies, endsCopies, speaksForAll } from "./windows/triggers";
import { holdActive } from "../lobby/activity";
import { useSettled } from "../ui/useSettled";
import { NoticeStack } from "../shell/NoticeStack";
import { inArrival, type Notice } from "../shell/notices";
import { usePageNotices } from "../shell/PageNotices";
import { closeUpOf, fetchAhead, pictureUrl } from "../cards/closeUp";
import { manaSymbols } from "./card/ManaCost";
import { usePictureFailures, withoutFailed } from "./card/artFailures";
import { outWords, STEPS } from "./plate/stops";
import { commandCardBox } from "./board/companion";
import type { ZoneName } from "./board/zoneTray";
import { OPENING_KINDS, optionFor } from "./windows/OpeningHand";
import { type HandAfter, KEEP_MS } from "./windows/opening";
import { useBiggerText } from "./board/biggerText";
import { uiScaleStyle, useUiScale } from "./board/uiScale";
import { type ReplayPair, replayPairOf } from "./board/replay";
import {
  ALL_ATTACK,
  type CombatPlan,
  combatTargets,
  DECLARE_KINDS,
  joinable,
  onlyTarget,
  planAnswer,
  planFor,
} from "./casting/combatPlan";
import { T } from "./look/lookValues";
import { OwnNames } from "./windows/Titled";
import { nameOf, SeatsContext } from "./plate/seats";
import { EndEnter } from "./plate/plateEnd";
import { CompanionContext, companionSides, RESPONSE_WINDOW_MS } from "./plate/plateIcons";
import { PAUSE_SHAKE_FRAMES, PAUSE_SHAKE_MS, placingTriggers } from "./plate/quietActs";
import { Rail } from "./plate/Rail";
import {
  afterPaint,
  announcedFromHand,
  castGoneTile,
  castOnItsWay,
  RISE_CAP_MS,
  spellOf,
  stackUnder,
} from "./casting/castOnItsWay";
import { cancelKind, combatWords, yourMoveWords } from "./casting/combatWords";
import { StartBanner, TurnBanner, useWonRoll } from "./motion/turnStart";
import type { PlayAgain } from "../match/playAgain";
import { endingWords, type GameOver, ResultBanner } from "./windows/ResultBanner";
import { voteTitle } from "./windows/playersWords";
import { NOTHING_NOTE_MS } from "./windows/ActionPopup";
import { Inspect, StackInspect } from "./windows/Inspect";
import { ZoneViewer } from "./windows/ZoneViewer";
import { GameMenu } from "./windows/GameMenu";
import {
  SPECTATE_LOADING_WORDS,
  SpectatingChip,
  SpectatorOver,
  SWITCH_SIDES_MS,
  SwitchSides,
  turnedRound,
} from "./windows/Spectating";
import "./game.css";
import { connectGame } from "./board/connectGame";
import { castAside, castGone } from "./casting/castAside";
import { pickCard } from "./board/pickCard";
import { openingWindowAt } from "./windows/openingWindow";
import { questionWindowAt } from "./windows/questionWindow";
import { tableOverlay } from "./board/tableOverlay";

/** A beat after the other player's card lands on the stack, before the board may move on. */
export const LANDING_BEAT_MS = T[250]; // not paced: a wait
/**
 * How long an opponent's spell nobody could answer stays on screen. Derived from the flight it must
 * cover -- their
 * card's flip, face-up hold and flight to the stack (CastingCard.tsx) plus a
 * landing beat -- never a fixed number shorter than the flight (it was 1500
 * against a 1630 ms flight, so the card never reached the stack). With the
 * worker's stack rest the next board comes later anyway; this matters for a
 * board that arrives without one (a Lab game, "Let it all resolve").
 */
export const THEIR_SPELL_HOLD_MS = FLIP_MS + REVEAL_HOLD_MS + FLY_MS + LANDING_BEAT_MS;
/**
 * The owner's choice: how long a board whose spell changed target is held, so
 * its target pointer is seen on the new target before the spell resolves on the
 * next board.
 */
export const RETARGET_HOLD_MS = 1200; // not paced: a limit

/** A stack entry on both boards aims at something new (as many targets, one changed). */
function retargeted(was: Snapshot, now: Snapshot): boolean {
  return now.stack.some((entry) => {
    const before = was.stack.find((b) => b.id === entry.id);
    if (!before || entry.targets.length === 0 || before.targets.length !== entry.targets.length)
      return false;
    return entry.targets.some((t, i) => targetKey(t) !== targetKey(before.targets[i]!));
  });
}
/** No card lit: one set, so a new question shows it without a new object. */
const NONE_LIT: ReadonlySet<string> = new Set();
/** No card picked to discard. */
const NO_PICKS: string[] = [];

export function GameScreen({
  match,
  me,
  onLeave,
  watching = false,
  onSpectateAnother = null,
  again = null,
  onLeaveGame = null,
}: {
  match: MatchView;
  me: string;
  /** Back to the lobby, once the game is over. */
  onLeave: () => void;
  /** A spectator: the public table, never asked, nothing to send. */
  watching?: boolean;
  /** A spectator's "Spectate another game", when one is running; null when none. */
  onSpectateAnother?: (() => void) | null;
  /** "Play Again" on the end screen; null when there is none to press. */
  again?: PlayAgain | null;
  /** Out of a game the others play on: leave it. The answer is why not, or null. */
  onLeaveGame?: (() => Promise<string | null>) | null;
}) {
  const { lobby } = useLobbyConnection();
  const mine = match.participants.find((seat) => seat.userId === me);
  const [game, setGame] = useState<MatchState>(EMPTY_MATCH);
  const socketRef = useRef<MatchSocket | null>(null);
  // LAUNCHING counts as live: the mulligans come before the match row
  // turns RUNNING (waiting for RUNNING there would deadlock).
  const live = match.status === "RUNNING" || match.status === "LAUNCHING";
  // A spectator is told the end on this socket (MATCH_ENDED),
  // not by the lobby: the result, by seat. A spectator's socket the server
  // closed for good with no word (a server restarted under it) is over too.
  const ended = watching ? (game.ended ?? null) : null;
  const lostTouch = watching && game.connection === "closed" && !ended;
  const result: MatchView = ended
    ? { ...match, status: ended.status, failureCode: ended.failureCode, outcome: ended.outcome }
    : match;
  // The server stopped under the game (an update): over, and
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
  // The result banner put away, to look at how the game ended.
  const [resultAside, setResultAside] = useState(false);
  // "Bigger text", from this browser (proxic.biggerText).
  const [bigger, setBigger] = useBiggerText();
  // The screen's one scale: height / 1080, never under 1.
  const uiScale = useUiScale();
  // The keyboard ring on a typing box waits for the Tab key.
  useFocusBy();
  // Shown only when it lasts: a refresh or a blip is not news.
  // An open connection may also have been silent for
  // 5 s (connection.ts SILENCE_MS): the notice after the same settle, ~6.5 s.
  const reconnecting = useSettled(
    game.connection === "reconnecting" || game.stalled === true,
    1500,
  );
  // The page's notices, top right of the table. The game's own grey "GAME"
  // notices are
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
      // A spectator's hiccup: the game carries on, and so do they.
      // A player's own line down pauses the game for everyone.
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

  // The page's own leave, for a game found over as it loads.
  const leaveRef = useRef(onLeave);
  leaveRef.current = onLeave;
  useEffect(() => {
    return connectGame({ live, setGame, matchId: match.matchId, watching, leaveRef, socketRef });
  }, [match.matchId, live, watching]);

  // A spell the other player cast, that you could not
  // answer, resolved before it was ever drawn -- it read as being skipped.
  // A board that shows it on the stack is held THEIR_SPELL_HOLD_MS before the next is
  // drawn, unless a question for you arrives first (then you see it on
  // the question's board anyway).
  // After a stall, the boards missed are replayed at
  // 3x (or the table goes straight to now past the limit): the board drawn
  // meanwhile. `game.board` stays the newest for everything that answers.
  // The owner's choice: past the limit, the missed moves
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
  // A click on the table or the act button skips
  // to now (the Board hurries whatever is moving on the same click).
  const skipCatchUp = catchUp.skip;
  useEffect(() => {
    const root = screenRef.current;
    if (!catching || !root) return undefined;
    const skip = () => skipCatchUp();
    root.addEventListener("pointerdown", skip, true);
    return () => root.removeEventListener("pointerdown", skip, true);
  }, [catching, skipCatchUp]);
  // Every animation started while catching up plays at 3x.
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
  // The close-ups of the cards in view, fetched ahead so a
  // zoom is sharp at once. Each picture is fetched once per tab -- and,
  // at its one address, once per browser across games.
  useEffect(() => {
    if (!latest) return;
    const cards = [...latest.hand, ...latest.battlefield, ...latest.otherHands, ...latest.stack];
    fetchAhead(cards.flatMap((card) => (card.art ? [closeUpOf(pictureUrl(card.art))] : [])));
  }, [latest]);
  const [held, setHeld] = useState<Snapshot | null>(null);
  // A question waits until the table is live again.
  const askedNow = !finished && game.decision !== null && !catching;
  // A player the game is asking is not away.
  useEffect(() => {
    holdActive(askedNow);
    return () => holdActive(false);
  }, [askedNow]);
  const spotlight = game.spotlight;
  const askedRef = useRef(askedNow);
  askedRef.current = askedNow;
  useEffect(() => {
    // Only when you are not asked: a question shows the stack itself.
    // Nor while catching up: the replay holds each board itself.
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
  /** The board pair the newest report arrived with, while the table still shows it. */
  const replayPair = useRef<ReplayPair | null>(null);
  const frames = useRef<{ current: Snapshot | null; previous: Snapshot | null }>({
    current: null,
    previous: null,
  });
  // (checklist 7) "Switch sides": a spectator looks from the
  // other player's side. The public view is the same for both (no hand,
  // nothing face down is named), so this only turns the table round.
  const [turnsRound, setTurnsRound] = useState(0);
  // The turn: the table fades to the felt, turns round under it, and fades
  // back while the plates glide to their new ends (nothing jumps).
  const [turning, setTurning] = useState(0);
  const isTurning = useRef(false);
  const switchSides = useCallback(() => {
    // With reduced motion there is no fade to turn under: at once.
    if (reducedMotion()) {
      setTurnsRound((n) => n + 1);
      return;
    }
    // Turning already: a second click is not another turn.
    if (isTurning.current) return;
    isTurning.current = true;
    setTurning((n) => n + 1);
    window.setTimeout(() => setTurnsRound((n) => n + 1), SWITCH_SIDES_MS / 2);
  }, []);
  useEffect(() => {
    if (turning === 0) return undefined;
    const timer = window.setTimeout(() => {
      isTurning.current = false;
      setTurning(0);
    }, SWITCH_SIDES_MS);
    return () => window.clearTimeout(timer);
  }, [turning]);
  // The owner's choice: a spell's target changed: that
  // board is held RETARGET_HOLD_MS, so its pointer is seen on the new target
  // before the spell resolves on the next board (no swing now;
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
  // Karn restarted the game. Game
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
  /** Game 2's board after the sweep, with its first board's moves (the deal). */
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
    : // A held spell is never drawn once you are asked or the
      // table catches up (the effects above drop it a render later).
      (dealRef.current?.board ?? retargetHeld ?? (held && !askedNow && !catching ? held : latest));
  // The owner's choice: a picture that would not load is
  // taken off every card wearing it, so each draws its words instead.
  const pictureFailures = usePictureFailures();
  const round = useMemo(
    () => turnedRound(shownBoard, watching ? turnsRound : 0),
    [shownBoard, watching, turnsRound],
  );
  // In a game of 3 or 4: who sits across, and who at the sides.
  const { across, settling, turnTo } = useAcross(
    round,
    askedNow && game.decision?.kind !== PRIORITY_KIND,
  );
  const board = useMemo(() => {
    const whole = pictureFailures > 0 ? withoutFailed(round) : round;
    const around = whole ? aroundOf(whole, across) : undefined;
    return whole && around ? { ...whole, around } : whole;
  }, [round, pictureFailures, across]);
  const leads = useMemo(
    () =>
      board?.around
        ? Object.fromEntries((board.commanders ?? []).map((c) => [c.card.id, c.seat]))
        : undefined,
    [board],
  );
  // What a report sent from here knows about this moment.
  const reportGame = useMemo<ReportGame | undefined>(() => {
    if (!board) return undefined;
    const them = acrossPlayer(board);
    const names = [...board.battlefield, ...board.hand, ...board.stack]
      .map((card) => card.name)
      .filter((name) => name && name !== "Face-down");
    return {
      matchId: match.matchId,
      opponent: them?.name ?? "your opponent",
      turn: board.turn,
      // Never the raw phase, never "their's turn".
      whose: whoseTurnWords(board.activeSeat === board.seat, them?.name),
      step: STEPS.find((s) => s.phases.includes(board.phase))?.label ?? "",
      cards: [...new Set(names)].sort(),
    };
  }, [board, match.matchId]);
  if (board && board !== frames.current.current) {
    // A spectator's table turned round is not a move: nothing
    // flies from where it was drawn on the other side (the turn is a fade).
    const turned = frames.current.current !== null && frames.current.current.seat !== board.seat;
    // The pair the newest report came with;
    // any other board drops it (the table is no longer what it showed).
    replayPair.current = restarting || turned ? null : replayPairOf(frames.current.current, board);
    // Game 2's board after the sweep's empty table is
    // compared as game 2's start (its deal, Karn's cards out of exile).
    frames.current = {
      current: board,
      previous: turned ? null : afterSweep(frames.current.current, board),
    };
  }
  // The replay playing (the pair, and how far it
  // is); it ends the moment another board is drawn.
  const [replaying, setReplaying] = useState<{ pair: ReplayPair; n: number } | null>(null);
  const replayNow = replaying && replaying.pair.next === board ? replaying : null;
  useEffect(() => {
    if (replaying && replaying.pair.next !== board) setReplaying(null);
  }, [replaying, board]);
  const replayN = useRef(0);
  // The boards this seat was sent: one never drawn (skipped while another was
  // held) gives its one-time moments to the board that is.
  const received = useRef<readonly Snapshot[]>([]);
  received.current = game.recent ?? [];
  // The cards nothing happened to stay the same objects (keepCards).
  const dataBefore = useRef<BoardData | null>(null);
  const data = useMemo(() => {
    if (!board) return null;
    const before = frames.current.previous;
    const skipped = received.current.filter(
      (s) => !before || s.gameEpoch !== before.gameEpoch || s.stateRevision > before.stateRevision,
    );
    // (found building it) a step the game passed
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
  // Every card in a graveyard or an exile now (a card that
  // leaves its fan but stays there sinks back into its tile).
  const pileCards = useMemo(
    () => new Set(board ? [...board.graveyard, ...board.exile].map((card) => card.id) : []),
    [board],
  );
  // Where each of those lies, and its picture: a spell
  // aiming at one draws its ribbon to the tile, the card peeking out of it.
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
          // "Your graveyard" / "Bob's graveyard" (as the tiles' notes).
          pile: `${
            card.seat === board.seat && !board.spectator
              ? "Your"
              : `${board.players.find((p) => p.seat === card.seat)?.name ?? "Their"}'s`
          } ${zone}`,
        });
    }
    return out;
  }, [board]);
  // The stack entry whose beams show (the Board says):
  // the life shields follow it, not the front of the stack.
  const [stackFocusId, setStackFocusId] = useState<string | null>(null);
  // What it aims at in the piles: the opened pile's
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
  // The play log only as far as the board on the table: a line
  // that came with a board still held back (a spell shown for a moment) waits
  // for it (HID-005: never ahead of the table).
  const shownRevision = board?.stateRevision ?? -1;
  const playLog = useMemo(
    () => (game.playLog ?? []).filter((line) => line.rev <= shownRevision),
    [game.playLog, shownRevision],
  );
  // The loading ring only once loading takes a moment: a refreshed game
  // draws its board in a few hundredths of a second, and the ring
  // flashing first looked like a hiccup.
  // (checklist 8) a spectator's page has shown the swirl since
  // the click, so it carries straight on -- one loading screen, not two.
  const ringWait = useSettled(!(data && board), 400);
  const ringDue = ringWait || (watching && !(data && board));
  // The corner icons wait for the board. A start that hangs
  // must still be abandonable, so after a long wait the gear comes back.
  const longLoad = useSettled(!(data && board), 20_000);
  const drawn = Boolean(data && board);
  // The loading screen stays on past the board's arrival for
  // its burst (BURST_MS), over the table, which is drawn at once.
  const vortex = useVortexHandover(drawn, ringDue);
  // Said once: the banner, and the column's button under it. A
  // spectator is nobody's "you"; a spectator goes back to the lobby, a
  // player to their room, which is open again with both still seated.
  const winnerSeat = updated ? null : (result.outcome?.winningSeat ?? null);
  const winnerId = match.participants.find((seat) => seat.seatNumber === winnerSeat)?.userId;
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
        face: winnerId ? (
          <Avatar
            avatar={avatarOf(lobby, winnerId)}
            size={PICTURE_XL}
            rank={rankOf(lobby, winnerId)}
          />
        ) : undefined,
      }
    : null;

  // The end of the game: the banner waits until the last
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
  // The same set while the same things are on view, so the
  // question (and all that is worked out from it) stays the same object
  // across boards that only moved or tapped what was already there.
  const visibleBefore = useRef<ReadonlySet<string>>(new Set());
  const visible = useMemo(() => {
    const ids = new Set<string>();
    if (!board) return keptSet(visibleBefore, ids);
    for (const card of [...board.battlefield, ...board.hand]) ids.add(card.id);
    // A library's top card on its tile is clicked as a card.
    for (const card of board.libraryTop ?? []) ids.add(card.id);
    // The owner's choice: a card in a fan beside a
    // plate is clicked as a card, like a hand card: its options are the
    // fan card's, so your move opens no window for it. A pile card the fan
    // does not draw (look-only) stays listed.
    // The owner's choice: one behind a fan's "+N"
    // too: it is played from the pile viewer the "+N" opens, so it opens
    // no window either.
    for (const card of fanCards(board)) ids.add(card.id);
    for (const entry of board.stack) ids.add(entry.id);
    for (const player of board.players) ids.add(`player:${player.seat}`);
    // The owner's choice: a companion beside its plate is clicked as
    // a card: paying {3} for it opens no "Your move" window.
    for (const card of board.companions ?? []) ids.add(card.id);
    // And a commander waiting in its box: a click there casts it.
    for (const c of board.commanders ?? []) if (c.place === "command") ids.add(c.card.id);
    return keptSet(visibleBefore, ids);
  }, [board]);

  // No question over a held or sweeping table: game 2's
  // first questions (the mulligan) wait for its board and deal (PROTO-002 is
  // kept: the state is there, only drawn late).
  // Set aside while the table catches up; shown (and
  // any countdown started) once it is live.
  // And a question's own cards (a scry's, a search's): their words too.
  const landing = useTokenLanding(game.decision, board);
  // Out of the game with a question still open: it is not yours any more.
  const notMine =
    !watching && (board?.players.some((p) => p.seat === board.seat && p.out) ?? false);
  const decisionNow =
    finished || restarting || catching || landing || settling || notMine ? null : game.decision;
  const decision = useMemo(
    () => (pictureFailures > 0 ? withoutFailed(decisionNow) : decisionNow),
    [decisionNow, pictureFailures],
  );
  const question = useMemo(
    () => (decision ? questionOf(decision, visible) : null),
    [decision, visible],
  );
  const choosable = useMemo(() => new Set(question?.onBoard.keys() ?? []), [question]);
  // The fan's cards this player may play now (not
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
  // The cards picked so far to pay a cost: marked, and a click takes one back.
  // Held between a pick and the next question (payPicks.ts PAY_HOLD_MS).
  // "none" is always the one NO_MARKS, and the question's own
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
  // What each hand card's cast costs right now.
  // From every snapshot of your hand (`costNow`), not only
  // the options of a "what will you play" question -- so the cost stays
  // reduced while you pay, target, wait, and on the other player's turn.
  const handCosts = useMemo(() => {
    const costs = new Map<string, string>();
    for (const card of board?.hand ?? []) if (card.costNow) costs.set(card.id, card.costNow);
    return costs;
  }, [board]);
  // And the card being cast keeps the cost it had in
  // the hand until the game says what is being paid.
  const lastHandCosts = useRef(new Map<string, string>());
  for (const card of board?.hand ?? []) {
    // Back at its printed cost: nothing to remember.
    if (card.costNow) lastHandCosts.current.set(card.id, card.costNow);
    else lastHandCosts.current.delete(card.id);
  }
  const unpayable = useMemo(() => {
    const dim = new Set<string>();
    for (const [id, options] of question?.onBoard ?? []) {
      if (options.every((o) => !o.payable)) dim.add(id);
    }
    return dim;
  }, [question]);

  // The card selected and what it offers belong to one
  // question: a new one is drawn without them from its first render.
  const asking = decision?.decisionId ?? null;
  const wonRoll = useWonRoll(
    match.matchId,
    mine?.seatNumber ?? null,
    match.participants.find((seat) => seat.userId !== me)?.seatNumber ?? null,
    decision?.kind ?? null,
  );
  const [selected, setSelected] = useQuestionState<string | null>(asking, null);
  const [offer, setOffer] = useQuestionState<DecisionOption[] | null>(asking, null);
  // B7: a card clicked that cannot act now says why,
  // briefly, beside it -- not a window.
  // In the ability panel, until clicked away (it faded).
  const [why, setWhy] = useState<{ objectId: string; text: string } | null>(null);
  // A click that only selects (the blue ring): a note
  // by the card that fades. `n` counts clicks, so each one shows it again.
  const [nothing, setNothing] = useState<{ objectId: string; n: number; text: string } | null>(
    null,
  );
  // Gone in its time, whether or not its fade ran.
  useGoneAfter(nothing, NOTHING_NOTE_MS, setNothing);
  // The owner's choice: a wrong click while the game asks for a choice:
  // the card shakes, then the game's reason sits at it for about 3 s. `n`
  // counts clicks, so each shakes again; nothing chosen so far changes.
  const [wrong, setWrong] = useState<{ objectId: string; text: string; n: number } | null>(null);
  useEffect(() => {
    if (!wrong) return undefined;
    const timer = window.setTimeout(() => setWrong(null), WRONG_NOTE_MS);
    return () => window.clearTimeout(timer);
  }, [wrong]);
  const [inspecting, setInspecting] = useState<string | null>(null);
  // A stack card being read has resolved: its close-up is over, and with it the pause.
  useEffect(() => {
    if (inspecting?.startsWith("stack:") && board && !board.stack.some((e) => e.id === inspecting))
      setInspecting(null);
  }, [inspecting, board]);
  // A companion or a commander beside a plate draws its picture and opens its close-up.
  const companionTools = useMemo(() => ({ artUrl: pictureUrl, onInspect: setInspecting }), []);
  const [viewer, setViewer] = useState<{
    seat: number;
    zone: ZoneName;
  } | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatSlot, setChatSlot] = useState<HTMLElement | null>(null);
  // The chat icon flashes when somebody ELSE says something while the
  // chat is closed. By the line's id, not a count: the
  // log keeps only the latest lines, so its length stops growing.
  // The owner's choice: the other player has been away as long
  // as the server's away setting (game.awayMinutes, from the greeting): the
  // one still here may keep waiting, or end the game as the other's
  // concession. The server checks the time again; this only says when to
  // offer it. "away" is the GAME connection's drop
  // (MATCH_PAUSED), no longer the lobby's presence; the budget may open it
  // sooner (MATCH_PAUSED's awayAt).
  // With 3 or 4, "the other" is whoever it is about.
  const idAt = (seat: number | undefined) =>
    match.participants.find((p) => p.seatNumber === seat)?.userId ?? null;
  // Who still plays besides you, and those of them who are players, not the computer.
  const stillIn = match.participants.filter(
    (p) => p.userId !== me && !board?.players.some((b) => b.seat === p.seatNumber && b.out),
  );
  const leftHere = stillIn.filter((p) => !THE_COMPUTERS.includes(p.userId));
  const mySeatNow = watching ? null : (mine?.seatNumber ?? null);
  const iAmOut =
    match.participants.length > 2
      ? (board?.players.find((p) => p.seat === mySeatNow)?.out ?? null)
      : null;
  // The game refused the ending "End the game" sent: told to
  // this player (the one who pressed it) in the report window; none once the
  // result is on screen (it says the game is over), none for a spectator.
  const awayRefusal = watching || finished ? null : awayEndReport(game.awayEnd);
  // The pause: who dropped, and how this page shows it (pause.tsx).
  // A title or a button in main words leaves these as they are written.
  const ownNamesKey = board
    ? [
        ...board.players.map((p) => p.name),
        ...[...board.battlefield, ...board.hand, ...board.graveyard, ...board.exile, ...board.stack]
          .map((c) => c.name)
          .filter((name) => mainWords(name) !== name),
      ].join("\n")
    : "";
  const ownNames = useMemo(
    () => [...new Set(ownNamesKey.split("\n"))].filter(Boolean),
    [ownNamesKey],
  );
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
  const theirPause = watching ? null : pause.dropped;
  // Which drop (the server's own time for it): OK and Keep waiting are for this drop.
  const goneSince = live && theirPause ? theirPause.at.key : null;
  // One more player who agrees asks you again.
  const agreed = theirPause?.at.agreed ?? [];
  const waitKey = goneSince === null ? null : `${goneSince}:${agreed.length}`;
  const [keptWaiting, setKeptWaiting] = useState<string | null>(null);
  // Answer 2 -- the pause window, once per drop: OK closes it for this drop.
  const [pauseOk, setPauseOk] = useState<number | null>(null);
  // The first turn has begun: before it, End the game ends the
  // game with no winner (the away window says so).
  const started = (game.board?.turn ?? 0) > 0;
  const awayLong =
    !watching &&
    !iAmOut &&
    live &&
    theirPause !== null &&
    pause.now >= theirPause.at.awayAt &&
    keptWaiting !== waitKey;
  // Playing on without them takes everyone here; with nobody else left to play, you win.
  const here = leftHere.filter((p) => !game.paused?.[p.seatNumber]);
  const agreedHere = here.filter((p) => agreed.includes(p.seatNumber));
  const iAgreed = mySeatNow !== null && agreed.includes(mySeatNow);
  const playOn =
    stillIn.length > 1
      ? {
          agreed: [...(iAgreed ? ["You"] : []), ...agreedHere.map((p) => seatName(p.seatNumber))],
          waiting: [
            ...here.filter((p) => !agreedHere.includes(p)).map((p) => seatName(p.seatNumber)),
            ...(iAgreed ? [] : ["you"]),
          ],
        }
      : null;
  // Abandon Game: the other player's question, or what became of mine.
  const abandon = useAbandonShown(
    live && !finished ? game.abandon : null,
    iAmOut ? null : mySeatNow,
  );
  // Whom its window is about: who asked, who plays on, or who has not answered.
  const abandonAbout = game.abandon?.declined
    ? game.abandon.by
    : game.abandon?.seat !== mySeatNow
      ? game.abandon?.seat
      : leftHere.find((p) => !game.abandon?.agreed?.includes(p.seatNumber))?.seatNumber;
  const aboutSeat = awayLong ? theirPause?.seat : (abandonAbout ?? stillIn[0]?.seatNumber);
  const theirId = idAt(aboutSeat);
  const theirName = aboutSeat === undefined ? "The other player" : seatName(aboutSeat);
  // Out of the game the others play on: said once, as it happens.
  const [outTold, setOutTold] = useState(true);
  const wasOut = useRef<boolean | null>(null);
  useEffect(() => {
    if (!board) return;
    if (wasOut.current === false && iAmOut) setOutTold(false);
    wasOut.current = iAmOut !== null;
  }, [board, iAmOut]);
  const pauseWindowShown =
    !abandon.shown &&
    !watching &&
    live &&
    theirPause !== null &&
    pause.shown &&
    !awayLong &&
    pauseOk !== goneSince &&
    keptWaiting !== waitKey;
  // The plate (the owner's choice): on every dropped seat's plate but this
  // page's own.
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
  // A resting spell's ring: stopped while paused, whole again after.
  const resumedAt = game.resumed?.at ?? 0;
  const restPause = useMemo(
    () => ({ held: gamePaused, epoch: resumedAt }),
    [gamePaused, resumedAt],
  );
  // The act button while paused: this page's own line down
  // (Bob's screen), another seat dropped, or "is back" for 1 s.
  const pauseActNode =
    !live || finished ? null : !watching && reconnecting ? (
      <PauseAct look={pause} mine />
    ) : pause.goesOn && !watching ? (
      <PauseAct look={pause} onEnd={pause.endLook} />
    ) : pause.dropped && pause.shown ? (
      <PauseAct look={pause} onPoke={watching ? undefined : pause.poke} />
    ) : null;
  // While paused a move is refused here as well as by the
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
  // Each stack object with its caster's picture.
  const stackShown = useMemo(
    () =>
      (data?.stack ?? []).map((entry) => {
        const userId = match.participants.find((p) => p.seatNumber === entry.seat)?.userId;
        return { ...entry, caster: userId ? avatarUrl(avatarOf(lobby, userId)) : null };
      }),
    [data, match.participants, lobby],
  );
  // A new question (or none) starts without what the last one had picked
  // (kept with its question, not cleared a render late).
  const [listOpen, setListOpen] = useQuestionState(asking, false);
  // The open window's own title, for the act button's
  // line, kept with the question it was said for (a window says it before
  // this screen's own effects run).
  const [titled, setTitled] = useState<{ asking: number | null; title: string | null }>({
    asking: null,
    title: null,
  });
  const setAskedTitle = useCallback(
    (title: string | null) =>
      setTitled((was) => (was.asking === asking && was.title === title ? was : { asking, title })),
    [asking],
  );
  const askedTitle = titled.asking === asking ? titled.title : null;

  // The owner's choice: what the player chose to answer
  // once for many copies of one trigger: one target for them all, and "Yes
  // to all". The owner's choice: no tick box -- the target chosen aims
  // every copy unless the player chose "Choose each one".
  const [copies, setCopies] = useState<Copies | null>(null);
  // "Choose each one", for this first copy's question alone
  // (kept with its question).
  const [eachCopy, setEachCopy] = useQuestionState(asking, false);
  // The last question answered, by the player or for them: never twice
  // (until its answer is known not to have taken: `untaken`, below).
  const answered = useRef<number | null>(null);

  /** Whether it was sent: false while paused, or for a question already answered. */
  const answer = useCallback(
    (actionId: string | null): boolean => {
      if (!decision) return false;
      // Its answer is on the way: a second click is not another.
      if (answered.current === decision.decisionId) return false;
      // The game is paused: nothing is sent (the server would refuse it).
      if (refusedWhilePaused()) return false;
      answered.current = decision.decisionId;
      // A pause lasts until the player passes --
      // resolving the spell, or moving on.
      if (actionId === null && decision.kind === "chooseSpellAbilityToPlay") setPaused(false);
      attackSent.current = actionId === null && decision.kind === "declareAttackers";
      // The first copy's target, however it was chosen (window or battlefield).
      if (actionId && speaksForAll(decision)) {
        const chosen = decision.options.find((o) => o.actionId === actionId);
        const declined = actionId === decision.arrange?.targets?.cancel;
        setCopies({
          name: decision.about!.name,
          target: eachCopy || declined ? null : (chosen?.objectId ?? null),
          yesLeft: 0,
          noLeft: 0,
          // "Don't ..." on the first copy declines them all.
          ...(declined && !eachCopy ? { decline: true } : {}),
        });
      }
      // The question stays on screen until the server says it was
      // taken; a refusal puts the player back where they were.
      setGame((previous) => ({ ...previous, awaiting: decision.decisionId, notice: null }));
      setSelected(null);
      setOffer(null);
      socketRef.current?.answer(decision.decisionId, actionId);
      return true;
    },
    [decision, eachCopy, refusedWhilePaused, setSelected, setOffer],
  );

  // Answers the player already gave: the same
  // target again, yes again, the rest of an order they clicked. Once per
  // question; a question of another card ends them.
  const [orderQueue, setOrderQueue] = useState<string[]>([]);
  const orders = ordersKey(match.matchId, board?.gameEpoch ?? 1);
  const alwaysOrder =
    decision?.kind === "orderSimultaneousAbilities" && orderQueue.length === 0
      ? orderKept(orders, decision.options)
      : null;
  // The modes ticked in one window, still to give
  // the game's one-mode-at-a-time questions; [] then means "no more".
  // Kept across the other questions casting asks between them (a cost);
  // the next priority question ends it.
  const [modeQueue, setModeQueue] = useState<string[] | null>(null);
  // The opening window held after its question was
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
      // The rest of the cards picked to discard.
      | typeof DISCARD_KIND;
    cards: string[];
  } | null>(null);
  // What the hand is for once the chosen cards are back on the library.
  const [handAfter, setHandAfter] = useState<HandAfter | null>(null);
  // The answers a card tray gave for the game's one-card-at-a-time questions
  // still to come (cardPlans.ts). A question a step does not fit ends the plan.
  // (Brainstorm's put-back is picked with gems and Done, then the order window
  // asks.)
  const [plan, setPlan] = useState<PlanStep[]>([]);
  // "Let it all resolve": the stack objects there when it was
  // pressed. The page passes while only those are left; anything new on
  // the stack, or an empty one, ends it.
  const [resolveAll, setResolveAll] = useState<Set<string> | null>(null);
  // "Pass Until My Turn", while it holds (passUntil.ts).
  const [passHold, setPassHold] = useState<PassHold | null>(null);

  // The spell being cast floats on its own (CastingCard):
  // it rises from where it was clicked, and when it is cast (or cancelled)
  // flies to where it went. `atRef` is the board's latest "where is it".
  //
  // An optional cost (Bargain, kicker) is asked while the
  // card is still in the hand: it floats for that question too. The
  // opponent's spell shows its back until it is on the stack.
  //
  // Always in one place; the stack's next slot
  // (castingStackBox), never the middle of the screen.
  const optionalSource =
    board && decision?.kind === "chooseOptionalCosts" && !board.casting.length
      ? sourceOf(board, decision)
      : null;
  const optionalFromHand =
    optionalSource && board?.hand.some((card) => card.id === optionalSource.id)
      ? optionalSource
      : null;
  // A spell cast with no payment step (Memnite, a cascade) is
  // never in `casting`: the game shows it first on the stack. Read once, on
  // the board it first appears on, it rises as a cast spell does (a Glide to
  // its place), then goes on to the stack as one that was paid for; its stack
  // card waits for it. Not under reduce motion (it simply appears there, as
  // before).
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
    const timer = window.setTimeout(freeRisen, RISE_CAP_MS);
    return () => window.clearTimeout(timer);
  }, [freeCasting, freeRisen]);
  const lastCasting = useRef<{
    card: SnapshotCard;
    hidden: boolean;
    handCount: number;
    /** The other player's: where it was cast from (null: yours). */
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
    /** It sets off from its step aside, to this spot when nothing else holds the spell. */
    from?: Offset | null;
    spot?: Box | null;
    /**
     * It has landed: its stack card is drawn,
     * solid, under it (no longer `hiddenStack`), and the flight goes only
     * once that has been painted (`afterPaint`).
     */
    landed?: boolean;
  } | null>(null);
  // The owner's choice: a spell from your hand
  // whose modes are asked before it is cast (Abrade's "Choose one": the game
  // asks before the card moves, so there is no `casting` entry yet) is the
  // big casting card from that question on, as the optional cost's is: the
  // worker names it (`about.card`). Kept between the mode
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
  // That card, still in the hand on the board, is not drawn there while it
  // floats as the casting card: one card, one place.
  const castFromHand =
    castingNow && board?.hand.some((card) => card.id === castingNow.id) ? castingNow.id : null;
  // The balls: which steps flew, which landed (manaBalls). A
  // landing re-draws the page (the cast card may then go).
  const balls = useRef(newLedger());
  const [, setBallsLanded] = useState(0);
  const ballsLanded = useCallback(() => setBallsLanded((n) => n + 1), []);
  const payments = board?.payments;
  // The last mana's ball flies after the card is cast: the card
  // stays exactly where it is until every ball for it has landed (its pips must still be there to light), then flies as before. Bounded
  // by BALLS_LONGEST_MS, whatever the balls do.
  const lingerSince = useRef<{ id: string; at: number } | null>(null);
  // The casting card's step aside, while a card under it is
  // spent or tapped to pay: one run at a time (stepAside.ts), planned once
  // per board in the overlay (where the board says where each card was).
  const asideRun = useRef<AsideRun | null>(null);
  // The board's latest "where is it" and its size (set as it draws).
  const atRef = useRef<((objectId: string) => Box | null) | null>(null);
  const geometryRef = useRef<Geometry | null>(null);
  const asideSeen = useRef<Snapshot | null>(null);
  // A step cut short: where the card was and where it flies.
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
  castAside({
    board,
    data,
    asideSeen,
    frames,
    atRef,
    asideRun,
    castingNow,
    wasCasting,
    asideCut,
    geometryRef,
  });
  const lingerFor =
    !castingNow &&
    wasCasting &&
    ((payments ?? []).some((p) => p.for === wasCasting.card.id && pending(balls.current, p.n)) ||
      // And back in the middle before it flies (it sets off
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
  // The card being cast whose rise has landed at its place: a
  // question about it is shown only then. Its lands, its targets, Cancel and
  // Escape answer from the first frame all the same.
  const [risen, setRisen] = useState<string | null>(null);
  const castingId = casting?.id ?? null;
  useEffect(() => {
    if (castingId === null) {
      setRisen(null);
      return undefined;
    }
    const timer = window.setTimeout(() => setRisen(castingId), RISE_CAP_MS);
    return () => window.clearTimeout(timer);
  }, [castingId]);
  // In case the step's animation never reports (nothing drew
  // it): the card goes on, as it does for balls that never land.
  useEffect(() => {
    const run = asideRun.current;
    if (!lingering || !run || run.done || run.card !== lingering.id) return undefined;
    const timer = window.setTimeout(() => asideDone(run.key), BALLS_LONGEST_MS);
    return () => window.clearTimeout(timer);
  }, [lingering, asideDone]);
  // This cast's payment: its steps since the card appeared (an
  // earlier cast of the same card, cancelled, is not this one).
  const castSince = useRef<{ id: string; n: number } | null>(null);
  if (!casting) castSince.current = null;
  else if (castSince.current?.id !== casting.id) {
    castSince.current = {
      id: casting.id,
      n: (payments ?? []).reduce((most, p) => Math.max(most, p.n), 0),
    };
  }
  const castPaid = casting ? paymentFor(payments, casting.id, castSince.current?.n ?? 0) : null;
  // The cost under the card being cast: the cost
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
  // The cost the game says this payment began with (convoke's
  // whole {4}{W}, not what was left for the lands) comes first.
  const castCost =
    (castPaid?.cost ? manaSymbols(castPaid.cost) : null) ??
    paying.current?.cost ??
    (casting ? manaSymbols(lastHandCosts.current.get(casting.id) ?? casting.manaCost) : null);
  const castOwing = paying.current?.owing ?? null;
  // The pips for an ability or trigger: every symbol of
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
  } else if (
    abilityPay?.cost &&
    (abilityFlying ||
      abilityHeld ||
      // The other player's ability between their mana: kept while
      // they are still asked about its card (their ability's card stays up).
      (abilityPay.kind === "ability" &&
        abilityPay.seat !== board?.seat &&
        game.asking?.seat === abilityPay.seat &&
        game.asking.subject === abilityPay.for))
  ) {
    stackPay = assignBalls(
      costPips(manaSymbols(abilityPay.cost), manaSymbols(abilityPay.owing)),
      abilityPay.mana,
    );
  }
  // Once this game has shown your sideboard, its pile stays in
  // your row (empty, it is no longer sent), so the piles never change width mid-game.
  const hadSideboard = useRef(false);
  if (board?.sideboard?.length) hadSideboard.current = true;
  const sideboardPile = hadSideboard.current;
  // One place, for every question and between them: no
  // sliding aside, no docking, no remembered spot. The owner's choice: that
  // place is the stack's next slot, big, for either seat's spell: keyed on the
  // board's `casting` entry and the stack under it, never on the question. The
  // owner's choice for every casting card, yours and theirs: the stack keeps
  // one size, so a spell cast while others are on the stack (an answer:
  // Counterspell at Pat's Shock) waits beside it, never over the spell it
  // answers; onto an empty stack it waits at the next slot, where it will land.
  const castBox = (geometry: Geometry, card: SnapshotCard): Box => {
    return castPlace(geometry, stackUnder(board, card.id));
  };
  const castShown = (geometry: Geometry, card: SnapshotCard): Box =>
    castOutline(castBox(geometry, card), card);
  const castingAt = (geometry: Geometry): Box | null =>
    casting ? castShown(geometry, casting) : null;
  // The other player's spell (to a spectator, either
  // player's): where it was cast from, read once, on the board where it
  // first appears being cast (theirCast.ts). A card that was face up there
  // (flashback from the graveyard) is shown face up the whole way.
  // And your own free spell cast from a pile (your cascade): it
  // rises from that pile the same way (nothing was clicked to rise from).
  // And a prepared spell's cast copy, yours too: it rises out of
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
  // Your own spell cast from your graveyard or exile (flashback, escape, an
  // adventure's creature, aftermath) is chosen from the question's list:
  // nothing on the table was clicked, so it rose from nowhere. It rises out of
  // the pile it was in, as the other player's does, with its pips as your own
  // casts have. From its place in the fan, when it stood there (the replay, or
  // a cast chosen from the question's list rather than clicked).
  const ownPileRise = (card: SnapshotCard, geometry: Geometry): Box | null => {
    if (!board || board.spectator || card.seat !== board.seat || theirCast) return null;
    const zone = castOrigin(card, board, frames.current.previous).zone;
    // Cast from the top of the library (Bolas's
    // Citadel): it rises from the small card on the tile, as from a fan.
    // Any other library cast (one found by a search,
    // Panglacial Wurm) rises from the Library tile, as the other player's
    // does (`placeOf`'s tile fallback), never from nowhere.
    if (zone === "library")
      return (frames.current.previous?.libraryTop ?? []).some((c) => c.id === card.id)
        ? libraryTopBox(geometry, "viewer")
        : boxAt(anchors(geometry)["viewer:library"], geometry);
    if (zone === "command" || zone === "partner") return commandCardBox(geometry, "viewer", zone);
    if (zone !== "graveyard" && zone !== "exile") return null;
    return atRef.current?.(card.id) ?? boxAt(anchors(geometry)[`viewer:${zone}`], geometry);
  };
  // The owner's choice: a cast card whose spell
  // left before this screen saw it on the stack glides to where its card is
  // now: its owner's graveyard or exile tile, as the board says (castGoneTile).
  const goneTile = (card: SnapshotCard, geometry: Geometry): Box | null =>
    board ? castGoneTile(card, board, geometry) : null;
  const castingHiddenBy =
    theirCast && board && !theirOrigin?.faceUp
      ? (board.players.find((p) => p.seat === theirCast.seat)?.name ?? "Your opponent")
      : null;
  // Where it glides from: the middle back of their fan
  // as it was drawn (the board before this one), a card of theirs you were
  // shown, or a pile. Chosen once, as the card first appears.
  const riseFrom = useRef<{ id: string; glide: TheirGlide } | null>(null);
  if (!casting) riseFrom.current = null;
  const lastFan = useRef<{ hidden: Box[]; shown: Map<string, Box> }>({
    hidden: [],
    shown: new Map(),
  });
  // Their spell cancelled: back where it came from, at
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
  // The cards lit while a sector or sprocket choice is pointed at.
  // Kept with its question: a new one starts with none lit.
  const [lit, setLit] = useQuestionState<ReadonlySet<string>>(asking, NONE_LIT);
  const lightCards = useCallback((ids: readonly string[]) => setLit(new Set(ids)), [setLit]);
  // The dice rolled: each tumbles once, when first seen; the ones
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
  // The spell being flown already resolved
  // onto the battlefield (nothing answered it): the flight lands on its
  // place there, and the board shows the card only once it has.
  const castFrom = useRef<{ id: string; box: Box } | null>(null);
  const handCountOf = (seat: number) => board?.players.find((p) => p.seat === seat)?.handCount ?? 0;
  // The flight landed: first its stack card is
  // drawn under it, then, a painted frame later, the flight goes. Before,
  // both happened in one render and the stack card faded in from nothing.
  const landFlight = useCallback((key: number) => {
    setFlight((now) => (now && now.key === key ? { ...now, landed: true } : now));
    afterPaint(() => setFlight((now) => (now && now.key === key ? null : now)));
  }, []);
  // The battlefield as it is while a spell is being cast, read on every
  // board: the last one before it is paid is what "new" is measured from.
  const fieldWhileCasting = useRef<Set<string>>(new Set());
  // Not while it lingers for its balls: by then the spell may
  // already be on the battlefield.
  if (castingNow && board)
    fieldWhileCasting.current = new Set(board.battlefield.map((card) => card.id));
  // Chosen once per flight, then kept: the newest card of that name, that
  // player's, not there while it was being cast.
  const landingChoice = useRef<{ key: number; id: string } | null>(null);
  // Their spell cancelled into their hand lands on its place
  // there: a card of theirs you were shown, or the fan's new last back. That
  // card is not drawn until it has landed, then is, exactly there: one card
  // at a time, never two pictures overlapping.
  let flyingOnto: string | null =
    theirBack.current?.origin.shown ?? theirBack.current?.backId ?? null;
  // Lingering for its balls, a spell already resolved is not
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
  // A cancelled card is back in your hand on the board that says
  // so: not drawn there until the big one has flown onto its place (read from
  // `lastCasting` too, on the first drawing, before the flight exists).
  const left = lastCasting.current?.card.id;
  const goingId = (left !== casting?.id ? left : undefined) ?? going?.card.id;
  const backInHand = !!goingId && !!board?.hand.some((card) => card.id === goingId);
  if (backInHand) flyingOnto = goingId;
  useEffect(() => {
    return castGone({
      lastCasting,
      casting,
      theirBack,
      handCountOf,
      asideCut,
      setFlight,
      lingering,
      castingHiddenBy,
      theirCast,
      theirOrigin,
      board,
      fieldWhileCasting,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handCountOf reads this board
  }, [casting, castingHiddenBy, lingering]);
  // While your cast card is in the air, the spell
  // is not also drawn on the stack: it shows there only once the card has
  // flown there, and a spell that resolves first never shows there at all.
  // Read in render (not an effect), so the first frame after the cast is
  // covered too, before the flight exists. The other
  // player's card too, while it turns over, is held and flies (a reveal
  // flight) -- never a second copy waiting on the stack with its arrow.
  // A free spell is on the stack already while it rises.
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
  // One card, one journey (the owner's choice): on the board that ends a cast,
  // the card is no longer being cast, and its journey (`flight`) is set only
  // once that board has been drawn. For that drawing the same card stays,
  // exactly as it was (`going`), so it is never taken away and drawn again. Not
  // a cancelled back going home (theirBack, or a hidden card back in its
  // owner's hand: CastingFlight's).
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
    if (flight && !flight.hidden && casting?.id === flight.card.id) {
      setFlight(null);
      // That card is at its place already: no second rise.
      setRisen(casting.id);
    }
  }, [flight, casting]);
  // A stack card first drawn under a flight does not slide in again later.
  const quietStack = useRef(new Set<string>());
  if (hiddenStack) quietStack.current.add(hiddenStack);
  // The top of the stack resting, nobody asked about it, its
  // card landed: the act button says nobody can respond.
  const restingNow = !!board?.stack[0]?.rest && board.stack[0].id !== hiddenStack;
  const arrived = useRef<number | null>(null);
  // (the "Yes to all" blink) the copy the page answered itself
  // stays answered for you until the game takes the answer. After the last
  // copy the count is 0 (afterAuto), so autoAnswer no longer says so, and
  // for the few ms until the receipt the yes/no bubble was drawn again for
  // a question already answered yes.
  const [copyAnswered, setCopyAnswered] = useState<number | null>(null);
  // "Yes to all" and "No to all" are for the copies that were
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
    // Paused: no step is used up, they go on once the game does.
    if (gamePaused) return;
    // The next answer the player's tray gave, if it fits.
    if (plan.length > 0) {
      const reply = stepAnswer(plan[0]!, decision);
      if (reply !== undefined) {
        setPlan(plan.slice(1));
        answer(reply);
        return;
      }
      setPlan([]);
    }
    if (openingQueue) {
      if (decision.kind !== openingQueue.kind) {
        setOpeningQueue(null);
      } else {
        const [first, ...rest] = openingQueue.cards;
        const next = first ? optionFor(decision, { id: first } as SnapshotCard) : undefined;
        // The last ticked card given, the empty queue stays:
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
    if (handAfter && decision.kind !== "tuckCardsViaMulligan") {
      setHandAfter(null);
      if (decision.kind === "mulliganKeepHand") {
        if (answer(handAfter))
          setOpeningHeld({
            decision,
            mode: handAfter === "mulligan:again" ? "waiting" : "closing",
          });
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
    const inOrder = alwaysOrder ?? orderQueue;
    if (decision.kind === "orderSimultaneousAbilities" && inOrder.length > 0) {
      const next = decision.options.find((o) => o.label === inOrder[0]);
      setOrderQueue(next ? inOrder.slice(1) : []);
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
    alwaysOrder,
    modeQueue,
    openingQueue,
    handAfter,
    plan,
    answer,
    gamePaused,
  ]);
  const only = useMemo(
    () => (board?.spectator ? null : oneAnswer(decision, board)),
    [decision, board],
  );
  useEffect(() => {
    if (!only || gamePaused) return undefined;
    const t = window.setTimeout(() => answer(only.actionId), ONE_ANSWER_MS);
    return () => window.clearTimeout(t);
    // The question, not the board under it: a new board does not start the wait again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [only?.decisionId, gamePaused]);
  // The plan the page is answering combat from (below).
  const planRef = useRef<CombatPlan | null>(null);
  const pileRef = useRef<ReadonlySet<string> | null>(null);
  const answeredForYou =
    !!decision &&
    ((!!passHold &&
      !!board &&
      decision.kind === "chooseSpellAbilityToPlay" &&
      !holdEnds(passHold, board, decision)) ||
      autoAnswer(decision, copies, board?.stack) !== null ||
      only !== null ||
      (copyAnswered === decision.decisionId && game.awaiting === decision.decisionId) ||
      (decision.kind === "orderSimultaneousAbilities" &&
        (orderQueue.length > 0 || alwaysOrder !== null)) ||
      (decision.kind === "chooseModeForAbility" &&
        modeQueue !== null &&
        (modeQueue.length === 0
          ? !decision.mandatory
          : decision.options.some((o) => o.label === modeQueue[0]))) ||
      (!!openingQueue && decision.kind === openingQueue.kind) ||
      (handAfter !== null && decision.kind === "mulliganKeepHand") ||
      (plan.length > 0 && stepAnswer(plan[0]!, decision) !== undefined) ||
      // The game's "What does X attack?" while a plan answers it.
      (planRef.current !== null && !DECLARE_KINDS.has(decision.kind)));
  // The owner's choice: damage dealt by clicking (dealing.ts): the
  // points given so far, in click order. Kept by what is being dealt (not
  // the question), so a split the game refuses comes back with its gems.
  const dealing = useMemo(
    () => (board && !board.spectator && !answeredForYou ? dealingOf(decision, board) : null),
    [decision, board, answeredForYou],
  );
  // The step too: a double striker's two deals are two.
  const dealKey = dealing
    ? `${board?.turn}:${board?.phase}:${dealing.kind}:${dealing.attacker ?? ""}:${[...dealIds(dealing)].join(",")}`
    : "";
  const [dealt, setDealt] = useState<{ key: string; clicks: string[] }>({ key: "", clicks: [] });
  const dealClicks = useMemo(
    () =>
      dealing && dealt.key === dealKey && dealt.clicks.length <= dealing.total
        ? dealt.clicks
        : dealing
          ? dealStart(dealing)
          : [],
    [dealing, dealt, dealKey],
  );
  // Another question: that deal was taken, and its gems go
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
  // While you choose targets the ribbon follows
  // your pointer from the card it is for (the card being cast, or the card
  // whose ability it is, or the front stack card); an Aura or Equipment
  // shows no line, only the tab it will sit in on the creature pointed at.
  const aiming =
    decision?.kind === "chooseTargetsFor" && !answeredForYou && !!board && !board.spectator;
  const aimCard = casting && board && casting.seat === board.seat ? casting : null;
  // A copy asked "new target?" aims from its card, waiting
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

  // The owner's choice: select several, then
  // point. A click on your creature selects it (a pile, one more each
  // click); a click on what to attack or block sends every selected one
  // there. The page then answers the game's own questions one creature at
  // a time from the plan, each checked by the game, and stops at the first
  // one it does not offer: the rest stay selected, with why.
  const [marked, setMarked] = useState<string[]>([]);
  // The hand cards picked to discard, not yet confirmed.
  const [discardPicked, setDiscardPick] = useState<string[]>([]);
  const [combatNote, setCombatNote] = useState<string | null>(null);
  const planHandled = useRef<number | null>(null);
  const declaring = decision && DECLARE_KINDS.has(decision.kind) ? decision : null;
  // The owner's choice: chosen attackers step forward where they stand; the row arranges itself
  // once, when the attack is sent. Kept over the moments between the game's own questions.
  const [choosingAttack, setChoosingAttack] = useState(false);
  const attackSent = useRef(false);
  const choosesAttack = decision?.kind === "declareAttackers";
  if (choosesAttack && !choosingAttack) setChoosingAttack(true);
  else if (choosingAttack && !choosesAttack && (decision || attackSent.current))
    setChoosingAttack(false);
  const aimAt = useMemo(
    () =>
      declaring && board && marked.length > 0 ? combatTargets(declaring, board, marked) : null,
    [declaring, board, marked],
  );
  // The cards this question may name glow; a click
  // looks the name up and answers with it.
  const nameable = useMemo(
    () =>
      decision?.kind === "chooseCardName" && decision.arrange?.name
        ? new Set(decision.arrange.name.objects)
        : null,
    [decision],
  );
  // A new question ends a look-up (kept with its question).
  const [naming, setNaming] = useQuestionState<string | null>(asking, null);
  // Set below, once the search it uses exists.
  const nameCardRef = useRef<(objectId: string) => void>(() => undefined);
  const boardChoosable = useMemo(() => {
    const base = aimAt ? new Set([...choosable, ...aimAt]) : choosable;
    return nameable ? new Set([...base, ...nameable]) : base;
  }, [aimAt, choosable, nameable]);
  // Dealing damage: its blockers or targets glow, while points are left.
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

  // The picks belong to one discard: another question
  // ends them, and a card no longer offered is no longer picked.
  const discarding = decision?.kind === DISCARD_KIND ? decision : null;
  // What is drawn is worked out from the question on screen,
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
  // The owner's choice: the gold gems: the targets chosen, the cards
  // picked (held between a pick and the next question, as their signs are)
  // and the cards picked to discard, numbered in the order chosen.
  // And the attackers or blockers selected, not yet
  // sent (combat keeps its own gold ring; Board draws no gold edge on them).
  const gems = useMemo(
    () =>
      // While damage is dealt, the gems are its points (orange).
      // Lands tapped for mana (TAP, a click takes one back) are not numbered.
      // Read from each mark, not the question on screen: the held
      // marks keep it while the answer travels and after the payment ends.
      dealGems ??
      gemNumbers([
        ...chosenTargets,
        ...[...payPicks].filter(([, mark]) => !mark.mana).map(([id]) => id),
        ...discardPick,
        ...marked,
        ...(only ? [only.objectId] : []),
      ]),
    [dealGems, chosenTargets, payPicks, discardPick, marked, only],
  );
  const discardButton =
    discarding && board && !answeredForYou
      ? {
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
      return pickCard({
        decision,
        answered,
        dealing,
        objectId,
        members,
        setDealt,
        dealKey,
        dealClicks,
        setSelected,
        setOffer,
        setWhy,
        wrong,
        setWrong,
        payPicks,
        setHeldPicks,
        answer,
        question,
        setDiscardPick,
        nameCardRef,
        planRef,
        pileRef,
        aimAt,
        refusedWhilePaused,
        marked,
        planHandled,
        setMarked,
        setCombatNote,
        board,
        lastTarget,
        atRef,
        castFrom,
        setInspecting,
        setNothing,
        gameAsking: game.asking,
      });
    },
    [
      wrong,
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
  // The − on a damage gem takes one point back (before the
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
      setDealt({ key: dealKey, clicks: dealTakeBack(dealing, dealClicks, id) });
    };
    document.addEventListener("click", onMinus, true);
    return () => document.removeEventListener("click", onMinus, true);
  }, [dealing, dealKey, dealClicks]);

  // The gear's callbacks, the same on every board.
  const toggleList = useCallback(() => setListOpen((open) => !open), [setListOpen]);
  const concede = useCallback(() => {
    setGame((previous) => ({ ...previous, concession: null }));
    socketRef.current?.concede();
  }, []);
  // A card named in the play log opens its close-up while it is on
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
  // The same function on every board (it calls the newest pick), so
  // a part that is handed it is not drawn again for a new board alone.
  const pickRef = useRef(pick);
  pickRef.current = pick;
  const pickLatest = useCallback(
    (objectId: string, members?: readonly string[]) => pickRef.current(objectId, members),
    [],
  );

  // "All attack" selects every creature that can attack; you then point.
  // With 1 thing to attack there is nothing to point at: they attack it.
  const selectAll = useCallback(() => {
    if (!decision) return;
    const only = onlyTarget(decision, boardRef.current);
    if (!only) return setMarked(joinable(decision));
    if (refusedWhilePaused()) return;
    const move = planAnswer(decision, planFor(decision, joinable(decision), [only]));
    planRef.current = move.plan;
    planHandled.current = decision.decisionId;
    setMarked(move.left);
    if (move.answer) answer(move.answer);
  }, [decision, refusedWhilePaused, answer]);

  // A pile of lands goes on paying, 1 land for each time the game asks.
  useEffect(() => {
    const pile = pileRef.current;
    if (!pile || !decision || game.awaiting !== null) return;
    const next = gamePaused ? null : nextOfPile(decision, pile);
    if (!next || !answer(next.actionId)) {
      pileRef.current = null;
      return;
    }
    if (decision.picking) setHeldPicks(withPick(payPicks, decision.picking, next.objectId!, true));
  }, [decision, game.awaiting, answer, gamePaused, payPicks]);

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
    else if (move.back) answer(null);
  }, [decision, game.awaiting, answer, board, gamePaused]);

  // An answer did not take (refused, or lost with the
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
    setOrderQueue([]);
    setModeQueue(null);
    setOpeningQueue(null);
    setHandAfter(null);
    setOpeningHeld(null);
    setCopies(null);
    setCopyAnswered(null);
    setResolveAll(null);
    setPassHold(null);
    pileRef.current = null;
    const left = planRef.current;
    planRef.current = null;
    // Combat: the creatures not yet sent are selected again, to be pointed again.
    if (left && decision && DECLARE_KINDS.has(decision.kind)) {
      const can = joinable(decision);
      setMarked(left.steps.map((s) => s.creature).filter((id) => can.includes(id)));
    }
    showAgain();
  }, [untaken, decision]);

  // Esc unselects everything -- last in the Escape order
  // (the owner's choice: keys.ts): only when nothing above it is open.
  useKeyOwner("Escape", ESCAPE_ORDER.unselect, marked.length > 0, () => {
    setMarked([]);
    setCombatNote(null);
  });

  // Esc backs out of a target, a payment or an ability choice. The owner's choice: fifth in the
  // Escape order, so an
  // open close-up, the game menu, a plate pop-out or the action pop-up takes
  // the press instead (keys.ts decides; typing never reaches here).
  // The owner's choice: only where backing out is legal, never beside a "may"'s decline.
  const cancellable =
    !!decision &&
    !!question &&
    actCancel(decision, cancelKind(decision) && question.canPass) &&
    game.awaiting === null;
  // The owner's choice: and Esc presses a window's decline or Start
  // over (its button marked data-key="esc"), at the same place in the order:
  // a window never shows a decline beside the act button's Cancel.
  const asked = !!decision && game.awaiting === null;
  useKeyOwner(
    "Escape",
    ESCAPE_ORDER.cancel,
    asked,
    () => {
      const button = keyButton(document, "Escape");
      // A target question's own cancel, else a pass.
      if (button) button.click();
      else answer(question?.cancel ?? null);
    },
    () => cancellable || keyButton(document, "Escape") !== null,
  );
  // The owner's choice: Enter presses the window's gold (main) button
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
      if (target?.closest("button, a") && !target.closest(".bf-card, .gs-life")) return false;
      return keyButton(document, "Enter") !== null;
    },
  );

  // The response window. Your own spell or trigger is on top:
  // the act button counts down and, if you let it run out, your page passes.
  // The owner's choice: only the player pauses it. While they act or read it waits, and
  // starts again after.
  const windowId =
    decision?.window && question?.context === "priority" && game.awaiting === null
      ? decision.decisionId
      : null;
  // A pause holds until the player passes (answer, above): not tied to one
  // question or one stack entry, which the game may change under it (CI
  // A paused countdown ran out twice, once after the pause was
  // keyed to the question and the stack's top).
  const [paused, setPaused] = useState(false);
  const windowPaused = windowId !== null && paused;
  // The board says whether the stack's front
  // card is still on its way (rising, sliding in, or just under its flight).
  const [frontArriving, setFrontArriving] = useState(false);
  // Only the tab in front counts down. A hidden tab (a
  // second one, forgotten) never resolves anything for the player; back
  // in front, its countdown starts again.
  const [hidden, setHidden] = useState(() => document.hidden);
  useEffect(() => {
    const changed = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", changed);
    return () => document.removeEventListener("visibilitychange", changed);
  }, []);
  // The game paused, a card's choices open, a card or a list being read: it starts again after.
  const reading = !!offer || !!inspecting || !!viewer;
  const windowOpen = windowId !== null && !paused && !hidden && !gamePaused && !reading;
  // The owner's choice: the wait and its ring start
  // when the stack card has landed on this screen (its flight or rise over,
  // as the rest ring does), never while it is still in the air unseen: the
  // film found 2.2-2.3 s of it gone when the card first showed. Only the
  // page's own auto-pass waits; the game waits for the answer either way,
  // and the answer can be given (Space, the act button) all the while.
  const counting = windowOpen && hiddenStack === null && !frontArriving;
  const fightsSeen = useCallback((wave: string) => socketRef.current?.fightsSeen(wave), []);
  const pauseWindow = useCallback(() => {
    if (windowId !== null) setPaused(true);
  }, [windowId]);
  const [countdown, setCountdown] = useState<number | null>(null);
  // The latest answer, so a question updated mid-countdown never restarts it.
  const answerRef = useRef(answer);
  answerRef.current = answer;
  const windowRef = useRef(windowId);
  windowRef.current = windowId;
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
        // The game open in 2 windows: the other one may have passed for this spell a moment
        // ago, and this pass would then skip the player's next question.
        if (windowRef.current === windowId) answerRef.current(null);
        return;
      }
      setCountdown(Math.ceil(left / 1000));
    }, 100);
    return () => window.clearInterval(timer);
  }, [counting, windowId]);
  // Space resolves now: before Peek, after typing (the owner's choice: keys.ts).
  useKeyOwner(
    "Space",
    SPACE_ORDER.resolveNow,
    // Nor by Space while the card is on its way.
    windowOpen && hiddenStack === null && !frontArriving,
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

  // A card clicked to name it. Its exact name is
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
          // The game says which cards, not why: no guess here.
          setWhy({ objectId, text: `${asker} can't name that card.` });
        }
        return;
      }
      setWhy(null);
      // A rebalanced card is another name here: the window lists it as a deck does.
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

  // While "Let it all resolve" holds: pass each time the
  // player is asked whether to respond, until the stack is empty or holds
  // something that was not there when it was pressed.
  useEffect(() => {
    if (!resolveAll || !board) return;
    const ids = board.stack.map((entry) => entry.id);
    if (ids.length === 0 || ids.some((id) => !resolveAll.has(id))) {
      setResolveAll(null);
      return;
    }
    if (gamePaused) return;
    if (decision?.kind === "chooseSpellAbilityToPlay" && game.awaiting === null) answer(null);
  }, [resolveAll, board, decision, game.awaiting, answer, gamePaused]);

  // While "Pass Until My Turn" holds: no to every "respond?", and nothing else.
  useEffect(() => {
    if (!passHold || !board) return;
    if (holdEnds(passHold, board, decision)) return setPassHold(null);
    if (gamePaused) return;
    if (decision?.kind === "chooseSpellAbilityToPlay" && game.awaiting === null) answer(null);
  }, [passHold, board, decision, game.awaiting, answer, gamePaused]);

  const busy = game.awaiting !== null;

  // The cards Forge last showed this player, until closed.
  // The worker keeps sending them past the turn line until this
  // player closes the window (closeReports' message closes the reveal too).
  const [closedReveal, setClosedReveal] = useState<string | null>(null);
  // The newest stamp this player has closed: every
  // report up to it is gone from the window at once (the worker drops them
  // from the next boards too). Kept for the match's game across a reload,
  // since the server replays the last board it sent.
  // While game 1's table is held, the window is game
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
  // A tray that shows the revealed cards itself (a hand to choose from, Fact or
  // Fiction's five) takes the reveal's place.
  const trayShowsReveal =
    !!decision &&
    (trayOf(decision) === "split" || trayOf(decision) === "piles" || trayOf(decision) === "hidden");
  // The column footer's "… in the play log" ("Earlier: Ponder and Opt") opens the log.
  const [logAsk, setLogAsk] = useState(0);
  // The reports not closed yet: the newest, and the
  // older ones gathered with it (each its own stamp).
  const openAction = openReports(reportBoard?.action ?? null, closedNow);
  // A report of who did what, or a plain reveal:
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
  // The owner's choice: the report comes up at once; no wait for the board.
  // When the game ends, any open report closes: it stayed
  // open across turns and sat over the result's buttons. The
  // report is still in the play log.
  // In a game of 3 or 4 the ones about the others fold away (Karn's restart is everyone's).
  const reports = useFoldedReports(
    finished ? null : latestReveal,
    board?.around && !restartGame2 ? (board.spectator ? null : board.seat) : undefined,
  );
  const reveal = reports.shown;
  // The restart's window holds the table until it is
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
  /** Closing the window clears the gathered set, here and in the game. */
  const closeReports = (shown: SnapshotReveal) => {
    setClosedReveal(shown.key);
    reports.closed();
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
  // Kept while it says the same, so nothing that wears it is drawn again on every board.
  const peopleNow = JSON.stringify(peopleOf(board, match.participants, lobby));
  const people = useMemo(() => JSON.parse(peopleNow) as People | null, [peopleNow]);
  const seated = useMemo(
    () => ({ seats: match.participants, people }),
    [match.participants, people],
  );
  // A report's acting player: their picture and
  // name. Each gathered row has its own (smaller).
  // The acting player M 56, a gathered row's XS 28 (questionParts).
  const actingAs = (actingSeat: number | null, size: PictureSize = PICTURE_M) => {
    const actingUser = match.participants.find((p) => p.seatNumber === actingSeat)?.userId ?? null;
    const person = people?.[actingSeat ?? -1];
    return actingSeat
      ? {
          name:
            actingSeat === board?.seat && !board?.spectator
              ? "You"
              : (board?.players.find((p) => p.seat === actingSeat)?.name ?? "Your opponent"),
          look: person?.look,
          face: (
            <span className="gs-reveal-face">
              <Avatar
                avatar={actingUser ? avatarOf(lobby, actingUser) : null}
                {...(person?.art ? { src: person.art } : {})}
                size={size}
                rank={actingUser ? rankOf(lobby, actingUser) : undefined}
                noted
              />
            </span>
          ),
        }
      : null;
  };
  const reportsButton = reports.count > 0 && (
    <WindowButton
      look="second"
      className="gs-btn-corner gs-reports-button"
      onClick={reports.toggle}
    >
      Reports ({reports.count})
    </WindowButton>
  );
  const actingSeat = reveal?.by ?? null;
  const acting = actingAs(actingSeat);
  // The newest report may be played again while the table is unchanged since
  // it: its pair is the board drawn.
  const pairNow = replayPair.current;
  const replayOffered =
    !!reveal &&
    // The game's own report (the ante cards) moved nothing on the table.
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

  // The questions in the standard window: a yes/no, a trigger's target for many
  // copies, different triggers to order. "List choices" still lists every
  // option.
  //
  // Every other question too, and "List choices" as the tray. Combat is the act
  // button (the owner's choice). Naming a card with no name layout, cards you
  // are looking at with no tray of their own, and your move with a refusal to
  // show have the standard windows (questionWindow). Only your move with
  // nothing to list and nothing to say has no window -- the table and the act
  // button are the question.
  // The question window's title; what "Your move" says the window asks.
  const windowHeading =
    decision && board
      ? decision.kind === "chooseOptionalCosts"
        ? (decision.about?.title ?? optionalCostTitle(decision))
        : (voteTitle(decision, board) ??
          decision.about?.title ??
          payTitle(decision) ??
          binaryTitle(decision) ??
          targetsTitle(
            decision,
            // The action ("Deal 1 damage"), when the card's words say;
            // an equip's "Equip Bonesplitter".
            targetTitle(decision) ?? headingOf(decision) ?? headingFor(decision.kind),
          ))
      : null;
  const quietMove =
    !!decision &&
    !!question &&
    !listOpen &&
    question.context === "priority" &&
    question.listed.length === 0 &&
    !game.notice &&
    !decision.prompt;
  // The owner's choice: paying has no window (the glowing lands and the mana circles say it) unless
  // there is something else to choose: life, mana already made, or whether to pay at all.
  const quietPay =
    decision?.kind === "applyManaToCost" &&
    question?.listed.length === 0 &&
    decision.about?.cancel !== "decline" &&
    !decision.prompt &&
    !game.notice;
  const noWindow =
    !!decision && !listOpen && (quietMove || quietPay || DECLARE_KINDS.has(decision.kind));
  const windowed = !!decision && (answeredForYou || !noWindow);
  const artUrl = pictureUrl;
  // The start of the game, the opening hand laid out.
  // Its own slot beside the other windows, so the one
  // window lasts the whole opening (and its Keep can close while the game's
  // first question is already up).
  const openingWindow = (geometry: Geometry) => {
    return openingWindowAt({
      openingHeld,
      board,
      decision,
      answeredForYou,
      geometry,
      vortex,
      question,
      setOpeningHeld,
      setHandAfter,
      busy,
      artUrl,
      answer,
      setOpeningQueue,
    });
  };
  const gameWindow = (geometry: Geometry) => (
    <AskedTitle.Provider value={setAskedTitle}>
      {openingWindow(geometry)}
      {questionWindow(geometry)}
    </AskedTitle.Provider>
  );
  // The owner's choice: the other player's hand backs, for the
  // windows' step 3 ("the rest"): covered only when nothing better fits.
  const theirHand = (): Box[] =>
    (data?.opponentHand ?? [])
      .map((card) => atRef.current?.(card.id) ?? null)
      .filter((b): b is Box => b !== null);
  // The owner's choice: the request for the question's window: its
  // subject, what it keeps clear, and what it may cover when it must.
  const questionSubject = (geometry: Geometry) =>
    decision && board
      ? subjectOf(decision, board, atRef.current, castingAt(geometry), castFromHand)
      : null;
  const traySubject = (geometry: Geometry): TrayBeside | null => {
    const subject = questionSubject(geometry);
    if (!board || !subject || subject.inHand) return null;
    const spots = board.stack
      .map((s) => atRef.current?.(s.id) ?? null)
      .filter((b): b is Box => b !== null);
    const stack = Math.min(Infinity, ...stackKeep(spots, geometry).map((r) => r.x));
    if (/^(stack:|casting$)/.test(subject.id)) return { card: subject.box, left: stack };
    const right = Math.min(geometry.play.x + geometry.play.w, stack);
    return { card: subject.box, left: subject.box.x, right };
  };
  const questionAsk = (geometry: Geometry): PointAsk => {
    return windowAsk({
      subject: questionSubject(geometry),
      question,
      board: board!,
      geometry,
      at: atRef.current,
      casting: castingAt(geometry),
      extra: theirHand(),
    });
  };
  const targetCards = useRef(NO_TRAY);
  const questionWindow = (geometry: Geometry) => {
    return questionWindowAt({
      decision,
      question,
      board,
      answeredForYou,
      risen,
      castingId,
      questionSubject,
      geometry,
      questionAsk,
      busy,
      game,
      windowHeading,
      listOpen,
      artUrl,
      answer,
      actingAs,
      setInspecting,
      search,
      naming,
      setListOpen,
      lightCards,
      setModeQueue,
      dealing,
      atRef,
      dealKey,
      dealClicks,
      castingAt,
      theirHand,
      setDealt,
      dealDone,
      refusedWhilePaused,
      setPlan,
      setCopies,
      copies,
      eachCopy,
      setEachCopy,
      setOrderQueue,
      orders,
      noWindow,
      targetCards,
    });
  };
  const objectName = (id: string) => nameOf(board, id);

  // Who sits where, for the plates' pictures. While
  // damage is dealt, every gem is the orange damage gem. (fix 3) the
  // two providers here, not in a component of their own drawn every update.
  return (
    <OwnNames.Provider value={ownNames}>
      <SeatsContext.Provider value={seated}>
        <GemTone.Provider value={dealing ? "damage" : "gold"}>
          <section
            ref={screenRef}
            className={`gs-screen${bigger ? " gs-bigger" : ""}`}
            // The style sheets' movements read the table's pace from here.
            // Three times as fast while catching up.
            // The whole screen at height / 1080 (uiScale.ts).
            style={{
              ["--pa-pace" as string]: String(catching ? PACE / CATCH_UP_RATE : PACE),
              // And the effects whose times the page works out itself.
              ["--pa-catch-up" as string]: catching ? String(1 / CATCH_UP_RATE) : undefined,
              ...uiScaleStyle(uiScale),
            }}
            data-ui-scale={uiScale === 1 ? undefined : String(uiScale)}
            data-catching-up={catching ? "true" : undefined}
            // The board drawn now, by revision (tests read what a replay has reached).
            data-drawn={board ? `${board.gameEpoch}.${board.stateRevision}` : undefined}
          >
            {data && board ? (
              <Board
                battlefield={data.battlefield}
                hand={data.hand}
                opponentHand={data.opponentHand}
                opponentName={acrossPlayer(board)?.name}
                names={
                  board.around && Object.fromEntries(board.players.map((p) => [p.seat, p.name]))
                }
                around={board.around}
                leads={leads}
                seats={
                  board.around &&
                  ((result) => (
                    <WingViews
                      result={result}
                      players={board.players}
                      activeSeat={board.activeSeat}
                      viewer={board.spectator ? null : board.seat}
                      commanders={board.commanders ?? []}
                      onTurn={turnTo}
                      onInspect={setInspecting}
                    />
                  ))
                }
                viewerName={
                  board.spectator
                    ? (board.players.find((p) => p.seat === board.seat)?.name ?? null)
                    : null
                }
                onOpponentHand={
                  data.opponentHand.some((card) => card.shown) ||
                  // Or it was seen earlier: the list as it was then.
                  (board.seenHands ?? []).length > 0
                    ? () => {
                        const them = acrossPlayer(board);
                        if (them) setViewer({ seat: them.seat, zone: "hand" });
                      }
                    : undefined
                }
                onFanMore={(side, zone) => {
                  // A fan's "+N" opens that side's pile in the viewer.
                  const seat = side === "viewer" ? board.seat : acrossPlayer(board)?.seat;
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
                castCover={casting ? (g) => castShown(g, casting) : null}
                landingOnStack={
                  asideCut.current?.board === board
                    ? { id: asideCut.current.stackId, ms: asideCut.current.ms }
                    : null
                }
                fans={data.fans}
                companions={companionSides(board)}
                sideboard={sideboardPile}
                pileCards={pileCards}
                piled={piled}
                onStackFocus={setStackFocusId}
                flyingOnto={flyingOnto}
                castFromHand={castFromHand}
                castingId={castingNow?.id ?? null}
                handLeft={
                  theirOrigin?.zone === "hand" && theirOrigin.side === "opponent"
                    ? theirOrigin.back
                    : null
                }
                hiddenStack={hiddenStack}
                restPause={restPause}
                stackPay={stackPay}
                stackPayLive={owingNow !== null}
                // An activated ability, paid like a spell.
                // The other player's too, as its mana flies (an
                // ability is public), when its card is on the battlefield.
                stackPayCard={
                  payingAbility(owingNow !== null, decision?.about) ??
                  (owingNow === null && stackPay && abilityPay?.kind === "ability"
                    ? watchedAbility(board, abilityPay)
                    : null)
                }
                // The owner's choice: a tax: its coins at the creature's foot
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
                onFrontArriving={setFrontArriving}
                onFightsSeen={watching || iAmOut ? undefined : fightsSeen}
                handCosts={handCosts}
                damage={data.damage}
                life={data.life}
                sizeChanges={data.sizes}
                dayTime={board.dayTime}
                pulse={board.pulse ?? null}
                onPick={pick}
                onInspect={setInspecting}
                // "Change split" under each blocked trampler, while asked.
                splits={busy || watching ? undefined : question?.splits}
                onSplit={(actionId) => answer(actionId)}
                choosable={dealChoosable}
                marked={marked}
                picked={pickedNow}
                liftHand={
                  // The owner's choice: the hand card a window is about rises.
                  windowed && !answeredForYou && decision?.kind !== PRIORITY_KIND
                    ? handSubjectId(decision, board, castFromHand)
                    : null
                }
                chosenTargets={chosenTargets}
                choosingAttack={choosingAttack}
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
                    {turning > 0 && <div key={turning} className="gs-turning" />}
                    {/* The quiet dim over the table (not the rail); players only. */}
                    {!watching && !finished && pause.dropped && pause.shown && (
                      <div className="gs-pause-dim" />
                    )}
                    <KeptNoticeStack notices={tableNotices} place="table" />
                  </>
                }
                turnBanner={people && !finished && !catching && <TurnBanner board={board} />}
                // The result and the pause window at the game-state layer, with the
                // away window.
                state={
                  <>
                    {board && !finished && <StartBanner board={board} wonRoll={wonRoll} />}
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
                            onLeave={onLeave}
                            onAside={() => setResultAside(true)}
                            again={again}
                          />
                        )}
                      </EndEnter>
                    )}
                    {!outTold && !finished && onLeaveGame && iAmOut && (
                      <OutWindow
                        why={outWords(
                          iAmOut,
                          board?.players.find((p) => p.seat === mySeatNow),
                        )}
                        onStay={() => setOutTold(true)}
                        onLeave={onLeaveGame}
                      />
                    )}
                    {pauseWindowShown && !finished && theirPause && (
                      // (answers 1, 2) beside their plate, once per drop.
                      <PauseWindow
                        name={theirPause.name}
                        face={
                          <Avatar
                            avatar={avatarOf(lobby, idAt(theirPause.seat) ?? "")}
                            size={PICTURE_M}
                            rank={rankOf(lobby, idAt(theirPause.seat) ?? "")}
                            noted
                          />
                        }
                        onClose={() => setPauseOk(goneSince)}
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
                      refused={
                        question?.context === "priority" ? (decision?.refused ?? null) : null
                      }
                      aim={aimAt}
                      dealGems={dealing ? (dealGems ?? null) : only ? gems : null}
                      chosenForYou={only !== null}
                      dealable={
                        dealing && dealClicks.length < dealing.total ? dealIds(dealing) : null
                      }
                      actingSeat={actingSeat}
                      mySeat={board.seat}
                      onTurnTo={turnTo}
                      sideboardPile={sideboardPile}
                      asking={
                        // Their spell still shown as its back (cast from
                        // the hand, being paid for) is not named in the waiting line.
                        game.asking?.subject === "casting" && castingHiddenBy !== null
                          ? { ...game.asking, subject: null }
                          : game.asking
                      }
                      busy={busy}
                      onPick={pickLatest}
                      onPass={() => answer(null)}
                      combat={
                        decision && question && DECLARE_KINDS.has(decision.kind)
                          ? {
                              kind: decision.kind,
                              ...combatWords(
                                decision.kind,
                                board,
                                board.seat,
                                onlyTarget(decision, board) !== null,
                                decision.arrange?.must,
                              ),
                              // "All attack" selects; you then point.
                              onAll:
                                decision.options.some((o) => o.actionId === ALL_ATTACK) &&
                                joinable(decision).some((id) => !marked.includes(id))
                                  ? selectAll
                                  : null,
                              marked: marked.length,
                              canPass: question.canPass,
                              // An attack or a block the rules
                              // refused: said here, where the player acted.
                              notice: game.notice ?? combatNote ?? decision.refused ?? null,
                            }
                          : null
                      }
                      cancel={
                        decision &&
                        question &&
                        // The owner's choice: one "no", and Cancel only where legal.
                        actCancel(decision, cancelKind(decision) && question.canPass)
                          ? {
                              ...cancelWords(decision.about),
                              kind: decision.kind,
                              answer: question.cancel,
                            }
                          : null
                      }
                      ask={
                        decision && question?.context !== "priority" && windowHeading
                          ? yourMoveWords(askedTitle ?? windowHeading, decision.kind)
                          : null
                      }
                      held={listOpen}
                      onAnswer={answer}
                      countdown={countdown}
                      landing={hiddenStack !== null || frontArriving}
                      windowPaused={windowPaused}
                      onPauseWindow={pauseWindow}
                      onResolveAll={() => {
                        if (answer(null)) setResolveAll(new Set(board.stack.map((e) => e.id)));
                      }}
                      passHold={passHold !== null}
                      onPassHold={() => setPassHold(passHold ? null : holdFrom(board))}
                      onGoOn={(entry) => socketRef.current?.restOver(entry)}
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
                  return tableOverlay({
                    atRef,
                    at,
                    geometryRef,
                    geometry,
                    casting,
                    asideRun,
                    data,
                    theirCast,
                    theirOrigin,
                    riseFrom,
                    lastFan,
                    board,
                    rollsBefore,
                    rollsArrived,
                    rollsNow,
                    payPicks,
                    balls,
                    ballsLanded,
                    declaring,
                    aimAt,
                    marked,
                    aiming,
                    decision,
                    aimCopy,
                    aimCard,
                    castBox,
                    castShown,
                    aimSource,
                    aimAttach,
                    flight,
                    departing,
                    artUrl,
                    departingHidden,
                    asideDone,
                    flyingOnto,
                    backInHand,
                    goneTile,
                    landFlight,
                    castFrom,
                    ownPileRise,
                    castOwing,
                    castCost,
                    castPaid,
                    castingHiddenBy,
                    freeCasting,
                    freeRisen,
                    setRisen,
                    theirBack,
                    setBackDone,
                    replayNow,
                    setReplaying,
                    awayRefusal,
                    setGame,
                    reveal,
                    catching,
                    replayOffered,
                    startReplay,
                    acting,
                    actingAs,
                    closeReports,
                    setChatOpen,
                    setLogAsk,
                    holdingWindow,
                    game,
                    mine,
                    gameWindow,
                    traySubject,
                    awayLong,
                    abandon,
                    matchId: match.matchId,
                    finished,
                    theirName,
                    theirId,
                    lobby,
                    people,
                    started,
                    setKeptWaiting,
                    waitKey,
                    playOn,
                    manyLeft: stillIn.length > 1,
                    socketRef,
                    wrong,
                    nothing,
                    selected,
                    offer,
                    setNothing,
                    why,
                    castingAt,
                    theirHand,
                    objectName,
                    busy,
                    answer,
                    setInspecting,
                    setSelected,
                    setOffer,
                    setWhy,
                  });
                }}
              />
            ) : null}
            {/* The mana vortex while the table is coming, and its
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

            {/* (Standard 1, move 2) where the plate pop-outs draw (PopOut.tsx). */}
            <div className="gs-popouts" />
            {/* The owner's choice: the one hover note (ControlNote.tsx). */}
            {board && (
              <PointedCard
                board={board}
                artUrl={pictureUrl}
                over={[
                  board.combat ? "fight" : "",
                  windowed ? decision.decisionId : "",
                  castingId ?? "",
                  board.stack[0]?.id ?? "",
                ].join("|")}
              />
            )}
            <ControlNotes viewerSeat={board?.seat} />
            <div className="gs-corner">
              {/* What a spectator is watching, and how
          to leave it, in one place: "Spectating Alice vs Bob · Stop". */}
              {watching && board && drawn && (
                <SpectatingChip
                  names={[...board.players].sort((a, b) => a.seat - b.seat).map((p) => p.name)}
                  onStop={onLeave}
                />
              )}
            </div>

            {/* The owner's choice: the game's controls at the bottom left, where no card is
        drawn -- a gear (Bigger text, Join voice when the table has a channel, Concede,
        Abandon) and Chat & Log, which GameChat draws into its slot here. */}
            <div className="gs-dock-anchor" hidden={!drawn && !longLoad}>
              {/* A spectator concedes nothing: they can only leave
          (the chip, top left) or turn the table round. */}
              {watching ? (
                <div className="gs-dock-row">
                  <span ref={setChatSlot} />
                  {reportsButton}
                  {board && (
                    <SwitchSides
                      from={board.players.find((p) => p.seat === board.seat)?.name ?? null}
                      onSwitch={switchSides}
                    />
                  )}
                </div>
              ) : (
                <KeptGameMenu
                  chatSlot={setChatSlot}
                  after={reportsButton}
                  match={match}
                  report={reportGame}
                  live={live && !finished}
                  choices={decision ? decision.options.length - (question?.cancel ? 1 : 0) : null}
                  onList={toggleList}
                  // Karn's second game is the same match, still being played, from its opening hands.
                  started={started || (game.board?.gameEpoch ?? 1) > 1}
                  concession={
                    finished || iAmOut
                      ? null
                      : (concessionText(game.concession, stillIn.length > 1) ??
                        abandonText(
                          game.abandon,
                          mySeatNow,
                          theirName,
                          leftHere.length > 1
                            ? leftHere
                                .map((p) => p.seatNumber)
                                .filter(
                                  (seat) =>
                                    seat !== game.abandon?.seat &&
                                    !game.abandon?.agreed?.includes(seat),
                                )
                                .map(seatName)
                            : null,
                        ))
                  }
                  bigger={bigger}
                  onBigger={setBigger}
                  opponent={
                    board?.players.find((p) => p.seat === stillIn[0]?.seatNumber)?.name ?? null
                  }
                  many={stillIn.length > 1}
                  asks={leftHere.length > 0}
                  onLeaveGame={iAmOut ? onLeaveGame : null}
                  onConcede={concede}
                  voiceUrl={ownVoice(lobby, roomOf(lobby.rooms, me)?.roomId)?.url ?? null}
                  voiceMode={ownVoice(lobby, roomOf(lobby.rooms, me)?.roomId)?.mode ?? null}
                />
              )}
            </div>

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
                  // Played from the viewer as from the
                  // table (the same click), and the viewer gets out of the way.
                  setViewer(null);
                  pick(id);
                }}
                onClose={() => setViewer(null)}
              />
            )}

            {/* A stack object that has resolved is gone, and so is its close-up.
          After the zone viewer, so a card opened from it is on top
          (never behind the list). */}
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
              <ResultBanner over={over} onLeave={onLeave} onAside={null} again={again} />
            )}

            {/* (checklist 5) a spectator reads the public play log,
        read-only: no chat, no box to type in. */}
            {drawn && board && (
              <KeptGameChat
                slot={chatSlot}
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
    </OwnNames.Provider>
  );
}

/** [next], or the set kept in [before] when it holds the same ids. */
function keptSet(before: { current: ReadonlySet<string> }, next: Set<string>): ReadonlySet<string> {
  const was = before.current;
  if (was.size === next.size && [...next].every((id) => was.has(id))) return was;
  before.current = next;
  return next;
}

/** The table's notices, drawn again only when they changed. */
const KeptNoticeStack = memo(NoticeStack, sameProps);

/** The gear and its menu, drawn again only when what they show changed. */
const KeptGameMenu = memo(GameMenu, sameProps);

/** The chat and play log, drawn again only when what they show changed. */
const KeptGameChat = memo(GameChat, sameProps);

/** A restart in progress, from game 1's last board. */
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
