// Spec 0245 (Phase 12 Decision 107 S8) -- a stack longer than fits. The front
// card, the next to happen, never moves; the name strips behind it roll, by the
// mouse wheel over the stack, by dragging it, or by a click on an arrow mark
// that counts the ones out of sight. Where each card goes is effects.ts
// `stackPlaces`; this is how far the strips are rolled, and who moves them.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

/** A wheel turned this far (px) in one event is a notch of a mouse wheel: one strip. */
const NOTCH = 60;
/** A touchpad's small steps add up: one strip for each of this many px. */
const PAD = 40;
/** A press that moves this far up or down is a drag, not a click. */
const DRAG = 8;

/** The strips a wheel event rolls (up the pile: positive), and what is left over. */
export function wheelStrips(deltaY: number, deltaMode: number, rest: number): [number, number] {
  if (deltaMode !== 0 || Math.abs(deltaY) >= NOTCH) return [-Math.sign(deltaY), 0];
  const all = rest + deltaY;
  const strips = Math.trunc(all / PAD);
  return [strips === 0 ? 0 : -strips, all - strips * PAD];
}

/**
 * How far the strips stand rolled. A list that changed (an entry added, or one
 * gone) is rolled back, unless one of its strips is being pressed: then that
 * strip keeps its place until it is let go, so a click lands on what was pressed.
 */
export function rolledNow(
  ids: readonly string[],
  most: number,
  held: { list: string; roll: number },
  press: { id: string | null; place: number } | null,
): number {
  if (held.list === ids.join(" ")) return press ? held.roll : Math.min(held.roll, most);
  const at = press?.id ? ids.indexOf(press.id) : -1;
  return press && at > 0 && press.place > 0 ? at - press.place : 0;
}

interface Press {
  id: string | null;
  /** Which place it was drawn at (0: the front card). */
  place: number;
  y: number;
  roll: number;
  list: string;
  dragged: boolean;
}

export interface StackRoll {
  /** How many strips are rolled away under the front card. */
  roll: number;
  /** The last change was the player's: the strips glide quicker than the game's own moves. */
  mine: boolean;
  /** Roll by this many strips (up the pile: positive), as far as it goes. */
  by: (strips: number) => void;
  /** The wheel turned over the stack. */
  wheel: (event: { deltaY: number; deltaMode: number }) => void;
  /** A press on entry [id], drawn at [place]; [strip] is one strip's height on the screen. */
  press: (event: ReactPointerEvent, id: string, place: number, strip: number) => void;
  /** True once after a drag: the click that ends it chooses nothing. */
  wasDrag: () => boolean;
}

export function useStackRoll(ids: readonly string[], most: number): StackRoll {
  const list = ids.join(" ");
  const [held, setHeld] = useState({ list, roll: 0, mine: false });
  const press = useRef<Press | null>(null);
  const dragged = useRef(false);
  const rest = useRef(0);
  const roll = rolledNow(ids, most, held, press.current);
  const now = useRef({ list, roll, most });
  now.current = { list, roll, most };

  // Rolled back for good: a list that comes back later starts at rest.
  useEffect(() => {
    if (!press.current) setHeld((h) => (h.list === list ? h : { list, roll: 0, mine: false }));
  }, [list]);

  const to = useCallback((wanted: number) => {
    const { list: at, most: far, roll: from } = now.current;
    const next = Math.max(0, Math.min(far, wanted));
    if (next === from) return;
    // At once, not at the next draw: a quick turn of the wheel sends several notches between two.
    now.current.roll = next;
    setHeld({ list: at, roll: next, mine: true });
  }, []);
  const by = useCallback((strips: number) => to(now.current.roll + strips), [to]);

  const wheel = useCallback(
    (event: { deltaY: number; deltaMode: number }) => {
      if (now.current.most <= 0 || press.current) return;
      const [strips, left] = wheelStrips(event.deltaY, event.deltaMode, rest.current);
      rest.current = left;
      if (strips !== 0) by(strips);
    },
    [by],
  );

  const letGo = useRef<(() => void) | null>(null);
  useEffect(() => () => letGo.current?.(), []);
  const start = useCallback(
    (event: ReactPointerEvent, id: string, place: number, strip: number) => {
      if (event.button !== 0 || now.current.most <= 0) return;
      letGo.current?.();
      dragged.current = false;
      const mine: Press = {
        id,
        place,
        y: event.clientY,
        roll: now.current.roll,
        list: now.current.list,
        dragged: false,
      };
      press.current = mine;
      const move = (e: PointerEvent) => {
        const far = e.clientY - mine.y;
        if (!mine.dragged && Math.abs(far) < DRAG) return;
        mine.dragged = true;
        dragged.current = true;
        // The strip follows the pointer: pulled down, the older ones come after it.
        if (strip > 0 && now.current.list === mine.list) to(mine.roll + Math.round(far / strip));
      };
      const end = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        letGo.current = null;
        // After the click this release makes: only then may the strips move again.
        window.setTimeout(() => {
          if (press.current !== mine) return;
          press.current = null;
          dragged.current = false;
          const { list: at } = now.current;
          setHeld((h) => (h.list === at ? { ...h } : { list: at, roll: 0, mine: false }));
        }, 0);
      };
      letGo.current = end;
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    },
    [to],
  );
  const wasDrag = useCallback(() => {
    const was = dragged.current;
    dragged.current = false;
    return was;
  }, []);

  return { roll, mine: held.mine && held.list === list, by, wheel, press: start, wasDrag };
}
