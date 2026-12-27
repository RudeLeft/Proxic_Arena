// The Deck Builder's deck column -- spec 0272 (Phase 13 step 3, Decision 149,
// Canvas 76), moved by spec 0274 into the page's right-hand column: the
// player's working decks at its top, then the open deck with its "Saved"
// line, its "changed since" line, its lines with + and -, and Put in Deck
// Depot. Spec 0274 removed the "Add a card by its exact name" box: search
// adds cards now. Spec 0275 (step 6, Decision 151, Canvas 78) made it the
// real deck column: its top (name, Saved, changed since, Put in Deck Depot
// and the warnings under it) never moves, the list scrolls under it
// (BuilderDeckLines), and the warnings come from the server's own check, the
// one Put in Deck Depot runs again.

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Ask } from "../ui/Ask";
import { CloseMark } from "../battlefield/CloseMark";
import { deckToJson, deckToText, download, fileNameOf } from "./decklists";
import { DownloadMenu, FormatMenu } from "./BuilderDeckMenus";
import type { Compared } from "./compare";
import { LoadFailed } from "../ui/LoadState";
import { BuilderPrintings } from "./BuilderPrintings";
import { BuilderWindow } from "./BuilderWindow";
import { PrintProxies } from "./PrintProxies";
import {
  Folds,
  LinePicture,
  MainList,
  Mark,
  mainOrder,
  Problem,
  type LineActions,
  type Pointed,
  type Shown,
} from "./BuilderDeckLines";
import {
  cardDetails,
  changedLine,
  checkDeck,
  saveFormat,
  saveToken,
  type BroughtCard,
  type DeckCheck,
  type DeckFormat,
  type PutOutcome,
  putInDepot,
  renameWorkingDeck,
  saveLines,
  getWorkingDeck,
  type WorkingDeck,
  type WorkingLine,
  type WorkingSummary,
} from "./workingDecks";
import { counted } from "../base/words";

/** Saved about 2 s after the last change (Decision 149 Q2). */
const SAVE_AFTER_MS = 2000;
/** A failed save is tried again this often until it works. */
const RETRY_MS = 3000;

/** A closed tab's last changes are tried this often in all: a minute's lost connection. */
const LEAVE_TRIES = 20;

const NOT_CHECKED = "The deck could not be checked just now. Try again.";

type SaveState = "saved" | "saving" | "offline";

/**
 * Decks whose tab closed with changes still being saved: opened again, a deck
 * waits for them, so it never shows the list before them.
 */
const leaving = new Map<string, Promise<void>>();

/**
 * How the page adds to its decks. Each deck on the page that has loaded is in
 * [decks] by its id; a line for one that has not waits in [waiting] and goes
 * in as that deck loads. A line with no deck id is for the deck being made.
 */
export interface Adder {
  decks: Map<
    string,
    {
      /** One copy more of [line]. */
      add: (line: WorkingLine) => void;
      /** Copies more or fewer of a line the deck has. */
      step: (line: WorkingLine, by: number) => void;
    }
  >;
  waiting: { deckId: string | null; line: WorkingLine }[];
}

/** Spec 0284 -- the player's decks as rows: a click opens one, its x asks, then deletes it. */
export function DeckRows({
  decks,
  onOpen,
  onDelete,
}: {
  decks: WorkingSummary[];
  onOpen: (id: string) => void;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const [asking, setAsking] = useState<string | null>(null);
  const [deleteFailed, setDeleteFailed] = useState(false);
  // The x that asked last: it has the keyboard again after Keep Deck.
  const [asked, setAsked] = useState<string | null>(null);
  const back = useRef<HTMLButtonElement | null>(null);
  return (
    <>
      {deleteFailed && (
        <div className="pa-builder-problem">
          <Problem>That deck could not be deleted. Try again.</Problem>
        </div>
      )}
      <ul className="pa-builder-decks">
        {decks.map((deck) => (
          <li key={deck.workingDeckId}>
            {asking === deck.workingDeckId ? (
              <Ask
                ask={`Delete ${deck.displayName}?`}
                why="This can't be undone. A deck in Deck Depot stays."
                no="Keep Deck"
                yes="Delete Deck"
                back={back}
                onNo={() => setAsking(null)}
                onYes={() => {
                  setAsking(null);
                  void onDelete(deck.workingDeckId).then((gone) => setDeleteFailed(!gone));
                }}
              />
            ) : (
              <>
                <button
                  type="button"
                  className="pa-builder-deck-name"
                  title={deck.displayName}
                  onClick={() => onOpen(deck.workingDeckId)}
                >
                  <span>{deck.displayName}</span>
                  <i>{counted(deck.cards, "card")}</i>
                </button>
                <button
                  type="button"
                  className="pa-builder-deck-x"
                  title="Delete Deck"
                  ref={asked === deck.workingDeckId ? back : undefined}
                  onClick={() => {
                    setAsking(deck.workingDeckId);
                    setAsked(deck.workingDeckId);
                  }}
                >
                  <CloseMark />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

/** With no tab open: the player's decks, in the deck column. */
export function DeckList({
  decks,
  failed,
  onOpen,
  onRetry,
  onNew,
  onFromList,
  onDelete,
}: {
  decks: WorkingSummary[] | null;
  failed: boolean;
  onOpen: (id: string) => void;
  onRetry: () => Promise<void>;
  onNew: () => void;
  /** Spec 0278 -- From a list (Decision 154 Q1 C): the window that makes a deck from a pasted list or a .txt file. */
  onFromList: () => void;
  onDelete: (id: string) => Promise<boolean>;
}) {
  return (
    <section className="pa-section pa-panel pa-builder-list">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Your Decks</h2>
        <span className="pa-builder-list-buttons">
          <button type="button" className="pa-btn pa-btn-sm" onClick={onFromList}>
            From a List
          </button>
          <button type="button" className="pa-btn pa-btn-main pa-btn-sm" onClick={onNew}>
            New Deck
          </button>
        </span>
      </div>
      {failed && <LoadFailed text="Your decks could not be loaded." onRetry={onRetry} />}
      {decks && (
        <p className="pa-builder-empty">
          {decks.length > 0 ? "Open a deck, or make a new one." : "Make a new deck to begin."}
        </p>
      )}
      <DeckRows decks={decks ?? []} onOpen={onOpen} onDelete={onDelete} />
    </section>
  );
}

/** Same card, same printing, same part of the deck. */
const keyOf = (l: WorkingLine) =>
  [
    l.cardName.toLowerCase(),
    (l.setCode ?? "").toLowerCase(),
    l.collectorNumber ?? "",
    l.sideboard ? "s" : "m",
  ].join("|");
const sameLine = (a: WorkingLine, b: WorkingLine) => keyOf(a) === keyOf(b);
const sameList = (a: WorkingLine[], b: WorkingLine[]) =>
  a.length === b.length && a.every((l, i) => sameLine(l, b[i]!) && l.quantity === b[i]!.quantity);

/** One change to the deck's lines. */
type Edit = (lines: WorkingLine[]) => WorkingLine[];

type PutShown =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "done"; deckId: string }
  | { kind: "refused"; name: string; problems: string[] }
  | { kind: "failed"; message: string };

/** The server's answer to Put in Deck Depot, and whether the cards it took differ from Deck Depot's. */
type Sent = PutOutcome & { cardsChanged?: boolean };

export function DeckColumn({
  id,
  active = true,
  onChanged,
  adder,
  onMain,
  compared,
  onCompare,
  formats,
}: {
  id: string;
  /** Spec 0284 -- its tab is the open one. Behind another tab it stays as it was, saving on. */
  active?: boolean;
  onChanged: () => Promise<void>;
  /** Spec 0274 -- the results' + and Add 1 to the Deck add through it. */
  adder: Adder;
  /** Spec 0277 -- the deck's name and main-deck lines in the column's order, for the deck stats. */
  onMain?: (deck: OpenMain | null) => void;
  /** Spec 0283 -- the printings picked for comparing, and picking a line's. */
  compared: ReadonlySet<string>;
  onCompare: (card: Compared) => void;
  /** Spec 0287 -- [key, name] of every format; none until the card list is here. */
  formats: [string, string][];
}) {
  const [deck, setDeck] = useState<WorkingDeck | null>(null);
  const [missing, setMissing] = useState(false);
  const [save, setSave] = useState<SaveState>("saved");
  const [put, setPut] = useState<PutShown>({ kind: "idle" });
  const [choosing, setChoosing] = useState(false);
  /** The latest read of the deck failed; a deck on screen stays there. */
  const [unread, setUnread] = useState(false);

  // The saving. There is one list, [lines], always the newest; the server's
  // copy of it is at [revision]. One save runs at a time ([inFlight]).
  const revision = useRef(-1);
  const lines = useRef<WorkingLine[]>([]);
  const dirty = useRef(false);
  const inFlight = useRef<Promise<boolean> | null>(null);
  /** The lists sent since the server last answered a save: any of them may have landed. */
  const unanswered = useRef<WorkingLine[][]>([]);
  const gone = useRef(false);
  const timer = useRef<number | null>(null);

  /** Read the deck again. Its lines are taken only when they are newer than the page's. */
  const read = useCallback(async (): Promise<WorkingDeck | "gone" | null> => {
    const found = await getWorkingDeck(id);
    if (found === "gone") setMissing(true);
    if (found === "gone" || found === null) return found;
    setUnread(false);
    if (found.revision > revision.current && !dirty.current && !inFlight.current) {
      revision.current = found.revision;
      lines.current = found.lines;
      setDeck(found);
      return found;
    }
    const counts = found.revision === revision.current && {
      changed: found.changed,
      waits: found.waits,
    };
    setDeck((d) => d && { ...d, displayName: found.displayName, origin: found.origin, ...counts });
    return found;
  }, [id]);

  const load = useCallback(async () => {
    await leaving.get(id);
    if ((await read()) === null) setUnread(true);
  }, [id, read]);

  useEffect(() => {
    void load();
  }, [load]);

  /**
   * The server has a later list than the one a save was made on. One of this
   * page's own, whose answer was lost: the page's list stays. Another tab's:
   * it wins, with no merge.
   * False when it could not be read.
   */
  const adopt = useCallback(async (): Promise<boolean> => {
    const found = await getWorkingDeck(id);
    if (found === "gone") {
      setMissing(true);
      return true;
    }
    if (!found) return false;
    if (!unanswered.current.some((sent) => sameList(sent, found.lines)))
      lines.current = found.lines;
    revision.current = found.revision;
    unanswered.current = [];
    dirty.current = !sameList(lines.current, found.lines);
    setDeck({ ...found, lines: lines.current });
    return true;
  }, [id]);

  /** One save of the newest list, or the one under way. False when it did not arrive. */
  const saveOnce = useCallback((): Promise<boolean> => {
    inFlight.current ??= (async () => {
      const sent = lines.current;
      dirty.current = false;
      unanswered.current.push(sent);
      setSave("saving");
      const outcome = await saveLines(id, revision.current, sent, gone.current);
      if (outcome.kind === "saved") {
        const { revision: now, changed, waits } = outcome;
        revision.current = now;
        unanswered.current = [];
        setDeck((d) => d && { ...d, revision: now, changed, waits });
        // The list beside it shows the new card count.
        void onChanged();
      } else if (outcome.kind === "failed" || !(await adopt())) {
        dirty.current = true;
        setSave("offline");
        return false;
      }
      if (!dirty.current) setSave("saved");
      return true;
    })().finally(() => {
      inFlight.current = null;
    });
    return inFlight.current;
  }, [id, adopt, onChanged]);

  /** Save until the server has the newest list. False when a save failed: it is tried again by itself. */
  const flush = useCallback(async (): Promise<boolean> => {
    while (dirty.current || inFlight.current) {
      if (await saveOnce()) continue;
      if (timer.current !== null) window.clearTimeout(timer.current);
      if (!gone.current) timer.current = window.setTimeout(() => void flush(), RETRY_MS);
      return false;
    }
    return true;
  }, [saveOnce]);

  // Leaving the page, or closing the deck's tab, saves what is not saved yet.
  useEffect(() => {
    gone.current = false;
    const leave = () => {
      if (!dirty.current) return;
      const sent = lines.current;
      unanswered.current.push(sent);
      // A save under way may land first or not at all: one of the two follows it.
      void saveLines(id, revision.current, sent, true);
      if (inFlight.current) void saveLines(id, revision.current + 1, sent, true);
    };
    window.addEventListener("pagehide", leave);
    return () => {
      gone.current = true;
      if (timer.current !== null) window.clearTimeout(timer.current);
      const away = (async () => {
        for (let i = 0; i < LEAVE_TRIES && !(await flush()); i++)
          await new Promise((done) => window.setTimeout(done, RETRY_MS));
      })().finally(() => {
        window.removeEventListener("pagehide", leave);
        if (leaving.get(id) === away) leaving.delete(id);
      });
      leaving.set(id, away);
    };
  }, [id, flush]);

  const change = (edit: Edit) => {
    lines.current = edit(lines.current);
    dirty.current = true;
    setDeck((d) => d && { ...d, lines: lines.current });
    // A deck being checked goes on being checked.
    setPut((now) => (now.kind === "checking" ? now : { kind: "idle" }));
    setSave((now) => (now === "offline" ? now : "saving"));
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), SAVE_AFTER_MS);
  };

  const step = (line: WorkingLine, by: number) =>
    change((now) =>
      now
        .map((l) => (sameLine(l, line) ? { ...l, quantity: l.quantity + by } : l))
        .filter((l) => l.quantity > 0),
    );

  const add = (line: WorkingLine) =>
    change((now) =>
      now.some((l) => sameLine(l, line))
        ? now.map((l) => (sameLine(l, line) ? { ...l, quantity: l.quantity + 1 } : l))
        : [...now, { ...line, quantity: 1, sideboard: Boolean(line.sideboard) }],
    );

  // The results and the printings window add through this deck's own save.
  useEffect(() => {
    if (!deck || missing) return;
    adder.decks.set(id, { add, step });
    const mine = adder.waiting.filter((w) => w.deckId === id);
    adder.waiting = adder.waiting.filter((w) => w.deckId !== id);
    for (const { line } of mine) add(line);
    return () => {
      adder.decks.delete(id);
    };
  });

  // Spec 0275 -- move a line to the other part of the deck, change its printing, take it out.
  const merged = (next: WorkingLine[]) =>
    next.reduce<WorkingLine[]>((out, l) => {
      const same = out.find((o) => sameLine(o, l));
      if (same) same.quantity += l.quantity;
      else out.push({ ...l });
      return out;
    }, []);
  const move = (line: WorkingLine) =>
    change((now) =>
      merged(now.map((l) => (sameLine(l, line) ? { ...l, sideboard: !l.sideboard } : l))),
    );
  const remove = (line: WorkingLine) => change((now) => now.filter((l) => !sameLine(l, line)));
  const reprint = (line: WorkingLine, picked: WorkingLine) =>
    change((now) =>
      merged(
        now.map((l) =>
          sameLine(l, line)
            ? {
                ...l,
                setCode: picked.setCode ?? null,
                collectorNumber: picked.collectorNumber ?? null,
              }
            : l,
        ),
      ),
    );
  const actions: LineActions = {
    step,
    move,
    change: (shown) => setChanging(shown),
    remove,
    compare: ({ line, card }) =>
      card &&
      onCompare({
        id: card.printingId,
        line: { ...line, quantity: 1, sideboard: false },
        typeLine: card.typeLine ?? "",
        foldedRules: card.foldedRules ?? "",
      }),
    compared,
  };

  // Spec 0275 -- the server's check of the lines as they are now, the newest answer winning.
  const [check, setCheck] = useState<{ sent: WorkingLine[]; result: DeckCheck } | null>(null);
  const asked = useRef(0);
  const shownLines = deck?.lines;
  const format = deck?.format ?? null;
  const formatKey = format?.key ?? null;
  const tokens = deck?.tokens;
  useEffect(() => {
    if (!shownLines) return;
    const ask = ++asked.current;
    void checkDeck(shownLines, formatKey, tokens).then((result) => {
      if (result && ask === asked.current) setCheck({ sent: shownLines, result });
    });
  }, [shownLines, formatKey, tokens]);
  useEffect(() => {
    if (!active) return;
    const all = deck && shownOf(deck.lines, check);
    onMain?.(
      all && {
        id,
        name: deck.displayName,
        format: deck.format?.key ?? null,
        main: mainOrder(mainOf(all)),
        all,
      },
    );
    return () => onMain?.(null);
  }, [id, deck, check, onMain, active]);
  const [pointed, setPointed] = useState<Pointed | null>(null);
  const [changing, setChanging] = useState<Shown | null>(null);
  // Spec 0279 -- the print window, over the page.
  const [printing, setPrinting] = useState(false);
  const column = useRef<HTMLElement | null>(null);
  // Spec 0287 -- the deck's format, kept at once; and the .json download.
  const [problem, setProblem] = useState<string | null>(null);
  const pickFormat = async (next: DeckFormat | null) => {
    setProblem(null);
    setDeck((d) => d && { ...d, format: next });
    if (await saveFormat(id, next?.key ?? null)) return;
    setDeck((d) => d && { ...d, format });
    setProblem("The format could not be saved. Try again.");
  };
  // Spec 0294 -- the picture of a token the deck brings, kept at once; a pick for each name.
  const [picturing, setPicturing] = useState<BroughtCard | null>(null);
  const pickToken = async (picked: WorkingLine) => {
    setPicturing(null);
    setProblem(null);
    const name = picked.cardName.toLowerCase();
    const next = [...(tokens ?? []).filter((t) => t.cardName.toLowerCase() !== name), picked];
    setDeck((d) => d && { ...d, tokens: next });
    if (await saveToken(id, picked)) return;
    setDeck((d) => d && { ...d, tokens: tokens ?? [] });
    setProblem("The token's picture could not be saved. Try again.");
  };
  const downloadDetails = async () => {
    if (!deck) return;
    setProblem(null);
    const cards = await cardDetails(deck.lines);
    if (cards)
      download(
        fileNameOf(deck.displayName, "json"),
        deckToJson(deck.displayName, formatKey, deck.lines, cards),
      );
    else setProblem("The file could not be made. Try again.");
  };

  /** The newest list saved, and the deck read again; or the words when either failed. */
  const settled = async (): Promise<WorkingDeck | string> => {
    if (!(await flush())) return NOT_CHECKED;
    const found = await read();
    return found === null || found === "gone" ? NOT_CHECKED : found;
  };

  const send = async (update: boolean, name: string | null): Promise<Sent> => {
    setPut({ kind: "checking" });
    const ready = await settled();
    const outcome: Sent =
      typeof ready === "string"
        ? { kind: "failed", message: ready }
        : { ...(await putInDepot(id, update, name)), cardsChanged: ready.changed > 0 };
    if (outcome.kind === "put") {
      setPut({ kind: "done", deckId: outcome.deckId });
      await load();
      await onChanged();
    } else if (outcome.kind === "refused") {
      setPut({ kind: "refused", name: deck?.displayName ?? "", problems: outcome.problems });
    } else if (outcome.kind === "taken") {
      setPut({
        kind: "refused",
        name: deck?.displayName ?? "",
        problems: [`${outcome.message} Try "${outcome.suggestion}".`],
      });
    } else {
      setPut({ kind: "failed", message: outcome.message });
    }
    return outcome;
  };

  const putPressed = async () => {
    setPut({ kind: "checking" });
    const ready = await settled();
    if (typeof ready === "string") setPut({ kind: "failed", message: ready });
    else if (ready.origin) {
      setPut({ kind: "idle" });
      setChoosing(true);
    } else await send(false, null);
  };

  if (missing)
    return (
      <section className="pa-section pa-panel pa-builder-deck" hidden={!active}>
        <div className="pa-builder-problem">
          <Problem>That deck could not be opened.</Problem>
        </div>
      </section>
    );
  if (!deck)
    return (
      <section className="pa-section pa-panel pa-builder-deck" hidden={!active}>
        {unread && <LoadFailed text="That deck could not be opened." onRetry={load} />}
      </section>
    );

  const changed = changedLine(deck.changed);
  const waiting = deck.waits.length > 0;
  const view = shownOf(deck.lines, check);
  const main = mainOf(view);
  const reasons = check?.result.reasons ?? [];
  const said = new Set(reasons.map((r) => r.text));
  // A refusal's reasons the column does not list already (a picture it waits for, the engine's own answer).
  const others = put.kind === "refused" ? put.problems.filter((p) => !said.has(p)) : [];
  const missed = reasons.find((r) => r.limit != null)?.limit;
  const short =
    missed != null ? `${main.reduce((n, s) => n + s.line.quantity, 0)} of ${missed}` : null;
  const pointedShown = pointed ? view.find((s) => s.key === pointed.key) : undefined;

  return (
    <section className="pa-section pa-panel pa-builder-deck" ref={column} hidden={!active}>
      <div className="pa-builder-top">
        <p className="pa-builder-kicker">
          Working deck · {deck.origin ? "from Deck Depot" : "new"}
        </p>
        <DeckName
          deck={deck}
          onNamed={(displayName) => {
            setDeck((d) => d && { ...d, displayName });
            void onChanged();
          }}
        />
        <FormatMenu format={format} formats={formats} onPick={(f) => void pickFormat(f)} />
        <div className="pa-builder-saved-row">
          <SavedLine state={save} />
          <span className="pa-builder-saved-buttons">
            <button type="button" className="pa-btn pa-btn-sm" onClick={() => setPrinting(true)}>
              Print Proxies
            </button>
            <DownloadMenu
              onDetails={() => void downloadDetails()}
              onList={() =>
                download(
                  fileNameOf(deck.displayName),
                  deckToText(
                    deck.displayName,
                    formatKey,
                    view.map((s) => ({ line: s.line, section: s.card?.section ?? null })),
                  ),
                )
              }
            />
          </span>
        </div>
        {problem && <Problem>{problem}</Problem>}
        {changed && (
          <p className="pa-builder-changed">
            <span className="pa-builder-dot pa-builder-dot-gold" />
            {changed}
          </p>
        )}
        <div className="pa-builder-put">
          <button
            type="button"
            className="pa-btn pa-btn-main pa-btn-wide"
            disabled={waiting || put.kind === "checking"}
            onClick={() => void putPressed()}
          >
            {put.kind === "checking" && !choosing ? "Checking…" : "Put in Deck Depot"}
          </button>
          {waiting &&
            deck.waits.map((name) => (
              <p key={name} className="pa-builder-wait">
                <Mark stops={false} small />
                Waits for the picture of {name}
              </p>
            ))}
          {put.kind === "done" && !choosing && (
            <p className="pa-builder-done">
              In Deck Depot · <Link to={`/decks?deck=${put.deckId}`}>Open in Deck Depot</Link>
            </p>
          )}
          {put.kind === "refused" && !choosing && (
            <p className="pa-builder-refused">
              {put.name} was not put in Deck Depot. It stays here, saved.
            </p>
          )}
          {put.kind === "failed" && !choosing && <Problem>{put.message}</Problem>}
          {(reasons.length > 0 || others.length > 0) && (
            <ul className="pa-builder-reasons">
              {others.map((text) => (
                <li key={text} className="pa-builder-stop">
                  <Mark stops />
                  <span>{text}</span>
                </li>
              ))}
              {reasons.map((r) => (
                <li key={r.text} className={r.stops ? "pa-builder-stop" : "pa-builder-warn"}>
                  <Mark stops={r.stops} />
                  <span>{r.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="pa-builder-lower">
        <div className="pa-builder-scroll">
          <MainList
            shown={main}
            short={short}
            pointed={pointed?.key ?? null}
            onPoint={setPointed}
            actions={actions}
          />
        </div>
        <Folds
          parts={{
            sideboard: view.filter((s) => s.line.sideboard),
            sections: {
              ATTRACTIONS: view.filter(
                (s) => !s.line.sideboard && s.card?.section === "ATTRACTIONS",
              ),
              CONTRAPTIONS: view.filter(
                (s) => !s.line.sideboard && s.card?.section === "CONTRAPTIONS",
              ),
            },
            brought: check?.result.brought ?? [],
            sideboardLeftOut: check?.result.sideboardLeftOut ?? false,
            // The answer for the format before is not this one's.
            format: (check?.result.format?.name === format?.name && check?.result.format) || null,
          }}
          pointed={pointed?.key ?? null}
          onPoint={setPointed}
          actions={actions}
          onToken={setPicturing}
        />
      </div>
      {pointed && pointedShown && column.current && (
        <LinePicture
          shown={pointedShown}
          top={pointed.top}
          left={column.current.getBoundingClientRect().left}
        />
      )}
      {changing && (
        <BuilderPrintings
          name={changing.line.cardName}
          typeLine={changing.card?.typeLine ?? ""}
          foldedRules={changing.card?.foldedRules ?? ""}
          wanted={changing.card?.printingId ?? null}
          action="Use This Printing"
          onAdd={(picked) => {
            reprint(changing.line, picked);
            setChanging(null);
          }}
          onClose={() => setChanging(null)}
        />
      )}
      {picturing && (
        <BuilderPrintings
          name={picturing.name}
          typeLine=""
          foldedRules=""
          wanted={picturing.printingId}
          action="Use This Picture"
          tokens
          onAdd={(picked) => void pickToken(picked)}
          onClose={() => setPicturing(null)}
        />
      )}
      {printing && (
        <PrintProxies
          source={{ workingDeckId: id, lines: deck.lines }}
          deckName={deck.displayName}
          onReprint={(card, picked) =>
            // Every copy of it, in the main deck and the sideboard.
            change((now) =>
              merged(
                now.map((l) =>
                  sameLine({ ...l, sideboard: false }, { ...card, quantity: 0, sideboard: false })
                    ? { ...l, ...picked }
                    : l,
                ),
              ),
            )
          }
          onClose={() => setPrinting(false)}
        />
      )}
      {choosing && deck.origin && (
        <PutChoice
          deck={deck}
          checking={put.kind === "checking"}
          done={put.kind === "done" ? put.deckId : null}
          onCancel={() => {
            setChoosing(false);
            setPut({ kind: "idle" });
          }}
          onClose={() => setChoosing(false)}
          onSend={send}
        />
      )}
    </section>
  );
}

/** The main deck: not the sideboard, not a side deck. */
const mainOf = (view: Shown[]) => view.filter((s) => !s.line.sideboard && !s.card?.section);

/** Spec 0277 -- the open deck as the deck stats read it. */
export interface OpenMain {
  id: string;
  /** Spec 0287 -- the key of the format it is built for. */
  format: string | null;
  name: string;
  main: Shown[];
  /** Spec 0283 -- every line, the sideboard too: the copies the comparison shows. */
  all: Shown[];
}

/**
 * Each line with its card and mark, from the newest check: matched by the
 * line itself, so a line added since keeps its place until the next answer.
 */
function shownOf(
  lines: WorkingLine[],
  check: { sent: WorkingLine[]; result: DeckCheck } | null,
): Shown[] {
  const cards = new Map<string, Shown["card"]>();
  const marks = new Map<string, Shown["mark"]>();
  if (check) {
    check.sent.forEach((l, i) =>
      cards.set(keyOf({ ...l, sideboard: false }), check.result.cards[i] ?? null),
    );
    for (const r of check.result.reasons)
      for (const i of r.lines) {
        const l = check.sent[i];
        if (!l) continue;
        const key = keyOf(l);
        if (marks.get(key) !== "stop") marks.set(key, r.stops ? "stop" : "warn");
      }
  }
  return lines.map((line) => ({
    key: keyOf(line),
    line,
    card: cards.get(keyOf({ ...line, sideboard: false })) ?? null,
    mark: marks.get(keyOf(line)) ?? null,
  }));
}

function SavedLine({ state }: { state: SaveState }) {
  if (state === "offline")
    return (
      <p className="pa-builder-saved pa-builder-not-saved" title="No connection">
        <Mark stops small />
        Not saved, trying again
      </p>
    );
  return (
    <p className="pa-builder-saved">
      <span
        className={`pa-builder-dot ${state === "saved" ? "pa-builder-dot-green" : "pa-builder-dot-gold"}`}
      />
      {state === "saved" ? "Saved" : "Saving…"}
    </p>
  );
}

function DeckName({ deck, onNamed }: { deck: WorkingDeck; onNamed: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(deck.displayName);
  const [problem, setProblem] = useState<{ message: string; suggestion: string | null } | null>(
    null,
  );

  const submit = async (wanted: string) => {
    const outcome = await renameWorkingDeck(deck.workingDeckId, wanted);
    if (outcome.kind === "named") {
      setEditing(false);
      setProblem(null);
      onNamed(outcome.displayName);
    } else if (outcome.kind === "taken") {
      setProblem({ message: outcome.message, suggestion: outcome.suggestion });
    } else {
      setProblem({ message: outcome.message, suggestion: null });
    }
  };

  if (!editing)
    return (
      <div className="pa-builder-named">
        <h2 className="pa-builder-name">{deck.displayName}</h2>
        <button
          type="button"
          className="pa-btn pa-btn-sm"
          onClick={() => {
            setName(deck.displayName);
            setProblem(null);
            setEditing(true);
          }}
        >
          Rename
        </button>
      </div>
    );
  return (
    <form
      className="pa-builder-rename"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void submit(name);
      }}
    >
      <input
        className="pa-input"
        value={name}
        autoFocus
        onChange={(e) => setName(e.target.value)}
      />
      <button type="button" className="pa-btn" onClick={() => setEditing(false)}>
        Cancel
      </button>
      <button type="submit" className="pa-btn pa-btn-main">
        Save
      </button>
      {problem && (
        <Problem>
          {problem.message}
          {problem.suggestion && (
            <>
              {" "}
              <button
                type="button"
                className="pa-btn"
                onClick={() => void submit(problem.suggestion ?? "")}
              >
                Use &quot;{problem.suggestion}&quot;
              </button>
            </>
          )}
        </Problem>
      )}
    </form>
  );
}

/**
 * Decision 149 Q3 -- Put in Deck Depot for a deck that came from Deck Depot:
 * a window in the middle of the page with the two choices side by side and
 * the note on the record under them.
 */
function PutChoice({
  deck,
  checking,
  done,
  onCancel,
  onClose,
  onSend,
}: {
  deck: WorkingDeck;
  checking: boolean;
  done: string | null;
  onCancel: () => void;
  /** Closes it, keeping what the check said under the button. */
  onClose: () => void;
  onSend: (update: boolean, name: string | null) => Promise<Sent>;
}) {
  const origin = deck.origin!;
  const depotName = origin.displayName;
  const [update, setUpdate] = useState(true);
  const [name, setName] = useState(`${depotName} 2`);
  const [problem, setProblem] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const record = `${origin.wins}-${origin.losses}`;
  const cardsChanged = deck.changed > 0;

  const go = async () => {
    setProblem(null);
    const outcome = await onSend(update, update ? null : name);
    if (outcome.kind === "put") {
      setResult(
        update
          ? outcome.cardsChanged
            ? `${outcome.displayName} is updated in Deck Depot. Its record starts again at 0-0. Rooms that have it picked now have the new list.`
            : `${outcome.displayName} is updated in Deck Depot. Its record stays.`
          : `${outcome.displayName} is in Deck Depot, beside ${depotName}.`,
      );
    } else if (outcome.kind === "taken") {
      setName(outcome.suggestion);
      setProblem(`${outcome.message} "${outcome.suggestion}" is free.`);
    } else if (outcome.kind === "refused") {
      onClose();
    } else {
      setProblem(outcome.message);
    }
  };

  return (
    <BuilderWindow
      title={`Put ${depotName} in Deck Depot`}
      look="pa-builder-choice"
      onClose={checking ? undefined : onCancel}
    >
      {done && result ? (
        <>
          <p className="pa-builder-choice-sub">{result}</p>
          <div className="pa-btn-row">
            <button type="button" className="pa-btn" onClick={onCancel}>
              Keep Building
            </button>
            <Link className="pa-btn pa-btn-main" to={`/decks?deck=${done}`}>
              Open in Deck Depot
            </Link>
          </div>
        </>
      ) : (
        <>
          <p className="pa-builder-choice-sub">
            {depotName} is already in Deck Depot.{" "}
            {cardsChanged
              ? `${counted(deck.changed, "card")} changed since it was put there.`
              : "Its cards are the same as when it was put there."}
          </p>
          <div className="pa-builder-choices">
            <label className={`pa-builder-pick${update ? " pa-builder-picked" : ""}`}>
              <input type="radio" name="put" checked={update} onChange={() => setUpdate(true)} />
              <strong>Update &quot;{depotName}&quot;</strong>
              <span>
                The same deck in Deck Depot, with the new cards. Keeps its name, icon and who it is
                shared with.
              </span>
            </label>
            <label className={`pa-builder-pick${update ? "" : " pa-builder-picked"}`}>
              <input type="radio" name="put" checked={!update} onChange={() => setUpdate(false)} />
              <strong>Add As a New Deck</strong>
              <span>A second deck beside {depotName}, which keeps its cards and its record.</span>
              <input
                className="pa-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onFocus={() => setUpdate(false)}
              />
            </label>
          </div>
          {update && (
            <p className="pa-builder-note">
              {cardsChanged
                ? `Updating ${depotName} changes the deck itself. Its record (${record}) starts again at 0-0, because it is not the same deck any more. To keep the record, add it as a new deck.`
                : `The cards are the same, so updating ${depotName} keeps its record (${record}).`}
            </p>
          )}
          {problem && <Problem>{problem}</Problem>}
          {checking ? (
            <p className="pa-builder-checking">
              Checking {update ? depotName : name} (about 3 seconds)…
            </p>
          ) : (
            <div className="pa-btn-row">
              <button type="button" className="pa-btn" onClick={onCancel}>
                Cancel
              </button>
              <button type="button" className="pa-btn pa-btn-main" onClick={() => void go()}>
                {update ? `Update ${depotName}` : "Add As a New Deck"}
              </button>
            </div>
          )}
        </>
      )}
    </BuilderWindow>
  );
}
