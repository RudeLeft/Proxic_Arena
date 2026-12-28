// The controls the Deck Builder's filters share: a filter's block, its mode
// (Any, All, None), a choice with its live count, the mana pips, and the button
// that opens a long list.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ManaCost } from "../battlefield/card/ManaCost";
import { toggled } from "../search/picks";
import { Sign } from "../ui/Sign";
import { COLOUR_NAMES, thousands, WUBRG } from "../base/words";
import { FADED, FILTER_NOTES } from "./filterNotes";
import { noted } from "./FilterNote";
import { Tag } from "./FilterTag";
import { usePutAway } from "./usePutAway";

const COLOURS = [...WUBRG, "C"];

export function Block({
  label,
  note,
  mode,
  children,
}: {
  label: string;
  /** Spec 0292 -- what it does, for its note. */
  note: string;
  mode?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="pa-db-block" {...noted(label, note)}>
      <div className="pa-db-block-head">
        <span className="pa-db-label">{label}</span>
        {mode}
      </div>
      {children}
    </div>
  );
}

export function Mode<T extends string>({
  value,
  choices,
  notes,
  onPick,
}: {
  value: T;
  choices: readonly (readonly [T, string])[];
  notes: Record<T, string>;
  onPick: (value: T) => void;
}) {
  return (
    <span className="pa-db-mode">
      {choices.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={`pa-db-mode-btn${key === value ? " pa-db-on" : ""}`}
          {...noted(label, notes[key])}
          onClick={() => onPick(key)}
        >
          {label}
        </button>
      ))}
    </span>
  );
}

/** A live count, always as wide as its [widest], so the choices keep their lines while it changes. */
function Count({ n, widest = 0 }: { n: number; widest: number | undefined }) {
  return (
    <i
      className="pa-db-count"
      style={{ minWidth: `calc(${thousands(Math.max(n, widest)).length}ch + 10px)` }}
    >
      {thousands(n)}
    </i>
  );
}

/** A choice and its live count; faded and not pickable when it would leave nothing. */
export function Chip({
  label,
  on,
  count,
  widest,
  onToggle,
}: {
  label: string;
  on: boolean;
  count: number | undefined;
  widest: number | undefined;
  onToggle: () => void;
}) {
  const faded = !on && count === 0;
  return (
    <button
      type="button"
      className={`pa-db-chip${on ? " pa-db-on" : ""}`}
      disabled={faded}
      {...(faded ? noted(label, FADED) : {})}
      onClick={onToggle}
    >
      {label}
      {count !== undefined && <Count n={count} widest={widest} />}
    </button>
  );
}

export function Chips({
  values,
  picked,
  counts,
  widest,
  onToggle,
}: {
  values: readonly (readonly [string, string])[];
  picked: readonly string[];
  counts: Record<string, number> | undefined;
  widest: Record<string, number> | undefined;
  onToggle: (value: string) => void;
}) {
  return (
    <div className="pa-db-chips">
      {values.map(([key, label]) => (
        <Chip
          key={key}
          label={label}
          on={picked.includes(key)}
          count={counts ? (counts[key] ?? 0) : undefined}
          widest={widest?.[key]}
          onToggle={() => onToggle(key)}
        />
      ))}
    </div>
  );
}

export function Pips({
  picked,
  counts,
  widest,
  noColorless = false,
  onToggle,
}: {
  picked: readonly string[];
  counts: Record<string, number> | undefined;
  widest: Record<string, number> | undefined;
  /** A color is picked, so Colorless can't be (spec 0292). */
  noColorless?: boolean;
  onToggle: (colour: string) => void;
}) {
  return (
    <div className="pa-db-pips">
      {COLOURS.map((c) => {
        const on = picked.includes(c);
        const count = counts?.[c] ?? 0;
        const kept = c === "C" && noColorless;
        const faded = kept || (!on && counts !== undefined && count === 0);
        const name = COLOUR_NAMES[c]!;
        return (
          <button
            key={c}
            type="button"
            className={`pa-db-pip pa-db-pip-${c.toLowerCase()}${on ? " pa-db-on" : ""}`}
            disabled={faded}
            title={name}
            {...(kept ? noted(name, FILTER_NOTES.colorless) : faded ? noted(name, FADED) : {})}
            onClick={() => onToggle(c)}
          >
            <ManaCost cost={`{${c}}`} />
            {counts && !kept && <Count n={count} widest={widest?.[c]} />}
          </button>
        );
      })}
    </div>
  );
}

/** A long list (subtypes, mechanics, card forms, sets): a button that opens it, with a box to narrow it. */
export function Picker({
  noun,
  values,
  picked,
  counts,
  widest,
  onChange,
}: {
  noun: string;
  values: readonly (readonly [string, string])[];
  picked: readonly string[];
  counts: Record<string, number> | undefined;
  widest: Record<string, number> | undefined;
  onChange: (picked: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const list = useRef<HTMLDivElement | null>(null);
  usePutAway(
    open,
    ".pa-db-picker-here",
    useCallback(() => setOpen(false), []),
  );
  // Low in the column it opens under the Search bar: brought into sight.
  useEffect(() => {
    if (open) list.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  const labelOf = new Map(values.map(([k, l]) => [k, l]));
  const shown = values.filter(([, l]) => l.toLowerCase().includes(typed.trim().toLowerCase()));
  return (
    <div className={`pa-db-picker${open ? " pa-db-picker-here" : ""}`}>
      <button type="button" className="pa-db-picker-open" onClick={() => setOpen(!open)}>
        <span>{picked.length > 0 ? `Choose More ${noun}` : `Choose ${noun}`}</span>
        <span>
          <Sign of="down" />
        </span>
      </button>
      {open && (
        <div className="pa-db-picker-list" ref={list}>
          <input
            className="pa-input pa-db-picker-find"
            value={typed}
            autoFocus
            placeholder={`Find ${noun.toLowerCase()}`}
            onChange={(e) => setTyped(e.target.value)}
          />
          <div className="pa-db-picker-items">
            {shown.map(([key, label]) => (
              <Chip
                key={key}
                label={label}
                on={picked.includes(key)}
                count={counts ? (counts[key] ?? 0) : undefined}
                widest={widest?.[key]}
                onToggle={() => onChange(toggled(picked, key))}
              />
            ))}
          </div>
        </div>
      )}
      {picked.length > 0 && (
        <div className="pa-db-tags">
          {picked.map((key) => (
            <Tag
              key={key}
              label={labelOf.get(key) ?? key}
              onRemove={() => onChange(picked.filter((v) => v !== key))}
            />
          ))}
        </div>
      )}
    </div>
  );
}
