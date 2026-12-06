// Spec 0155 — the Voice Chat box (owner, by prompt, 2026-12-05; canvases
// discord-lobby-voice-box, discord-voice-button look 1, discord-voice-show-more
// A "Faces strip"), and the Join voice button each room and game carries.
//
// Its own box above Chat. Who is in the Lobby's Discord voice channel, live,
// by their Discord names and pictures (no account linking: nobody here is an
// Arena player by name). Up to three listed; past that a strip of
// overlapping faces opens the whole list, which scrolls inside the box
// (about seven rows) so Chat is never pushed off. Every face is the Players
// box's Avatar at ICON (40 px). The big Discord-blue button opens the Lobby
// channel in Discord. With Discord not set up or down there is no box and no
// button at all; with only the live list down, "Voice list unavailable" and
// the button still works.
//
// Spec 0157 (owner, by prompt, 2026-12-06; canvas
// lobby-voice-chat-words-hourglass): the blue headset badge sits in front of
// the title (it left the button), the button says JOIN LOBBY VOICE CHAT and
// "Opens in Discord", an empty channel "No players connected.", and a room's
// button JOIN ROOM VOICE CHAT (the game menu keeps "Join voice"). Every
// button label stays on one line.

import { useId, useState } from "react";
import type { LobbyState, VoiceInfo } from "./lobby";
import { Avatar } from "./avatars";
import { discordClick } from "./discordApp";
import { ICON } from "./lobbyView";
import { useVoiceClick } from "./voiceClick";
import {
  ownVoice,
  ownVoiceLine,
  SHOWN,
  STRIP_FACES,
  moreWords,
  voiceCount,
  voiceFold,
  voiceOn,
  voiceSummary,
} from "./voice";

export function LobbyVoice({ voice }: { voice: VoiceInfo | null }) {
  const headingId = useId();
  const listId = useId();
  const [open, setOpen] = useState(false);
  if (!voiceOn(voice)) return null;
  const people = voice.live ? voice.people : [];
  const { listed, folded } = voiceFold(people, open);
  const opened = open && people.length > SHOWN;

  return (
    <section className="pa-panel pa-voice" aria-labelledby={headingId}>
      <div className="pa-panel-head pa-voice-head">
        <h2 id={headingId} className="pa-panel-title">
          <span className="pa-title-badge pa-title-badge-voice" aria-hidden="true">
            <HeadsetIcon />
          </span>
          Voice Chat
        </h2>
        {voice.live && (
          <span className={`pa-voice-count${people.length ? " pa-voice-count-on" : ""}`}>
            {people.length > 0 && <i aria-hidden="true" className="pa-voice-live" />}
            {voiceCount(people)}
          </span>
        )}
      </div>
      <div className="pa-voice-body">
        {!voice.live && <p className="pa-voice-empty">Voice list unavailable</p>}
        {voice.live && people.length === 0 && (
          <p className="pa-voice-empty">No players connected.</p>
        )}
        {listed.length > 0 && (
          <ul
            id={listId}
            className={`pa-voice-list${opened ? " pa-voice-list-open" : ""}`}
            aria-label={voiceSummary(people)}
          >
            {listed.map((person) => (
              <li key={person.id} className="pa-voice-who">
                <Avatar avatar={null} src={person.face} size={ICON} />
                <span className="pa-voice-name">{person.name}</span>
              </li>
            ))}
          </ul>
        )}
        {folded.length > 0 && (
          <button
            type="button"
            className="pa-voice-strip"
            aria-expanded={false}
            aria-controls={listId}
            onClick={() => setOpen(true)}
          >
            <span className="pa-voice-faces" aria-hidden="true">
              {folded.slice(0, STRIP_FACES).map((person) => (
                <Avatar key={person.id} avatar={null} src={person.face} size={ICON} />
              ))}
            </span>
            <span className="pa-voice-more">{moreWords(folded.length)}</span>
            <span className="pa-voice-show">Show ▾</span>
          </button>
        )}
        {opened && (
          <button
            type="button"
            className="pa-voice-fewer"
            aria-expanded={true}
            aria-controls={listId}
            onClick={() => setOpen(false)}
          >
            Show fewer ▴
          </button>
        )}
        <a
          className="pa-voice-join"
          href={voice.lobbyUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={discordClick(voice.lobbyUrl)}
        >
          <span className="pa-voice-join-words">
            <span className="pa-voice-join-title">Join Lobby Voice Chat</span>
            <span className="pa-voice-join-sub">Opens in Discord</span>
          </span>
          <span className="pa-voice-join-go" aria-hidden="true">
            ↗
          </span>
        </a>
        {voice.inviteUrl && (
          <p className="pa-voice-invite">
            First time?{" "}
            <a href={voice.inviteUrl} target="_blank" rel="noopener noreferrer">
              Join the Proxic Discord server
            </a>{" "}
            first.
          </p>
        )}
      </div>
    </section>
  );
}

/**
 * Spec 0155 — a room's (or a game's) own voice channel, opened in Discord.
 * Nothing at all when Discord is not set up, is down, or has no channel for
 * the room yet.
 */
export function JoinVoice({
  url,
  className = "",
  label,
}: {
  url: string | null;
  className?: string;
  /** For a screen reader where the room is not named nearby. */
  label?: string;
}) {
  if (!url) return null;
  return (
    <a
      className={`pa-btn pa-btn-sm pa-voice-btn ${className}`}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={discordClick(url)}
      aria-label={label}
    >
      <i aria-hidden="true" className="pa-voice-dot" />
      Join Room Voice Chat
    </a>
  );
}

/** Spec 0156 — your own room's Join voice, with the line saying where you are. */
export function useOwnVoice(lobby: LobbyState, roomId: string | null | undefined, roomName = "") {
  const voice = useVoiceClick(ownVoice(lobby, roomId), roomId);
  return { ...voice, line: ownVoiceLine(lobby, roomId, roomName, voice.moved) };
}

/** Spec 0156 — your own room's Join voice: "In voice" once you are in its channel. */
export function OwnRoomVoice({
  voice,
  className = "",
  label,
}: {
  voice: ReturnType<typeof useVoiceClick>;
  className?: string;
  label?: string;
}) {
  if (!voice.url) return null;
  return (
    <a
      className={`pa-btn pa-btn-sm pa-voice-btn${voice.inVoice ? " pa-voice-btn-in" : ""} ${className}`}
      href={voice.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={voice.onClick()}
      aria-label={label}
      aria-busy={voice.moving || undefined}
      data-voice={voice.plan ?? undefined}
    >
      <i aria-hidden="true" className="pa-voice-dot" />
      {voice.inVoice ? "In voice" : voice.moving ? "Joining…" : "Join Room Voice Chat"}
    </a>
  );
}

/** The canvas's headset (spec 0157), white, in the round Discord-blue badge. */
function HeadsetIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        fill="#fff"
        d="M12 3a8 8 0 0 0-8 8v5.5A2.5 2.5 0 0 0 6.5 19H8v-6.5H5.6V11a6.4 6.4 0 0 1 12.8 0v1.5H16V19h1.5a2.5 2.5 0 0 0 2.5-2.5V11a8 8 0 0 0-8-8Z"
      />
    </svg>
  );
}

/** The canvas's chat bubble with text lines (spec 0157), gold, for the lobby Chat's title. */
export function ChatBubbleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        fill="#f0c27a"
        d="M4 4.5h16a1.5 1.5 0 0 1 1.5 1.5v9.5A1.5 1.5 0 0 1 20 17H10l-4.6 3.6c-.4.3-.9 0-.9-.4V17H4a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 4 4.5Z"
      />
      <path
        d="M6.5 8.6h11M6.5 12h7.5"
        fill="none"
        stroke="#2b3442"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
