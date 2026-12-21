// Spec 0256 item 1 (Phase 12 Decision 123, Canvas 55 A) -- what resolves next,
// under the act button: a small "Next", the spell, trigger or ability with whose
// it is, and every target by name. It only tells: nothing in it is clicked, and
// it never covers your plate, whose rows of marks and floating mana grow up
// toward it. With little room its words get smaller, then its targets' names
// become their number, then it is not drawn (game.css `.gs-next`).

import { useLayoutEffect, useRef, useState } from "react";
import { andList } from "../words";
import type { NextSaid } from "./stackRead";

/** From the most said to the least. */
const FITS = ["full", "small", "counted", "none"] as const;

/** Kept clear above your plate, where the pointer at your life stands while you are a target. */
const CLEAR = 16;

export function NextLabel({ name, targets, many }: NextSaid) {
  const self = useRef<HTMLDivElement | null>(null);
  // The room down to your plate, and the first fit that stands in it.
  const [room, setRoom] = useState(Infinity);
  const asked = `${room}|${name.text}|${targets.join("|")}`;
  const [tried, setTried] = useState({ asked, fit: 0 });
  const fit = FITS[tried.asked === asked ? tried.fit : 0]!;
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
    if (fit !== "none" && self.current!.getBoundingClientRect().height > room) {
      setTried({ asked, fit: FITS.indexOf(fit) + 1 });
    }
  }, [asked, fit, room]);
  return (
    <div ref={self} className={`gs-next gs-next-${fit}`} aria-hidden="true">
      <span className="gs-next-cap">Next</span>
      <span className={`gs-next-name${name.tone ? ` bf-said-${name.tone}` : ""}`}>{name.text}</span>
      {targets.length > 0 && (
        <span className="gs-next-at">
          <span className="gs-next-arrow">→</span> {fit === "counted" ? many : andList(targets)}
        </span>
      )}
    </div>
  );
}
