// A List heading's filter -- spec 0286 (Decision 163 Q1 A, Canvas 86): the
// small window the heading's arrow opens. The two sort buttons, then a
// smallest and a biggest for numbers, a box to type in for words, ticks for
// the rest. It works as it is changed; "Clear this" takes the filter away.

import { useEffect, useState } from "react";
import { ManaCost } from "../battlefield/card/ManaCost";
import { HEADINGS, valueWords } from "./listColumns";
import {
  FILTER_KIND,
  type ColumnKey,
  type HeadingFilter as Filter,
  type ValueCount,
} from "../search/columns";
import type { Sort } from "../search/protocol";
import { TickMark } from "./TickMark";
import { Under } from "./Under";
import { thousands } from "../base/words";

const typed = (text: string): number | null =>
  text.trim() === "" || Number.isNaN(Number(text)) ? null : Number(text);

/** The sort buttons' words: the column's own two ends. */
function ends(column: ColumnKey): [string, string] {
  if (column === "rarity") return ["Common First", "Mythic First"];
  if (column === "year") return ["Oldest First", "Newest First"];
  if (column === "colors") return ["Fewest First", "Most First"];
  if (column === "cost" || FILTER_KIND[column] === "numbers") return ["Low to High", "High to Low"];
  return ["A to Z", "Z to A"];
}

export function HeadingFilter({
  column,
  filter,
  sort,
  values,
  onSort,
  onFilter,
}: {
  column: ColumnKey;
  filter: Filter | null;
  sort: Sort | null;
  /** What can be ticked, with the other headings' filters on. */
  values: (column: ColumnKey) => Promise<ValueCount[]>;
  onSort: (sort: Sort) => void;
  onFilter: (filter: Filter | null) => void;
}) {
  const kind = FILTER_KIND[column];
  const label = HEADINGS[column].label;
  return (
    <Under className="pa-db-menu pa-db-heading-window">
      <p className="pa-db-menu-label">{label}</p>
      <span className="pa-db-heading-sorts">
        {ends(column).map((words, i) => (
          <button
            key={words}
            type="button"
            className={`pa-db-view${
              sort?.column === column && sort.descending === (i === 1) ? " pa-db-on" : ""
            }`}
            onClick={() => onSort({ column, descending: i === 1 })}
          >
            {words}
          </button>
        ))}
      </span>
      {kind === "text" && (
        <input
          className="pa-input"
          autoFocus
          placeholder={`Part of the ${label.toLowerCase()}`}
          value={filter?.kind === "text" ? filter.text : ""}
          onChange={(e) =>
            onFilter(e.target.value.trim() ? { kind: "text", text: e.target.value } : null)
          }
        />
      )}
      {kind === "numbers" && (
        <Numbers filter={filter?.kind === "numbers" ? filter : null} onFilter={onFilter} />
      )}
      {kind === "values" && (
        <Values
          column={column}
          picked={filter?.kind === "values" ? filter.values : []}
          values={values}
          onPick={(picked) => onFilter(picked.length ? { kind: "values", values: picked } : null)}
        />
      )}
      {filter && (
        <button
          type="button"
          className="pa-db-view pa-db-heading-clear"
          onClick={() => onFilter(null)}
        >
          Clear This
        </button>
      )}
    </Under>
  );
}

function Numbers({
  filter,
  onFilter,
}: {
  filter: { min: number | null; max: number | null } | null;
  onFilter: (filter: Filter | null) => void;
}) {
  const [min, setMin] = useState(filter?.min?.toString() ?? "");
  const [max, setMax] = useState(filter?.max?.toString() ?? "");
  const [turned, setTurned] = useState(false);
  // Clear This, or the tag's x: the boxes empty too, the wrong way round or not.
  const [had, setHad] = useState(filter);
  if (had !== filter) {
    setHad(filter);
    if (!filter) {
      setMin("");
      setMax("");
      setTurned(false);
    }
  }
  const change = (nextMin: string, nextMax: string) => {
    setMin(nextMin);
    setMax(nextMax);
    const [low, high] = [typed(nextMin), typed(nextMax)];
    const wrong = low !== null && high !== null && low > high;
    setTurned(wrong);
    if (!wrong)
      onFilter(low === null && high === null ? null : { kind: "numbers", min: low, max: high });
  };
  return (
    <>
      <span className="pa-db-heading-numbers">
        <input
          className="pa-input"
          autoFocus
          inputMode="numeric"
          placeholder="Smallest"
          value={min}
          onChange={(e) => change(e.target.value, max)}
        />
        to
        <input
          className="pa-input"
          inputMode="numeric"
          placeholder="Biggest"
          value={max}
          onChange={(e) => change(min, e.target.value)}
        />
      </span>
      {turned && <p className="pa-db-heading-turned">The smallest is above the biggest.</p>}
    </>
  );
}

function Values({
  column,
  picked,
  values,
  onPick,
}: {
  column: ColumnKey;
  picked: string[];
  values: (column: ColumnKey) => Promise<ValueCount[]>;
  onPick: (picked: string[]) => void;
}) {
  const [offered, setOffered] = useState<ValueCount[]>([]);
  useEffect(() => {
    let current = true;
    void values(column).then((found) => {
      if (current) setOffered(found);
    });
    return () => {
      current = false;
    };
  }, [column, values]);
  return (
    <div className="pa-db-heading-values">
      {offered.map(({ value, name, count }) => {
        const on = picked.includes(value);
        return (
          <button
            key={value}
            type="button"
            className="pa-db-menu-item pa-db-tick-line"
            onClick={() => onPick(on ? picked.filter((v) => v !== value) : [...picked, value])}
          >
            <TickMark on={on} />
            <b>
              {value && column === "cost" ? (
                <ManaCost cost={value} />
              ) : value && column === "colors" ? (
                <ManaCost cost={[...value].map((c) => `{${c}}`).join("")} />
              ) : (
                (name ?? valueWords(column, value))
              )}
            </b>
            <span>{thousands(count)}</span>
          </button>
        );
      })}
    </div>
  );
}
