// The Deck Builder page -- spec 0274 (Phase 13 step 5, Decision 150, Canvas
// 77), on spec 0272's working decks and spec 0273's search. Every signed-in
// player since Gate A (spec 0282, Decision 158). Three columns at 1920 x 1080 (480 / the rest / 380, Q1
// A): the filters, the results, and the deck (spec 0272's deck column, with
// the player's working decks at its top). The page itself does not scroll;
// each column scrolls inside itself. The search runs in a background worker
// that downloads the card file the first time (kept by the browser until the
// next card list update); while it loads, the filter column says how much has
// arrived. The live counts follow every change; the results change only on
// Search. A click on a result opens its printings window; its magnifier opens
// Deck Depot's own close-up. Spec 0277: with a deck open, Deck stats beside
// Pictures and List opens the deck stats window (BuilderStats). Spec 0283: two
// to seven printings picked anywhere on the page compare side by side
// (BuilderCompare).

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { BuilderCompare, CompareBar } from "./BuilderCompare";
import { BuilderFilters } from "./BuilderFilters";
import { BuilderFromList } from "./BuilderFromList";
import { BuilderPrintings } from "./BuilderPrintings";
import { BuilderResults, type Held, type View } from "./BuilderResults";
import { DeckColumn, DeckList, type Adder, type OpenMain } from "./BuilderDeck";
import { BuilderStats, type StatLine } from "./BuilderStats";
import { linesOf, toggled, type Compared } from "./compare";
import { statCardOf } from "./deckStats";
import { defaultPrinting, lineOf, pictureOf, printingsOf } from "./printingPick";
import { CardZoom } from "./CardZoom";
import type { DeckEntryView } from "./decks";
import { LoadFailed } from "./LoadState";
import { SearchClient, type Answer, type PagePrinting, type Sort } from "./search/client";
import { DEFAULT_CRITERIA, type Criteria } from "./search/types";
import {
  deleteWorkingDeck,
  listWorkingDecks,
  newWorkingDeck,
  type WorkingLine,
  type WorkingSummary,
} from "./workingDecks";

const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(1);

export default function DeckBuilderPage() {
  const [params, setParams] = useSearchParams();
  const openId = params.get("deck");
  const [decks, setDecks] = useState<WorkingSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const adder = useRef<Adder>({ current: null, waiting: [], step: null }).current;

  const refresh = useCallback(async () => {
    const list = await listWorkingDecks();
    setFailed(list === null);
    if (list) setDecks(list);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const open = (id: string | null) => setParams(id ? { deck: id } : {});

  // -- the search ---------------------------------------------------------------
  const [attempt, setAttempt] = useState(0);
  const [client, setClient] = useState<SearchClient | null>(null);
  const [ready, setReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [arrived, setArrived] = useState<{ received: number; total: number } | null>(null);
  const [criteria, setCriteria] = useState<Criteria>(DEFAULT_CRITERIA);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [searched, setSearched] = useState<Criteria | null>(null);
  const [view, setView] = useState<View>("pictures");
  const [sort, setSort] = useState<Sort | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const [printings, setPrintings] = useState<{ row: PagePrinting; wanted: string | null } | null>(
    null,
  );
  const [fromList, setFromList] = useState(false);
  const [zoom, setZoom] = useState<{ rows: PagePrinting[]; index: number } | null>(null);
  // Spec 0277 -- the open deck's main deck, and the deck stats window (the numbers as it opened).
  const [openMain, setOpenMain] = useState<OpenMain | null>(null);
  const [stats, setStats] = useState<{ name: string; lines: StatLine[] } | null>(null);

  useEffect(() => {
    const made = new SearchClient();
    made.onProgress = (received, total) => setArrived({ received, total });
    setClient(made);
    setReady(false);
    setLoadFailed(false);
    let current = true;
    made.opened().then(
      () => current && setReady(true),
      () => current && setLoadFailed(true),
    );
    return () => {
      current = false;
      made.close();
    };
  }, [attempt]);

  // The live counts: every change, the newest answer only (the client drops older ones).
  useEffect(() => {
    if (!client || !ready) return;
    void client.search(criteria, { limit: 0 }).then((a) => {
      if (a) setAnswer(a);
    });
  }, [client, ready, criteria]);

  // The results: on Search, and again for the switch or a heading.
  useEffect(() => {
    if (!client || !ready || !searched) return;
    let current = true;
    const cards = view === "pictures";
    void client.results(searched, cards, cards ? null : sort).then((r) => {
      if (current) setHeld({ ...r, view });
    });
    return () => {
      current = false;
    };
  }, [client, ready, searched, view, sort]);

  // -- adding to the open deck ---------------------------------------------------
  /** A deck is being made for the first card: a second press waits for that one. */
  const making = useRef(false);
  const add = async (line: WorkingLine) => {
    if (adder.current) {
      adder.current(line);
      return;
    }
    // The deck is still opening, or none is open: it is added once one is.
    adder.waiting.push(line);
    if (openId || making.current) return;
    making.current = true;
    const made = await newWorkingDeck();
    if (made) {
      await refresh();
      open(made.workingDeckId);
    }
    making.current = false;
  };

  /** The result's +: one copy of its default printing (Decision 141 Q2). */
  const quickAdd = async (row: PagePrinting) => {
    const found = await printingsOf(row.name);
    const printing = found && defaultPrinting(found.printings);
    if (found && printing) await add(lineOf(found.name, printing));
    else setPrintings({ row, wanted: null });
  };

  // -- comparing (spec 0283): the picks last through new searches, until Clear -----
  const [picked, setPicked] = useState<Compared[]>([]);
  const [refused, setRefused] = useState(0);
  const [comparing, setComparing] = useState(false);
  const compared = new Set(picked.map((c) => c.id));
  const take = (cards: Compared[]) => {
    setPicked(cards);
    setRefused(0);
  };
  const compare = (card: Compared): boolean => {
    const next = toggled(picked, card);
    if (next) take(next);
    else setRefused((n) => n + 1);
    return next !== null;
  };
  const stepCompared = (card: Compared, sideboard: boolean, by: 1 | -1) => {
    const [has] = linesOf(openMain?.all ?? [], card, sideboard);
    if (has) adder.step?.(has.line, by);
    else if (by === 1) void add({ ...card.line, sideboard });
  };

  const showStats = async () => {
    if (!client || !openMain) return;
    const { name, main } = openMain;
    const facts = await client.facts(main.map((s) => s.line.cardName));
    setStats({
      name,
      lines: main.map((s, i) => ({
        card: statCardOf(s.line.cardName, s.line.quantity, facts[i] ?? null, s.card),
        printingId: s.card?.printingId ?? null,
      })),
    });
  };

  const loading = loadFailed ? (
    <LoadFailed
      text="The card list could not be loaded."
      onRetry={() => {
        setAttempt((n) => n + 1);
        return Promise.resolve();
      }}
    />
  ) : !ready || !answer ? (
    <div className="pa-db-loading">
      <p>Loading the card list. The first time after a card update it takes a while.</p>
      {arrived && arrived.total > 0 && (
        <>
          <p className="pa-db-loading-size">
            {megabytes(Math.min(arrived.received, arrived.total))} of {megabytes(arrived.total)} MB
            arrived
          </p>
          <span className="pa-db-loading-bar">
            <span
              style={{ width: `${Math.min(100, (100 * arrived.received) / arrived.total)}%` }}
            />
          </span>
        </>
      )}
    </div>
  ) : null;

  const zoomCards: DeckEntryView[] =
    zoom?.rows.map((row, i) => ({
      lineNumber: i,
      quantity: 1,
      cardName: row.name,
      resolutionStatus: "RESOLVED",
      artUrl: pictureOf(row.id, false),
      // The search file holds rules text only folded for searching: a
      // picture that is not there shows the name and type line.
      typeLine: row.typeLine,
    })) ?? [];

  return (
    <main className="pa-main pa-frame pa-builder pa-db">
      <header className="pa-page-head">
        <div>
          <h1 className="pa-page-title">Deck Builder</h1>
        </div>
      </header>
      <div className="pa-db-layout">
        <BuilderFilters
          client={client}
          criteria={criteria}
          context={answer?.context ?? null}
          vocabulary={answer?.vocabulary ?? null}
          onChange={setCriteria}
          onSearch={() => setSearched(criteria)}
          onClear={() => setCriteria(DEFAULT_CRITERIA)}
          loading={loading}
        />
        <BuilderResults
          client={client}
          held={held}
          view={view}
          sort={sort}
          onView={setView}
          onSort={setSort}
          onOpen={(row, wanted) => setPrintings({ row, wanted })}
          onAdd={(row) => void quickAdd(row)}
          onStats={openId && openMain && ready ? () => void showStats() : null}
          compared={compared}
          onCompare={(row) =>
            compare({
              id: row.id,
              line: {
                quantity: 1,
                cardName: row.name,
                setCode: row.set.toUpperCase(),
                collectorNumber: row.number,
              },
              typeLine: row.typeLine,
              foldedRules: row.foldedRules,
            })
          }
          bar={
            <CompareBar
              picked={picked}
              refused={refused}
              onTakeOut={(card) => compare(card)}
              onCompare={() => setComparing(true)}
              onClear={() => take([])}
            />
          }
          onZoom={(row, around) =>
            setZoom({
              rows: around,
              index: Math.max(
                0,
                around.findIndex((r) => r.id === row.id),
              ),
            })
          }
        />
        <section className="pa-db-deck">
          <DeckList
            decks={decks}
            failed={failed}
            openId={openId}
            folded={Boolean(openId)}
            onOpen={open}
            onRetry={refresh}
            onFromList={() => setFromList(true)}
            onNew={async () => {
              const made = await newWorkingDeck();
              if (!made) return;
              await refresh();
              open(made.workingDeckId);
            }}
            onDelete={async (id) => {
              const gone = await deleteWorkingDeck(id);
              if (gone && id === openId) open(null);
              await refresh();
              return gone;
            }}
          />
          {openId ? (
            <DeckColumn
              key={openId}
              id={openId}
              onChanged={refresh}
              adder={adder}
              onMain={setOpenMain}
              compared={compared}
              onCompare={compare}
            />
          ) : (
            <p className="pa-builder-empty">Open a deck, or make a new one.</p>
          )}
        </section>
      </div>
      {fromList && (
        <BuilderFromList
          onMade={async (id) => {
            setFromList(false);
            await refresh();
            open(id);
          }}
          onClose={() => setFromList(false)}
        />
      )}
      {printings && (
        <BuilderPrintings
          name={printings.row.name}
          typeLine={printings.row.typeLine}
          foldedRules={printings.row.foldedRules}
          wanted={printings.wanted}
          onAdd={(line) => void add(line)}
          compared={compared}
          onCompare={compare}
          onClose={() => setPrintings(null)}
        />
      )}
      {comparing && (
        <BuilderCompare
          cards={picked}
          deck={openMain?.all ?? []}
          onStep={stepCompared}
          onClose={() => setComparing(false)}
        />
      )}
      {stats && (
        <BuilderStats name={stats.name} lines={stats.lines} onClose={() => setStats(null)} />
      )}
      {zoom && zoomCards.length > 0 && (
        <CardZoom
          cards={zoomCards}
          index={zoom.index}
          onIndex={(index) => setZoom({ ...zoom, index })}
          onClose={() => setZoom(null)}
          meta={(_, index) => {
            const row = zoom.rows[index]!;
            return [row.setName ?? row.set.toUpperCase(), row.year, `No. ${row.number}`]
              .filter(Boolean)
              .join(" · ");
          }}
        />
      )}
    </main>
  );
}
