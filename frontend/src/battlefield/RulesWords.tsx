// Spec 0220 (Phase 12 Decision 95 S4 A, Canvas 40; closes Canvas 12
// sub-question 5b) -- a card or token with no picture shows its words in the
// picture's place: its rules text as the game sent it (`rulesText`, Forge's
// own current text, sent only for a card the server put no picture on), line
// by line, with every mana symbol drawn as its picture (ManaText). The words
// are the card's own, never changed (UI-011); a card with a picture never
// gets them (the server keeps them off it).

import { ManaText } from "./ManaCost";

/** A card's rules text, one line per paragraph, mana as symbols. */
export function RulesWords({ text, className }: { text: string; className?: string }) {
  const lines = text.split("\n").filter((line) => line.trim() !== "");
  if (lines.length === 0) return null;
  return (
    <span className={`bf-rules${className ? ` ${className}` : ""}`} data-rules-text="">
      {lines.map((line, i) => (
        <span key={i} className="bf-rules-line">
          <ManaText text={line} />
        </span>
      ))}
    </span>
  );
}
