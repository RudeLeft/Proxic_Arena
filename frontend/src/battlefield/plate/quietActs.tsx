// The act button when there is nothing to press: catching up, held, quiet, discarding.

import { type ReactNode, useEffect, useRef, useState } from "react";
import { noteAttrs } from "../sigils/ControlNote";
import type { Decision } from "../../match/decision";
import { DISCARD_KIND } from "../casting/discard";
import { ManaText } from "../card/ManaCost";
import { SPACE, T } from "../look/lookValues";
import { type ActPicture, CoinPicture } from "./actPictures";
import { Titled } from "../windows/Titled";
import { Coin } from "./plateIcons";

/**
 * P11-D6 (spec 0119, owner decision 5 Q3 A) -- the act button while the table
 * catches up: "Catching up… / Tap to skip", a fast-forward sign with a gold
 * ring turning round it, a thin gold bar filling (canvas catchup-1119.html,
 * "Q3" option A). The button itself skips, as a click on the table does.
 */
export function CatchUpAct({ progress, onSkip }: { progress: number; onSkip: () => void }) {
  return (
    <button
      type="button"
      className="gs-waiting gs-catchup"
      data-catching-up="true"
      onClick={onSkip}
      {...noteAttrs("Catching up…", "The table is playing what it missed; this skips to now.")}
    >
      <span className="gs-coin">
        <CoinPicture name="fastforward" />
        <svg className="gs-catchup-ring" viewBox="0 0 56 56">
          <circle cx="28" cy="28" r="25" />
        </svg>
      </span>
      <span className="gs-act-text">
        <span className="gs-waiting-name">Catching up…</span>
        <span className="gs-waiting-sub">Tap to Skip</span>
      </span>
      <span className="gs-catchup-bar">
        <i style={{ width: `${Math.round(progress * 100)}%` }} />
      </span>
    </button>
  );
}

/** Spec 0120 (canvas "Q1", 5.2 s) -- a move tried while paused: the card's little shake. */
export const PAUSE_SHAKE_MS = T[360]; // not paced: a reply to a click
export const PAUSE_SHAKE_FRAMES: Keyframe[] = [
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
    <QuietAct
      words={{
        word: "One moment",
        sub: "Stacking triggers",
        note: "Putting triggers on the stack",
      }}
      emblem="wait"
      className="gs-waiting-placing"
      caps
    />
  );
  // A trigger question the page answers itself: no button of its own.
  if (!quiet) return placing === "answering" ? placingNode : act;
  const held = since === null ? 0 : Date.now() - since;
  if (wasPlacing.current && held < PLACING_QUIET_MS) return placingNode;
  if (live.current && held < STEADY_MS) return <HeldAct>{live.current}</HeldAct>;
  return act;
}

/**
 * Spec 0058, item 5 -- the act button held as it was, not clickable (between
 * questions; spec 0255: while List choices is open, greyed).
 */
export function HeldAct({ children }: { children: ReactNode }) {
  return (
    // A disabled fieldset: every button in it is disabled, clicked or not.
    <fieldset className="gs-act-held" disabled>
      {children}
    </fieldset>
  );
}

/**
 * Spec 0255 (Decision 122) -- the quiet act button: whose move it is ("Pat's
 * move", "Your move", "One moment"), the short line under it, and its note.
 * Not clickable. Plain letters (W-25); [caps] for "One moment" while
 * triggers go on the stack.
 */
export function QuietAct({
  words,
  emblem,
  className = "",
  caps = false,
}: {
  words: { word: string; sub: string; note: string };
  emblem: ActPicture;
  className?: string;
  caps?: boolean;
}) {
  return (
    <div
      className={`gs-waiting ${className}`.trim()}
      data-act={emblem === "ask" ? "your-move" : undefined}
      {...noteAttrs(words.word, words.note || null)}
    >
      <Coin emblem={emblem} />
      <span className="gs-act-text">
        <span className={caps ? "gs-waiting-word" : "gs-waiting-name"}>{words.word}</span>
        {/* Spec 0264 item 4 -- a window's cost on this line is drawn as mana symbols. */}
        {words.sub && (
          <span className="gs-waiting-sub">
            <ManaText text={words.sub} />
          </span>
        )}
      </span>
    </div>
  );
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
  discard: { word: string; sub: string; note: string; ready: boolean };
  busy: boolean;
  onDiscard?: (() => void) | undefined;
}) {
  return (
    <div className="gs-act-group gs-discard" data-kind={DISCARD_KIND}>
      <button
        type="button"
        className={`gs-act gs-act-discard${discard.ready ? "" : " gs-act-discard-idle"}`}
        disabled={busy || !discard.ready}
        onClick={onDiscard}
        {...noteAttrs(discard.word, discard.note)}
      >
        <Coin emblem="cancel" />
        <span className="gs-act-text">
          <span className="gs-act-word">
            <Titled>{discard.word}</Titled>
          </span>
          <span className="gs-act-sub">{discard.sub}</span>
        </span>
      </button>
    </div>
  );
}
