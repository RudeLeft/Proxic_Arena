// Who is who in a game of 3 or 4 (the owner's choice): each other player keeps one colour
// and one face all game, on their plate, their side of the table, their cards on the stack
// and their name in words; you are gold. A computer's face is its commander's. A game for 2
// has no people: yours is gold and theirs red, as ever.

import { useContext } from "react";
import type { Snapshot } from "../../match/board";
import type { LobbyState, MatchView } from "../../lobby/state";
import { THE_COMPUTERS } from "../../lobby/state";
import { avatarOf } from "../../lobby/lobbyView";
import { pictureUrl } from "../../cards/closeUp";
import { Avatar } from "../../ui/avatars";
import { SeatsContext } from "../plate/seats";
import type { PictureSize, RailSize } from "../../ui/pictureSizes";

export interface Person {
  name: string;
  /** The class that names their colour: `--player` and `--player-rgb` (people.css). */
  look: string;
  avatar: string | null;
  /** A computer's commander, when its deck brought the art. */
  art: string | null;
}

export type People = Readonly<Record<number, Person>>;

/** By seat; null in a game for 2. */
export const usePeople = (): People | null => useContext(SeatsContext)?.people ?? null;

export const usePerson = (seat: number | null | undefined): Person | undefined =>
  usePeople()?.[seat ?? -1];

/** The class of a name in words: its player's colour, or in a game for 2 yours or theirs. */
export function saidLook(
  people: People | null,
  seat: number | null | undefined,
  tone: "mine" | "theirs" | null,
): string {
  const who = people?.[seat ?? -1];
  return who ? `gs-player-word ${who.look}` : tone ? `bf-said-${tone}` : "";
}

type Table = Pick<Snapshot, "around" | "players" | "seat" | "commanders">;

export function peopleOf(
  board: Table | null,
  seats: MatchView["participants"],
  lobby: LobbyState,
): People | null {
  const around = board?.around;
  if (!around) return null;
  return Object.fromEntries(
    board.players.map(({ seat, name }) => {
      const user = seats.find((p) => p.seatNumber === seat)?.userId;
      const lead = board.commanders?.find((c) => c.seat === seat)?.card;
      return [
        seat,
        {
          name,
          // Their plates never change places, so neither does the colour.
          look: `pa-player pa-player-${seat === board.seat ? "you" : around.plates.indexOf(seat) + 1}`,
          avatar: user ? avatarOf(lobby, user) : null,
          art: user && THE_COMPUTERS.includes(user) && lead?.crop ? pictureUrl(lead.crop) : null,
        },
      ];
    }),
  );
}

/** A player's face: their portrait, or a computer's commander. */
export function Face({
  avatar,
  art,
  size,
}: Pick<Person, "avatar" | "art"> & { size: PictureSize | RailSize }) {
  return <Avatar avatar={avatar} {...(art ? { src: art } : {})} size={size} />;
}
