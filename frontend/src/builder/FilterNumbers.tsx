// The number boxes of the Deck Builder's filters: one, and a pair from
// smallest to biggest.

import { useState } from "react";
import { NUMBER_KEYS, numberOf, shownNumber } from "../search/picks";
import type { Context, Criteria, NumberField } from "../search/types";

/** One number box. It keeps what is typed until it is left, so "-1" and "0.5" can be typed (spec 0292). */
export function NumberBox({
  value,
  placeholder = "",
  onChange,
}: {
  value: number | null;
  placeholder?: string;
  onChange: (value: number | null) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const kept = value === null ? "" : shownNumber(value);
  return (
    <input
      className="pa-input pa-db-num"
      inputMode="decimal"
      value={typed !== null && numberOf(typed) === value ? typed : kept}
      placeholder={placeholder}
      onChange={(e) => {
        setTyped(e.target.value);
        onChange(numberOf(e.target.value));
      }}
      onBlur={() => setTyped(null)}
    />
  );
}

/** Two number boxes; their empty boxes show the range still possible. */
export function Range({
  field,
  q,
  context,
  set,
}: {
  field: NumberField;
  q: Criteria;
  context: Context | null;
  set: (patch: Partial<Criteria>) => void;
}) {
  const [minKey, maxKey] = NUMBER_KEYS[field];
  const range = context?.numericRanges[field] ?? null;
  return (
    <NumberPair
      min={q[minKey] as number | null}
      max={q[maxKey] as number | null}
      range={range}
      onChange={(min, max) => set({ [minKey]: min, [maxKey]: max })}
    />
  );
}

export function NumberPair({
  min,
  max,
  range,
  onChange,
}: {
  min: number | null;
  max: number | null;
  range: [number, number] | null;
  onChange: (min: number | null, max: number | null) => void;
}) {
  return (
    <span className="pa-db-nums">
      <NumberBox
        value={min}
        placeholder={range ? shownNumber(range[0]) : ""}
        onChange={(n) => onChange(n, max)}
      />
      to
      <NumberBox
        value={max}
        placeholder={range ? shownNumber(range[1]) : ""}
        onChange={(n) => onChange(min, n)}
      />
      {min !== null && max !== null && min > max && (
        <span className="pa-db-nums-wrong">The first number is above the second.</span>
      )}
    </span>
  );
}
