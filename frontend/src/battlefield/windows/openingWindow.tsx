// The opening hand's window.

import type { Decision } from "../../match/decision";
import type { Snapshot, SnapshotCard } from "../../match/board";
import type { Geometry } from "../board/layoutTypes";
import type { Question } from "../board/interaction";
import type { Dispatch, SetStateAction } from "react";
import type { DISCARD_KIND } from "../casting/discard";
import type { HandAfter } from "./opening";
import { OPENING_KINDS, OpeningHand, optionFor } from "./OpeningHand";
import { BURST_MS } from "./LoadingRing";
import { pictureUrl } from "../../cards/closeUp";

/** The opening's window, open or closing. */
export function openingWindowAt({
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
}: {
  openingHeld: { decision: Decision; mode: "waiting" | "closing" } | null;
  board: Snapshot | null;
  decision: Decision | null;
  answeredForYou: boolean;
  geometry: Geometry;
  vortex: { show: boolean; ready: boolean; done: () => void };
  question: Question | null;
  setHandAfter: (answer: HandAfter) => void;
  setOpeningHeld: Dispatch<
    SetStateAction<{ decision: Decision; mode: "waiting" | "closing" } | null>
  >;
  busy: boolean;
  artUrl: (sha: string) => string;
  answer: (actionId: string | null) => boolean;
  setOpeningQueue: Dispatch<
    SetStateAction<{
      kind: "tuckCardsViaMulligan" | "chooseSaToActivateFromOpeningHand" | typeof DISCARD_KIND;
      cards: string[];
    } | null>
  >;
}) {
  // Between the opening's questions (the new seven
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
  // One window for the whole opening (its key), so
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
      onPutBack={(cards, then) => {
        const [first, ...rest] = cards;
        const now = first ? optionFor(decision, { id: first } as SnapshotCard) : undefined;
        if (!now || !answer(now.actionId)) return;
        if (rest.length > 0) setOpeningQueue({ kind: "tuckCardsViaMulligan", cards: rest });
        // The game asks "keep this hand?" once they are back: said already.
        setHandAfter(then);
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
}
