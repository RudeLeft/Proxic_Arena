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

import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { deckToJson, deckToText, download, fileNameOf } from "./decklists";
import { DownloadMenu, FormatMenu } from "./BuilderDeckMenus";
import type { Compared } from "./compare";
import { LoadFailed } from "../ui/LoadState";
import { BuilderPrintings } from "./BuilderPrintings";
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
import { DeckName } from "./BuilderDeckName";
import { PutChoice, type Sent } from "./PutInDepot";
import { useDeckSaving, type SaveState } from "./useDeckSaving";
import {
  cardDetails,
  changedLine,
  checkDeck,
  saveFormat,
  saveToken,
  type BroughtCard,
  type DeckCheck,
  type DeckFormat,
  putInDepot,
  type WorkingDeck,
  type WorkingLine,
} from "./workingDecks";
import { lineChanges, mainOf, merged, sameLine, shownOf } from "./workingLines";

const NOT_CHECKED = "The deck could not be checked just now. Try again.";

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

type PutShown =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "done"; deckId: string }
  | { kind: "refused"; name: string; problems: string[] }
  | { kind: "failed"; message: string };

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
  const [put, setPut] = useState<PutShown>({ kind: "idle" });
  const [choosing, setChoosing] = useState(false);

  const { deck, setDeck, missing, unread, save, read, load, flush, change } = useDeckSaving(
    id,
    onChanged,
    // A deck being checked goes on being checked.
    () => setPut((now) => (now.kind === "checking" ? now : { kind: "idle" })),
  );
  const { step, add, move, remove, reprint } = lineChanges(change);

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
