// Keeping a working deck: reading it, and saving its lines as they change, one
// save at a time, also when the page or the deck's tab is left.

import { useCallback, useEffect, useRef, useState } from "react";
import { getWorkingDeck, saveLines, type WorkingDeck, type WorkingLine } from "./workingDecks";
import { sameList, type Edit } from "./workingLines";

/** Saved about 2 s after the last change (the owner's choice). */
const SAVE_AFTER_MS = 2000;
/** A failed save is tried again this often until it works. */
const RETRY_MS = 3000;

/** A closed tab's last changes are tried this often in all: a minute's lost connection. */
const LEAVE_TRIES = 20;

export type SaveState = "saved" | "saving" | "offline" | "refused";

/**
 * Decks whose tab closed with changes still being saved: opened again, a deck
 * waits for them, so it never shows the list before them.
 */
const leaving = new Map<string, Promise<void>>();

/** The deck [id], kept saved. [onChanged] runs after each save, [onEdit] at each change to its lines. */
export function useDeckSaving(id: string, onChanged: () => Promise<void>, onEdit: () => void) {
  const [deck, setDeck] = useState<WorkingDeck | null>(null);
  const [missing, setMissing] = useState(false);
  const [save, setSave] = useState<SaveState>("saved");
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
      } else if (outcome.kind === "refused") {
        // The server refused the list itself (not a connection hiccup):
        // retrying the same list would loop for ever. Stop and say so.
        dirty.current = false;
        unanswered.current = [];
        setSave("refused");
        return true;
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
    onEdit();
    setSave((now) => (now === "offline" ? now : "saving"));
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), SAVE_AFTER_MS);
  };

  /** The lines as they are at this moment, for a change that waited for an answer. */
  const newest = () => lines.current;

  return { deck, setDeck, missing, unread, save, read, load, flush, change, newest };
}
