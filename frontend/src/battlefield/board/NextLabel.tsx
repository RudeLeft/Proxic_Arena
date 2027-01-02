// The owner's choice: what resolves next,
// under the act button: a small "Next", the spell, trigger or ability with whose
// it is, and every target by name. Nothing in it is clicked, and it never
// covers your plate, whose rows of marks and floating mana grow up toward it.
// The owner's choice: with little room its words get
// smaller and wrap, then it shows the targets' first names, as many as fit on
// one line; pointing at it then names every target. Never a count, never gone
// (game.css `.gs-next`). The owner's choice: a modal spell's
// chosen modes, in the card's words, under its name; a long one ends after two
// lines with "…", and pointing at the label then shows it whole.
// The owner's choice: each target with whose it is, in its owner's
// colour (yours gold, theirs red); a copy "a copy of your Grapeshot".

import { ManaText } from "../card/ManaCost";
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { andList } from "../../base/words";
import { noteAttrs } from "../sigils/ControlNote";
import { usePeople, saidLook } from "./people";
import { targetText, type NextSaid, type TargetSaid } from "./stackRead";

/** One target: its lead plain, its name in its owner's colour. */
function Target({ t }: { t: TargetSaid }) {
  const people = usePeople();
  return (
    <>
      {t.lead}
      <span className={saidLook(people, t.seat, t.tone)}>{t.text}</span>
    </>
  );
}

/** "A, B and C", each in its colour; [cut]: "A, B, …". */
function Targets({ list, cut }: { list: readonly TargetSaid[]; cut: boolean }) {
  return (
    <>
      {list.map((t, i) => (
        <Fragment key={i}>
          {i > 0 && (cut || i < list.length - 1 ? ", " : " and ")}
          <Target t={t} />
        </Fragment>
      ))}
      {cut && ", …"}
    </>
  );
}

/** Kept clear above your plate, where the pointer at your life stands while you are a target. */
const CLEAR = 16;

/**
 * The fits, from the most said: 0 full words, 1 smaller words, then 2 + k the
 * smaller words with only the first (targets - k) names, down to one.
 */
function fitOf(n: number, targets: number): { look: "full" | "small"; names: number } {
  return { look: n === 0 ? "full" : "small", names: Math.max(1, targets - Math.max(0, n - 1)) };
}

export function NextLabel({ name, modes, targets }: NextSaid) {
  const people = usePeople();
  const self = useRef<HTMLDivElement | null>(null);
  // A mode cut after two lines (its words run past its box).
  const [modeCut, setModeCut] = useState(false);
  // The room down to your plate, and the first fit that stands in it.
  const [room, setRoom] = useState(Infinity);
  const words = targets.map(targetText);
  const asked = `${room}|${name.text}|${modes.join("|")}|${words.join("|")}`;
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
  useLayoutEffect(() => {
    const lines = self.current!.querySelectorAll<HTMLElement>(".gs-next-mode-text");
    setModeCut([...lines].some((el) => el.scrollHeight > el.clientHeight + 1));
  }, [asked, fit.look]);
  const whole = [
    name.text,
    ...modes.map((m) => `◆ ${m}`),
    ...(targets.length > 0 ? [`→ ${andList(words)}`] : []),
  ].join(modes.length > 0 ? "\n" : " ");
  return (
    <div
      ref={self}
      className={`gs-next gs-next-${fit.look}`}
      {...(cut || modeCut ? noteAttrs("Next", whole) : {})}
    >
      <span className="gs-next-cap">Next</span>
      <span className={`gs-next-name ${saidLook(people, name.seat, name.tone)}`}>{name.text}</span>
      {modes.map((mode, i) => (
        <span key={i} className="gs-next-mode">
          <span className="gs-next-gem">◆</span>
          <span className="gs-next-mode-text">
            <ManaText text={mode} />
          </span>
        </span>
      ))}
      {targets.length > 0 && (
        <span className="gs-next-at">
          <span className="gs-next-arrow">→</span> <Targets list={shown} cut={cut} />
        </span>
      )}
    </div>
  );
}
