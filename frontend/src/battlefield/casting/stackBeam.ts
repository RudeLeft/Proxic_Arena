// The lines from the stack: what each points at.

import type { PointerEvent } from "react";
import type { TargetRef } from "../motion/arcs";
import { lightGiven } from "../sigils/SigilParts";

export const refKey = (ref: TargetRef) => ("player" in ref ? `player:${ref.player}` : ref.object);

/** A tab's pointing: light the host's sigils and number that name it. */
export function givenPointing(id: string) {
  return {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType !== "touch") lightGiven(event.currentTarget.ownerDocument, id, true);
    },
    onPointerLeave: (event: PointerEvent<HTMLElement>) =>
      lightGiven(event.currentTarget.ownerDocument, id, false),
  };
}
