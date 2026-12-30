// The Deck Builder's deck column (the owner's choice), the page's right-hand
// column: the player's working decks at its top, then the open deck with its
// "Saved" line, its "changed since" line, its lines with + and -, and Put in
// Deck Depot. Cards are added from search. Its top (name, Saved, changed
// since, Put in Deck Depot and the warnings under it) never moves, the list
// scrolls under it (BuilderDeckLines), and the warnings come from the server's
// own check, the one Put in Deck Depot runs again.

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
  type Fold,
  type LineActions,
  type Pointed,
  type Shown,
} from "./BuilderDeckLines";
import { DeckName } from "./BuilderDeckName";
import { CommanderBox, refusalOf, type Refused } from "./CommanderBox";
import { PutChoice, type Sent } from "./PutInDepot";
import { useTestDeck } from "../lobby/computer";
import { useDeckSaving, type SaveState } from "./useDeckSaving";
import {
  cardDetails,
  changedLine,
  checkDeck,
  COMMANDER,
  saveFormat,
  saveToken,
  type BroughtCard,
  type DeckCheck,
  type DeckFormat,
  putInDepot,
  type WorkingDeck,
  type WorkingLine,
} from "./workingDecks";
import { ANY_PART, lineChanges, mainOf, merged, oneMore, sameLine, shownOf } from "./workingLines";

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
  /** Its tab is the open one. Behind another tab it stays as it was, saving on. */
  active?: boolean;
  onChanged: () => Promise<void>;
  /** The results' + and Add 1 to the Deck add through it. */
  adder: Adder;
  /** The deck's name and main-deck lines in the column's order, for the deck stats. */
  onMain?: (deck: OpenMain | null) => void;
  /** The printings picked for comparing, and picking a line's. */
  compared: ReadonlySet<string>;
  onCompare: (card: Compared) => void;
  /** [key, name] of every format; none until the card list is here. */
  formats: [string, string][];
}) {
  const [put, setPut] = useState<PutShown>({ kind: "idle" });
  const [choosing, setChoosing] = useState(false);
  const [refused, setRefused] = useState<Refused | null>(null);
  const [fold, setFold] = useState<Fold | null>(null);

  const { deck, setDeck, missing, unread, save, read, load, flush, change, newest } = useDeckSaving(
    id,
    onChanged,
    // A deck being checked goes on being checked.
    () => {
      setPut((now) => (now.kind === "checking" ? now : { kind: "idle" }));
      setRefused(null);
    },
  );
  const changes = lineChanges(change);
  const { move, remove, reprint, lead, unlead } = changes;
  const format = deck?.format ?? null;
  const formatKey = format?.key ?? null;
  const formatNow = useRef(formatKey);
  formatNow.current = formatKey;
  const tokens = deck?.tokens;
  const commander = formatKey === COMMANDER || !!deck?.lines.some((l) => l.commander);

  // A Commander deck takes only cards that may be in it: each is checked before
  // it goes in, one at a time. The first that can lead the deck leads it.
  const adding = useRef(Promise.resolve());
  const addChecked = async (asked: WorkingLine) => {
    const line = { ...asked, commander: false };
    const next = oneMore(newest(), line);
    const at = next.findIndex((l) => sameLine(l, line));
    const result = await checkDeck(next, COMMANDER, tokens);
    // The format may have been changed since.
    if (formatNow.current !== COMMANDER && !newest().some((l) => l.commander))
      return changes.add(line);
    if (!result?.checked)
      return setRefused({ name: line.cardName, why: "It could not be checked. Try again." });
    const stop = result.reasons.find((r) => r.stops && r.lines.includes(at));
    if (stop) return setRefused(refusalOf(line.cardName, stop.text));
    const leads =
      !line.sideboard && !!result.cards[at]?.commander?.leads && !newest().some((l) => l.commander);
    changes.add({ ...line, commander: leads });
  };
  const add = (line: WorkingLine) => {
    if (commander) adding.current = adding.current.then(() => addChecked(line));
    else changes.add(line);
  };
  const step = (line: WorkingLine, by: number) =>
    commander && by > 0 ? add(line) : changes.step(line, by);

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
    lead,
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

  // The server's check of the lines as they are now, the newest answer winning.
  const [check, setCheck] = useState<{ sent: WorkingLine[]; result: DeckCheck } | null>(null);
  const asked = useRef(0);
  const shownLines = deck?.lines;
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
  // The print window, over the page.
  const [printing, setPrinting] = useState(false);
  const column = useRef<HTMLElement | null>(null);
  // The deck's format, kept at once; and the .json download.
  const [problem, setProblem] = useState<string | null>(null);
  const pickFormat = async (next: DeckFormat | null) => {
    setProblem(null);
    setDeck((d) => d && { ...d, format: next });
    if (await saveFormat(id, next?.key ?? null)) {
      // Out of Commander, a commander is a card like any other.
      if (formatNow.current !== COMMANDER && newest().some((l) => l.commander)) unlead();
      return;
    }
    setDeck((d) => d && { ...d, format });
    setProblem("The format could not be saved. Try again.");
  };
  // The picture of a token the deck brings, kept at once; a pick for each name.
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
    await adding.current;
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
      if (commander) setFold("format");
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

  // Tested as it stands in Deck Depot: put there first when it is new, asked about when it changed.
  const { opening, problem: notTested, test } = useTestDeck();
  const testPressed = async () => {
    setPut({ kind: "checking" });
    const ready = await settled();
    if (typeof ready === "string") return setPut({ kind: "failed", message: ready });
    setPut({ kind: "idle" });
    if (ready.origin && ready.changed > 0) return setChoosing(true);
    if (ready.origin) return test(ready.origin.deckId, commander);
    const sent = await send(false, null);
    if (sent.kind === "put") await test(sent.deckId, commander);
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
  // The answer for the format before is not this one's.
  const formatCheck = (check?.result.format?.name === format?.name && check?.result.format) || null;
  // A Commander deck's are in its own check, at the bottom: never the same list twice.
  const listed = commander && formatCheck ? [] : reasons;
  const said = new Set(reasons.map((r) => r.text));
  // A refusal's reasons the column does not list already (a picture it waits for, the engine's own answer).
  const others = put.kind === "refused" ? put.problems.filter((p) => !said.has(p)) : [];
  const missed = reasons.find((r) => r.limit != null)?.limit;
  const cards = main.reduce((n, s) => n + s.line.quantity, 0);
  const short = missed != null ? `${cards} of ${missed}` : null;
  const leaders = main.filter((s) => s.line.commander);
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
          <button
            type="button"
            className="pa-btn pa-btn-second pa-btn-wide"
            disabled={waiting || opening || put.kind === "checking"}
            onClick={() => void testPressed()}
          >
            Test This Deck
          </button>
          {notTested && <Problem>{notTested}</Problem>}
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
          {(listed.length > 0 || others.length > 0) && (
            <ul className="pa-builder-reasons">
              {others.map((text) => (
                <li key={text} className="pa-builder-stop">
                  <Mark stops />
                  <span>{text}</span>
                </li>
              ))}
              {listed.map((r) => (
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
        {commander && (
          <CommanderBox
            leaders={leaders}
            cards={cards}
            refused={refused}
            onPrinting={setChanging}
            onChange={unlead}
          />
        )}
        <div className="pa-builder-scroll">
          <MainList
            shown={main.filter((s) => !s.line.commander)}
            cards={cards}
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
            format: formatCheck,
          }}
          open={fold}
          onOpen={setFold}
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
                  sameLine({ ...l, ...ANY_PART }, { ...card, quantity: 0, ...ANY_PART })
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

/** The open deck as the deck stats read it. */
export interface OpenMain {
  id: string;
  /** The key of the format it is built for. */
  format: string | null;
  name: string;
  main: Shown[];
  /** Every line, the sideboard too: the copies the comparison shows. */
  all: Shown[];
}

function SavedLine({ state }: { state: SaveState }) {
  if (state === "refused")
    return (
      <p className="pa-builder-saved pa-builder-not-saved" title="Not saved">
        <Mark stops small />
        This deck list couldn&rsquo;t be saved. Your last saved version is kept.
      </p>
    );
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
