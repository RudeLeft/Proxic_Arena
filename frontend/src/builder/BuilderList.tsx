// The Deck Builder's List -- spec 0274's rows with spec 0286's columns (Phase
// 13 step 13, Decision 163, Canvas 86). A heading sorts, its arrow opens its
// filter; dragged sideways it moves, and the line at its right end sizes it.
// Wider than the page's column, the list slides sideways and the Name (with
// the Cost, when that stands first before it) stays in sight.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ManaCost } from "../battlefield/card/ManaCost";
import { CompareMark } from "./CompareMark";
import { DropArrow } from "../ui/DropArrow";
import { HeadingFilter } from "./HeadingFilter";
import {
  HEADINGS,
  moved,
  NARROWEST,
  rulesTexts,
  valueWords,
  WIDEST,
  type ListColumn,
} from "./listColumns";
import type { Sort } from "../search/protocol";
import type { PagePrinting } from "../search/types";
import type {
  ColumnKey,
  HeadingFilter as Filter,
  HeadingFilters,
  ValueCount,
} from "../search/columns";
import { usePutAway } from "./usePutAway";

/** A row's and the headings' height (Canvas 77 q4), and the list's sides. */
export const ROW = 34;
export const HEAD = 36;
const SIDE = 22;

export interface ListProps {
  columns: ListColumn[];
  onColumns: (columns: ListColumn[]) => void;
  sort: Sort | null;
  onSort: (sort: Sort) => void;
  filters: HeadingFilters;
  onFilter: (column: ColumnKey, filter: Filter | null) => void;
  /** What [column]'s filter can tick. */
  values: (column: ColumnKey) => Promise<ValueCount[]>;
}

export function BuilderList({
  columns: kept,
  onColumns,
  sort,
  onSort,
  filters,
  onFilter,
  values,
  total,
  shown,
  compared,
  onOpen,
  onCompare,
}: ListProps & {
  total: number;
  /** The rows in view, each at its place. */
  shown: { at: number; row: PagePrinting }[];
  compared: ReadonlySet<string>;
  onOpen: (row: PagePrinting) => void;
  onCompare: (row: PagePrinting) => void;
}) {
  const [open, setOpen] = useState<ColumnKey | null>(null);
  const [dragged, setDragged] = useState<ColumnKey | null>(null);
  const [over, setOver] = useState<ColumnKey | null>(null);
  /** The column being sized, from where the press began. */
  const [sizing, setSizing] = useState<(ListColumn & { from: number; was: number }) | null>(null);
  usePutAway(
    open !== null,
    ".pa-db-head-open",
    useCallback(() => setOpen(null), []),
  );

  const columns = kept.map((c) => (c.column === sizing?.column ? sizing : c));
  const wide = columns.reduce((sum, c) => sum + c.width, 0) + 2 * SIDE;
  const costStays = columns[0]!.column === "cost" && columns[1]?.column === "name";
  const cell = ({ column, width }: ListColumn): { className: string; style: CSSProperties } =>
    column === "name"
      ? {
          className: " pa-db-stays pa-db-stays-last",
          style: { width, left: SIDE + (costStays ? columns[0]!.width : 0) },
        }
      : column === "cost" && costStays
        ? { className: " pa-db-stays", style: { width, left: SIDE } }
        : { className: "", style: { width } };

  const texts = useRulesTexts(
    columns.some((c) => c.column === "rules") ? shown.map((s) => s.row.id) : [],
  );
  const says = (row: PagePrinting, column: ColumnKey): ReactNode => {
    switch (column) {
      case "cost":
        return row.manaCost && <ManaCost cost={row.manaCost} />;
      case "colors":
        return row.colors && <ManaCost cost={[...row.colors].map((c) => `{${c}}`).join("")} />;
      case "name":
        return (
          <>
            {row.name}
            {!row.playable && <i className="pa-db-row-mark">Can&apos;t be played yet</i>}
          </>
        );
      case "type":
        return row.typeLine;
      case "set":
        return valueWords("set", row.set);
      case "ability":
        return row.keywords.join(", ");
      case "rarity":
        return row.rarity && valueWords("rarity", row.rarity);
      case "rules":
        return texts[row.id]?.replace(/\n/g, " ");
      default:
        return row[column] ?? "";
    }
  };

  return (
    <div className="pa-db-list" style={{ height: HEAD + total * ROW, minWidth: wide }}>
      <div className="pa-db-list-head">
        <i className="pa-db-list-side" />
        {columns.map((c) => {
          const { column } = c;
          const { className, style } = cell(c);
          const sorted = sort?.column === column;
          return (
            <div
              key={column}
              className={`pa-db-head${className}${open === column ? " pa-db-head-open" : ""}${
                filters[column] ? " pa-db-head-filters" : ""
              }${over === column ? " pa-db-head-into" : ""}`}
              style={style}
              draggable={!open}
              onDragStart={(e) => {
                if (sizing) e.preventDefault();
                else setDragged(column);
              }}
              onDragOver={(e) => {
                if (!dragged) return;
                e.preventDefault();
                setOver(column === dragged ? null : column);
              }}
              onDragEnd={() => {
                setDragged(null);
                setOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragged) onColumns(moved(kept, dragged, column));
              }}
            >
              <button
                type="button"
                className="pa-db-heading"
                onClick={() => onSort({ column, descending: sorted ? !sort.descending : false })}
              >
                {HEADINGS[column].label}
                {sorted && <span>{sort.descending ? " ▼" : " ▲"}</span>}
              </button>
              <button
                type="button"
                className="pa-db-heading-more"
                title={`Filter by ${HEADINGS[column].label.toLowerCase()}`}
                onClick={() => setOpen(open === column ? null : column)}
              >
                <DropArrow />
              </button>
              {open === column && (
                <HeadingFilter
                  column={column}
                  filter={filters[column] ?? null}
                  sort={sort}
                  values={values}
                  onSort={onSort}
                  onFilter={(f) => onFilter(column, f)}
                />
              )}
              <span
                className="pa-db-head-size"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setSizing({ ...c, from: e.clientX, was: c.width });
                }}
                onPointerMove={(e) => {
                  if (!sizing) return;
                  const width = Math.round(sizing.was + e.clientX - sizing.from);
                  setSizing({ ...sizing, width: Math.min(WIDEST, Math.max(NARROWEST, width)) });
                }}
                onPointerUp={() => {
                  if (sizing)
                    onColumns(columns.map(({ column: k, width }) => ({ column: k, width })));
                  setSizing(null);
                }}
                onPointerCancel={() => setSizing(null)}
              />
            </div>
          );
        })}
      </div>
      {shown.map(({ at, row }) => (
        <div key={`${row.id}-${at}`} className="pa-db-row-place" style={{ top: HEAD + at * ROW }}>
          <button type="button" className="pa-db-row" onClick={() => onOpen(row)}>
            <i className="pa-db-list-side" />
            {columns.map((c) => {
              const { className, style } = cell(c);
              return (
                <span
                  key={c.column}
                  className={`${c.column === "name" ? "pa-db-row-name" : ""}${className}`}
                  style={style}
                  title={c.column === "rules" ? texts[row.id] : undefined}
                >
                  {says(row, c.column)}
                </span>
              );
            })}
          </button>
          <button
            type="button"
            className={`pa-db-row-compare${compared.has(row.id) ? " pa-db-on" : ""}`}
            title="Compare"
            onClick={() => onCompare(row)}
          >
            <CompareMark />
          </button>
        </div>
      ))}
    </div>
  );
}

/** The rules texts of the printings in view, each asked for once. */
function useRulesTexts(ids: string[]): Record<string, string> {
  const [texts, setTexts] = useState<Record<string, string>>({});
  const asked = useRef(new Set<string>());
  const wanted = ids.join();
  useEffect(() => {
    const missing = wanted.split(",").filter((id) => id && !asked.current.has(id));
    if (missing.length === 0) return;
    missing.forEach((id) => asked.current.add(id));
    void rulesTexts(missing).then((got) => {
      // Not answered: asked for again when next in view.
      missing.forEach((id) => id in got || asked.current.delete(id));
      setTexts((was) => ({ ...was, ...got }));
    });
  }, [wanted]);
  return texts;
}
