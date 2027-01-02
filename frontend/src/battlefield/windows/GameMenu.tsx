// The game menu.

import { useKeyOwner } from "./keys";
import { ENTER_ORDER, ESCAPE_ORDER } from "../look/layers";
import { ReportButton, type ReportGame } from "../../report/ReportDialog";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { OwnVoiceMode } from "../../lobby/voice";
import { noteAttrs } from "../sigils/ControlNote";
import { andList } from "../../base/words";
import { abandonMatch } from "../../lobby/gameRequests";
import type { MatchView } from "../../lobby/state";
import { WindowActions, WindowButton, WindowHead, WindowShell } from "./GameWindow";
import { useVoiceClick } from "../../lobby/voiceClick";

// --- the game menu and the chat drawer ------------------------------------------------------

/**
 * The owner's choice: "Concede this game?" and "End this match for
 * both players?", in the shared game window beside the gear. Escape, Enter and
 * the gold button all keep playing; ending takes the plain button. Tab stays
 * inside and Peek fades it, as in every window.
 */
export function EndAsk({
  what,
  opponent,
  many = false,
  asks = false,
  busy,
  onEnd,
  onKeep,
}: {
  what: "concede" | "abandon" | "leave";
  /** More than one other player is still in the game: they play on when you concede. */
  many?: boolean;
  /** Who wins if you concede; null before the game has said. */
  opponent: string | null;
  /** Abandon asks the other player first: the game is being played. */
  asks?: boolean;
  /** The match is being ended: nothing more to press. */
  busy: boolean;
  onEnd: () => void;
  onKeep: () => void;
}) {
  const concede = what === "concede";
  const leave = what === "leave";
  const asked = many ? "everyone" : (opponent ?? "your opponent");
  const title = concede
    ? "Concede this game?"
    : leave
      ? "Leave this game?"
      : asks
        ? `Ask ${asked} to end this game?`
        : `End this game for ${many ? "everyone" : "both players"}?`;
  const keep = () => {
    if (!busy) onKeep();
  };
  // Enter is this question's before the game's own (a focused button keeps its own).
  useKeyOwner("Enter", ENTER_ORDER.gameMenu, true, keep, (event) => {
    const at = event.target as HTMLElement | null;
    return !at?.closest("button, a") || !!at.closest(".bf-card, .gs-life");
  });
  return (
    <WindowShell
      frame="bubble"
      className="gs-end-ask"
      escape={{ rank: ESCAPE_ORDER.gameMenu, on: keep }}
    >
      <WindowHead
        from={concede ? "Concede" : leave ? "Leave the Game" : "Abandon Game"}
        title={title}
      />
      <p className="gs-question-prompt">
        {concede
          ? many
            ? "You lose, and the others play on. It can't be undone."
            : `${opponent ?? "Your opponent"} wins, and it can't be undone.`
          : leave
            ? "The others play on, and you can't come back to watch."
            : asks
              ? `If ${asked} agrees, nobody wins, and it can't be resumed.`
              : "Nobody wins, and it can't be resumed."}
      </p>
      <WindowActions>
        <WindowButton look="second" disabled={busy} onClick={onEnd}>
          {concede ? "Concede" : leave ? "Leave" : asks ? `Ask ${asked}` : "End the game"}
        </WindowButton>
        <WindowButton look="main" disabled={busy} onClick={keep}>
          {leave ? "Keep watching" : "Keep playing"}
        </WindowButton>
      </WindowActions>
    </WindowShell>
  );
}

export function GameMenu({
  chatSlot,
  after = null,
  match,
  report,
  live,
  started,
  choices,
  onList,
  concession,
  opponent,
  many,
  asks,
  onConcede,
  onLeaveGame,
  bigger,
  onBigger,
  voiceUrl,
  voiceMode,
}: {
  /** This table's Discord voice channel; null: no "Join voice". */
  voiceUrl: string | null;
  /** What Join voice does: "move" (the bot moves you in), "in" (there already) or "open". */
  voiceMode: OwnVoiceMode | null;
  /** The "Bigger text" switch, and turning it. */
  bigger: boolean;
  onBigger: (on: boolean) => void;
  /** Where GameChat draws its button. */
  chatSlot: (at: HTMLElement | null) => void;
  /** After Chat & Log: the reports folded away, in a game of 3 or 4. */
  after?: ReactNode;
  match: MatchView;
  /** What a report from here knows about the game. */
  report: ReportGame | undefined;
  live: boolean;
  /** The first turn has begun: Abandon Game asks the other player first. */
  started: boolean;
  /** How many options the question on screen has, or null for none. */
  choices: number | null;
  onList: () => void;
  /** Where a concession stands, in words. */
  concession: string | null;
  /** The other player's name: who wins if you concede. */
  opponent: string | null;
  /** More than one other player is still in the game. */
  many: boolean;
  /** Another player, not the computer, is still in it: Abandon Game asks them. */
  asks: boolean;
  onConcede: () => void;
  /** You are out of it and the others play on: leave it (why not, or null). Null while you play. */
  onLeaveGame: (() => Promise<string | null>) | null;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  // Moved into the table's voice on the click, when the bot can.
  const voice = useVoiceClick(
    voiceUrl ? { url: voiceUrl, mode: voiceMode ?? "open" } : null,
    voiceUrl,
  );
  // Concede is a real loss, Forge's; Abandon has no winner, and once the
  // game is being played it takes both players. Each asks first, and only one asks
  // at a time.
  const [confirming, setConfirming] = useState<"concede" | "abandon" | "leave" | null>(null);
  const [abandoning, setAbandoning] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const dock = useRef<HTMLDivElement | null>(null);
  // The gear's menu closes on a click anywhere else, or Escape (second in
  // the Escape order, after a close-up; the owner's choice).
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
  const leave = async () => {
    setAbandoning(true);
    const refused = await onLeaveGame?.();
    setAbandoning(false);
    setConfirming(null);
    setFailure(refused ?? null);
  };
  const choose = (what: "concede" | "abandon" | "leave") => {
    setFailure(null);
    setMenuOpen(false);
    setConfirming(what);
  };
  return (
    <div className="gs-dock" ref={dock}>
      {/* Above the icons, opening upwards: the menu, the panels it opens,
          and what became of a concession or an abandon. */}
      <div className="gs-dock-pop">
        {live && menuOpen && (
          <div className="gs-dock-menu">
            {/* "Bigger text": the menu stays open. */}
            <button
              type="button"
              className="gs-dock-item gs-dock-item-switch"
              onClick={() => onBigger(!bigger)}
            >
              <span className="gs-dock-item-name">
                Bigger Text
                <span className={`gs-dock-switch${bigger ? " gs-dock-switch-on" : ""}`} />
              </span>
              <span className="gs-dock-item-what">
                Power and toughness, and counters, 25% larger.
              </span>
            </button>
            {/* The table's own Discord voice channel, when there is one. */}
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
                  {voice.inVoice ? "In Voice" : "Join Voice"}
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
            {/* Each option says what it does. */}
            {onLeaveGame ? (
              <button type="button" className="gs-dock-item" onClick={() => choose("leave")}>
                <span className="gs-dock-item-name">Leave the Game</span>
                <span className="gs-dock-item-what">Back to the lobby; the others play on.</span>
              </button>
            ) : (
              <>
                <button type="button" className="gs-dock-item" onClick={() => choose("concede")}>
                  <span className="gs-dock-item-name">Concede</span>
                  <span className="gs-dock-item-what">
                    {many
                      ? "You lose; the others play on."
                      : "End the game now; your opponent wins."}
                  </span>
                </button>
                <button
                  type="button"
                  className="gs-dock-item gs-dock-item-warn"
                  onClick={() => choose("abandon")}
                >
                  <span className="gs-dock-item-name">Abandon Game</span>
                  <span className="gs-dock-item-what">
                    {started && asks
                      ? `Ends the game with no winner, if ${many ? "everyone agrees" : "you both agree"}.`
                      : `Ends the game for ${many ? "everyone" : "both of you"} with no winner.`}
                  </span>
                </button>
              </>
            )}
          </div>
        )}
        {live && confirming && (
          <EndAsk
            what={confirming}
            opponent={opponent}
            many={many}
            asks={started && asks}
            busy={abandoning}
            onEnd={() => {
              if (confirming === "abandon") return void abandon();
              if (confirming === "leave") return void leave();
              setConfirming(null);
              onConcede();
            }}
            onKeep={() => setConfirming(null)}
          />
        )}
        {concession && <span className="gs-menu-failure">{concession}</span>}
        {failure && <span className="gs-menu-failure">{failure}</span>}
      </div>
      <div className="gs-dock-row">
        {live && (
          <WindowButton
            className={`gs-icon-button${menuOpen ? " gs-btn-on" : ""}`}
            {...noteAttrs(
              "Game menu",
              `${andList(["Bigger Text", ...(voiceUrl ? ["Join Voice"] : []), ...(onLeaveGame ? ["Leave the Game"] : ["Concede", "Abandon Game"])])}.`,
            )}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <GearIcon />
          </WindowButton>
        )}
        {/* A problem or an idea, beside the gear. */}
        <ReportButton place="game" {...(report ? { game: report } : {})} />
        {/* Its room is kept when there is nothing to list, so the button after it never moves. */}
        <span className="gs-list-room">
          {choices !== null && choices > 0 && (
            // For the keyboard too: every answer, as a plain list, from
            // anywhere -- the board is the quick way, never the only way.
            <WindowButton look="second" className="gs-btn-corner gs-list-choices" onClick={onList}>
              List Choices ({choices})
            </WindowButton>
          )}
        </span>
        <span ref={chatSlot} />
        {after}
      </div>
    </div>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M10.3 2h3.4l.5 2.6c.7.2 1.3.5 1.9.9l2.3-1.4 2.4 2.4-1.4 2.3c.4.6.7 1.2.9 1.9l2.6.5v3.4l-2.6.5c-.2.7-.5 1.3-.9 1.9l1.4 2.3-2.4 2.4-2.3-1.4c-.6.4-1.2.7-1.9.9l-.5 2.6h-3.4l-.5-2.6c-.7-.2-1.3-.5-1.9-.9l-2.3 1.4-2.4-2.4 1.4-2.3c-.4-.6-.7-1.2-.9-1.9L1 13.7v-3.4l2.6-.5c.2-.7.5-1.3.9-1.9L3.1 5.6 5.5 3.2l2.3 1.4c.6-.4 1.2-.7 1.9-.9L10.3 2ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"
      />
    </svg>
  );
}
