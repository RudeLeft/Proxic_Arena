// The two sides of the card being cast.

import type { SnapshotCard } from "../../match/board";
import { closeUpOf, SharpCard } from "../../cards/closeUp";
import { figure } from "../card/CardFace";
import { TWIN } from "../card/CardBadges";
import { StackPlaque } from "../card/StackPlaque";

/**
 * A copy that is cast (a prepared spell) wears the gold copy
 * mark the whole way: at its place while paid, and settling into the stack.
 */
function CastCopyMark({ card, onPicture = false }: { card: SnapshotCard; onPicture?: boolean }) {
  return card.copy ? (
    <span
      className={`bf-mark bf-mark-copy gs-cast-copy-mark${onPicture ? " gs-cast-copy-on-picture" : ""}`}
      data-copy-mark="true"
    >
      {TWIN}
    </span>
  ) : null;
}

export function Face({ card, artUrl }: { card: SnapshotCard; artUrl: (art: string) => string }) {
  if (card.art && !card.faceDown) {
    return (
      <>
        <SharpCard
          className="gs-cast-picture"
          low={artUrl(card.art)}
          high={closeUpOf(artUrl(card.art))}
        />
        <CastCopyMark card={card} onPicture />
      </>
    );
  }
  // The owner's choice: no picture (Arena has none, or it failed to load): the plaque with its words.
  return (
    <div className="gs-cast-plain gs-cast-words bf-plaque-frame">
      <StackPlaque
        name={card.faceDown && !card.known ? "Face-down spell" : card.name}
        text={card.faceDown ? "" : (card.rulesText ?? "")}
        kind={[card.types, figure(card)].filter(Boolean).join(" ")}
      />
      <CastCopyMark card={card} />
    </div>
  );
}

/**
 * The rising back. The owner's choice: no "Bob is casting a spell…"
 * caption under it -- the rising back already says it.
 */
export function Back() {
  return <span className="gs-cast-back" />;
}
