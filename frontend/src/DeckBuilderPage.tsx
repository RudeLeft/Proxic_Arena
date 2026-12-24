// The Deck Builder's placeholder page -- spec 0272 (Phase 13 step 3,
// Decision 149, Canvas 76). Administrators only until Gate A. Plain boxes
// holding what step 3 needs: the player's working decks, one open deck with
// its "Saved" line, its "changed since" line, its lines with + and -, a box
// that adds a card by its exact name, and Put in Deck Depot. Step 5 brings
// the real layout, step 4 search and step 6 the real deck column.

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { Ask } from "./Ask";
import { LoadFailed } from "./LoadState";
import {
  changedLine,
  deleteWorkingDeck,
  getWorkingDeck,
  listWorkingDecks,
  newWorkingDeck,
  printingOf,
  putInDepot,
  renameWorkingDeck,
  saveLines,
  type WorkingDeck,
  type WorkingLine,
  type WorkingSummary,
} from "./workingDecks";

/** Saved about 2 s after the last change (Decision 149 Q2). */
const SAVE_AFTER_MS = 2000;
/** A failed save is tried again this often until it works. */
const RETRY_MS = 3000;

type SaveState = "saved" | "saving" | "offline";

export default function DeckBuilderPage() {
  const [params, setParams] = useSearchParams();
  const openId = params.get("deck");
  const [decks, setDecks] = useState<WorkingSummary[] | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    const list = await listWorkingDecks();
    setFailed(list === null);
    if (list) setDecks(list);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const open = (id: string | null) => setParams(id ? { deck: id } : {});

  return (
    <main className="pa-main pa-frame pa-builder">
      <header className="pa-page-head">
        <div>
          <h1 className="pa-page-title">Deck Builder</h1>
        </div>
      </header>
      <div className="pa-builder-layout">
        <DeckList
          decks={decks}
          failed={failed}
          openId={openId}
          onOpen={open}
          onRetry={refresh}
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
          <DeckColumn key={openId} id={openId} onChanged={refresh} />
        ) : (
          <section className="pa-section pa-panel pa-builder-deck">
            <p className="pa-builder-empty">Open a deck, or make a new one.</p>
          </section>
        )}
      </div>
    </main>
  );
}

function DeckList({
  decks,
  failed,
  openId,
  onOpen,
  onRetry,
  onNew,
  onDelete,
}: {
  decks: WorkingSummary[] | null;
  failed: boolean;
  openId: string | null;
  onOpen: (id: string) => void;
  onRetry: () => Promise<void>;
  onNew: () => Promise<void>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const [asking, setAsking] = useState<string | null>(null);
  const [deleteFailed, setDeleteFailed] = useState(false);
  return (
    <section className="pa-section pa-panel pa-builder-list">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Your decks</h2>
        <button type="button" className="pa-btn pa-btn-main" onClick={() => void onNew()}>
          New deck
        </button>
      </div>
      {failed && <LoadFailed text="Your decks could not be loaded." onRetry={onRetry} />}
      {deleteFailed && (
        <p className="pa-builder-problem">That deck could not be deleted. Try again.</p>
      )}
      <ul className="pa-builder-decks">
        {(decks ?? []).map((deck) => (
          <li
            key={deck.workingDeckId}
            className={deck.workingDeckId === openId ? "pa-builder-open" : undefined}
          >
            {asking === deck.workingDeckId ? (
              <Ask
                ask={`Delete ${deck.displayName}?`}
                why="This can't be undone. A deck in Deck Depot stays."
                no="Keep deck"
                yes="Delete deck"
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
                  className="pa-btn pa-btn-quiet pa-builder-deck-name"
                  onClick={() => onOpen(deck.workingDeckId)}
                >
                  {deck.displayName}
                  <span>{deck.cards === 1 ? "1 card" : `${deck.cards} cards`}</span>
                </button>
                <button
                  type="button"
                  className="pa-btn pa-btn-danger"
                  onClick={() => setAsking(deck.workingDeckId)}
                >
                  Delete
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Same card, same printing, same part of the deck. */
const sameLine = (a: WorkingLine, b: WorkingLine) =>
  a.cardName.toLowerCase() === b.cardName.toLowerCase() &&
  (a.setCode ?? "").toLowerCase() === (b.setCode ?? "").toLowerCase() &&
  (a.collectorNumber ?? "") === (b.collectorNumber ?? "") &&
  Boolean(a.sideboard) === Boolean(b.sideboard);

type PutShown =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "done"; deckId: string }
  | { kind: "refused"; name: string; problems: string[] }
  | { kind: "failed"; message: string };

function DeckColumn({ id, onChanged }: { id: string; onChanged: () => Promise<void> }) {
  const [deck, setDeck] = useState<WorkingDeck | null>(null);
  const [missing, setMissing] = useState(false);
  const [save, setSave] = useState<SaveState>("saved");
  const [put, setPut] = useState<PutShown>({ kind: "idle" });
  const [choosing, setChoosing] = useState(false);
  // The list as the server last took it, and whether the page holds a newer one.
  const revision = useRef(0);
  const lines = useRef<WorkingLine[]>([]);
  const dirty = useRef(false);
  const inFlight = useRef<Promise<void> | null>(null);
  const timer = useRef<number | null>(null);

  const load = useCallback(async () => {
    const found = await getWorkingDeck(id);
    setMissing(found === null);
    if (!found) return;
    revision.current = found.revision;
    lines.current = found.lines;
    dirty.current = false;
    setDeck(found);
    setSave("saved");
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Send the newest list; again after a failure, until it is taken. */
  const flush = useCallback(async (): Promise<void> => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    if (inFlight.current) await inFlight.current;
    if (!dirty.current) return;
    const sent = lines.current;
    dirty.current = false;
    setSave("saving");
    const run = (async () => {
      const outcome = await saveLines(id, revision.current, sent);
      if (outcome.kind === "saved") {
        revision.current = outcome.revision;
        setDeck((d) =>
          d
            ? { ...d, revision: outcome.revision, changed: outcome.changed, waits: outcome.waits }
            : d,
        );
        if (!dirty.current) setSave("saved");
        // The list beside it shows the new card count.
        void onChanged();
      } else if (outcome.kind === "stale") {
        // Another tab saved later: its list wins, and is shown here.
        await load();
      } else {
        dirty.current = true;
        setSave("offline");
        timer.current = window.setTimeout(() => void flush(), RETRY_MS);
      }
    })();
    inFlight.current = run;
    await run;
    inFlight.current = null;
    if (dirty.current && timer.current === null)
      timer.current = window.setTimeout(() => void flush(), SAVE_AFTER_MS);
  }, [id, load, onChanged]);

  // Leaving the page saves what is not saved yet.
  useEffect(() => {
    const leave = () => {
      if (dirty.current) void saveLines(id, revision.current, lines.current, true);
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, [id]);

  const change = (next: WorkingLine[]) => {
    lines.current = next;
    dirty.current = true;
    setDeck((d) => (d ? { ...d, lines: next } : d));
    setPut({ kind: "idle" });
    if (save !== "offline") setSave("saving");
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), SAVE_AFTER_MS);
  };

  const step = (line: WorkingLine, by: number) =>
    change(
      lines.current
        .map((l) => (sameLine(l, line) ? { ...l, quantity: l.quantity + by } : l))
        .filter((l) => l.quantity > 0),
    );

  const add = (line: WorkingLine) =>
    change(
      lines.current.some((l) => sameLine(l, line))
        ? lines.current.map((l) => (sameLine(l, line) ? { ...l, quantity: l.quantity + 1 } : l))
        : [...lines.current, { ...line, quantity: 1, sideboard: false }],
    );

  const send = async (update: boolean, name: string | null) => {
    await flush();
    setPut({ kind: "checking" });
    const outcome = await putInDepot(id, update, name);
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

  if (missing)
    return (
      <section className="pa-section pa-panel pa-builder-deck">
        <p className="pa-builder-problem">That deck could not be opened.</p>
      </section>
    );
  if (!deck) return <section className="pa-section pa-panel pa-builder-deck" />;

  const main = deck.lines.filter((l) => !l.sideboard);
  const side = deck.lines.filter((l) => l.sideboard);
  const count = (ls: WorkingLine[]) => ls.reduce((n, l) => n + l.quantity, 0);
  const changed = changedLine(deck.changed);
  const waiting = deck.waits.length > 0;

  return (
    <section className="pa-section pa-panel pa-builder-deck">
      <p className="pa-builder-kicker">Working deck · {deck.origin ? "from Deck Depot" : "new"}</p>
      <DeckName
        deck={deck}
        onNamed={(displayName) => {
          setDeck({ ...deck, displayName });
          void onChanged();
        }}
      />
      <SavedLine state={save} />
      {changed && (
        <p className="pa-builder-changed">
          <span className="pa-builder-dot pa-builder-dot-gold" />
          {changed}
        </p>
      )}
      <Lines title={`Main deck (${count(main)})`} lines={main} onStep={step} />
      {side.length > 0 && <Lines title={`Sideboard (${count(side)})`} lines={side} onStep={step} />}
      <AddByName onAdd={add} />
      <div className="pa-builder-put">
        <button
          type="button"
          className="pa-btn pa-btn-main pa-btn-wide"
          disabled={waiting || put.kind === "checking"}
          onClick={() => {
            if (deck.origin) setChoosing(true);
            else void send(false, null);
          }}
        >
          {put.kind === "checking" && !choosing ? "Checking..." : "Put in Deck Depot"}
        </button>
        {waiting &&
          deck.waits.map((name) => (
            <p key={name} className="pa-builder-wait">
              Waits for the picture of {name}
            </p>
          ))}
        {put.kind === "done" && !choosing && (
          <p className="pa-builder-done">
            In Deck Depot · <Link to={`/decks?deck=${put.deckId}`}>Open it in Deck Depot</Link>
          </p>
        )}
        {put.kind === "refused" && !choosing && (
          <div className="pa-builder-refused">
            <p>{put.name} was not put in Deck Depot. It stays here, saved.</p>
            {put.problems.map((p) => (
              <p key={p} className="pa-builder-reason">
                {p}
              </p>
            ))}
          </div>
        )}
        {put.kind === "failed" && !choosing && <p className="pa-builder-reason">{put.message}</p>}
      </div>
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

function SavedLine({ state }: { state: SaveState }) {
  if (state === "offline")
    return (
      <p className="pa-builder-saved pa-builder-not-saved">
        Not saved: no connection, trying again
      </p>
    );
  return (
    <p className="pa-builder-saved">
      <span
        className={`pa-builder-dot ${state === "saved" ? "pa-builder-dot-green" : "pa-builder-dot-gold"}`}
      />
      {state === "saved" ? "Saved" : "Saving..."}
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
      <button
        type="button"
        className="pa-btn pa-btn-quiet pa-builder-name"
        onClick={() => {
          setName(deck.displayName);
          setEditing(true);
        }}
      >
        {deck.displayName}
      </button>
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
      <button type="submit" className="pa-btn pa-btn-main">
        Save name
      </button>
      <button type="button" className="pa-btn" onClick={() => setEditing(false)}>
        Cancel
      </button>
      {problem && (
        <p className="pa-builder-reason">
          {problem.message}
          {problem.suggestion && (
            <>
              {" "}
              <button
                type="button"
                className="pa-btn"
                onClick={() => void submit(problem.suggestion ?? "")}
              >
                Use “{problem.suggestion}”
              </button>
            </>
          )}
        </p>
      )}
    </form>
  );
}

function Lines({
  title,
  lines,
  onStep,
}: {
  title: string;
  lines: WorkingLine[];
  onStep: (line: WorkingLine, by: number) => void;
}) {
  return (
    <div className="pa-builder-lines">
      <h3>{title}</h3>
      <ul>
        {lines.map((line) => (
          <li key={`${line.cardName}|${line.setCode ?? ""}|${line.collectorNumber ?? ""}`}>
            <span className="pa-builder-qty">{line.quantity}</span>
            <span className="pa-builder-card">{line.cardName}</span>
            <span className="pa-builder-set">
              {[line.setCode, line.collectorNumber].filter(Boolean).join(" ")}
            </span>
            <button type="button" className="pa-btn pa-btn-sm" onClick={() => onStep(line, 1)}>
              +
            </button>
            <button type="button" className="pa-btn pa-btn-sm" onClick={() => onStep(line, -1)}>
              −
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AddByName({ onAdd }: { onAdd: (line: WorkingLine) => void }) {
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <form
      className="pa-builder-add"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        const wanted = name.trim();
        if (!wanted) return;
        void printingOf(wanted).then((line) => {
          if (!line) {
            setProblem("No card has that exact name.");
            return;
          }
          setProblem(null);
          setName("");
          onAdd(line);
        });
      }}
    >
      <input
        className="pa-input"
        value={name}
        placeholder="Add a card by its exact name"
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" className="pa-btn">
        Add
      </button>
      {problem && <p className="pa-builder-reason">{problem}</p>}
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
  onSend: (update: boolean, name: string | null) => Promise<Awaited<ReturnType<typeof putInDepot>>>;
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
          ? cardsChanged
            ? `${outcome.displayName} is updated in Deck Depot. Its record starts again at 0-0. Rooms that have it picked now have the new list.`
            : `${outcome.displayName} is updated in Deck Depot. Its record stays.`
          : `${outcome.displayName} is in Deck Depot, beside ${depotName}.`,
      );
    } else if (outcome.kind === "taken") {
      setName(outcome.suggestion);
      setProblem(`${outcome.message} “${outcome.suggestion}” is free.`);
    } else if (outcome.kind === "refused") {
      onClose();
    } else {
      setProblem(outcome.message);
    }
  };

  return (
    <div className="pa-builder-veil">
      <div className="pa-builder-choice">
        <h2>Put {depotName} in Deck Depot</h2>
        {done && result ? (
          <>
            <p className="pa-builder-choice-sub">{result}</p>
            <div className="pa-btn-row">
              <button type="button" className="pa-btn" onClick={onCancel}>
                Keep building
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
                ? `${deck.changed === 1 ? "1 card" : `${deck.changed} cards`} changed since it was put there.`
                : "Its cards are the same as when it was put there."}
            </p>
            <div className="pa-builder-choices">
              <label className={`pa-builder-pick${update ? " pa-builder-picked" : ""}`}>
                <input type="radio" name="put" checked={update} onChange={() => setUpdate(true)} />
                <strong>Update “{depotName}”</strong>
                <span>
                  The same deck in Deck Depot, with the new cards. Keeps its name, icon and who it
                  is shared with.
                </span>
              </label>
              <label className={`pa-builder-pick${update ? "" : " pa-builder-picked"}`}>
                <input
                  type="radio"
                  name="put"
                  checked={!update}
                  onChange={() => setUpdate(false)}
                />
                <strong>Add as a new deck</strong>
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
                  : `Only its name or icon changed, so updating ${depotName} keeps its record (${record}).`}
              </p>
            )}
            {problem && <p className="pa-builder-reason">{problem}</p>}
            {checking ? (
              <p className="pa-builder-checking">
                Checking {update ? depotName : name} (about 3 seconds)...
              </p>
            ) : (
              <div className="pa-btn-row">
                <button type="button" className="pa-btn" onClick={onCancel}>
                  Cancel
                </button>
                <button type="button" className="pa-btn pa-btn-main" onClick={() => void go()}>
                  {update ? `Update ${depotName}` : "Add as a new deck"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
