// The Deck Builder page -- spec 0274 (Phase 13 step 5, Decision 150, Canvas
// 77), on spec 0272's working decks and spec 0273's search. Every signed-in
// player since Gate A (spec 0282, Decision 158). Three columns at 1920 x 1080 (540 / the rest / 440,
// spec 0297): the filters, the results, and the deck (spec 0272's deck column, with
// the player's working decks at its top). The page itself does not scroll;
// each column scrolls inside itself. The search runs in a background worker
// that downloads the card file the first time (kept by the browser until the
// next card list update); while it loads, the filter column says how much has
// arrived. The live counts follow every change; the results change only on
// Search. A click on a result opens its printings window; its magnifier opens
// Deck Depot's own close-up. Spec 0277: with a deck open, Deck stats beside
// Pictures and List opens the deck stats window (BuilderStats). Spec 0283: two
// to seven printings picked anywhere on the page compare side by side
// (BuilderCompare). Spec 0284: several decks open at once, each a tab beside
// the page's title (BuilderTabs); a deck behind its tab stays as it was. Spec
// 0287: a deck can have a format to be played in elsewhere; Search follows it.
// Spec 0292: what is added is the printing on show, to the deck or its
// sideboard, and the search is there again when the player comes back.

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { BuilderCompare, CompareBar } from "./BuilderCompare";
import { BuilderFilters } from "./BuilderFilters";
import { BuilderFromList } from "./BuilderFromList";
import { BuilderPrintings } from "./BuilderPrintings";
import { BuilderResults, type Held, type View } from "./BuilderResults";
import { BuilderTabs } from "./BuilderTabs";
import { DeckColumn, type Adder, type OpenMain } from "./BuilderDeck";
import { DeckList } from "./BuilderDeckRows";
import { BuilderStats, type StatLine } from "./BuilderStats";
import { linesOf, toggled, type Compared } from "./compare";
import { statCardOf } from "./deckStats";
import { hasBack, pictureOf, printingToAdd, printingsOf, startTurn } from "./printingPick";
import { CardZoom } from "../cards/CardZoom";
import type { DeckEntryView } from "../depot/decks";
import { Problem } from "./BuilderDeckLines";
import { LoadFailed } from "../ui/LoadState";
import { keepColumns, keptColumns, STARTING, type ListColumn } from "./listColumns";
import type { ColumnKey, HeadingFilters } from "../search/columns";
import { SearchClient } from "../search/client";
import type { Answer, Sort } from "../search/protocol";
import { fitting, keepSearch, keptSearch } from "../search/picks";
import {
  DEFAULT_CRITERIA,
  inFormat,
  type Context,
  type Criteria,
  type PagePrinting,
} from "../search/types";
import {
  copyWorkingDeck,
  deleteWorkingDeck,
  listWorkingDecks,
  newWorkingDeck,
  saveTabs,
  type WorkingLine,
  type WorkingSummary,
} from "./workingDecks";

const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(1);

export default function DeckBuilderPage() {
  const [params, setParams] = useSearchParams();
  const openId = params.get("deck");
  const [decks, setDecks] = useState<WorkingSummary[] | null>(null);
  const [tabIds, setTabIds] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const adder = useRef<Adder>({ decks: new Map(), waiting: [] }).current;

  const refresh = useCallback(async () => {
    const list = await listWorkingDecks();
    setFailed(list === null);
    if (!list) return;
    setDecks(list);
    // Spec 0284 -- the tabs as they were left, on the first answer.
    setTabIds(
      (now) =>
        now ??
        list
          .filter((d) => d.tab != null)
          .sort((a, b) => a.tab! - b.tab!)
          .map((d) => d.workingDeckId),
    );
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const open = useCallback(
    (id: string | null, replace = false) => setParams(id ? { deck: id } : {}, { replace }),
    [setParams],
  );

  // -- the deck tabs (spec 0284) ---------------------------------------------------
  const saving = useRef(Promise.resolve());
  const showTabs = useCallback((ids: string[]) => {
    setTabIds(ids);
    saving.current = saving.current.then(() => saveTabs(ids));
  }, []);
  const lastOpen = useRef<string | null>(null);
  /** The decks looked at since the page opened: their columns stay, hidden behind the open one. */
  const [visited, setVisited] = useState<string[]>([]);
  useEffect(() => {
    if (!decks || !tabIds) return;
    const known = (id: string) => decks.some((d) => d.workingDeckId === id);
    if (openId) {
      // Only a deck just opened gets a tab: one just closed is still in the address for a moment.
      if (openId === lastOpen.current) return;
      lastOpen.current = openId;
      if (known(openId) && !tabIds.includes(openId)) {
        showTabs([...tabIds, openId]);
        // Its changes are counted once it is a tab: its dot.
        void saving.current.then(refresh);
      }
      return;
    }
    // No deck in the address: the tab open last, or the one changed last.
    const there = decks.filter((d) => tabIds.includes(d.workingDeckId));
    const next =
      there.find((d) => d.workingDeckId === lastOpen.current) ??
      there.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (next) open(next.workingDeckId, true);
    else lastOpen.current = null;
  }, [decks, tabIds, openId, open, showTabs, refresh]);
  useEffect(() => {
    if (openId) setVisited((ids) => (ids.includes(openId) ? ids : [...ids, openId]));
  }, [openId]);
  const tabs = (tabIds ?? []).flatMap((id) => decks?.find((d) => d.workingDeckId === id) ?? []);
  const others = (decks ?? []).filter((d) => !tabIds?.includes(d.workingDeckId));
  const columns = [
    ...visited.filter((id) => id !== openId && tabIds?.includes(id)),
    ...(openId ? [openId] : []),
  ];

  const close = (ids: string[]) => {
    const now = tabs.map((d) => d.workingDeckId);
    const left = now.filter((id) => !ids.includes(id));
    showTabs(left);
    setVisited((all) => all.filter((id) => !ids.includes(id)));
    if (!openId || !ids.includes(openId)) return;
    // Its right-hand neighbour opens, or its left one.
    const at = now.indexOf(openId);
    open(now.slice(at + 1).find((id) => left.includes(id)) ?? left.at(-1) ?? null);
  };
  /** The last deck asked for could not be started. */
  const [notMade, setNotMade] = useState(false);
  /** Opens the deck being [made]; its id, or null when it could not be. */
  const make = async (made: Promise<{ workingDeckId: string } | null>) => {
    setNotMade(false);
    const deck = await made;
    setNotMade(deck === null);
    if (!deck) return null;
    await refresh();
    open(deck.workingDeckId);
    return deck.workingDeckId;
  };
  const remove = async (id: string) => {
    const gone = await deleteWorkingDeck(id);
    await refresh();
    return gone;
  };

  // -- the search ---------------------------------------------------------------
  const [attempt, setAttempt] = useState(0);
  const [client, setClient] = useState<SearchClient | null>(null);
  const [ready, setReady] = useState(false);
  const [formats, setFormats] = useState<[string, string][]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [arrived, setArrived] = useState<{ received: number; total: number } | null>(null);
  const [kept] = useState(keptSearch);
  const [criteria, setCriteria] = useState<Criteria>(kept.criteria);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [widest, setWidest] = useState<Context | null>(null);
  const [searched, setSearched] = useState<Criteria | null>(kept.searched);
  const [view, setView] = useState<View>(kept.view);
  const [sort, setSort] = useState<Sort | null>(kept.sort);
  const [held, setHeld] = useState<Held | null>(null);
  // Spec 0286 -- the List's headings: their filters (until the next Search), and the player's columns.
  const [filters, setFilters] = useState<HeadingFilters>(kept.filters);
  useEffect(
    () => keepSearch({ criteria, searched, view, sort, filters }),
    [criteria, searched, view, sort, filters],
  );
  const [listColumns, setListColumns] = useState<ListColumn[]>(STARTING);
  useEffect(() => {
    let current = true;
    // A change made before they arrive is newer.
    void keptColumns().then((kept) => {
      if (current) setListColumns((now) => (now === STARTING ? kept : now));
    });
    return () => {
      current = false;
    };
  }, []);
  const values = useCallback(
    async (column: ColumnKey) =>
      client && searched ? client.values(searched, filters, column) : [],
    [client, searched, filters],
  );
  const [printings, setPrintings] = useState<PagePrinting | null>(null);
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
      (opened) => {
        if (!current) return;
        setFormats(opened.formats);
        setReady(true);
        void made.widest().then((all) => current && setWidest(all));
      },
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
    client.search(criteria, { cards: view === "pictures", limit: 0 }).then(
      (a) => {
        if (!a) return;
        setAnswer(a);
        // Another Search Scope or set type can take a pick off its list: it goes.
        setCriteria((q) => (q === criteria ? fitting(q, a.vocabulary) : q));
      },
      () => setLoadFailed(true),
    );
  }, [client, ready, criteria, view]);

  // The results: on Search, and again for the switch or a heading.
  useEffect(() => {
    if (!client || !ready || !searched) return;
    let current = true;
    const cards = view === "pictures";
    client.results(searched, cards, cards ? null : sort, filters).then(
      (r) => current && setHeld({ ...r, view }),
      () => current && setLoadFailed(true),
    );
    return () => {
      current = false;
    };
  }, [client, ready, searched, view, sort, filters]);

  // -- adding to the open deck ---------------------------------------------------
  /** A deck is being made for the first card: a second press waits for that one. */
  const making = useRef(false);
  /** The deck open now, for a card looked up since its press. */
  const openNow = useRef(openId);
  useEffect(() => {
    openNow.current = openId;
    if (openId) making.current = false;
  }, [openId]);
  /** Adds to the deck open at the press, or with none open then, the one open now or a new one. */
  const add = async (line: WorkingLine) => {
    const deckId = openId ?? openNow.current;
    const column = deckId && adder.decks.get(deckId);
    if (column) return column.add(line);
    adder.waiting.push({ deckId, line });
    if (deckId || making.current) return;
    making.current = true;
    const made = await make(newWorkingDeck());
    if (made === null) making.current = false;
    // The cards pressed meanwhile are for the deck just made; with none made, they go.
    adder.waiting = adder.waiting.flatMap((w) =>
      w.deckId !== null ? [w] : made === null ? [] : [{ ...w, deckId: made }],
    );
  };

  /** The result's + and Side +: one copy of the printing on show (Decision 169 Q1 A, Q2 A). */
  const quickAdd = async (row: PagePrinting, sideboard: boolean) => {
    const found = await printingsOf(row.name);
    const line = found && printingToAdd(found, row.id);
    if (line) await add({ ...line, sideboard });
    else setPrintings(row);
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
    if (has && openId) adder.decks.get(openId)?.step(has.line, by);
    else if (by === 1) void add({ ...card.line, sideboard });
  };

  // -- the open deck's format (spec 0287, Decision 164 Q2 A): Search follows it ---
  const deckFormat = openMain?.id === openId ? (openMain?.format ?? null) : null;
  const opening = openId !== null && openMain?.id !== openId;
  const followed = useRef<string | null>(null);
  useEffect(() => {
    if (opening) return;
    const was = followed.current;
    followed.current = deckFormat;
    setCriteria((q) => {
      if (deckFormat !== null) return { ...inFormat(q, deckFormat), fmtStatus: "playable" };
      // A deck for any format takes back only the one before's own.
      return was !== null && q.fmt === was ? inFormat(q, null) : q;
    });
  }, [openId, opening, deckFormat]);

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
      ...(hasBack(row.layout) ? { backArtUrl: pictureOf(row.id, false, 1) } : {}),
    })) ?? [];

  return (
    <main className="pa-main pa-frame pa-builder pa-db">
      <header className="pa-page-head">
        <div>
          <h1 className="pa-page-title">Deck Builder</h1>
        </div>
        <BuilderTabs
          tabs={tabs}
          others={others}
          openId={openId}
          failed={failed}
          onOpen={open}
          onClose={close}
          onCopy={(id) => void make(copyWorkingDeck(id))}
          onNew={() => void make(newWorkingDeck())}
          onFromList={() => setFromList(true)}
          onDelete={remove}
          onRetry={refresh}
        />
        {notMade && <Problem>A new deck could not be started. Try again.</Problem>}
      </header>
      <div className="pa-db-layout">
        <BuilderFilters
          client={client}
          criteria={criteria}
          context={answer?.context ?? null}
          widest={widest}
          vocabulary={answer?.vocabulary ?? null}
          onChange={setCriteria}
          onSearch={() => {
            setFilters({});
            setSearched(criteria);
          }}
          onClear={() => {
            setFilters({});
            setCriteria(inFormat(DEFAULT_CRITERIA, deckFormat));
            setSearched(null);
            setHeld(null);
          }}
          loading={loading}
          formats={formats}
          deckFormat={deckFormat}
          cards={view === "pictures"}
        />
        <BuilderResults
          client={client}
          held={held}
          view={view}
          list={{
            columns: listColumns,
            onColumns: (next) => {
              setListColumns(next);
              keepColumns(next);
            },
            sort,
            onSort: setSort,
            filters,
            onFilter: (column, filter) =>
              setFilters((was) => {
                const next = { ...was };
                if (filter) next[column] = filter;
                else delete next[column];
                return next;
              }),
            values,
          }}
          onView={setView}
          onOpen={(row) => setPrintings(row)}
          onAdd={(row, sideboard) => void quickAdd(row, sideboard)}
          onStats={openId ? (openMain && ready ? () => void showStats() : "wait") : null}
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
              onAdd={(sideboard) => {
                for (const c of picked) void add({ ...c.line, sideboard });
              }}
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
          {!openId && (
            <DeckList
              decks={decks}
              failed={failed}
              onOpen={open}
              onRetry={refresh}
              onFromList={() => setFromList(true)}
              onNew={() => void make(newWorkingDeck())}
              onDelete={remove}
            />
          )}
          {columns.map((id) => (
            <DeckColumn
              key={id}
              id={id}
              active={id === openId}
              onChanged={refresh}
              adder={adder}
              onMain={setOpenMain}
              compared={compared}
              onCompare={compare}
              formats={formats}
            />
          ))}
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
          name={printings.name}
          typeLine={printings.typeLine}
          foldedRules={printings.foldedRules}
          wanted={printings.id}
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
          turnOf={(index) => {
            const row = zoom.rows[index]!;
            return startTurn(row.layout, row.typeLine, row.foldedRules);
          }}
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
