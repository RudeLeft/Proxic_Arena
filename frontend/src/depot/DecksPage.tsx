// The Deck Depot — PHASE_07 §7.65 and Amendment 10, over Phase 4; spec 0008;
// laid out again by spec 0137 (canvas 3 of the 2026-12-03 redesign).
//
// The library on the left, the open deck on the right. Still not a deck
// builder (§2.87): decks are made on the Deck Builder page, which puts them
// here; "Build a New Deck" opens it (spec 0291). Spec 0008 added a card's close-up
// (click it), a card size and the phone fixes. Spec 0137: the whole library
// row opens its deck (no View or Delete in the list), Delete moved into the
// open deck's header, set apart, and the header carries the deck's colors,
// numbers and record. The Depot still never opens a deck by itself: card
// pictures load only after a click (Phase 11, spec 0132's limits).
//
// Everything a player may do here the server decides again: hiding
// Rename, Delete and Share on a deck lent to you is the courtesy, the
// refusal is the protection (§4.71, §4.80).

import { LoadFailed } from "../ui/LoadState";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import {
  deleteDeck,
  getDeck,
  listDecks,
  type DeckDetail,
  type DeckLibrary,
  type DeckSummary,
} from "./decks";
import { CardsPanel, shownBands } from "./DeckCards";
import { BuildNewDeck, DeckGroup } from "./DepotLibrary";
import { EmptyLibrary, PickADeck } from "./NoDeckOpen";
import { OpenDeck } from "./OpenDeck";
import { useAuth } from "../account/AuthContext";
import { DECKS_KEY, useKept } from "../early/kept";

/** Spec 0008 — the narrow layout, where the open deck sits below the library. */
const PHONE = "(max-width: 720px)";
const narrow = () => typeof window !== "undefined" && window.matchMedia?.(PHONE).matches === true;

/** Spec 0137 — the "Find a deck" box shows once there are more than this many decks. */
export const FIND_FROM = 8;

export default function DecksPage() {
  // P11-E8 — the library is kept for the tab (with the lobby's deck list,
  // the same answer): a revisit draws it at once and reads it again behind;
  // every change made here reads it again (as it always did).
  const { state: auth } = useAuth();
  const kept = useKept(
    auth.status === "authenticated" ? auth.user.userId : null,
    DECKS_KEY,
    listDecks,
  );
  /** Null until the first answer; "failed" when the server did not give one. */
  const library: DeckLibrary | "failed" | null = kept.value ?? (kept.failed ? "failed" : null);
  const [open, setOpen] = useState<DeckDetail | null>(null);
  const [openFailed, setOpenFailed] = useState(false);
  const [find, setFind] = useState("");
  /** Spec 0008 — on a phone the library folds while a deck is open. */
  const [libraryFolded, setLibraryFolded] = useState(false);
  // The deck asked for last: a slower answer for an earlier click is
  // dropped, so two quick clicks always show the second (spec 0008).
  const asked = useRef<string | null>(null);
  const mainRef = useRef<HTMLDivElement | null>(null);
  const libraryHeading = useRef<HTMLHeadingElement | null>(null);

  const refresh = kept.refresh;
  // Spec 0259 item 9: the Lobby's OPEN DECK DEPOT opens this page on the deck.
  const [params] = useSearchParams();
  const askedFor = params.get("deck");

  const view = useCallback((deckId: string) => {
    asked.current = deckId;
    setOpenFailed(false);
    void getDeck(deckId).then((detail) => {
      if (asked.current !== deckId) return;
      setOpen(detail);
      setOpenFailed(detail === null);
      if (narrow()) {
        // On a phone the deck is below the library: go to it.
        setLibraryFolded(true);
        requestAnimationFrame(() => mainRef.current?.scrollIntoView({ block: "start" }));
      }
    });
  }, []);

  useEffect(() => {
    if (askedFor) view(askedFor);
  }, [askedFor, view]);

  const shown = library === null || library === "failed" ? null : library;
  const mine = shown?.mine ?? [];
  const sharedWithMe = shown?.sharedWithMe ?? [];
  const total = mine.length + sharedWithMe.length;
  const folded = libraryFolded && open !== null;
  // Spec 0137 — "Find a deck" once there are more than eight.
  const finding = total > FIND_FROM ? find.trim().toLowerCase() : "";
  const found = (decks: DeckSummary[]) =>
    finding ? decks.filter((deck) => deck.displayName.toLowerCase().includes(finding)) : decks;
  const summary = open
    ? [...mine, ...sharedWithMe].find((d) => d.deckId === open.deckId)
    : undefined;
  const bands = open ? shownBands(open.entries) : [];

  return (
    <main className="pa-main pa-frame pa-depot">
      <header className="pa-page-head">
        <div>
          <h1 className="pa-page-title">Deck Depot</h1>
        </div>
      </header>
      <div className="pa-depot-layout">
        <div className="pa-depot-side">
          <section
            className={`pa-section pa-panel pa-depot-library${folded ? " pa-library-folded" : ""}`}
          >
            <div className="pa-panel-head">
              <h2
                id="library-heading"
                className="pa-panel-title"
                ref={libraryHeading}
                tabIndex={-1}
              >
                Library
              </h2>
              <button
                type="button"
                className="pa-library-fold"
                onClick={() => setLibraryFolded(!folded)}
                title={folded ? "Open the library" : "Fold the library"}
              >
                <svg width="16" height="16" viewBox="0 0 12 12">
                  <path d={folded ? "M4 2 L8 6 L4 10" : "M2 4 L6 8 L10 4"} />
                </svg>
              </button>
            </div>
            {/* Spec 0140 (6) -- first in the library, where people see it. */}
            {total > 0 && <BuildNewDeck />}
            {library === "failed" ? (
              <LoadFailed text="Your decks could not be loaded." onRetry={refresh} />
            ) : (
              <div className="pa-library-groups">
                {total > FIND_FROM && (
                  <div className="pa-depot-find">
                    <input
                      type="search"
                      className="pa-input"
                      placeholder="Find a deck…"
                      value={find}
                      onChange={(event) => setFind(event.target.value)}
                    />
                  </div>
                )}
                <DeckGroup
                  title="My Decks"
                  decks={found(mine)}
                  count={shown ? mine.length : null}
                  empty={
                    !shown
                      ? "Loading…"
                      : finding && mine.length > 0
                        ? "None of yours by that name."
                        : "No decks yet."
                  }
                  owned
                  openId={open?.deckId ?? null}
                  onOpen={view}
                />
                <DeckGroup
                  title="Shared with Me"
                  decks={found(sharedWithMe)}
                  count={shown ? sharedWithMe.length : null}
                  empty={
                    !shown
                      ? "Loading…"
                      : finding && sharedWithMe.length > 0
                        ? "None shared with you by that name."
                        : "Nobody has shared a deck with you."
                  }
                  owned={false}
                  openId={open?.deckId ?? null}
                  onOpen={view}
                />
              </div>
            )}
          </section>
        </div>

        <div className="pa-depot-main" ref={mainRef}>
          {open ? (
            <>
              <OpenDeck
                key={open.deckId}
                detail={open}
                summary={summary}
                bands={bands}
                onIcon={refresh}
                onShared={refresh}
                onRenamed={async (displayName) => {
                  setOpen((current) => (current ? { ...current, displayName } : current));
                  await refresh();
                }}
                onDelete={async (deckId) => {
                  const gone = await deleteDeck(deckId);
                  if (gone) {
                    setOpen((current) => (current?.deckId === deckId ? null : current));
                    // Spec 0240: the deck's buttons have gone; the focus goes to the library.
                    libraryHeading.current?.focus();
                    await refresh();
                  }
                  return gone;
                }}
              />
              <CardsPanel key={`cards-${open.deckId}`} detail={open} bands={bands} />
            </>
          ) : shown && total === 0 && !openFailed ? (
            <EmptyLibrary />
          ) : (
            <PickADeck failed={openFailed} />
          )}
        </div>
      </div>
    </main>
  );
}
