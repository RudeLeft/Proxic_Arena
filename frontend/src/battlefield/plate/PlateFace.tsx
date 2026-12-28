// Spec 0250 (Decisions 115 and 117) -- a player's picture on their plate: just
// the picture (and the broken link while their connection is down). Pointing at
// it says who they are, and their Hall of Champions place and the Belt when
// they have them.

import type { ReactNode } from "react";
import { Avatar } from "../../ui/avatars";
import { BeltMark } from "../../hall/BeltMark";
import type { LobbyState } from "../../lobby/state";
import { avatarOf, holdsBelt, rankOf, type Rank } from "../../lobby/lobbyView";
import { PICTURE_L, PICTURE_M, inRail } from "../../ui/pictureSizes";
import { PlateNote, usePointing } from "./PlateRows";

const PLACES: Record<Rank, string> = { 1: "1st", 2: "2nd", 3: "3rd", last: "Last" };

export function PlateFace({
  lobby,
  userId,
  name,
  you,
  dropped,
}: {
  lobby: LobbyState;
  /** Who sits there, once the lobby has said. */
  userId: string | undefined;
  name: string;
  you: boolean;
  /** Spec 0120 -- their connection is down: the sign on the picture. */
  dropped: boolean;
}) {
  const { pointed, on } = usePointing();
  const avatar = userId ? avatarOf(lobby, userId) : null;
  const rank = userId ? rankOf(lobby, userId) : undefined;
  const lines: [string, ReactNode, ReactNode][] = [];
  if (rank)
    lines.push([
      "place",
      <span className={`pa-rank pa-rank-${rank}`}>
        <span className="pa-medal">{rank === "last" ? "\u{1F4A9}" : rank}</span>
      </span>,
      <>
        <b>{PLACES[rank]} place</b> in the Hall of Champions
      </>,
    ]);
  if (holdsBelt(lobby, userId))
    lines.push([
      "belt",
      <BeltMark />,
      <>
        Holds the <b>Champion&apos;s Belt</b>
      </>,
    ]);
  return (
    <span className="gs-life-face" {...on("face")}>
      {/* Spec 0168 (Q3 A, Q5 A): M 56 at 1920x1080, growing with the table. */}
      <Avatar avatar={avatar} size={inRail(PICTURE_M)} />
      {dropped && (
        <span className="gs-seat-dropsign">
          <svg viewBox="0 0 24 24">
            <path d="M9.5 14.5l-2.2 2.2a3 3 0 0 1-4.2-4.2l2.2-2.2M14.5 9.5l2.2-2.2a3 3 0 0 1 4.2 4.2l-2.2 2.2M9 3.5v2.5M3.5 9H6M15 20.5V18M20.5 15H18" />
          </svg>
        </span>
      )}
      {pointed && (
        <PlateNote
          anchor={pointed.el}
          of="face"
          tile={<Avatar avatar={avatar} size={PICTURE_L} />}
          name={name}
          lines={you ? ["That's you"] : []}
          foot={lines.map(([key, picture, words]) => (
            <span key={key} className="gs-face-line">
              <span>{picture}</span>
              <span>{words}</span>
            </span>
          ))}
        />
      )}
    </span>
  );
}
