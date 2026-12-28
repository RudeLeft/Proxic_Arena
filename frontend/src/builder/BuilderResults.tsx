// The Deck Builder's results -- spec 0274 (Phase 13 step 5, Decision 150,
// Canvas 77): the middle column. The count and the Pictures / List switch at
// its top; under them every result of the last Search, reachable by
// scrolling, with only the rows on screen drawn (no paging, no cap). The
// results are held in the search worker; the rows are read from it a
// stretch at a time as they come into view.
//
// Pictures (Q2 A, Q3 A): one result per card, five a row at first,
// the name under each. Pointing at a card gives a gold edge and its round
// buttons at its top right (Side +, +, the close-up, Compare); a plain click opens its printings. A card Arena
// can't play has a dark band across its picture: "Can't be played yet".
// List (Q4 B): one row per printing, in the player's own columns (BuilderList).
// Spec 0283: a third round button, Compare (at a List row's end); a picked card
// keeps a gold mark. The compare bar sits under the results.
// Spec 0285: the card-size slider, two to eight pictures a row. The cards
// glide from their old places to the new ones, and the top left one stays.
// Spec 0286: the Columns button in List, and a tag for each heading's filter,
// in Pictures too.
// Spec 0292: Side + beside the +, for the sideboard; both add the printing on show.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { reducedMotion } from "../battlefield/motion/reducedMotion";
import { Tag } from "./FilterTag";
import { BuilderList, HEAD, ROW, type ListProps } from "./BuilderList";
import {
  FEWEST,
  firstInSight,
  MOST,
  placesOf,
  savedPerRow,
  savePerRow,
  scrollTo,
} from "../cards/cardSize";
import { ColumnsMenu } from "./ColumnsMenu";
import { CompareMark } from "./CompareMark";
import { filterWords } from "./listColumns";
import { pictureOf } from "./printingPick";
import { CardPicture } from "../cards/cardPicture";
import type { SearchClient } from "../search/client";
import type { PagePrinting } from "../search/types";
import type { ColumnKey } from "../search/columns";
import { counted, thousands } from "../base/words";

export type View = "pictures" | "list";

/** The results held in the worker under [id]. */
export interface Held {
  id: number;
  total: number;
  /** Without the headings' filters. */
  of: number;
  view: View;
}

/** Rows are read from the worker this many at a time. */
const STRETCH = 60;
/** Narrower cards than this get the small round buttons. */
const SMALL = 130;
/** How long the cards take to their new places. */
const GLIDE_MS = 220;
/** Drawn beyond the edge of the view, so a quick scroll shows no gap. */
const BEYOND = 400;

export function BuilderResults({
  client,
  held,
  view,
  list,
  onView,
  onOpen,
  onAdd,
  onZoom,
  onStats,
  compared,
  onCompare,
  bar,
}: {
  client: SearchClient | null;
  held: Held | null;
  view: View;
  /** The List's columns, sort and headings' filters (spec 0286). */
  list: ListProps;
  onView: (view: View) => void;
  /** A card's printings window, with this printing picked. */
  onOpen: (row: PagePrinting) => void;
  onAdd: (row: PagePrinting, sideboard: boolean) => void;
  /** The close-up of [row], among the [around] rows read with it. */
  onZoom: (row: PagePrinting, around: PagePrinting[]) => void;
  /** Spec 0277 -- Deck Stats, while a deck is open (null: no button; "wait": it is loading). */
  onStats: (() => void) | "wait" | null;
  /** Spec 0283 -- the printings picked for comparing; a press picks one or takes it out. */
  compared: ReadonlySet<string>;
  onCompare: (row: PagePrinting) => void;
  /** The compare bar, along the column's bottom. */
  bar: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ top: 0, height: 0, width: 0 });
  const [stretches, setStretches] = useState<Map<number, PagePrinting[]>>(new Map());
  const asked = useRef(new Set<number>());
  const [perRowNow, setPerRowNow] = useState(savedPerRow);
  /** The top left card while the slider moves, and the scroll that put it there. */
  const kept = useRef<{ card: number; top: number } | null>(null);
  /** Where each card drawn was in the view, for the glide from there. */
  const before = useRef<Map<number, DOMRect> | null>(null);
  /** The cards drawn before a change: they stay drawn until the glide is over. */
  const [leaving, setLeaving] = useState<{ first: number; last: number } | null>(null);
  const tiles = useRef(new Map<number, HTMLDivElement>());

  // A new Search (or switch, or sort): new rows, from the top.
  useLayoutEffect(() => {
    asked.current = new Set();
    setStretches(new Map());
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [held]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () =>
      setBox({ top: el.scrollTop, height: el.clientHeight, width: el.offsetWidth });
    measure();
    // The column's size changes only with the window's.
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const pictures = held?.view === "pictures";
  // The column's own width sets the cards' (the scroll bar sits in the right margin).
  const places = placesOf(perRowNow, box.width);
  const { tileW, tileH } = places;
  const rowH = pictures ? places.rowH : ROW;
  const perRow = pictures ? perRowNow : 1;
  const total = held?.total ?? 0;
  const rows = Math.ceil(total / perRow);
  const top = pictures ? places.top(0) : HEAD;
  const firstRow = Math.max(0, Math.floor((box.top - top - BEYOND) / rowH));
  const lastRow = Math.min(rows - 1, Math.floor((box.top + box.height + BEYOND - top) / rowH));
  const first = Math.min(firstRow * perRow, leaving?.first ?? Infinity);
  const last = Math.min(total - 1, Math.max((lastRow + 1) * perRow - 1, leaving?.last ?? 0));

  // -- the card-size slider (spec 0285) --------------------------------------------
  const resize = (next: number) => {
    savePerRow(next);
    setPerRowNow(next);
    const el = scroller.current;
    if (!el || !pictures || next === perRowNow) return;
    const card = kept.current?.card ?? firstInSight(places, el.scrollTop);
    const to = scrollTo(placesOf(next, box.width), card, total, el.clientHeight);
    kept.current = { card, top: to };
    before.current = new Map([...tiles.current].map(([i, t]) => [i, t.getBoundingClientRect()]));
    setLeaving({ first, last });
    setBox((b) => ({ ...b, top: to }));
  };
  // Drawn in its new place, each card starts from where it was and glides there.
  useLayoutEffect(() => {
    const was = before.current;
    const el = scroller.current;
    if (!was || !el) return;
    before.current = null;
    if (kept.current) el.scrollTop = kept.current.top;
    if (!reducedMotion())
      for (const [i, tile] of tiles.current) {
        for (const running of tile.getAnimations()) running.cancel();
        const from = was.get(i);
        const to = tile.getBoundingClientRect();
        if (!from || !to.width) continue;
        const x = from.left - to.left;
        const y = from.top - to.top;
        tile.animate(
          [
            { transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})` },
            { transform: "none" },
          ],
          { duration: GLIDE_MS, easing: "ease-out" },
        );
      }
    const over = window.setTimeout(() => setLeaving(null), GLIDE_MS);
    return () => window.clearTimeout(over);
  }, [perRowNow]);

  const fetchStretch = useCallback(
    (k: number) => {
      if (!client || !held || asked.current.has(k)) return;
      // Each results' own: an answer for the ones before is dropped.
      const mine = asked.current.add(k);
      void client.rows(held.id, k * STRETCH, STRETCH).then((got) => {
        if (mine === asked.current) setStretches((was) => new Map(was).set(k, got));
      });
    },
    [client, held],
  );

  useEffect(() => {
    if (last < first) return;
    for (let k = Math.floor(first / STRETCH); k <= Math.floor(last / STRETCH); k += 1)
      fetchStretch(k);
  }, [first, last, fetchStretch]);

  const rowAt = (i: number) => stretches.get(Math.floor(i / STRETCH))?.[i % STRETCH];
  const shown: number[] = [];
  for (let i = first; i <= last; i += 1) shown.push(i);

  const filtering = Object.keys(list.filters) as ColumnKey[];

  return (
    <section className="pa-db-results">
      <div className="pa-db-results-head">
        <h2 className="pa-db-results-title">Results</h2>
        {held && (
          <span className="pa-db-results-count">
            {held.total !== held.of && `${thousands(held.total)} of `}
            {counted(held.of, held.view === "pictures" ? "card" : "printing")}
          </span>
        )}
        {view === "pictures" && (
          <span className="pa-db-size" title="Card size">
            <i />
            <input
              type="range"
              min={0}
              max={MOST - FEWEST}
              value={MOST - perRowNow}
              onChange={(e) => resize(MOST - Number(e.target.value))}
            />
            <i />
          </span>
        )}
        {view === "list" && <ColumnsMenu columns={list.columns} onColumns={list.onColumns} />}
        <span className="pa-db-switch-views">
          <button
            type="button"
            className={`pa-db-view${view === "pictures" ? " pa-db-on" : ""}`}
            onClick={() => onView("pictures")}
          >
            Pictures
          </button>
          <button
            type="button"
            className={`pa-db-view${view === "list" ? " pa-db-on" : ""}`}
            onClick={() => onView("list")}
          >
            List
          </button>
          {onStats && (
            <button
              type="button"
              className="pa-db-view pa-db-stats-open"
              disabled={onStats === "wait"}
              onClick={onStats === "wait" ? undefined : onStats}
            >
              Deck Stats
            </button>
          )}
        </span>
      </div>
      {held && filtering.length > 0 && (
        <div className="pa-db-tags pa-db-results-tags">
          {filtering.map((column) => (
            <Tag
              key={column}
              label={filterWords(column, list.filters[column]!)}
              onRemove={() => list.onFilter(column, null)}
            />
          ))}
        </div>
      )}
      <div
        className="pa-db-results-scroll"
        ref={scroller}
        onScroll={(e) => {
          const top = e.currentTarget.scrollTop;
          // The player scrolled: another card is the top left one now.
          if (kept.current && Math.abs(kept.current.top - top) > 1) kept.current = null;
          setBox((b) => ({ ...b, top }));
        }}
      >
        {!held && <p className="pa-db-results-empty">Choose filters, then press Search.</p>}
        {held && pictures && (
          <div
            className={`pa-db-grid${tileW < SMALL ? " pa-db-grid-small" : ""}`}
            style={{ height: places.height(total) }}
          >
            {shown.map((i) => {
              const row = rowAt(i);
              return (
                <div
                  key={row ? `${row.id}` : `wait-${i}`}
                  ref={(el) => {
                    if (el) tiles.current.set(i, el);
                    else tiles.current.delete(i);
                  }}
                  className={`pa-db-tile${(i % perRow) * 2 >= perRow ? " pa-db-tile-right" : ""}`}
                  style={{ left: places.left(i), top: places.top(i), width: tileW }}
                >
                  {row && (
                    <>
                      <button
                        type="button"
                        className="pa-card-art pa-db-card"
                        style={{ height: tileH }}
                        onClick={() => onOpen(row)}
                      >
                        <CardPicture
                          src={pictureOf(row.id, false)}
                          lazy
                          name={row.name}
                          typeLine={row.typeLine}
                        />
                        {!row.playable && (
                          <span
                            className="pa-db-band"
                            style={{ top: tileH * 0.56, height: Math.max(36, tileH * 0.13) }}
                          >
                            Can&apos;t be played yet
                          </span>
                        )}
                      </button>
                      <span className="pa-db-rounds">
                        <span className="pa-db-adds">
                          <button
                            type="button"
                            className="pa-db-round pa-db-round-side"
                            title="Add 1 to the sideboard"
                            onClick={() => onAdd(row, true)}
                          >
                            Side +
                          </button>
                          <button
                            type="button"
                            className="pa-db-round pa-db-round-add"
                            title="Add 1 to the deck"
                            onClick={() => onAdd(row, false)}
                          >
                            +
                          </button>
                        </span>
                        <button
                          type="button"
                          className="pa-db-round"
                          title="Close-up"
                          onClick={() =>
                            onZoom(row, stretches.get(Math.floor(i / STRETCH)) ?? [row])
                          }
                        >
                          <svg width="20" height="20" viewBox="0 0 20 20">
                            <circle cx="8.5" cy="8.5" r="5.5" />
                            <path d="m13 13 4.5 4.5" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          className={`pa-db-round${compared.has(row.id) ? " pa-db-round-on" : ""}`}
                          title="Compare"
                          onClick={() => onCompare(row)}
                        >
                          <CompareMark />
                        </button>
                      </span>
                      {compared.has(row.id) && (
                        <span className="pa-db-round pa-db-round-on pa-db-compared-mark">
                          <CompareMark />
                        </span>
                      )}
                      <span className="pa-db-caption">{row.name}</span>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {held && !pictures && (held.total > 0 || filtering.length > 0) && (
          <BuilderList
            {...list}
            total={held.total}
            shown={shown.flatMap((at) => {
              const row = rowAt(at);
              return row ? [{ at, row }] : [];
            })}
            compared={compared}
            onOpen={onOpen}
            onCompare={onCompare}
          />
        )}
        {held && held.total === 0 && (
          <p className="pa-db-results-empty">No card fits these filters.</p>
        )}
      </div>
      {bar}
    </section>
  );
}
