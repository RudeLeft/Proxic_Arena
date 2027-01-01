import { useEffect } from "react";

/** While [open], a press outside [inside] (a selector), or Escape, puts it away. */
export function usePutAway(open: boolean, inside: string, away: () => void) {
  useEffect(() => {
    if (!open) return;
    const press = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.(inside)) away();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && away();
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("keydown", key);
    };
  }, [open, inside, away]);
}
