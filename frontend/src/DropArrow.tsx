// Spec 0267 item 7 (Phase 12 Decision 138 Q6, B-19) -- the pages' drop-down
// arrow, drawn once (Standard 2 item 17: "one drop-down arrow"). It sits in a
// `.pa-select-wrap` beside its <select>; app.css places and strokes it.

export function DropArrow() {
  return (
    <svg width="11" height="7" viewBox="0 0 11 7">
      <path d="M1 1 L5.5 5.5 L10 1" />
    </svg>
  );
}
