// Above the stack's front card in a game of 3 or 4 (the owner's choice): who played it, and
// what they do. Alone it stands over the card; with more on the stack a slim one lies on the
// picture of the card behind, under that card's name (stackPlaces.ts keeps the room).

import { FitName } from "../../ui/FitName";
import { PICTURE_S, PICTURE_XS } from "../../ui/pictureSizes";
import type { StackView } from "./boardTypes";
import { Face, usePerson } from "./people";

/** What its player does with it, in a word. */
export function doesWord(s: Pick<StackView, "kind" | "counters">, you: boolean) {
  if (s.kind === "trigger") return "Trigger";
  if (s.kind === "ability") return "Ability";
  return `${s.counters ? "Counter" : "Cast"}${you ? "" : "s"}`;
}

export function StackWho({
  entry,
  slim,
  you,
}: {
  entry: StackView;
  slim: boolean;
  /** It is the viewer's own. */
  you: boolean;
}) {
  const who = usePerson(entry.seat);
  if (!who) return null;
  return (
    <span className={`bf-stack-who ${who.look}${slim ? " bf-stack-who-slim" : ""}`}>
      <Face avatar={who.avatar} art={who.art} size={slim ? PICTURE_XS : PICTURE_S} />
      <FitName className="bf-stack-who-name" name={you ? "You" : who.name} />
      <span className="bf-stack-who-does">{doesWord(entry, you)}</span>
    </span>
  );
}
