// The Deck Builder's deck tabs -- spec 0284 (Phase 13 step 11, Decisions 142
// and 161, Canvas 84). They sit beside the page's title: one tab for each
// open deck, a gold dot on a deck Deck Depot does not have as it is (pointing
// at the tab says why), an x or a middle click to put the deck away, and the
// menu (Make a Copy, Close Deck, Close Other Decks) under the open tab's
// arrow or any tab's right click. The gold + holds New deck, From a list and
// the decks that are not open. Names get shorter first; when even short tabs
// do not fit, the rest wait behind a button that lists every open deck.

import { Sign } from "../ui/Sign";
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CloseMark } from "../battlefield/windows/CloseMark";
import { DeckRows } from "./BuilderDeckRows";
import { DropArrow } from "../ui/DropArrow";
import { LoadFailed } from "../ui/LoadState";
import { Under } from "./Under";
import { usePutAway } from "./usePutAway";
import { counted } from "../base/words";
import type { WorkingSummary } from "./workingDecks";

/** The narrowest a tab gets with the gap after it; the room the two buttons keep; and
 *  what the open tab, which keeps its whole name, may be wider (builder.css, .pa-db-tab). */
const TAB_MIN = 124;
const BUTTONS = 100;
const OPEN_MORE = 220;

/** Why a deck has the gold dot; null when Deck Depot has it as it is. */
export function depotNote(deck: WorkingSummary): string | null {
  if (!deck.inDepot) return "Not in Deck Depot yet";
  if (!deck.changed) return null;
  return `${counted(deck.changed, "change")} not in Deck Depot yet`;
}

/** The tabs drawn when [room] of them fit: a run that holds the open one. */
export function fitting<T>(tabs: T[], open: number, room: number): T[] {
  if (tabs.length <= room) return tabs;
  const start = Math.min(Math.max(0, open - Math.floor(room / 2)), tabs.length - room);
  return tabs.slice(start, start + room);
}

type Menu = { kind: "plus" | "all" } | { kind: "deck"; id: string };

export function BuilderTabs({
  tabs,
  others,
  openId,
  failed,
  onOpen,
  onClose,
  onCopy,
  onNew,
  onFromList,
  onDelete,
  onRetry,
}: {
  /** The open decks in order, and the ones put away. */
  tabs: WorkingSummary[];
  others: WorkingSummary[];
  openId: string | null;
  failed: boolean;
  onOpen: (id: string) => void;
  onClose: (ids: string[]) => void;
  onCopy: (id: string) => void;
  onNew: () => void;
  onFromList: () => void;
  onDelete: (id: string) => Promise<boolean>;
  onRetry: () => Promise<void>;
}) {
  const strip = useRef<HTMLDivElement | null>(null);
  const [room, setRoom] = useState(Infinity);
  const [menu, setMenu] = useState<Menu | null>(null);
  /** The tab pointed at, and whether its name is cut short. */
  const [pointed, setPointed] = useState<{ id: string; cut: boolean } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const width = strip.current?.clientWidth;
      if (width) setRoom(Math.max(1, Math.floor((width - BUTTONS - OPEN_MORE) / TAB_MIN)));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const putAway = useCallback(() => setMenu(null), []);
  usePutAway(menu !== null, ".pa-db-tab-place-open", putAway);

  const pick = (act: () => void) => () => {
    setMenu(null);
    act();
  };
  const item = (words: ReactNode, act: () => void, key?: string) => (
    <button key={key} type="button" className="pa-db-menu-item" onClick={pick(act)}>
      {words}
    </button>
  );
  const place = (open: boolean) => `pa-db-tab-place${open ? " pa-db-tab-place-open" : ""}`;
  const toggle = (kind: "plus" | "all") => setMenu(menu?.kind === kind ? null : { kind });
  const active = tabs.findIndex((d) => d.workingDeckId === openId);
  const shown = fitting(tabs, active, room);

  return (
    <div className="pa-db-tabs" ref={strip}>
      {shown.map((deck) => {
        const id = deck.workingDeckId;
        const note = depotNote(deck);
        const menuOpen = menu?.kind === "deck" && menu.id === id;
        const tip =
          pointed?.id === id && [pointed.cut && deck.displayName, note].filter(Boolean).join(" · ");
        return (
          <span
            key={id}
            className={`${place(menuOpen)} pa-db-tab${id === openId ? " pa-db-tab-open" : ""}`}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenu({ kind: "deck", id });
            }}
            onPointerEnter={(e) => {
              const name = e.currentTarget.querySelector(".pa-db-tab-name > span");
              setPointed({ id, cut: name !== null && name.scrollWidth > name.clientWidth });
            }}
            onPointerLeave={() => setPointed(null)}
            // A middle press would start the browser's own scrolling.
            onMouseDown={(e) => e.button === 1 && e.preventDefault()}
            onAuxClick={(e) => e.button === 1 && onClose([id])}
          >
            <button type="button" className="pa-db-tab-name" onClick={() => onOpen(id)}>
              {note && <i className="pa-builder-dot pa-builder-dot-gold" />}
              <span>{deck.displayName}</span>
            </button>
            {id === openId && (
              <button
                type="button"
                className="pa-db-tab-btn pa-db-tab-more"
                onClick={() => setMenu(menuOpen ? null : { kind: "deck", id })}
              >
                <DropArrow />
              </button>
            )}
            <button
              type="button"
              className="pa-db-tab-btn"
              title="Close Deck"
              onClick={() => onClose([id])}
            >
              <CloseMark />
            </button>
            {tip && !menuOpen && <Under className="pa-db-tab-tip">{tip}</Under>}
            {menuOpen && (
              <Under className="pa-db-menu">
                {item("Make a Copy", () => onCopy(id))}
                <hr />
                {item("Close Deck", () => onClose([id]))}
                {tabs.length > 1 &&
                  item("Close Other Decks", () =>
                    onClose(tabs.map((d) => d.workingDeckId).filter((other) => other !== id)),
                  )}
              </Under>
            )}
          </span>
        );
      })}
      {shown.length < tabs.length && (
        <span className={place(menu?.kind === "all")}>
          <button type="button" className="pa-db-tab-all" onClick={() => toggle("all")}>
            <Sign of="more" />
          </button>
          {menu?.kind === "all" && (
            <Under className="pa-db-menu pa-db-menu-tall">
              {tabs.map((d) =>
                item(
                  <>
                    {d.displayName}
                    {d.workingDeckId === openId && <span>open</span>}
                  </>,
                  () => onOpen(d.workingDeckId),
                  d.workingDeckId,
                ),
              )}
            </Under>
          )}
        </span>
      )}
      <span className={place(menu?.kind === "plus")}>
        <button type="button" className="pa-db-tab-plus" onClick={() => toggle("plus")}>
          +
        </button>
        {menu?.kind === "plus" && (
          <Under className="pa-db-menu pa-db-menu-plus pa-db-menu-tall">
            {item("New Deck", onNew)}
            {item("From a List", onFromList)}
            {failed && <LoadFailed text="Your decks could not be loaded." onRetry={onRetry} />}
            {others.length > 0 && (
              <>
                <hr />
                <p className="pa-db-menu-label">
                  {tabs.length ? "Your Other Decks" : "Your Decks"}
                </p>
                <DeckRows
                  decks={others}
                  onOpen={(id) => pick(() => onOpen(id))()}
                  onDelete={onDelete}
                />
              </>
            )}
          </Under>
        )}
      </span>
    </div>
  );
}
