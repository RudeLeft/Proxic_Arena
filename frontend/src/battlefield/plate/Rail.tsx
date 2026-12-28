// The side column: both plates, the turn bar and the act button.

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { MessageNote, noteAttrs } from "../sigils/ControlNote";
import type { Snapshot } from "../../match/board";
import { cancelLine } from "../../match/cancelWords";
import type { Question } from "../board/interaction";
import type { PlateOpen } from "./PlateRows";
import { reducedMotion } from "../motion/reducedMotion";
import type { Ending } from "../motion/gameEnd";
import type { PlateLink } from "../windows/pause";
import { owned, passWords, waitingLine } from "./stops";
import { fitted } from "./actFit";
import type { ZoneName } from "../board/zoneTray";
import { screenZoom } from "../board/uiScale";
import { EASE } from "../look/lookValues";
import { Titled } from "../windows/Titled";
import { ladderOf, TurnBar } from "./TurnBar";
import { plateEnd } from "./plateEnd";
import { plateChoice, plateFacts, SeatBlock } from "./SeatBlock";
import { Coin, EMBLEM_TONE, passEmblem } from "./plateIcons";
import { othersMove, passingOf, useLastAsked, useResolving } from "./steadyAct";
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
   * Spec 0266 item 7 (Decision 134 Q7) -- the stack's front card is still on
   * its way here: Resolve waits for it, so it comes with the Next label.
   */
  landing?: boolean;
  /** Spec 0255 (Decision 122) -- a window holds your choice: "Your move", what it asks, and its note. */
  ask?: { sub: string; note: string } | null;
  /**
   * Spec 0255 -- List choices is open: a combat or Cancel button stays, greyed, until it
   * closes (the list carries their answers). The pass button stays live: the list has no
   * Pass of its own on your move.
   */
  held?: boolean;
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
  cancel: {
    word: string;
    of?: string;
    sub: string;
    act: { word: string; sub: string };
    answer: string | null;
  } | null;
  onAnswer: (actionId: string | null) => void;
  /** Spec 0005 — seconds left in a response window, or null when none is counting. */
  countdown: number | null;
  /** Amendment 13 (item 1) -- your own spell's countdown, paused by you. */
  windowPaused?: boolean;
  onPauseWindow?: () => void;
  /** Spec 0043 — "Let it all resolve": pass until the stack empties or grows. */
  onResolveAll: () => void;
  onView: (view: { seat: number; zone: ZoneName }) => void;
  /** Spec 0215 (S3 A) -- your plate has a Sideboard pile. */
  sideboardPile?: boolean;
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
  discard?: { word: string; sub: string; note: string; ready: boolean } | null;
  onDiscard?: () => void;
}) {
  const me = board.players.find((p) => p.seat === mySeat);
  const them = board.players.find((p) => p.seat !== mySeat);
  // Spec 0250 -- one thing open beside the plates at a time.
  const [opened, setOpened] = useState<{ seat: number; what: PlateOpen } | null>(null);
  const top = board.stack[0];
  const resolving = useResolving(asking);
  const lastAsked = useLastAsked(asking);
  // Spec 0266 item 7 -- never Resolve for a card not landed yet: the line
  // waits, as it does for any other player, until the label can say it.
  const toLand = landing && board.stack.length > 0 && question?.context === "priority";
  const myPriority = question?.context === "priority" && !toLand;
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
    !over && !combat && !cancel && !myPriority && (!question || toLand) && !passing
      ? waitingLine(board, board.spectator ? -1 : mySeat, asking, lastAsked, resolving, resting)
      : null;
  // Spec 0255 -- the words of the combat button waiting to be pointed, and of the countdown.
  const chosen = markedWords(combat?.marked ?? 0, combat?.kind ?? "");
  const ticking = resolveWords(top?.name ?? null, countdown ?? 0);
  const act = over?.aside ? (
    // W-24 — the banner put away to look at the board: this leaves.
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
    // Owner 2026-10-22: combat on the act button, as MTG Arena has it --
    // no bar over the table. It says what pressing it does, and counts.
    <div className="gs-combat" data-kind={combat.kind}>
      {combat.notice && <MessageNote className="gs-refusal-note" text={combat.notice} />}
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
    // answer is -- the act button. Esc does the same. Spec 0255: the card
    // and the whole sentence are its note.
    <button
      type="button"
      className="gs-act gs-act-cancel"
      disabled={busy}
      onClick={() => onAnswer(cancel.answer)}
      {...noteAttrs(cancelLine(cancel), `${cancel.sub} (Esc)`)}
    >
      <Coin emblem="cancel" />
      <span className="gs-act-text">
        <span className="gs-act-word">
          <Titled>{cancel.act.word}</Titled>
        </span>
        <span className="gs-act-sub">{cancel.act.sub}</span>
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
        {...noteAttrs(ticking.word, ticking.note)}
      >
        {/* Keyed: a new spell on top starts its ring again. */}
        <Coin key={top?.id} emblem="resolve" seconds={countdown} />
        <span className="gs-act-text">
          <span className="gs-act-word">{ticking.word}</span>
          <span className="gs-act-sub">{ticking.sub}</span>
        </span>
      </button>
      {/* Amendment 13 (item 1) -- the circle pauses the countdown. Its own
              button over the coin: the words beside it still resolve now. */}
      {onPauseWindow && (
        <button
          type="button"
          className="gs-act-pause"
          onClick={onPauseWindow}
          {...noteAttrs("Pause", "Pause the countdown.")}
        />
      )}
      {/* Spec 0043: pass until the stack is empty -- asked again if
              anything new is added to it. */}
      {board.stack.length > 1 && (
        <button type="button" className="gs-act-all" disabled={busy} onClick={onResolveAll}>
          Let It All Resolve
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
  ) : myPriority ? (
    <div className="gs-act-group">
      {/* Spec 0206 -- a spell the game took back says why, where the
              player acts (the combat button's note, spec 0097). */}
      {refused && <MessageNote className="gs-refusal-note" text={refused} />}
      {/* The same pass whatever it says (§7.53 extra): the words say
              what happens next, as MTG Arena's button does. */}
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
          <span className="gs-act-sub">{words.sub}</span>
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
    // W-25: whose move, in plain letters, and what they are doing. Spec 0255
    // (Decision 122) -- a window holding your choice is "Your move" (it
    // replaces Decision 41 D7's "nothing"), quiet as their move is.
    <QuietAct
      words={waiting ?? { word: "Your move", sub: ask?.sub ?? "", note: ask?.note ?? "" }}
      emblem={waiting ? "wait" : "ask"}
    />
  );
  // Spec 0058, item 5 -- nothing asked of you: the last button, for a moment.
  // Spec 0097, item 2 -- "Passing" is not held over the turn line: it goes as
  // the turn does.
  const wasPassing = useRef(false);
  const steadyAct = useSteadyAct(
    held && (combat || cancel) ? <HeldAct>{act}</HeldAct> : act,
    waiting !== null && !over && !wasPassing.current,
    placing,
  );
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
          open={opened?.seat === them.seat ? opened.what : null}
          onOpen={setOpened}
          onPick={onPick}
          onView={onView}
        />
      )}

      <TurnBar board={ladderOf(board)} mySeat={mySeat} watching={watching} watchers={watchers} />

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
