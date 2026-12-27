// Choosing a deck's icon — spec 0012 (owner 2026-10-25).
//
// The ten sheets as tabs, ten icons each; the current choice (or the
// suggestion from the deck's colours) starts selected. Inline in the
// deck view, not a pop-up: it opens under the deck's name.

import { useState } from "react";
import { arrowKeys } from "../ui/arrowKeys";
import { DeckIcon, ICON_SHEETS, iconWords } from "./deckIcons";
import { PICTURE_L } from "../ui/pictureSizes";

export function DeckIconPicker({
  title,
  current,
  suggested,
  busy,
  problem,
  onUse,
  onCancel,
  cancelLabel,
}: {
  title: string;
  /** The icon selected when the picker opens. */
  current: string;
  /** Marked "Suggested" wherever it appears. */
  suggested: string;
  busy: boolean;
  problem: string | null;
  onUse: (icon: string) => void;
  onCancel: () => void;
  cancelLabel: string;
}) {
  const [picked, setPicked] = useState(current);
  const [sheet, setSheet] = useState(() =>
    Math.max(
      0,
      ICON_SHEETS.findIndex((s) => s.icons.includes(current)),
    ),
  );

  return (
    <div className="pa-icon-picker">
      <div className="pa-icon-picker-head">
        <h4>{title}</h4>
        <span className="pa-icon-picker-chosen">{iconWords(picked)}</span>
      </div>
      <div className="pa-icon-sheets" onKeyDown={arrowKeys("across")}>
        {ICON_SHEETS.map((s, index) => (
          <button
            key={s.name}
            type="button"
            className={`pa-choice${index === sheet ? " pa-choice-on" : ""}`}
            onClick={() => setSheet(index)}
          >
            {s.name}
          </button>
        ))}
      </div>
      <div className="pa-icon-grid">
        {ICON_SHEETS[sheet]?.icons.map((name) => (
          <button
            key={name}
            type="button"
            className={`pa-icon-choice${name === picked ? " pa-icon-choice-on" : ""}`}
            title={iconWords(name)}
            onClick={() => setPicked(name)}
          >
            <DeckIcon name={name} size={PICTURE_L} />
            {name === suggested && <span className="pa-icon-suggested">Suggested</span>}
          </button>
        ))}
      </div>
      {problem && <p className="pa-field-problem">{problem}</p>}
      <div className="pa-btn-row">
        <button type="button" className="pa-btn" onClick={onCancel}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className="pa-btn pa-btn-main"
          disabled={busy}
          onClick={() => onUse(picked)}
        >
          {busy ? "Saving…" : "Use This Icon"}
        </button>
      </div>
    </div>
  );
}
