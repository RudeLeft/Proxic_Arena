// The side column: both plates, the turn bar and the act button.

import { ManaText } from "../card/ManaCost";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { MessageNote, noteAttrs } from "../sigils/ControlNote";
import type { Snapshot, SnapshotPlayer } from "../../match/board";
import { othersOf, placeOf } from "../board/around";
import { cancelLine } from "../../match/cancelWords";
import type { Question } from "../board/interaction";
import type { PlateOpen } from "./PlateRows";
import { reducedMotion } from "../motion/reducedMotion";
import type { Ending } from "../motion/gameEnd";
import type { PlateLink } from "../windows/pause";
import { GO_ON_WORDS, owned, passWords, waitingLine } from "./stops";
import { canHold, PASS_UNTIL, PASSING_UNTIL } from "./passUntil";
import { fitted } from "./actFit";
import type { ZoneName } from "../board/zoneTray";
import { screenZoom } from "../board/uiScale";
import { EASE } from "../look/lookValues";
import { Titled } from "../windows/Titled";
import { ladderOf, TurnBar } from "./TurnBar";
import { PopOut } from "./PopOut";
import { CommanderBox } from "./CommanderBox";
import { plateEnd } from "./plateEnd";
import { plateWho } from "./plateMarks";
import { plateChoice, plateFacts, SeatBlock } from "./SeatBlock";
import { Coin, EMBLEM_TONE, passEmblem } from "./plateIcons";
import { othersMove, passingOf, useLastAsked, useResolving, useTurnShown } from "./steadyAct";
import { CatchUpAct, DiscardAct, HeldAct, QuietAct, useSteadyAct } from "./quietActs";
import {
  ATTACK_ALL_WORDS,
  type CombatButton,
  combatTone,
  markedWords,
  resolveWords,
} from "../casting/combatWords";
import { type GameOver, overWhy } from "../windows/ResultBanner";
import { SWITCH_SIDES_MS } from "../windows/Spectating";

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
  chosenForYou = false,
  dealable = null,
  actingSeat = null,
  mySeat,
  onTurnTo,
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
  onGoOn = () => {},
  passHold = false,
  onPassHold,
  onView,
  sideboardPile = (board.sideboard?.length ?? 0) > 0,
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
  ask = null,
  held = false,
  landing = false,
}: {
  /**
   * The owner's choice: the stack's front card is still on
   * its way here: Resolve waits for it, so it comes with the Next label.
   */
  landing?: boolean;
  /** The owner's choice: a window holds your choice: "Your move", what it asks, and its note. */
  ask?: { sub: string; note: string } | null;
  /**
   * List choices is open: a combat or Cancel button stays, greyed, until it
   * closes (the list carries their answers). The pass button stays live: the list has no
   * Pass of its own on your move.
   */
  held?: boolean;
  /** Catching up after a stall: the sign, how far, and a skip. */
  catchingUp?: { progress: number; onSkip: () => void } | null;
  /** The top of the stack is resting (nobody can answer it), its card landed here. */
  resting?: boolean;
  /** The stack entry whose beams show (the Board's focus). */
  stackFocus?: string | null;
  /** The stack card still hidden on its way: its target's pointer waits (HID-005). */
  stackHidden?: string | null;
  board: Snapshot;
  question: Question | null;
  /**
   * Why the game took back the spell just cast (a "must target
   * ... if able" rule broken): on your next priority, in the combat button's
   * note (as a combat refusal's, the same look).
   */
  refused?: string | null;
  /** What the selected creatures can be pointed at. */
  aim?: ReadonlySet<string> | null;
  /** Dealing damage: the points each life total has (orange gems). */
  dealGems?: ReadonlyMap<string, number> | null;
  /** The question's only answer is being given for the player: nothing is theirs to press. */
  chosenForYou?: boolean;
  /** Dealing damage: the life totals a click gives a point to. */
  dealable?: ReadonlySet<string> | null;
  /** Each seat's plate while its connection is down or just back (pill). */
  link?: (seat: number) => PlateLink | null;
  /** The act button while the game is paused (pause.tsx PauseAct), or null. */
  pauseAct?: ReactNode;
  /** The seat whose action the open tray reports: it glows. */
  actingSeat?: number | null;
  mySeat: number;
  /** Turns the table to a player, in a game of 3 or 4. */
  onTurnTo?: ((seat: number) => void) | undefined;
  /** Who the server says is being asked; null before it says. */
  asking: { seat: number | null } | null;
  busy: boolean;
  onPick: (id: string) => void;
  onPass: () => void;
  /** Declaring attackers or blockers: the act button is the combat button. */
  combat: CombatButton | null;
  /** A question whose "no" backs out (a target, a payment): what Cancel
   * says, and the answer it sends (null: a pass; a target
   * question's own cancel, since there a pass can mean "no more"). */
  cancel: {
    word: string;
    of?: string;
    sub: string;
    act: { word: string; sub: string };
    /** The question it backs out of. */
    kind: string;
    answer: string | null;
  } | null;
  onAnswer: (actionId: string | null) => void;
  /** Seconds left in a response window, or null when none is counting. */
  countdown: number | null;
  /** Your own spell's countdown, paused by you. */
  windowPaused?: boolean;
  onPauseWindow?: () => void;
  /** "Let it all resolve": pass until the stack empties or grows. */
  onResolveAll: () => void;
  /** Go on without waiting for this stack entry to finish resting. */
  onGoOn?: (entry: string) => void;
  /** "Pass Until My Turn" holds, and its click. */
  passHold?: boolean;
  onPassHold?: () => void;
  onView: (view: { seat: number; zone: ZoneName }) => void;
  /** Your plate has a Sideboard pile. */
  sideboardPile?: boolean;
  /**
   * The game is over: who won and why, for the column; `aside`
   * once the banner is put away, when the button here leaves instead.
   */
  over: GameOver | null;
  /** The end of the game as the plates play it, once it may begin. */
  end?: { ending: Ending; start: number } | null;
  onLeave: () => void;
  /** How many people are watching. */
  watching?: number;
  /** Who is watching, by name. */
  watchers?: readonly string[];
  /**
   * The game is putting triggers on the stack: a
   * question about one the page answers itself, or the gap after one.
   */
  placing?: "answering" | "asking" | null;
  /** Discarding to hand size: what the button says, and whether it can. */
  discard?: { word: string; sub: string; note: string; ready: boolean } | null;
  onDiscard?: () => void;
}) {
  const me = board.players.find((p) => p.seat === mySeat);
  const { around } = board;
  const others = around
    ? othersOf(board)
    : board.players.filter((p) => p.seat !== mySeat).slice(0, 1);
  const across = around && board.players.find((p) => p.seat === around.across && !p.out);
  // One thing open beside the plates at a time.
  const [opened, setOpened] = useState<{ seat: number; what: PlateOpen } | null>(null);
  const top = board.stack[0];
  // In a game of 3 or 4, whoever played the stack's front card, once it has landed.
  const lit = around && !landing && top && !over ? top.controller : undefined;
  const resolving = useResolving(asking);
  const lastAsked = useLastAsked(asking);
  // Never Resolve for a card not landed yet: the line
  // waits, as it does for any other player, until the label can say it.
  const toLand = landing && board.stack.length > 0 && question?.context === "priority";
  const myPriority = question?.context === "priority" && !toLand;
  const words = passWords(board, mySeat);
  // The stack entry a click goes on past, while it rests.
  const goOn =
    resting && !over && !question && !board.spectator && top?.rest?.click ? top.id : null;
  // (owner: A) your own turn passing for you, nothing
  // you can play: the act button says why, during that turn only (a step
  // moving on to the next turn takes it away before the next board does).
  // The owner's choice: while the other player acts during it (being asked, or
  // anything on the stack), the normal waiting line ("Bob's move"); "Passing"
  // is back once the stack is empty.
  const passing =
    !over && !combat && !cancel && !myPriority && !question && !othersMove(board, mySeat, asking)
      ? passingOf(board, mySeat)
      : null;
  // Whose move it is, when nothing is asked of you; their corner glows.
  const waiting =
    !over && !combat && !cancel && !myPriority && (!question || toLand || chosenForYou) && !passing
      ? waitingLine(board, board.spectator ? -1 : mySeat, asking, lastAsked, resolving, resting)
      : null;
  // The words of the combat button waiting to be pointed, and of the countdown.
  const chosen = markedWords(combat?.marked ?? 0, combat?.kind ?? "");
  const ticking = resolveWords(top?.name ?? null, countdown ?? 0);
  const [rail, setRail] = useState<HTMLDivElement | null>(null);
  const railRef = useRef(rail);
  railRef.current = rail;
  // Why the game refused it: beside the column on the board's edge, over every card there, its
  // bottom in line with the combat buttons.
  const refusal = (text: string | null | undefined) =>
    text && (
      <PopOut anchor={rail} corner="bottom-right" dx={-12.6} dy={-422} ownSize>
        <MessageNote className="gs-refusal-note" text={text} />
      </PopOut>
    );
  const act = over?.aside ? (
    // The banner put away to look at the board: this leaves.
    <div className="gs-act-group">
      <button
        type="button"
        className="gs-act gs-act-leave"
        onClick={onLeave}
        {...noteAttrs(over.leaveWord, overWhy(over.sub, over.turn) || over.word)}
      >
        <Coin emblem="leave" />
        <span className="gs-act-text">
          <span className="gs-act-word">
            <Titled>{over.leaveWord}</Titled>
          </span>
          <span className="gs-act-sub">{over.word}</span>
        </span>
      </button>
      {/* In "All attack"'s place, above the button. */}
      <ul className="gs-combat-options">
        <li>
          <button type="button" className="gs-act-all" onClick={over.onShow}>
            Show the Result
          </button>
        </li>
      </ul>
    </div>
  ) : over ? (
    <div className="gs-waiting" {...noteAttrs(over.word, overWhy(over.sub, over.turn) || null)}>
      <Coin emblem="flag" />
      <span className="gs-act-text">
        <span className="gs-waiting-word">{over.word}</span>
        {(over.sub || over.turn) && (
          <span className="gs-waiting-sub">
            {over.sub ? fitted("line", over.sub, over.turn || over.sub) : over.turn}
          </span>
        )}
      </span>
    </div>
  ) : combat ? (
    // Combat on the act button, as MTG Arena has it --
    // no bar over the table. It says what pressing it does, and counts.
    <div className="gs-combat" data-kind={combat.kind}>
      {refusal(combat.notice)}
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
        // The button is locked (the owner's choice): selected but not pointed:
        // nothing moves on until they are pointed or unselected.
        <button
          type="button"
          className={`gs-act gs-act-combat ${combatTone(combat.kind)} gs-act-waiting`}
          disabled
          {...noteAttrs(chosen.word, chosen.note)}
        >
          <Coin emblem={combat.kind === "declareAttackers" ? "sword" : "shield"} />
          <span className="gs-act-text">
            <span className="gs-act-word">{chosen.word}</span>
            <span className="gs-act-sub">{chosen.sub}</span>
          </span>
        </button>
      ) : (
        <button
          type="button"
          className={`gs-act gs-act-combat ${combatTone(combat.kind)}`}
          disabled={busy || !combat.canPass}
          onClick={() => onAnswer(null)}
          {...noteAttrs(combat.word, combat.note)}
        >
          <Coin emblem={combat.kind === "declareAttackers" ? "sword" : "shield"} />
          <span className="gs-act-text">
            <span className="gs-act-word">
              <Titled>{combat.word}</Titled>
            </span>
            <span className="gs-act-sub">
              <ManaText text={combat.sub} />
            </span>
          </span>
        </button>
      )}
    </div>
  ) : discard ? (
    // (way a) pick, then confirm.
    <DiscardAct discard={discard} busy={busy} onDiscard={onDiscard} />
  ) : cancel ? (
    // A misclick must be undoable where every other
    // answer is -- the act button. Esc does the same. The card
    // and the whole sentence are its note.
    <button
      type="button"
      className="gs-act gs-act-cancel"
      data-kind={cancel.kind}
      disabled={busy}
      onClick={() => onAnswer(cancel.answer)}
      {...noteAttrs(cancelLine(cancel), `${cancel.sub} (Esc)`)}
    >
      <Coin emblem="cancel" />
      <span className="gs-act-text">
        <span className="gs-act-word">
          <Titled>{cancel.act.word}</Titled>
        </span>
        <span className="gs-act-sub">
          <ManaText text={cancel.act.sub} />
        </span>
      </span>
    </button>
  ) : myPriority && countdown !== null ? (
    // Your own spell or trigger is on top. It resolves when
    // the countdown runs out; clicking here resolves it now (an ordinary Pass). Clicking a card you could play still pauses.
    <div className="gs-act-group">
      <button
        type="button"
        className="gs-act gs-act-window"
        disabled={busy}
        onClick={() => onAnswer(null)}
        {...noteAttrs(ticking.word, ticking.note)}
      >
        {/* Keyed: a new spell on top starts its ring again. */}
        <Coin key={top?.id} emblem="resolve" seconds={countdown} />
        <span className="gs-act-text">
          <span className="gs-act-word">{ticking.word}</span>
          <span className="gs-act-sub">
            <ManaText text={ticking.sub} />
          </span>
        </span>
      </button>
      {/* The circle pauses the countdown. Its own
              button over the coin: the words beside it still resolve now. */}
      {onPauseWindow && (
        <button
          type="button"
          className="gs-act-pause"
          onClick={onPauseWindow}
          {...noteAttrs("Pause", "Pause the countdown.")}
        />
      )}
      {/* Pass until the stack is empty -- asked again if
              anything new is added to it. */}
      {board.stack.length > 1 && (
        <button type="button" className="gs-act-all" disabled={busy} onClick={onResolveAll}>
          Let It All Resolve
        </button>
      )}
    </div>
  ) : myPriority && windowPaused ? (
    // Paused: nothing resolves until you say.
    <button
      type="button"
      className="gs-act gs-act-window"
      disabled={busy}
      onClick={() => onAnswer(null)}
      {...noteAttrs(
        "Paused",
        `Resolve ${top ? owned("your ", top.name) : "it"} when you're ready.`,
      )}
    >
      <Coin emblem="play" />
      <span className="gs-act-text">
        <span className="gs-act-word">Paused</span>
        <span className="gs-act-sub">Resolve When Ready</span>
      </span>
    </button>
  ) : goOn ? (
    // Nobody else here is a person: no need to wait the rest out.
    <button
      type="button"
      className="gs-act gs-act-window"
      onClick={() => onGoOn(goOn)}
      {...noteAttrs(GO_ON_WORDS.word, GO_ON_WORDS.note)}
    >
      <Coin emblem="resolve" />
      <span className="gs-act-text">
        <span className="gs-act-word">{GO_ON_WORDS.word}</span>
        <span className="gs-act-sub">{GO_ON_WORDS.sub}</span>
      </span>
    </button>
  ) : myPriority ? (
    <div className="gs-act-group">
      {/* A spell the game took back says why, where the
              player acts (the combat button's note). */}
      {refusal(refused)}
      {/* The same pass whatever it says: the words say what happens next, as
              MTG Arena's button does. */}
      <button
        type="button"
        className={`gs-act${EMBLEM_TONE[passEmblem(words.word)] ?? ""}`}
        disabled={busy}
        onClick={onPass}
        {...noteAttrs(words.word, words.note)}
      >
        <Coin emblem={passEmblem(words.word)} />
        <span className="gs-act-text">
          <span className="gs-act-word">{words.word}</span>
          <span className="gs-act-sub">
            <ManaText text={words.sub} />
          </span>
        </span>
      </button>
      {board.stack.length > 1 && (
        <button type="button" className="gs-act-all" disabled={busy} onClick={onResolveAll}>
          Let It All Resolve
        </button>
      )}
    </div>
  ) : passing ? (
    <div
      className="gs-waiting gs-passing"
      data-passing="true"
      {...noteAttrs("Passing", `Nothing to play: ${passing.why}`)}
    >
      <Coin emblem="wait" />
      <span className="gs-act-text">
        <span className="gs-waiting-word">Passing</span>
        <span className="gs-waiting-sub">Nothing to play</span>
      </span>
    </div>
  ) : (
    // Whose move, in plain letters, and what they are doing.
    // The owner's choice: a window holding your choice is "Your move", quiet as
    // their move is.
    <QuietAct
      words={waiting ?? { word: "Your move", sub: ask?.sub ?? "", note: ask?.note ?? "" }}
      emblem={waiting ? "wait" : "ask"}
    />
  );
  // Nothing asked of you: the last button, for a moment.
  // "Passing" is not held over the turn line: it goes as
  // the turn does.
  const wasPassing = useRef(false);
  const steadyAct = useSteadyAct(
    held && (combat || cancel) ? <HeldAct>{act}</HeldAct> : act,
    waiting !== null && !over && !me?.out && !wasPassing.current,
    placing,
  );
  wasPassing.current = passing !== null;
  // A spectator's "Switch sides": the plates swap ends with
  // the table, gliding there, each keyed by its seat so it is the
  // same plate that moves. At once with reduced motion.
  const timed = useTurnShown(board);
  const platesNow = () =>
    [...(railRef.current?.querySelectorAll<HTMLElement>(".gs-seat[data-seat]") ?? [])].map(
      // In the screen's own units (its zoom undone).
      (plate) => ({ plate, top: plate.getBoundingClientRect().top / screenZoom(plate) }),
    );
  // Where the plates stand just before the swap: their rows move them all game.
  const swap = useRef({ mySeat, before: new Map<string | undefined, number>() });
  if (swap.current.mySeat !== mySeat)
    swap.current = {
      mySeat,
      before: new Map(platesNow().map(({ plate, top }) => [plate.dataset["seat"], top])),
    };
  useLayoutEffect(() => {
    const { before } = swap.current;
    if (before.size === 0) return;
    for (const { plate, top } of platesNow()) {
      const was = before.get(plate.dataset["seat"]);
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
  }, [mySeat]);
  return (
    <div className="gs-rail" ref={setRail}>
      {others.map((them, nth) => (
        <SeatBlock
          key={`seat-${them.seat}`}
          player={them}
          facts={plateFacts(timed, them, false, stackFocus, stackHidden)}
          mine={false}
          link={link(them.seat)}
          end={plateEnd(end, them.seat)}
          deciding={waiting?.seat === them.seat || actingSeat === them.seat}
          lit={lit === them.seat}
          {...plateChoice(board, them.seat, question, aim, dealGems, dealable)}
          busy={busy}
          small={
            around && onTurnTo
              ? { nth, place: placeOf(them.seat, mySeat, around), onTurn: onTurnTo }
              : null
          }
          open={opened?.seat === them.seat ? opened.what : null}
          onOpen={setOpened}
          onPick={onPick}
          onView={onView}
        />
      ))}
      {across && <AcrossBox board={board} player={across} busy={busy} onPick={onPick} />}

      <TurnBar board={ladderOf(timed)} mySeat={mySeat} watching={watching} watchers={watchers} />

      {/* The act button keeps its place. The stack is drawn as cards on the
          board (the owner's choice: the column has no Stack box). Held steady
          between questions. */}
      {catchingUp ? (
        <CatchUpAct progress={catchingUp.progress} onSkip={catchingUp.onSkip} />
      ) : (
        (pauseAct ?? steadyAct)
      )}
      {onPassHold && !over && canHold(board) && (
        <button
          type="button"
          className={`gs-act-all gs-act-until${passHold ? " is-on" : ""}`}
          onClick={onPassHold}
          {...noteAttrs(
            (passHold ? PASSING_UNTIL : PASS_UNTIL).word,
            (passHold ? PASSING_UNTIL : PASS_UNTIL).note,
          )}
        >
          {(passHold ? PASSING_UNTIL : PASS_UNTIL).word}
        </button>
      )}

      {me && (
        <SeatBlock
          key={`seat-${me.seat}`}
          player={me}
          facts={plateFacts(timed, me, true, stackFocus, stackHidden)}
          mine
          link={link(me.seat)}
          end={plateEnd(end, me.seat)}
          deciding={actingSeat === me.seat}
          lit={lit === me.seat}
          {...plateChoice(board, me.seat, question, null, dealGems, dealable)}
          busy={busy}
          sideboardPile={sideboardPile}
          open={opened?.seat === me.seat ? opened.what : null}
          onOpen={setOpened}
          onPick={onPick}
          onView={onView}
        />
      )}
    </div>
  );
}

/** The commander's box of the player across, in a game of 3 or 4: left of whoever sits at the right. */
function AcrossBox({
  board,
  player,
  busy,
  onPick,
}: {
  board: Snapshot;
  player: SnapshotPlayer;
  busy: boolean;
  onPick: (id: string) => void;
}) {
  const own = (board.commanders ?? []).filter((c) => c.seat === player.seat);
  if (own.length === 0) return null;
  return (
    <div className={`gs-across${board.around?.right === undefined ? "" : " gs-across-in"}`}>
      <CommanderBox
        commanders={own}
        who={plateWho(board, player, false)}
        side="opponent"
        castable=""
        busy={busy}
        onPick={onPick}
      />
    </div>
  );
}
