// A trigger or ability whose card has no picture (a dungeon's room, The
// Initiative, a token), on the stack.

import { useRef } from "react";
import { useFit } from "../../ui/FitName";
import { ManaText } from "./ManaCost";
import { CREST, kindEmblem } from "./TokenPlate";

/** A gate: a dungeon, and what leads into one. */
const GATE = "M3.5 21V11a8.5 8 0 0 1 17 0v10ZM7.5 21V12a4.5 4.5 0 0 1 9 0v9M12 7.5V21M7.5 14.5h9";
const DUNGEON =
  /\bdungeon\b|\bUndercity\b|\(Leads to: |^Tomb of Annihilation$|^Lost Mine of Phandelver$/i;

/** The owner's choice: dark stone and gold, its own mark, and all its words, smaller when they are long. */
export function StackPlaque({ name, text, kind }: { name: string; text: string; kind: string }) {
  const nameRef = useRef<HTMLSpanElement>(null);
  const wordsRef = useRef<HTMLSpanElement>(null);
  useFit(nameRef, name);
  useFit(wordsRef, text, true, "height");
  const dungeon = DUNGEON.test(name) || DUNGEON.test(text);
  const emblem = kindEmblem(name);
  return (
    <span className="bf-plaque-card">
      <span ref={nameRef} className="bf-plaque-name">
        {name}
      </span>
      <svg viewBox="0 0 24 24" data-emblem={dungeon ? "gate" : (emblem?.kind ?? "crest")}>
        <path d={dungeon ? GATE : (emblem?.path ?? CREST)} />
      </svg>
      <span ref={wordsRef} className="bf-plaque-words">
        <ManaText text={text} />
      </span>
      <span className="bf-plaque-kind">{kind}</span>
    </span>
  );
}
