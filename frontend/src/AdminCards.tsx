// The Admin page's "Cards and Pictures" section -- spec 0268 (P13-01;
// Canvas 73, Decision 144: its own section in the Server group, q1 A; the
// card list as one line plus Check now, q2 C), and the picture copy under it
// (spec 0270, q3 A).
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
import {
  fetchPictureCopy,
  percentWords,
  pictureLines,
  pressPictureCopy,
  sharePictureCopy,
  type PictureCopyState,
} from "./pictureCopy";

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
        <h2 className="pa-panel-title">Card List</h2>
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
            Check Now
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

/** How often the pictures panel re-reads itself while the copy runs, and otherwise. */
const COPYING_MS = 5_000;

/**
 * Spec 0270 (P13-02; Canvas 73 q3 A, Decision 147 q4 A) -- the picture copy
 * under the card list: one line of how far it has got with a bar, Stop /
 * Resume, the floor's red notice, and its three lines in full words.
 */
export function PicturesPanel() {
  const [state, setState] = useState<PictureCopyState | null>(null);
  const [failed, setFailed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const read = useCallback(async () => {
    const fresh = await fetchPictureCopy();
    setFailed(fresh === null);
    if (fresh) {
      setState(fresh);
      sharePictureCopy(fresh);
    }
  }, []);

  // Running, or about to (just resumed, or a retry due): read often.
  const copying =
    state?.running === true || (state?.on === true && !state.stoppedBy && state.done < state.total);
  useEffect(() => {
    void read();
    const timer = window.setInterval(
      () => {
        if (!document.hidden) void read();
      },
      copying ? COPYING_MS : IDLE_MS,
    );
    return () => window.clearInterval(timer);
  }, [read, copying]);

  const press = async (what: "stop" | "resume") => {
    setBusy(true);
    setProblem(null);
    const result = await pressPictureCopy(what);
    setBusy(false);
    if (result.ok) {
      setState(result.state);
      sharePictureCopy(result.state);
    } else {
      setProblem(result.message);
      void read();
    }
  };

  const lines = state ? pictureLines(state, new Date()) : null;
  return (
    <section className="pa-admin-panel pa-admin-pictures">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Card Pictures</h2>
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
        <span className="pa-admin-pictures-gap" />
        {lines?.button && (
          <button
            type="button"
            className={`pa-btn pa-btn-sm${lines.button === "Resume" ? " pa-btn-main" : ""}`}
            disabled={busy}
            onClick={() => void press(lines.button === "Stop" ? "stop" : "resume")}
          >
            {lines.button}
          </button>
        )}
      </div>
      <div className="pa-admin-pictures-body">
        {state === null &&
          (failed ? (
            <LoadFailed text="The picture copy's state could not be loaded." onRetry={read} />
          ) : (
            <p className="pa-admin-pictures-next">Reading the picture copy…</p>
          ))}
        {lines?.notice && (
          <p className="pa-notice pa-notice-bad pa-admin-pictures-line">
            <span className="pa-notice-mark" />
            <span className="pa-notice-text">{lines.notice}</span>
          </p>
        )}
        {lines && <p className="pa-admin-pictures-line">{lines.line}</p>}
        {lines?.bar && (
          <div className="pa-picture-progress">
            <div className={`pa-picture-bar pa-picture-bar-${lines.bar.tone}`}>
              <span style={{ width: `${lines.bar.percent.toFixed(1)}%` }} />
            </div>
            <span className="pa-picture-percent">{percentWords(lines.bar.percent)}</span>
          </div>
        )}
        {lines?.gap && <p className="pa-admin-pictures-next">{lines.gap}</p>}
        {lines?.quiet && <p className="pa-admin-pictures-next">{lines.quiet}</p>}
        {lines && lines.extras.length > 0 && (
          <div className="pa-picture-extras">
            {lines.extras.map((extra) => (
              <p key={extra} className="pa-admin-pictures-next">
                {extra}
              </p>
            ))}
          </div>
        )}
        {problem && (
          <p className="pa-notice pa-notice-bad pa-admin-pictures-line">
            <span className="pa-notice-mark" />
            <span className="pa-notice-text">{problem}</span>
          </p>
        )}
      </div>
    </section>
  );
}
