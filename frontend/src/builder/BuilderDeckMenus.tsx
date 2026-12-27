// The deck column's two small menus -- spec 0287 (Phase 13 step 14, Decision
// 164, Canvas 87): the format the deck is built for, under its name (Q2 A),
// and Download's two files (Q5 A).

import { useCallback, useState, type ReactNode } from "react";
import { DropArrow } from "../ui/DropArrow";
import { Under } from "./Under";
import { usePutAway } from "./usePutAway";
import type { DeckFormat } from "./workingDecks";

export function FormatMenu({
  format,
  formats,
  onPick,
}: {
  format: DeckFormat | null;
  /** [key, name]; none until the card list is here. */
  formats: [string, string][];
  onPick: (format: DeckFormat | null) => void;
}) {
  const [open, setOpen] = useState(false);
  usePutAway(
    open,
    ".pa-builder-format",
    useCallback(() => setOpen(false), []),
  );
  const item = (of: DeckFormat | null) => (
    <button
      key={of?.key ?? ""}
      type="button"
      className={`pa-db-menu-item${of?.key === format?.key ? " pa-db-on" : ""}`}
      onClick={() => {
        setOpen(false);
        if (of?.key !== format?.key) onPick(of);
      }}
    >
      {of?.name ?? "Any Format"}
    </button>
  );
  return (
    <div className="pa-builder-format">
      <button
        type="button"
        className={`pa-builder-format-open${format ? "" : " pa-builder-format-any"}`}
        disabled={formats.length === 0}
        onClick={() => setOpen(!open)}
      >
        For {format?.name ?? "Any Format"}
        <DropArrow />
      </button>
      {open && (
        <div className="pa-db-menu pa-db-formats">
          {item(null)}
          {formats.map(([key, name]) => item({ key, name }))}
        </div>
      )}
    </div>
  );
}

export function DownloadMenu({ onList, onDetails }: { onList: () => void; onDetails: () => void }) {
  const [open, setOpen] = useState(false);
  usePutAway(
    open,
    ".pa-builder-download",
    useCallback(() => setOpen(false), []),
  );
  const item = (name: ReactNode, kind: string, save: () => void) => (
    <button
      type="button"
      className="pa-db-menu-item"
      onClick={() => {
        setOpen(false);
        save();
      }}
    >
      {name}
      <span>{kind}</span>
    </button>
  );
  return (
    <span className="pa-builder-download">
      <button type="button" className="pa-btn pa-btn-sm" onClick={() => setOpen(!open)}>
        Download
      </button>
      {open && (
        <Under className="pa-db-menu">
          {item("Plain List", ".TXT", onList)}
          {item("Every Card's Details", ".JSON", onDetails)}
        </Under>
      )}
    </span>
  );
}
