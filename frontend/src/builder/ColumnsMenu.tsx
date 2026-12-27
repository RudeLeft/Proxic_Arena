// The List's Columns button -- spec 0286 (Decision 163 Q2 A, Canvas 86): all
// twelve columns with ticks, the shown ones first in their order, to drag
// into another; Reset puts the starting ones back.

import { useCallback, useState } from "react";
import { HEADINGS, moved, notShown, STARTING, ticked, type ListColumn } from "./listColumns";
import type { ColumnKey } from "../search/columns";
import { TickMark } from "./TickMark";
import { Under } from "./Under";
import { usePutAway } from "./usePutAway";

export function ColumnsMenu({
  columns,
  onColumns,
}: {
  columns: ListColumn[];
  onColumns: (columns: ListColumn[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [dragged, setDragged] = useState<ColumnKey | null>(null);
  const [over, setOver] = useState<ColumnKey | null>(null);
  usePutAway(
    open,
    ".pa-db-columns",
    useCallback(() => setOpen(false), []),
  );
  const line = (column: ColumnKey, on: boolean) => (
    <button
      key={column}
      type="button"
      className={`pa-db-menu-item pa-db-tick-line${over === column ? " pa-db-tick-into" : ""}`}
      disabled={column === "name"}
      onClick={() => onColumns(ticked(columns, column))}
    >
      <TickMark on={on} />
      <b>{HEADINGS[column].label}</b>
      {on && <i className="pa-db-grip" />}
    </button>
  );
  return (
    <span className="pa-db-columns">
      <button
        type="button"
        className={`pa-db-view${open ? " pa-db-on" : ""}`}
        onClick={() => setOpen(!open)}
      >
        Columns
      </button>
      {open && (
        <Under className="pa-db-menu pa-db-columns-menu">
          <p className="pa-db-menu-label">Columns</p>
          {columns.map(({ column }) => (
            <div
              key={column}
              draggable
              onDragStart={() => setDragged(column)}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(column === dragged ? null : column);
              }}
              onDragEnd={() => {
                setDragged(null);
                setOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragged) onColumns(moved(columns, dragged, column));
              }}
            >
              {line(column, true)}
            </div>
          ))}
          {notShown(columns).map((column) => line(column, false))}
          <hr />
          <button type="button" className="pa-db-menu-item" onClick={() => onColumns(STARTING)}>
            Reset
          </button>
        </Under>
      )}
    </span>
  );
}
