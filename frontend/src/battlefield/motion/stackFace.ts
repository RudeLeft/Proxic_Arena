// What a card that was on the stack looks like on its way out: as it did there.

import type { StackView } from "../board/boardTypes";
import { STACK_KIND } from "../card/CardFace";
import type { Drawn } from "./drawn";

/** What it is, in a word on its card. */
export const stackKind = (s: StackView) => STACK_KIND[s.kind ?? "spell"] ?? "Spell";

/**
 * A trigger or ability with no card picture to show (a dungeon's room, The Initiative, a
 * token): the words its plaque carries; null for every other.
 */
export const plaqueWords = (s: StackView): string | null =>
  stackKind(s) === "Spell" || s.art || s.crop || s.name === "Face-down"
    ? null
    : (s.rulesText ?? s.does) || null;

export function stackFace(
  s: StackView,
  side: Drawn["side"],
  artUrl: (art: string) => string,
): Drawn {
  const words = plaqueWords(s);
  return {
    name: s.name,
    look: "artifact",
    type: stackKind(s),
    fit: true,
    pt: "",
    art: s.art ? artUrl(s.art) : null,
    crop: s.crop ? artUrl(s.crop) : null,
    faceDown: s.name === "Face-down",
    known: false,
    cost: s.manaCost ?? null,
    ...(words ? { plaque: true, text: words } : {}),
    side,
  };
}
