// A land that becomes a creature, and one that stops being one.

import type { FightMark } from "./ghosts";
import { SLOT_CARD } from "./drawn";
import {
  ALIVE_PULSE_MS,
  breathFrames,
  moteMarks,
  numberInFrames,
  ptFloat,
  ringMark,
} from "./alive";
import type { TableUpdate } from "./tableUpdate";

/** Each card that came alive or went still. */
export function playAlive(update: TableUpdate) {
  const { living, aliveSeen, before, positions, elements, setMarks } = update;

  // Spec 0084 (6 B) -- coming alive, and back: the marks, the breath, the number.
  if (living.length > 0) {
    aliveSeen.current = before;
    const marks: FightMark[] = [];
    for (const l of living) {
      const home = before.at.get(l.id)?.box;
      const now = positions.get(l.id)?.box;
      if (!home || !now) continue;
      const key = `alive:${l.id}:${performance.now()}`;
      const card = elements.current.get(l.item)?.querySelector<HTMLElement>(SLOT_CARD);
      if (l.up) {
        marks.push(...moteMarks(key, l.from, home, l.times.motes, l.id));
        marks.push(ringMark(key, home, l.times.pulse, l.id, false));
        if (l.pt) marks.push(ptFloat(key, now, l.pt, l.times.number, l.id, false));
        if (card && typeof card.animate === "function") {
          card.animate(breathFrames(), {
            duration: ALIVE_PULSE_MS,
            delay: l.times.pulse,
            easing: "ease-in-out",
            composite: "add",
          });
          const pt = card.querySelector<HTMLElement>(".bf-pt");
          if (pt && typeof pt.animate === "function") {
            const pop = numberInFrames(l.times.number);
            pt.animate(pop.frames, { duration: pop.duration, easing: "linear", fill: "both" });
          }
        }
      } else {
        marks.push(ringMark(key, home, l.times.pulse, l.id, true));
        if (l.pt) marks.push(ptFloat(key, home, l.pt, l.times.number, l.id, true));
      }
    }
    if (marks.length > 0) setMarks((list) => [...list, ...marks]);
  }
}
