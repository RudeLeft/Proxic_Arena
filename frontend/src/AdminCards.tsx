// The Admin page's "Cards and Pictures" section -- spec 0268 (P13-01;
// Canvas 73, Decision 144: its own section in the Server group, q1 A; the
// card list as one line plus Check now, q2 C). For now it holds the card list
// only; the picture copy joins it with Phase 13's step 2.
//
// Each line stays on one line at 1920 x 1080 (owner: "make sure the lines
// dont awkwardly cut to a second line"); admin-cards.spec.ts measures it.

import { useCallback, useEffect, useState } from "react";
import { LoadFailed } from "./LoadState";
import {
  cardListLines,
  checkCardListNow,
  fetchCardList,
  shareCardList,
  type CardListState,
} from "./cardList";

/** How often the line re-reads itself while a check runs, and otherwise. */
const CHECKING_MS = 3_000;
const IDLE_MS = 30_000;

export function CardsPanel() {
  const [state, setState] = useState<CardListState | null>(null);
  const [failed, setFailed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const read = useCallback(async () => {
    const fresh = await fetchCardList();
    setFailed(fresh === null);
    if (fresh) {
      setState(fresh);
      shareCardList(fresh);
    }
  }, []);

  const checking = state?.updating === true;
  useEffect(() => {
    void read();
    const timer = window.setInterval(
      () => {
        if (!document.hidden) void read();
      },
      checking ? CHECKING_MS : IDLE_MS,
    );
    return () => window.clearInterval(timer);
  }, [read, checking]);

  const checkNow = async () => {
    setBusy(true);
    setProblem(null);
    const result = await checkCardListNow();
    setBusy(false);
    if (result.ok) {
      setState(result.state);
      shareCardList(result.state);
    } else {
      setProblem(result.message);
      void read();
    }
  };

  const lines = state ? cardListLines(state, new Date()) : null;
  return (
    <section className="pa-admin-panel pa-admin-cards">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Card list</h2>
        {lines && (
          <span
            className={
              lines.tone === "plain"
                ? "pa-status-word"
                : `pa-status-word pa-status-word-${lines.tone}`
            }
          >
            {lines.word}
          </span>
        )}
        <span className="pa-admin-cards-gap" />
        {state?.on !== false && (
          <button
            type="button"
            className={`pa-btn pa-btn-sm${lines?.failed ? " pa-btn-main" : ""}`}
            disabled={busy || !lines?.canCheck}
            onClick={() => void checkNow()}
          >
            Check now
          </button>
        )}
      </div>
      <div className="pa-admin-cards-body">
        {state === null &&
          (failed ? (
            <LoadFailed text="The card list's state could not be loaded." onRetry={read} />
          ) : (
            <p className="pa-admin-cards-next">Reading the card list…</p>
          ))}
        {lines &&
          (lines.failed ? (
            <p className="pa-notice pa-notice-bad pa-admin-cards-line">
              <span className="pa-notice-mark" />
              <span className="pa-notice-text">{lines.line}</span>
            </p>
          ) : (
            <p className="pa-admin-cards-line">{lines.line}</p>
          ))}
        {lines && <p className="pa-admin-cards-next">{lines.next}</p>}
        {problem && (
          <p className="pa-notice pa-notice-bad pa-admin-cards-line">
            <span className="pa-notice-mark" />
            <span className="pa-notice-text">{problem}</span>
          </p>
        )}
      </div>
    </section>
  );
}
