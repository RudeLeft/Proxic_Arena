// Spec 0256 item 1 (Phase 12 Decision 123, Canvas 55 A) -- what resolves next,
// under the act button: a small "Next", the spell, trigger or ability with whose
// it is, and every target by name. Nothing in it is clicked, and it never
// covers your plate, whose rows of marks and floating mana grow up toward it.
// Spec 0258 item 4 (Decision 125, S5 B): with little room its words get
// smaller and wrap, then it shows the targets' first names, as many as fit on
// one line; pointing at it then names every target. Never a count, never gone
// (game.css `.gs-next`).

import { useLayoutEffect, useRef, useState } from "react";
import { andList } from "../words";
import { noteAttrs } from "./ControlNote";
import type { NextSaid } from "./stackRead";

/** Kept clear above your plate, where the pointer at your life stands while you are a target. */
const CLEAR = 16;

/**
 * The fits, from the most said: 0 full words, 1 smaller words, then 2 + k the
 * smaller words with only the first (targets - k) names, down to one.
 */
function fitOf(n: number, targets: number): { look: "full" | "small"; names: number } {
  return { look: n === 0 ? "full" : "small", names: Math.max(1, targets - Math.max(0, n - 1)) };
}

export function NextLabel({ name, targets }: NextSaid) {
  const self = useRef<HTMLDivElement | null>(null);
  // The room down to your plate, and the first fit that stands in it.
  const [room, setRoom] = useState(Infinity);
  const asked = `${room}|${name.text}|${targets.join("|")}`;
  const [tried, setTried] = useState({ asked, fit: 0 });
  const n = tried.asked === asked ? tried.fit : 0;
  const fit = fitOf(n, targets.length);
  const shown = targets.slice(0, fit.names);
  const cut = shown.length < targets.length;
  useLayoutEffect(() => {
    const plate = document.querySelector(".gs-seat-viewer");
    if (!plate) return undefined;
    const measure = () => {
      const top = self.current!.getBoundingClientRect().top;
      setRoom(Math.floor(plate.getBoundingClientRect().top - top - CLEAR));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(plate);
    return () => watch.disconnect();
  }, []);
  useLayoutEffect(() => {
    const least = fit.look === "small" && fit.names <= 1;
    if (!least && self.current!.getBoundingClientRect().height > room) {
      setTried({ asked, fit: n + 1 });
    }
  }, [asked, fit.look, fit.names, n, room]);
  return (
    <div
      ref={self}
      className={`gs-next gs-next-${fit.look}`}
      aria-hidden="true"
      {...(cut ? noteAttrs("Next", `${name.text} → ${andList(targets)}`) : {})}
    >
      <span className="gs-next-cap">Next</span>
      <span className={`gs-next-name${name.tone ? ` bf-said-${name.tone}` : ""}`}>{name.text}</span>
      {targets.length > 0 && (
        <span className="gs-next-at">
          <span className="gs-next-arrow">→</span>{" "}
          {cut ? `${shown.join(", ")}, …` : andList(targets)}
        </span>
      )}
    </div>
  );
}
