// Who a player's id is, as the pages that read results by id say it: the Hall and the Lobby.

import { knownAvatar } from "../ui/knownAvatars";
import type { PresenceUser } from "../lobby/lobby";

/** Keeps a name's place until the player list arrives. */
export const BLANK = "\u00a0";

export interface People {
  /** The player list has arrived; until then every name is {@link BLANK}. */
  ready: boolean;
  /** The name inside a sentence; "a former player" for an account no longer on the list. */
  name: (userId: string | null | undefined) => string;
  /** The same at a start or standing alone: "A former player". A player's own name stays as written. */
  start: (userId: string | null | undefined) => string;
  /** The picture: the list's once it is in, until then what the page's own data said. */
  avatar: (userId: string) => string | null;
}

export type Names = Pick<People, "name" | "start">;

export function peopleOf(players: readonly PresenceUser[]): People {
  const byId = new Map(players.map((p) => [p.userId, p]));
  const ready = players.length > 0;
  const or = (gone: string) => (userId: string | null | undefined) =>
    byId.get(userId ?? "")?.displayName ?? (ready ? gone : BLANK);
  return {
    ready,
    name: or("a former player"),
    start: or("A former player"),
    avatar: (userId) => (ready ? byId.get(userId)?.avatar : knownAvatar(userId)) ?? null,
  };
}
