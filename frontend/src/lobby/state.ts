// The lobby, as DATA: what the page
// holds of it, and what it holds before the server has said anything.
//
// UI-free on purpose, like status.ts and decks.ts. Everything that
// could be WRONG about a lobby lives here and in the files beside it
// — which message changes what (reduce.ts), what a client is allowed
// to believe (readMessages.ts), when a stale view must be dropped
// (connection.ts) — and none of it should need a browser to test.
//
// One rule runs through them all and is worth stating before
// any of the types: THE SERVER IS THE ROOM. The page never
// computes a room, never edits one locally and never predicts what
// a click will do. It sends a request, and it renders the
// ROOM message that comes back. Optimistic local updates are how a
// lobby ends up showing two different truths to two players.

export interface PresenceUser {
  userId: string;
  displayName: string;
  /** "avatar-07", or absent for the default picture. */
  avatar?: string | null;
  /** Since when they have been away; absent while active. */
  awaySince?: string;
  /** Their last activity, for "last seen" while offline. */
  lastSeenAt?: string;
}

export interface ChatLine {
  /** The envelope's messageId: already unique, already server-made. */
  id: string;
  fromUserId: string;
  displayName: string;
  text: string;
  sentAt: string;
  /**
   * Reactions: emoji to the user ids who put it there.
   * Kept with the line; absent until somebody reacts.
   */
  reactions?: Record<string, string[]>;
  /** When its author last changed the words; absent if never. */
  editedAt?: string;
  /** Deleted: "Message deleted" under the name; [text] is empty. */
  deleted?: boolean;
  /**
   * Came with the kept history when the page connected, from
   * before this page was here: never "new", never counted unread.
   */
  old?: boolean;
}

/** The accounts the computer's seats name, one for each it can take (the server's `TheComputer`). */
export const THE_COMPUTERS: readonly string[] = [1, 2, 3].map(
  (n) => `00000000-0000-4000-8000-00000000031${n}`,
);

/** How well the computer plays. */
export type ComputerLevel = "EASY" | "HARD";

export interface RoomMemberView {
  userId: string;
  displayName: string;
  seatNumber: number;
  ready: boolean;
  isHost: boolean;
  /**
   * What the table knows: that this seat has chosen.
   *
   * The two below are present only on YOUR OWN seat, and on the
   * computer's when you are the host, who chose it. An
   * opponent's deck name is not the lobby's to show, and the
   * server does not send it.
   */
  deckSelected: boolean;
  selectedDeckId: string | null;
  selectedDeckName: string | null;
  /**
   * The seat's avatar, as the room data says it: a name, or null
   * for the default face (also a disabled account's); absent when the
   * server did not say (lobbyView.ts `avatarOf` then asks elsewhere).
   */
  avatar?: string | null;
  /** The computer plays this seat, this well; null for a player. */
  computer?: ComputerLevel | null;
  /** The cards of its deck it doesn't know how to use: for the host, who chose the deck. */
  computerAvoids?: string[];
}

export interface RoomView {
  roomId: string;
  /** The host's name for it, or "<host>'s room". */
  name: string;
  hostUserId: string;
  /** What it plays (words.ts `ROOM_FORMATS`). */
  presetId: string;
  desiredPlayerCount: number;
  status: string;
  revision: number;
  everyoneReady: boolean;
  members: RoomMemberView[];
}

export interface Invitation {
  roomId: string;
  /** Which room, by the name the list shows. */
  roomName: string;
  from: PresenceUser;
}

/** One seat on the room list: who and ready, never a deck. */
export interface DirectorySeat {
  seatNumber: number;
  userId: string;
  displayName: string;
  ready: boolean;
  isHost: boolean;
}

/** One room on the list everybody sees */
export interface DirectoryRoom {
  roomId: string;
  name: string;
  hostUserId: string;
  /** OPEN, READY_FOR_MATCH (starting) or IN_MATCH. */
  status: string;
  desiredPlayerCount: number;
  /** What it plays; absent from an older server. */
  presetId?: string;
  seats: DirectorySeat[];
  /** When it closes if nothing happens; null during a match. */
  clearsAt: string | null;
  /** From when its members are warned "This room closes in 5 minutes". */
  warnsAt?: string | null;
  /** Who its open seats are held for, first come first. */
  held: RoomHold[];
  /**
   * Its game can be spectated now (running, past the opening
   * hands). An IN_MATCH room without it is still starting ("Starting...").
   */
  spectatable?: boolean;
  /**
   * An update is coming: when this room (with no game) closes
   * for it. Null or absent otherwise.
   */
  updateClosesAt?: string | null;
}

/** An open seat held for somebody: invited, or asking to join. */
export interface RoomHold {
  userId: string;
  displayName: string;
  /** They asked to join (the host answers); false when the host invited them. */
  asked: boolean;
}

/** Your request to join somebody's room, waiting on the host. */
interface JoinAsk {
  roomId: string;
  roomName: string;
  host: { userId: string; displayName: string };
}

/** Somebody asks to join your room; you answer. */
interface JoinAsked {
  roomId: string;
  from: { userId: string; displayName: string };
}

/** An invitation this host has out. */
interface OutgoingInvitation {
  roomId: string;
  to: PresenceUser;
}

/**
 * Why an invitation to YOU stopped, when that needs saying: the host
 * withdrew it, the room closed or filled, the host went away, or you
 * accepted a moment too late. Your own accept or decline needs no
 * telling and does not set this.
 */
interface InvitationGone {
  fromDisplayName: string | null;
  reason: string;
}

/** About YOUR deck. Never about anybody else's. */
interface SetupProblem {
  roomId: string;
  errorCode: string;
  detail: string;
  /** About the computer's deck, told to the host who chose it. */
  computer: boolean;
}

export interface Notice {
  kind: "error" | "info";
  errorCode: string;
  detail: string;
  /**
   * Why the room came back: a match ended or failed. Such a notice
   * survives the ROOM message that follows it -- that room is the
   * consequence it explains, not news that makes it stale.
   */
  aboutMatch?: true;
}

/**
 * The match this socket says you are in
 *
 * Carried on the lobby state rather than fetched, because the
 * status changes behind a JVM spawn: LAUNCHING is the answer to the
 * launch request, and RUNNING arrives some seconds later with
 * nobody asking. A page that only learned this from HTTP would need
 * a refresh to find out the game had started, which is the exact
 * class of bug this sweep is clearing.
 */
export interface MatchSeatView {
  userId: string;
  seatNumber: number;
  /** Your own deck by name, nobody else's. */
  deckName: string | null;
}

/**
 * How a game finished
 *
 * FORGE's result, by SEAT. The page turns a seat into a name
 * using the participant list it already holds; the server never
 * sends "Pat won", because a display name is not an identity and
 * two players may share one.
 */
export interface MatchOutcome {
  kind: string;
  winningSeat: number | null;
  endedOnTurn: number;
  /**
   * Why the winner won, in Forge's words ("has won due to
   * effect of 'Laboratory Maniac'"). Shown, never composed.
   */
  reason: string | null;
  /** The seat that conceded, as Forge recorded it; null when nobody did. */
  concededSeat: number | null;
  /** Why the loser lost, Forge's reason by name ("Milled"); null when not known. */
  lossReason?: string | null;
  /** Whose loss that is, in a game for 3 or 4: the last to go out. */
  losingSeat?: number | null;
}

export interface MatchView {
  matchId: string;
  status: string;
  failureCode: string | null;
  participants: MatchSeatView[];
  outcome: MatchOutcome | null;
}

/**
 * The live connection. "reconnecting" is a dropped connection being
 * retried on its own (a server update, a Wi-Fi blip); "ended" is a
 * session that is over, which no retry can fix -- sign in again.
 */
export type ConnectionState = "connecting" | "open" | "reconnecting" | "ended";

/** A room this page has left, and how it stood then (late news about it is ignored). */
interface LeftRoom {
  roomId: string;
  revision: number;
}

/** One player's place in the Hall of Champions. */
export interface Standing {
  userId: string;
  wins: number;
  /** Finished games: a result from the rules engine, win, loss or draw. */
  games: number;
}

/** The top three by wins (in order) and dead last, if anybody qualifies. */
export interface Standings {
  podium: Standing[];
  last: Standing | null;
  /** Who holds the Champion's Belt; null when nobody. */
  belt: string | null;
  /** When the holder must finish a game by; null when nobody holds it. */
  beltDefendBy?: string | null;
  /** How many times the holder has defended the Belt (0 with no holder). */
  beltDefences?: number;
  /** The last finished games, newest first (at most three). */
  results?: GameResult[];
}

/**
 * One finished game for "Around the Arena": a win (with the
 * losers, and whether the only one conceded) or a draw (the others in `losers`). Results are
 * public; names and faces come from PLAYERS.
 */
export interface GameResult {
  winner: string;
  losers: string[];
  turn: number | null;
  draw: boolean;
  conceded: boolean;
}

/** Somebody in the Lobby voice channel: their Discord name and this server's copy of their picture. */
export interface VoicePerson {
  id: string;
  name: string;
  face: string;
}

/**
 * Discord voice: the Voice Chat box and every Join voice button.
 * Null, or [available] false, when Discord is not set up or is down: then
 * neither shows.
 */
export interface VoiceInfo {
  available: boolean;
  lobbyUrl: string | null;
  /** The link into the owner's Discord server, for a first visit; null when not set. */
  inviteUrl: string | null;
  /** The live list is up; false shows "Voice list unavailable" (the button still works). */
  live: boolean;
  people: VoicePerson[];
  /** Each open room's own channel. */
  tables: Record<string, string>;
}

/**
 * Where YOU are in the owner's Discord voice, told to you alone
 * once your Discord is linked: Lobby, a table's channel (the open room's id),
 * another channel, or none. Your own room's Join voice reads it before the
 * click: in Lobby or a table, the bot moves you; otherwise Discord opens.
 */
export interface VoiceYou {
  linked: boolean;
  where: "LOBBY" | "TABLE" | "OTHER" | "NONE";
  roomId: string | null;
}

/** One piece of news: what kind it is, for how its card reads, and its sentence. */
export interface LobbyNews {
  /** An invitation declined; your request to join ended; a request to you taken back; renamed. */
  kind: "declined" | "requestEnded" | "takenBack" | "renamed";
  text: string;
}

export interface LobbyState {
  connection: ConnectionState;
  presence: PresenceUser[];
  chat: ChatLine[];
  /** The game's own chat, apart from the lobby's; emptied on leaving the game. */
  gameChat: ChatLine[];
  /** The game whose lines [gameChat] holds; null until one is known. */
  gameChatOf: string | null;
  /**
   * You may delete anybody's line (an administrator). What to
   * draw only: the server checks again on every delete.
   */
  chatModerator: boolean;
  room: RoomView | null;
  /** At most one: a player holds one invitation at a time. */
  invitation: Invitation | null;
  /** Every open room, for everybody. */
  rooms: DirectoryRoom[];
  /** Every active account, online or not. */
  players: PresenceUser[];
  /** The invitations this player has out, as host: at most one for each open seat. */
  outgoing: OutgoingInvitation[];
  /**
   * Who last declined this host's invitation. It stays on their row
   * until the host invites somebody, rather than flashing past.
   */
  declinedBy: string | null;
  /**
   * Invitations to you that ended without your say, oldest first.
   * Queued, never replaced; the page takes them off as it shows them.
   */
  invitationGone: InvitationGone[];
  /** Your request to join a room, until the host answers. */
  asking: JoinAsk | null;
  /** The requests to join your room, until you answer. */
  askedBy: JoinAsked[];
  /**
   * News: "Pat declined your invitation", "RudeLeft declined
   * your request to join". Queued oldest first, never replaced;
   * the page takes each off as it shows it as a card.
   */
  news: LobbyNews[];
  setupProblem: SetupProblem | null;
  /**
   * Owner report 2026-10-21: a ROOM message sent just before you left
   * could arrive just after, and put the room you had left back on
   * screen -- one you could no longer leave. Remembered so it cannot.
   */
  left: LeftRoom | null;
  notice: Notice | null;
  /** Null until a match exists, and null again once one cannot. */
  match: MatchView | null;
  /** Null until the server has sent them. */
  standings: Standings | null;
  /** The room whose decks are being checked for a Start, if any. */
  checking: string | null;
  /**
   * The name an administrator just gave you, until
   * the page has put it into your own account; null otherwise.
   */
  renamedTo: string | null;
  /**
   * The owner has switched on "Update waiting": no new game
   * starts (the room says why) and a game being played shows a notice.
   */
  updateWaiting: boolean;
  /** Discord voice; null until the server says (and when Discord is not set up). */
  voice: VoiceInfo | null;
  /** Where you are in Discord voice; null until told (not linked). */
  voiceYou: VoiceYou | null;
}

export const EMPTY_LOBBY: LobbyState = {
  connection: "connecting",
  presence: [],
  chat: [],
  gameChat: [],
  gameChatOf: null,
  chatModerator: false,
  room: null,
  invitation: null,
  rooms: [],
  players: [],
  outgoing: [],
  declinedBy: null,
  invitationGone: [],
  asking: null,
  askedBy: [],
  news: [],
  setupProblem: null,
  left: null,
  notice: null,
  match: null,
  standings: null,
  checking: null,
  renamedTo: null,
  updateWaiting: false,
  voice: null,
  voiceYou: null,
};
