// The two sides of the card being cast.

import type { SnapshotCard } from "../../match/board";
import { closeUpOf, SharpCard } from "../../cards/closeUp";
import { figure } from "../card/CardFace";
import { TWIN } from "../card/CardBadges";
import { RulesWords } from "../card/RulesWords";

/**
 * Spec 0082 -- a copy that is cast (a prepared spell) wears the gold copy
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
  // No picture (a token, or a server without card pictures): the card's
  // words, large enough to read.
  return (
    <div className="gs-cast-plain gs-cast-words">
      <b>{card.faceDown && !card.known ? "Face-down spell" : card.name}</b>
      <i>{card.types}</i>
      {figure(card) && <span className="gs-cast-figure">{figure(card)}</span>}
      {/* Spec 0230 (Decision 100) -- its words where its picture is missing or failed to load. */}
      {!card.faceDown && card.rulesText && <RulesWords text={card.rulesText} />}
      <CastCopyMark card={card} />
    </div>
  );
}

/**
 * The rising back. Spec 0097, item 8 (owner): no "Bob is casting a spell…"
 * caption under it -- the rising back already says it.
 */
export function Back() {
  return <span className="gs-cast-back" />;
}
