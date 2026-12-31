// A card that slides under a mouse lying still was not pointed at: browsers send "enter", and even
// a "move" to the same place, when the page moves under the pointer.

let at: { x: number; y: number } | null = null;
let moved = true;
if (typeof window !== "undefined")
  window.addEventListener(
    "pointermove",
    (event) => {
      moved = at === null || event.clientX !== at.x || event.clientY !== at.y;
      at = { x: event.clientX, y: event.clientY };
    },
    { capture: true, passive: true },
  );

/** An "enter" the player's own movement made (it comes before that movement's "move"). */
export const enteredByMoving = (event: { clientX: number; clientY: number }): boolean =>
  at === null || event.clientX !== at.x || event.clientY !== at.y;

/** The last "move" really moved. */
export const reallyMoved = (): boolean => moved;
