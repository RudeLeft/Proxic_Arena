// The From a list window (the owner's choice). From a list in Your decks opens it: the new deck's name, a big
// box for the list, the live reading beside it, Upload a .txt file, and
// Make the deck, which always makes a new deck. A .txt file dropped on
// the box is read as Upload reads it. Each line that names no card is
// marked red on its line in the box, each swapped printing gold.

import { useEffect, useRef, useState, type DragEvent } from "react";
import { Mark, Problem } from "./BuilderDeckLines";
import { BuilderWindow } from "./BuilderWindow";
import { useKeepsTyping } from "../ui/useKeepsTyping";
import { LoadFailed } from "../ui/LoadState";
import { counted } from "../base/words";
import {
  PASTED_DECK,
  counts,
  deckLines,
  isTextFile,
  listFileText,
  printingName,
  readList,
  type ReadList,
} from "./decklists";
import {
  deleteWorkingDeck,
  COMMANDER,
  newWorkingDeck,
  renameWorkingDeck,
  saveFormat,
  saveLines,
} from "./workingDecks";

/** Read again this long after typing stops. */
const READ_AFTER_MS = 300;
const NOT_TEXT = "That isn't a .txt decklist.";
/** A 100-card list is about 3 KB. */
const MOST_BYTES = 1_000_000;
const TOO_BIG = "That file is too big for a deck list. The most is 1 MB.";
const NOT_MADE = "The deck could not be made just now. Try again.";

type Reading =
  | { kind: "empty" }
  | { kind: "reading" }
  | { kind: "read"; of: string; list: ReadList }
  | { kind: "too-long"; message: string }
  | { kind: "failed" };

export function BuilderFromList({
  onMade,
  onClose,
}: {
  onMade: (workingDeckId: string) => void | Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(PASTED_DECK);
  const [nameTyped, setNameTyped] = useState(false);
  const [text, setText] = useState("");
  const [reading, setReading] = useState<Reading>({ kind: "empty" });
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const asked = useRef(0);
  const box = useRef<HTMLTextAreaElement | null>(null);
  const marks = useRef<HTMLDivElement | null>(null);
  const file = useRef<HTMLInputElement | null>(null);

  // The live reading: 300 ms after typing stops, at once for a file; the newest answer wins.
  useEffect(() => {
    const ask = ++asked.current;
    if (!text.trim()) {
      setReading({ kind: "empty" });
      return;
    }
    // What was read stays until the new answer.
    setReading((was) => (was.kind === "read" ? was : { kind: "reading" }));
    const timer = setTimeout(
      () => {
        void readList(text).then((outcome) => {
          if (ask !== asked.current) return;
          setReading(
            outcome.kind === "read" ? { kind: "read", of: text, list: outcome.list } : outcome,
          );
        });
      },
      now ? 0 : READ_AFTER_MS,
    );
    return () => clearTimeout(timer);
  }, [text, attempt, now]);

  const typing = useKeepsTyping(text.trim() !== "", "List", onClose);
  const list = reading.kind === "read" ? reading.list : null;
  /** The reading of the text on show; none while an earlier one still shows. */
  const current = reading.kind === "read" && reading.of === text ? reading.list : null;
  useEffect(() => {
    if (!nameTyped && list) setName(list.name ?? PASTED_DECK);
  }, [list, nameTyped]);

  const type = (value: string, atOnce = false) => {
    setNow(atOnce);
    setText(value);
  };

  const takeFile = async (picked: File | undefined) => {
    if (!picked) return;
    if (!isTextFile(picked)) {
      setSaid(NOT_TEXT);
      return;
    }
    if (picked.size > MOST_BYTES) {
      setSaid(TOO_BIG);
      return;
    }
    setSaid(null);
    // The box holds a line break as one character, as a paste does.
    type(listFileText(new Uint8Array(await picked.arrayBuffer())).replace(/\r\n?/g, "\n"), true);
  };

  const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");

  const make = async () => {
    if (!current) return;
    // A list that names a commander is a Commander deck, whatever else it says.
    const format = current.lines.some((l) => l.board === "commander")
      ? COMMANDER
      : current.format?.key;
    setMaking(true);
    setSaid(null);
    const made = await newWorkingDeck();
    if (!made) {
      setMaking(false);
      setSaid(NOT_MADE);
      return;
    }
    const named = await renameWorkingDeck(made.workingDeckId, name.trim());
    const saved =
      named.kind === "named"
        ? await saveLines(made.workingDeckId, made.revision, deckLines(current))
        : null;
    if (saved?.kind === "saved" && (!format || (await saveFormat(made.workingDeckId, format)))) {
      await onMade(made.workingDeckId);
      return;
    }
    await deleteWorkingDeck(made.workingDeckId);
    setMaking(false);
    if (named.kind === "taken") setSaid(`${named.message} Try "${named.suggestion}".`);
    else if (named.kind === "refused") setSaid(named.message);
    else setSaid(NOT_MADE);
  };

  const found = list ? counts(list) : null;
  const red = new Set(list?.notFound.map((m) => m.line) ?? []);
  const gold = new Set(list?.lines.filter((l) => l.swappedFrom).map((l) => l.line) ?? []);
  const swaps = list?.lines.filter((l) => l.swappedFrom) ?? [];
  const leaders = list?.lines.filter((l) => l.board === "commander") ?? [];
  const rows = text.split("\n");

  return (
    <BuilderWindow
      title="New Deck from a List"
      look="pa-db-list-window"
      first={box}
      asks
      onClose={making ? undefined : typing.escape}
    >
      <div className="pa-db-list-body">
        <div className="pa-db-list-left">
          <label className="pa-db-list-label">
            Deck Name
            <input
              className="pa-input"
              value={name}
              maxLength={80}
              onChange={(event) => {
                setNameTyped(true);
                setName(event.target.value);
              }}
            />
          </label>
          <label className="pa-db-list-label" htmlFor="pa-db-list-box">
            The List
          </label>
          <div
            className={`pa-db-list-box${dragging ? " pa-db-list-dragging" : ""}`}
            onDragOver={(event) => {
              if (!hasFiles(event)) return;
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null))
                setDragging(false);
            }}
            onDrop={(event) => {
              if (!hasFiles(event)) return;
              event.preventDefault();
              setDragging(false);
              void takeFile(event.dataTransfer.files[0]);
            }}
          >
            <div className="pa-db-list-marks" ref={marks}>
              {rows.map((row, i) => (
                <div
                  key={i}
                  className={
                    red.has(i) ? "pa-db-list-red" : gold.has(i) ? "pa-db-list-gold" : undefined
                  }
                >
                  {row || " "}
                </div>
              ))}
            </div>
            <textarea
              id="pa-db-list-box"
              ref={box}
              className="pa-db-list-text"
              value={text}
              wrap="off"
              spellCheck={false}
              onChange={(event) => type(event.target.value)}
              onScroll={(event) => {
                marks.current?.scrollTo(
                  event.currentTarget.scrollLeft,
                  event.currentTarget.scrollTop,
                );
              }}
            />
            {dragging && <p className="pa-db-list-drop">Drop the .txt file here</p>}
          </div>
        </div>
        <div className="pa-db-list-read">
          <h3 className="pa-db-list-label">What Was Read</h3>
          {reading.kind === "empty" && (
            <p className="pa-db-list-quiet">
              Paste a list into the box, or upload a .txt file. It is read as you go.
            </p>
          )}
          {reading.kind === "reading" && <p className="pa-db-list-quiet">Reading the list…</p>}
          {reading.kind === "too-long" && <Problem>{reading.message}</Problem>}
          {reading.kind === "failed" && (
            <LoadFailed
              text="The list could not be read just now."
              onRetry={() => setAttempt((n) => n + 1)}
            />
          )}
          {list && found && (
            <>
              <p className="pa-db-list-counts">
                <span>
                  <b className={found.main < found.mainAsked ? "pa-db-list-short" : undefined}>
                    {found.main}
                  </b>{" "}
                  of {found.mainAsked} main-deck cards found
                </span>
                {found.sideAsked > 0 && (
                  <span>
                    <b className={found.side < found.sideAsked ? "pa-db-list-short" : undefined}>
                      {found.side}
                    </b>{" "}
                    of {found.sideAsked} sideboard cards found
                  </span>
                )}
                {leaders.length > 0 && (
                  <span>
                    Commander: <b>{leaders.map((l) => l.printing.name).join(" and ")}</b>
                  </span>
                )}
                {list.format && leaders.length === 0 && (
                  <span>
                    Format: <b>{list.format.name}</b>
                  </span>
                )}
              </p>
              {list.notFound.length > 0 && (
                <section className="pa-db-list-part">
                  <h4 className="pa-db-list-part-head pa-db-list-part-red">
                    <Mark stops small />
                    No Card Found · {counted(list.notFound.length, "line")}
                  </h4>
                  {list.notFound.map((m) => (
                    <div key={m.line} className="pa-db-list-item">
                      <p>
                        <code>{m.text}</code>: no card by this name
                      </p>
                      <p className="pa-db-list-why">
                        Fix the spelling in the box and it is read again. Left as it is,{" "}
                        {m.quantity === 1 ? "this card stays" : `these ${m.quantity} cards stay`}{" "}
                        out of the deck.
                      </p>
                    </div>
                  ))}
                </section>
              )}
              {swaps.length > 0 && (
                <section className="pa-db-list-part">
                  <h4 className="pa-db-list-part-head pa-db-list-part-gold">
                    <Mark stops={false} small />
                    Swapped for a Printing with a Picture · {counted(swaps.length, "line")}
                  </h4>
                  {swaps.map((l) => (
                    <div key={l.line} className="pa-db-list-item">
                      <p>
                        {printingName(l.swappedFrom!)} has no picture: using{" "}
                        {printingName(l.printing)}
                      </p>
                    </div>
                  ))}
                </section>
              )}
              {list.skipped.length > 0 && (
                <section className="pa-db-list-part">
                  <h4 className="pa-db-list-part-head">
                    Not Read · {counted(list.skipped.length, "section")}
                  </h4>
                  {list.skipped.map((s) => (
                    <div key={s.line} className="pa-db-list-item">
                      <p>
                        {s.heading}: {counted(s.lines, "line")} not read
                      </p>
                    </div>
                  ))}
                </section>
              )}
              {list.lines.length > 0 ? (
                <p className="pa-db-list-quiet">
                  {list.notFound.length + swaps.length > 0
                    ? "Every other line found its printing."
                    : "Every line found its printing."}
                </p>
              ) : (
                <p className="pa-db-list-quiet">No line names a card yet.</p>
              )}
            </>
          )}
        </div>
      </div>
      <div className="pa-db-list-foot">
        <button type="button" className="pa-btn" onClick={() => file.current?.click()}>
          Upload a .txt File
        </button>
        <input
          ref={file}
          type="file"
          accept=".txt,text/plain"
          hidden
          onChange={(event) => {
            void takeFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <div className="pa-db-list-hint">
          {said ? (
            <Problem>{said}</Problem>
          ) : (
            "Lines starting with // are skipped, except a first line naming the deck."
          )}
        </div>
        <button type="button" className="pa-btn" disabled={making} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="pa-btn pa-btn-main"
          disabled={making || !current || current.lines.length === 0 || !name.trim()}
          onClick={() => void make()}
        >
          {making ? "Making the Deck…" : "Make the Deck"}
        </button>
      </div>
      {typing.question}
    </BuilderWindow>
  );
}
