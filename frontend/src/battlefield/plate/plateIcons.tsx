// The plate's own pictures: the companion, the pile icons and the coin.

import { createContext, memo, useContext } from "react";
import { isWing, placeOf } from "../board/around";
import libraryArt from "../../assets/zones/library.webp";
import graveyardArt from "../../assets/zones/graveyard.webp";
import cardBack from "../../assets/card-back.webp";
import exileArt from "../../assets/zones/exile.webp";
import { noteAttrs } from "../sigils/ControlNote";
import type { Snapshot, SnapshotCard } from "../../match/board";
import type { Beside, CompanionSides } from "../board/companion";
import { ManaText } from "../card/ManaCost";
import { T } from "../look/lookValues";
import { type ActPicture, CoinPicture } from "./actPictures";

/** The response window on your own spell or trigger (the owner's choice). */
export const RESPONSE_WINDOW_MS = T[2500]; // not paced: a wait

/**
 * The owner's choice: a chosen companion waits face up
 * in its owner's command zone (CR 702.139a), drawn as a small card beside the
 * plate, seen by both players. While its owner may pay {3} to put it into
 * their hand (sorcery speed, the game's own option on its id), it glows gold
 * and a click pays; otherwise a click opens its close-up.
 */
export function CompanionCard({
  card,
  mine,
  owner,
  choosable,
  busy,
  onPick,
}: {
  card: SnapshotCard;
  mine: boolean;
  owner: string;
  choosable: boolean;
  busy: boolean;
  onPick: (id: string) => void;
}) {
  const { artUrl, onInspect } = useContext(CompanionContext);
  const whose = mine ? "Your" : `${owner}'s`;
  return (
    <div className="gs-companion" data-companion={card.id}>
      <button
        type="button"
        className={`gs-companion-card${choosable ? " gs-castable" : ""}`}
        data-object-id={card.id}
        data-choosable={choosable ? "true" : undefined}
        disabled={busy && choosable}
        {...noteAttrs(
          card.name,
          `${whose} companion.${mine ? " Pay 3 mana to put it into your hand." : ""}`,
        )}
        onClick={() => (choosable ? onPick(card.id) : onInspect(card.id))}
      >
        {card.art ? (
          <img src={artUrl(card.art)} alt="" draggable={false} />
        ) : (
          <span className="gs-ztray-plain">
            <b>{card.name}</b>
          </span>
        )}
      </button>
      {/* Two short lines under a 64 px card: what it is, and (yours) its price. */}
      <span className="gs-companion-key">
        Companion
        {mine && (
          <span className="gs-companion-pay">
            <ManaText text="Pay {3}" />
          </span>
        )}
      </span>
    </div>
  );
}

/**
 * What stands beside each plate, a companion waiting, the commander's box or both:
 * the board keeps that side's column clear (companion.ts).
 */
export function companionSides(
  board: Pick<Snapshot, "seat" | "companions" | "commanders" | "around">,
): CompanionSides {
  const out: CompanionSides = {};
  const placeAt = (seat: number) => placeOf(seat, board.seat, board.around);
  for (const card of board.companions ?? []) {
    const side = placeAt(card.owner ?? card.seat);
    if (!isWing(side)) out[side] = "companion";
  }
  for (const { seat } of board.commanders ?? []) {
    const side = placeAt(seat);
    if (isWing(side)) continue;
    const waits = out[side]?.endsWith("companion") ? " companion" : "";
    const box = out[side]?.startsWith("commander") ? "partners" : "commander";
    out[side] = `${box}${waits}` as Beside;
  }
  return out;
}

/** How a companion beside a plate draws its picture and opens its close-up. */
export const CompanionContext = createContext<{
  artUrl: (art: string) => string;
  onInspect: (id: string) => void;
}>({ artUrl: (art) => art, onInspect: () => undefined });

/** The zone tiles' icons; the word is beside them. */
/** The owner's pictures, drawn faded behind each tile's count. */
const ZONE_ART = { library: libraryArt, graveyard: graveyardArt, exile: exileArt };

function ZoneIconView({ zone }: { zone: keyof typeof ZONE_ART }) {
  return <img className="gs-zone-art" src={ZONE_ART[zone]} alt="" draggable={false} />;
}

export const ZoneIcon = memo(ZoneIconView);

/** A hand, by its cards' backs: a player's small plate counts it (a game of 3 or 4). */
export const HandIcon = () => (
  <img className="gs-zone-art" src={cardBack} alt="" draggable={false} />
);

// (B2, Seal) the act button's coin: what pressing it does, as a
// picture. The owner's choice: the owner's pictures (actPictures.tsx).

/** The shield is always on a blue button, the sword on an orange one. */
export const EMBLEM_TONE: Partial<Record<ActPicture, string>> = {
  shield: " gs-act-block",
  sword: " gs-act-attack",
};

export function passEmblem(word: string): ActPicture {
  if (word === "Resolve") return "resolve";
  if (word === "End Turn") return "end";
  if (word === "To Blocks") return "shield";
  if (word === "To Damage") return "sword";
  return "next";
}

/**
 * The coin; with `seconds`, the countdown's pause sign inside a gold ring
 * that empties once over the response window (it starts when the
 * countdown button appears, as the countdown does).
 */
function CoinView({ emblem, seconds }: { emblem: ActPicture; seconds?: number }) {
  if (seconds !== undefined) {
    return (
      <span className="gs-coin gs-coin-timer">
        <svg className="gs-coin-dial" viewBox="0 0 46 46" width="46" height="46">
          <circle
            className="gs-coin-ring"
            cx="23"
            cy="23"
            r="20"
            pathLength={100}
            style={{ animationDuration: `${RESPONSE_WINDOW_MS}ms` }}
          />
        </svg>
        {/* A pause sign in the circle; the seconds
            are in the words beside it. */}
        <CoinPicture name="pause" className="gs-coin-pic gs-coin-pause" />
      </span>
    );
  }
  return (
    <span className="gs-coin">
      <CoinPicture name={emblem} />
    </span>
  );
}

/** The act button's coin, drawn again only when it changes. */
export const Coin = memo(CoinView);
