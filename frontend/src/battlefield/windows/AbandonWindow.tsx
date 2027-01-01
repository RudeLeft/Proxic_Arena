// The owner's choice: a game being played ends by Abandon Game
// only when both players agree. The other player's window (it waits for an
// answer: nothing else on the table is pressed first), and the asker's two:
// the other plays on, or has not answered for 2 minutes. With 3 or 4 everyone
// still playing is asked.

import { useEffect, useState, type ReactNode } from "react";
import { WindowActions, WindowButton, WindowHead, WindowShell } from "./GameWindow";
import { ENTER_ORDER, ESCAPE_ORDER } from "../look/layers";
import { useKeyOwner } from "./keys";
import { abandonMatch, playOn } from "../../lobby/gameRequests";
import type { AbandonAsk } from "../../match/state";

type AbandonShown = "asked" | "declined" | "late";

/** Which of the three this page shows now, or null; `keepWaiting` puts "late" away for this question. */
export function useAbandonShown(
  ask: AbandonAsk | null | undefined,
  mySeat: number | null,
): { shown: AbandonShown | null; keepWaiting: () => void } {
  const [kept, setKept] = useState<number | null>(null);
  const [, look] = useState(0);
  const mine = !!ask && ask.seat === mySeat;
  const aloneAt = mine && !ask.declined ? ask.aloneAt : null;
  useEffect(() => {
    if (aloneAt === null) return undefined;
    const timer = setTimeout(() => look((n) => n + 1), Math.max(0, aloneAt - Date.now()) + 50); // not paced: a wait
    return () => clearTimeout(timer);
  }, [aloneAt]);
  const shown = (): AbandonShown | null => {
    if (!ask || mySeat === null) return null;
    if (ask.declined) return mine ? "declined" : null;
    // You have said yes: the others are still to answer.
    if (ask.agreed?.includes(mySeat)) return null;
    if (!mine) return "asked";
    return Date.now() >= ask.aloneAt && kept !== ask.key ? "late" : null;
  };
  return { shown: shown(), keepWaiting: () => setKept(ask?.key ?? null) };
}

export function AbandonWindow({
  shown,
  name,
  face,
  many = false,
  note,
  sent,
  onEnd,
  onPlay,
}: {
  shown: AbandonShown;
  /** The other player's name and picture. */
  name: string;
  face: ReactNode;
  /** More than one other player has to agree. */
  many?: boolean;
  /** Why the last press did not go through. */
  note: string | null;
  /** An answer is on its way. */
  sent: boolean;
  /** End the game. */
  onEnd: () => void;
  /** Keep playing, OK, or keep waiting. */
  onPlay: () => void;
}) {
  const play = () => {
    if (!sent) onPlay();
  };
  // Enter is the answer that ends nothing, before the game's own (a focused button keeps its own).
  useKeyOwner("Enter", ENTER_ORDER.gameMenu, shown !== "late", play, (event) => {
    const at = event.target as HTMLElement | null;
    return !at?.closest("button, a") || !!at.closest(".bf-card, .gs-life");
  });
  const words = {
    asked: {
      title: `${name} wants to end this game`,
      said: `If ${many ? "everyone agrees" : "you agree"}, nobody wins, and it can't be resumed.`,
    },
    declined: {
      title: `${name} wants to keep playing`,
      said: "The game goes on. You can ask again next turn, or concede.",
    },
    late: {
      title: `${name} hasn't answered for 2 minutes`,
      said: "You can end the game now. Nobody wins.",
    },
  }[shown];
  const end = (look: "second" | "main") => (
    <WindowButton look={look} disabled={sent} onClick={onEnd}>
      End the game
    </WindowButton>
  );
  return (
    <>
      {shown === "asked" && <div className="gs-abandon-first" />}
      <WindowShell
        frame="away"
        holds="closeUp"
        pointer="gs-away-pointer"
        // Nothing behind it is answered first, by Escape neither.
        escape={shown === "asked" ? { rank: ESCAPE_ORDER.gameMenu, on: play } : undefined}
      >
        <WindowHead
          picture={face}
          pictureClass="gs-away-face"
          from={`${name} · Abandon Game`}
          title={words.title}
        />
        <p className="gs-win-prompt">{words.said}</p>
        {note && <p className="gs-win-prompt gs-win-notice">{note}</p>}
        <WindowActions>
          {shown === "asked" && end("second")}
          <WindowButton look={shown === "late" ? "second" : "main"} disabled={sent} onClick={play}>
            {{ asked: "Keep playing", declined: "OK", late: "Keep waiting" }[shown]}
          </WindowButton>
          {shown === "late" && end("main")}
        </WindowActions>
      </WindowShell>
    </>
  );
}

/** The window with its two answers sent: ended (or not, and why), or put away. */
export function AbandonTold({
  shown,
  matchId,
  name,
  face,
  many,
  onClose,
}: {
  shown: AbandonShown;
  matchId: string;
  name: string;
  face: ReactNode;
  many: boolean;
  onClose: () => void;
}) {
  const [sent, setSent] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const answer = async (send: () => Promise<string | null>) => {
    setSent(true);
    setNote(null);
    setNote(await send());
    setSent(false);
  };
  const end = async () => {
    const result = await abandonMatch(matchId);
    return result.ok ? null : result.failure.detail;
  };
  const play = async () => {
    if (!(await playOn(matchId))) return "That didn't reach the game. Try again.";
    onClose();
    return null;
  };
  return (
    <AbandonWindow
      shown={shown}
      name={name}
      face={face}
      many={many}
      note={note}
      sent={sent}
      onEnd={() => void answer(end)}
      onPlay={() => (shown === "asked" ? void answer(play) : onClose())}
    />
  );
}
