// Spec 0096 -- what a click and a right-click on an object do. Its own file
// since spec 0225: the board's cards and the tap mark (SigilParts) both make
// them, and the tap mark makes its own from what they are made of, so that a
// card drawn again with the same pick keeps its tap mark as it was.

/** The callbacks a click is made from: the Board's, the same every drawing. */
export type OnPick = (objectId: string, members?: readonly string[]) => void;
export type OnInspect = (objectId: string) => void;

/**
 * Spec 0096 -- what a click and a right-click on an object do: pick it (with
 * the whole pile, for "block with all of these"), or show it close up.
 */
export function actHandlers(
  id: string,
  ids: readonly string[],
  onPick: OnPick | undefined,
  onInspect: OnInspect | undefined,
) {
  return {
    // Spec 0037: and the whole stack, for "block with all of these".
    onClick: onPick ? () => onPick(id, ids) : undefined,
    onContextMenu: onInspect
      ? (event: { preventDefault: () => void }) => {
          event.preventDefault();
          onInspect(id);
        }
      : undefined,
  };
}
