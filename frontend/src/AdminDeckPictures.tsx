// Admin, Cards and Pictures: the Deck Pictures panel -- spec 0289 (Canvas 90,
// Decision 167; the report lists every deck, q1 B). Check, read, replace, and
// the old pictures put back or deleted, each asked once more.

import { useCallback, useEffect, useRef, useState } from "react";
import { Ask } from "./Ask";
import { LoadFailed } from "./LoadState";
import {
  deckPictureWords,
  fetchDeckPictures,
  pressDeckPictures,
  type DeckPicturePress,
  type DeckPicturesState,
} from "./deckPictures";
import { percentWords } from "./pictureCopy";

const WORKING_MS = 3_000;
const IDLE_MS = 30_000;

export function DeckPicturesPanel() {
  const [state, setState] = useState<DeckPicturesState | null>(null);
  const [failed, setFailed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [pressed, setPressed] = useState<DeckPicturePress | null>(null);
  const [asking, setAsking] = useState<"put-back" | "delete-old" | null>(null);
  const asked = useRef<HTMLButtonElement | null>(null);

  const read = useCallback(async () => {
    const fresh = await fetchDeckPictures();
    setFailed(fresh === null);
    if (fresh) setState(fresh);
  }, []);

  const working = state?.state === "WORKING";
  useEffect(() => {
    void read();
    const timer = window.setInterval(
      () => {
        if (!document.hidden) void read();
      },
      working ? WORKING_MS : IDLE_MS,
    );
    return () => window.clearInterval(timer);
  }, [read, working]);

  const press = async (what: DeckPicturePress) => {
    setAsking(null);
    setPressed(what);
    setProblem(null);
    const result = await pressDeckPictures(what);
    setPressed(null);
    if (result.ok) {
      setState(result.state);
    } else {
      setProblem(result.message);
      void read();
    }
  };

  const button = (what: DeckPicturePress, words: string, gold = false) => (
    <button
      type="button"
      className={`pa-btn pa-btn-sm${gold ? " pa-btn-main" : ""}`}
      disabled={pressed !== null || (what !== "stop" && !state?.ready)}
      onClick={() => void press(what)}
    >
      {words}
    </button>
  );
  const asks = (what: "put-back" | "delete-old", words: string) => (
    <button
      type="button"
      className="pa-btn pa-btn-sm"
      disabled={pressed !== null}
      onClick={(event) => {
        asked.current = event.currentTarget;
        setAsking(what);
      }}
    >
      {words}
    </button>
  );

  const words = state && deckPictureWords(state, new Date());
  const old = state?.oldBytes != null;
  return (
    <section className="pa-admin-panel pa-admin-pictures pa-admin-deck-pictures">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Deck Pictures</h2>
        {words && (
          <span
            className={
              words.tone === "plain"
                ? "pa-status-word"
                : `pa-status-word pa-status-word-${words.tone}`
            }
          >
            {words.word}
          </span>
        )}
        <span className="pa-admin-pictures-gap" />
        {state?.state === "NEW" &&
          button("check", pressed === "check" ? "Checking…" : "Check the Decks", true)}
        {working && button("stop", "Stop")}
        {state?.state === "STOPPED" && button("start", "Carry On", true)}
      </div>
      <div className="pa-admin-pictures-body">
        {!state &&
          (failed ? (
            <LoadFailed text="The decks' pictures could not be read." onRetry={read} />
          ) : (
            <p className="pa-admin-pictures-next">Reading the decks…</p>
          ))}
        {words && <p className="pa-admin-pictures-line">{words.line}</p>}
        {words?.percent != null && (
          <div className="pa-picture-progress">
            <div className={`pa-picture-bar pa-picture-bar-${working ? "gold" : "grey"}`}>
              <span style={{ width: `${words.percent.toFixed(1)}%` }} />
            </div>
            <span className="pa-picture-percent">{percentWords(words.percent)}</span>
          </div>
        )}
        {words?.notes.map((note) => (
          <p key={note} className="pa-admin-pictures-next">
            {note}
          </p>
        ))}
        {problem && (
          <p className="pa-notice pa-notice-bad pa-admin-pictures-line">
            <span className="pa-notice-mark" />
            <span className="pa-notice-text">{problem}</span>
          </p>
        )}
        {state && state.state !== "NEW" && <Report state={state} />}
        {asking === "put-back" && (
          <Ask
            ask="Put the old pictures back?"
            why="Every deck gets the pictures and printings it had before."
            no="Keep the Sharp Ones"
            yes="Put Them Back"
            back={asked}
            onNo={() => setAsking(null)}
            onYes={() => void press("put-back")}
          />
        )}
        {asking === "delete-old" && (
          <Ask
            ask="Delete the old pictures?"
            why="They can't be put back after this. The space is free again within about a month."
            no="Keep Them"
            yes="Delete Them"
            back={asked}
            onNo={() => setAsking(null)}
            onYes={() => void press("delete-old")}
          />
        )}
        {!asking && state && (
          <div className="pa-btn-row">
            {state.state === "CHECKED" && (
              <>
                {button("start", "Replace the Pictures", true)}
                {button("check", pressed === "check" ? "Checking…" : "Check Again")}
              </>
            )}
            {old &&
              (state.state === "DONE" || state.state === "STOPPED") &&
              asks("put-back", "Put the Old Pictures Back")}
            {old && state.state === "DONE" && asks("delete-old", "Delete the Old Pictures")}
          </div>
        )}
      </div>
    </section>
  );
}

/** Canvas 90 q1 B: every deck, with what to know about it. */
function Report({ state }: { state: DeckPicturesState }) {
  return (
    <div className="pa-deck-pictures-report">
      <div className="pa-admin-table-head">
        <span>Deck</span>
        <span>Player</span>
        <span>New Pictures</span>
        <span>To Know</span>
      </div>
      {state.decks.map((deck, i) => (
        <div className="pa-deck-pictures-row" key={i}>
          <span className="pa-name">{deck.name}</span>
          <span className="pa-name">{deck.player}</span>
          <span>
            {deck.replaced} of {deck.pictures}
          </span>
          <span>
            {deck.notes.map((note) => (
              <span className="pa-deck-pictures-note" key={note}>
                {note}
              </span>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}
