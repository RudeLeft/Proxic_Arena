// The print window -- spec 0279 (Phase 13 step 9, Decision 155, Canvas 81).
// Print proxies on the Deck Builder's open deck and on a deck's Deck Depot
// page opens it (Q1 A), in the printings window's frame, 1000 wide (Q2 A):
// the line on paper and printing, three ticks with their proxies, the pages
// drawn beside them and recounted on every tick, Cancel and Make the PDF.
// A printing with no picture is a red block at its top with that card's
// pictured printings (Q4 A); Make the PDF stays off while one is left.
// Make the PDF turns it into the progress, two named steps under a gold bar,
// then the finished PDF with Download PDF and Open in a new tab (Q5 A).
// Closing the window, whichever way, stops a job still running.

import { useEffect, useRef, useState } from "react";
import { Mark } from "./BuilderDeckLines";
import { BuilderWindow } from "./BuilderWindow";
import { CardPicture } from "../cards/cardPicture";
import { LoadFailed } from "../ui/LoadState";
import { pictureOf, printingsOf, type WindowPrinting } from "./printingPick";
import {
  cancelPrint,
  layoutOf,
  pdfUrl,
  printJob,
  printPlan,
  saveDepotPrinting,
  startPrint,
  type NoPicture,
  type PrintJob,
  type PrintPlan,
  type PrintSource,
  type PrintSwap,
  type SheetLayout,
  type Ticks,
} from "./proxyPrint";
import { andList, counted } from "../base/words";

/** How often the window asks how the job is getting on. */
const POLL_MS = 400;
const PER_PAGE = 9;
const NOT_MADE = "The PDF could not be made. Try again.";

/** A picked printing, as the deck's line takes it. */
export interface PickedPrinting {
  setCode: string;
  collectorNumber: string;
}

export function PrintProxies({
  source,
  deckName,
  onReprint,
  onClose,
}: {
  /** The open working deck with its lines as the page holds them, or a Deck Depot deck (its swaps start empty). */
  source: PrintSource;
  deckName: string;
  /** Deck Builder: a printing picked for a card with no picture goes into the working deck's own save. */
  onReprint?: (card: NoPicture, picked: PickedPrinting) => void;
  onClose: () => void;
}) {
  const [swaps, setSwaps] = useState<PrintSwap[]>([]);
  const [plan, setPlan] = useState<PrintPlan | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [ticks, setTicks] = useState<Ticks>({ main: true, side: true, brought: true });
  const [job, setJob] = useState<PrintJob | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [starting, setStarting] = useState(false);
  const running = useRef<string | null>(null);
  const closed = useRef(false);

  const asked: PrintSource = "deckId" in source ? { deckId: source.deckId, swaps } : source;
  const key = JSON.stringify(asked);
  useEffect(() => {
    let current = true;
    void printPlan(JSON.parse(key) as PrintSource).then((found) => {
      if (!current) return;
      setFailed(found === null);
      if (found) setPlan(found);
    });
    return () => {
      current = false;
    };
  }, [key, attempt]);

  // The job, asked after until it ends.
  const jobId = job?.jobId;
  const busy = job?.stage === "PICTURES" || job?.stage === "LAYOUT";
  useEffect(() => {
    if (!jobId || !busy) return;
    const timer = window.setInterval(() => {
      void printJob(jobId).then((now) => {
        if (!now || running.current !== jobId) return;
        if (now === "gone") {
          running.current = null;
          setJob(null);
          setProblem(NOT_MADE);
          return;
        }
        if (now.stage === "FAILED" || now.stage === "CANCELLED") {
          running.current = null;
          setJob(null);
          if (now.stage === "FAILED") setProblem(now.problem ?? NOT_MADE);
          return;
        }
        if (now.stage === "READY") running.current = null;
        setJob(now);
      });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [jobId, busy]);

  // Closing the window stops a job still running, or one only just asked for (make).
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      if (running.current) void cancelPrint(running.current);
    };
  }, []);

  const close = () => {
    if (running.current) void cancelPrint(running.current);
    running.current = null;
    onClose();
  };

  const make = async () => {
    setProblem(null);
    setStarting(true);
    const started = await startPrint(asked, ticks);
    setStarting(false);
    if ("problem" in started) {
      setProblem(started.problem);
      return;
    }
    if (closed.current) {
      void cancelPrint(started.job.jobId);
      return;
    }
    running.current = started.job.jobId;
    setJob(started.job);
  };

  const stop = () => {
    if (running.current) void cancelPrint(running.current);
    running.current = null;
    setJob(null);
  };

  const pick = async (card: NoPicture, printing: WindowPrinting) => {
    setProblem(null);
    const picked = { setCode: printing.set.toUpperCase(), collectorNumber: printing.number };
    if (!("deckId" in source)) {
      onReprint?.(card, picked);
      return;
    }
    const swap: PrintSwap = {
      cardName: card.cardName,
      fromSet: card.setCode,
      fromNumber: card.collectorNumber,
      ...picked,
    };
    const saved = await saveDepotPrinting(source.deckId, swap);
    if (saved === "saved") setAttempt((n) => n + 1);
    else if (saved === "notOwner") {
      setSwaps((now) => [...now, swap]);
      setNotes((now) => [
        ...now,
        `${card.cardName}: used for this PDF only. Only the deck's owner can change its printing.`,
      ]);
    } else setProblem(saved.problem);
  };

  const ready = job?.stage === "READY";
  const height = busy ? "pa-print-short" : ready ? "pa-print-done" : "";
  return (
    <BuilderWindow
      title={`Print Proxies: ${plan?.deckName ?? deckName}`}
      look={`pa-print-window ${height}`}
      onClose={close}
    >
      {job && busy && <Progress job={job} onCancel={stop} />}
      {job && ready && <Ready job={job} onClose={close} />}
      {!job && failed && (
        <LoadFailed
          text="The deck could not be read for printing."
          onRetry={() => setAttempt((n) => n + 1)}
        />
      )}
      {!job && !failed && !plan && <p className="pa-db-window-empty">Reading the deck…</p>}
      {!job && plan && (
        <Choose
          plan={plan}
          ticks={ticks}
          onTicks={setTicks}
          onPick={(card, printing) => void pick(card, printing)}
          notes={notes}
          problem={problem}
          starting={starting}
          onCancel={close}
          onMake={() => void make()}
        />
      )}
    </BuilderWindow>
  );
}

function Choose({
  plan,
  ticks,
  onTicks,
  onPick,
  notes,
  problem,
  starting,
  onCancel,
  onMake,
}: {
  plan: PrintPlan;
  ticks: Ticks;
  onTicks: (ticks: Ticks) => void;
  onPick: (card: NoPicture, printing: WindowPrinting) => void;
  notes: string[];
  problem: string | null;
  /** The job is asked for and not answered yet. */
  starting: boolean;
  onCancel: () => void;
  onMake: () => void;
}) {
  const layout = layoutOf(plan, ticks);
  const withBrought = layoutOf(plan, { ...ticks, brought: true });
  const waiting = plan.noPicture.filter((n) => n.canPick);
  const nothing = !layout || layout.pages.length === 0;
  const blocked = waiting.length > 0;
  const inBlocks = new Set(plan.noPicture.map((n) => n.cardName));
  const others = plan.leftOut.filter((l) => !inBlocks.has(l.name));
  const footer = blocked
    ? `Pick a printing for ${andList(waiting.map((w) => w.cardName))} first.`
    : nothing
      ? "Nothing is ticked to print."
      : problem;
  return (
    <>
      <div className="pa-print-body">
        <p className="pa-print-intro">
          9 cards a page on US Letter paper, each at real card size, 2.5 × 3.5 in. Print at 100%
          (Actual size) and cut along the thin borders.
        </p>
        {plan.noPicture.map((card) => (
          <NoPictureBlock
            key={`${card.cardName}|${card.setCode}|${card.collectorNumber}`}
            card={card}
            deckName={plan.deckName}
            onPick={(printing) => onPick(card, printing)}
          />
        ))}
        <div className="pa-print-columns">
          <div>
            <p className="pa-print-label">What Goes In</p>
            <Tick
              on={ticks.main}
              onFlip={() => onTicks({ ...ticks, main: !ticks.main })}
              title="Main Deck"
              proxies={plan.mainProxies}
              line={[
                `${counted(plan.mainCards, "card")}.`,
                ...plan.twoFaced.map(
                  (c) =>
                    `${c.name} has 2 faces, so its ${c.copies} ${c.copies === 1 ? "copy prints" : "copies print"} ${c.copies * 2}.`,
                ),
              ].join(" ")}
            />
            <Tick
              on={ticks.side && plan.sideProxies > 0}
              off={plan.sideProxies === 0}
              onFlip={() => onTicks({ ...ticks, side: !ticks.side })}
              title="Sideboard"
              proxies={plan.sideProxies}
              line={
                plan.sideCards.length > 0
                  ? `${plan.sideCards.map((c) => `${c.copies} ${c.name}`).join(", ")}.`
                  : "No sideboard."
              }
            />
            <Tick
              on={ticks.brought && plan.brought.length > 0}
              off={plan.brought.length === 0}
              onFlip={() => onTicks({ ...ticks, brought: !ticks.brought })}
              title="Brought with the Deck"
              proxies={
                withBrought
                  ? plan.brought.reduce((n, b, i) => n + (withBrought.tokens[i] ?? 0) * b.faces, 0)
                  : 0
              }
              line={broughtLine(plan, withBrought)}
            />
            {others.map((l) => (
              <p key={l.name} className="pa-print-note">
                <Mark stops small />
                {l.name} is left out of this PDF: {l.why}.
              </p>
            ))}
            {notes.map((n) => (
              <p key={n} className="pa-print-note">
                <Mark stops={false} small />
                {n}
              </p>
            ))}
          </div>
          <Pages layout={layout} />
        </div>
      </div>
      <div className="pa-db-list-foot pa-print-foot">
        <span className="pa-db-list-hint pa-print-hint">
          {footer && (blocked || problem) && <Mark stops small />}
          {footer}
        </span>
        <button type="button" className="pa-btn" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="pa-btn pa-btn-main"
          disabled={blocked || nothing || starting}
          onClick={onMake}
        >
          Make the PDF
        </button>
      </div>
    </>
  );
}

/** The Brought tick's line: each token or Role sheet, its copies and what makes it. */
function broughtLine(plan: PrintPlan, layout: SheetLayout | undefined): string {
  if (plan.brought.length === 0) return "Nothing is brought with this deck.";
  const counts = plan.brought.map((_, i) => layout?.tokens[i] ?? 1);
  const named = andList(plan.brought.map((b, i) => `${counts[i]} ${b.name} from ${b.makers}`));
  return counts.some((n) => n > 1)
    ? `${named}: one of each, then they fill the last page.`
    : `${named}.`;
}

function Tick({
  on,
  off = false,
  onFlip,
  title,
  line,
  proxies,
}: {
  on: boolean;
  off?: boolean;
  onFlip: () => void;
  title: string;
  line: string;
  proxies: number;
}) {
  return (
    <button type="button" className="pa-print-tick" disabled={off} onClick={onFlip}>
      <span className={`pa-print-box${on ? " pa-print-box-on" : ""}`}>{on ? "✓" : ""}</span>
      <span className="pa-print-tick-words">
        <b>{title}</b>
        <small>{line}</small>
      </span>
      <span className="pa-print-count">
        {proxies}
        <i>{proxies === 1 ? "proxy" : "proxies"}</i>
      </span>
    </button>
  );
}

/** The pages, each a small sheet colored by section, recounted on every tick. */
function Pages({ layout }: { layout: SheetLayout | undefined }) {
  const pages = layout?.pages ?? [];
  const cards = pages.reduce((n, p) => n + p[0] + p[1] + p[2], 0);
  const empty = pages.length * PER_PAGE - cards;
  return (
    <div>
      <p className="pa-print-label">The Pages</p>
      <p className="pa-print-pages-line">
        <b>{pages.length}</b>
        {pages.length === 1 ? "page" : "pages"} · {counted(cards, "card")} ·{" "}
        {empty === 0 ? "no empty places" : counted(empty, "empty place")}
      </p>
      <div className="pa-print-sheets">
        {pages.map((page, p) => {
          const kinds = [
            ...Array<string>(page[0]).fill("pa-print-main"),
            ...Array<string>(page[1]).fill("pa-print-side"),
            ...Array<string>(page[2]).fill("pa-print-brought"),
          ];
          return (
            <div key={p}>
              <div className="pa-print-sheet">
                {Array.from({ length: PER_PAGE }, (_, i) => (
                  <i key={i} className={kinds[i] ?? "pa-print-empty"} />
                ))}
              </div>
              <div className="pa-print-sheet-name">Page {p + 1}</div>
            </div>
          );
        })}
      </div>
      <p className="pa-print-key">
        <span>
          <i className="pa-print-main" />
          Main Deck
        </span>
        <span>
          <i className="pa-print-side" />
          Sideboard
        </span>
      </p>
      <p className="pa-print-key">
        <span>
          <i className="pa-print-brought" />
          Brought with the Deck
        </span>
      </p>
    </div>
  );
}

/** A card with no picture: its pictured printings, newest first; a click changes every copy. */
function NoPictureBlock({
  card,
  deckName,
  onPick,
}: {
  card: NoPicture;
  deckName: string;
  onPick: (printing: WindowPrinting) => void;
}) {
  const [printings, setPrintings] = useState<WindowPrinting[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!card.canPick) return;
    let current = true;
    void printingsOf(card.cardName).then((found) => {
      if (!current) return;
      setFailed(found === null);
      if (found) setPrintings(found.printings.filter((p) => p.hasPicture));
    });
    return () => {
      current = false;
    };
  }, [card, attempt]);
  const printing = card.setCode
    ? ` (${card.setCode} ${card.collectorNumber ?? ""})`.replace(" )", ")")
    : "";
  const copies = counted(card.copies, "copy", "copies");
  return (
    <div className="pa-print-block">
      <p className="pa-print-block-head">
        <Mark stops small />
        {card.canPick
          ? `${card.cardName}${printing} has no picture: pick a printing that has one`
          : `${card.cardName}${printing} has no picture, and no printing of it has a picture yet`}
      </p>
      <p className="pa-print-block-sub">
        {card.canPick
          ? `${copies} in the deck. The printing you click goes into ${deckName} for ${card.copies === 1 ? "it" : `all ${card.copies}`}, and the PDF can be made.`
          : `${copies} in the deck, left out of this PDF.`}
      </p>
      {card.canPick && (
        <div className="pa-print-tiles">
          {failed && (
            <LoadFailed
              text="The printings could not be loaded."
              onRetry={() => setAttempt((n) => n + 1)}
            />
          )}
          {!failed && printings === null && (
            <p className="pa-print-block-sub">Loading the printings…</p>
          )}
          {printings?.map((p) => (
            <button key={p.id} type="button" className="pa-print-tile" onClick={() => onPick(p)}>
              <span className="pa-print-tile-art">
                <CardPicture src={pictureOf(p.id, false)} lazy name={card.cardName} />
              </span>
              <span className="pa-print-tile-words">
                {p.set.toUpperCase()} {p.number}
                <small>{p.released?.slice(0, 4)}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Progress({ job, onCancel }: { job: PrintJob; onCancel: () => void }) {
  const pictures = job.stage === "PICTURES";
  const percent = job.total > 0 ? Math.round((job.done / job.total) * 100) : 0;
  const page = Math.min(job.pages, Math.max(1, Math.ceil(job.done / PER_PAGE)));
  return (
    <>
      <div className="pa-print-body">
        <p className="pa-print-stage">
          {pictures ? "Getting the card pictures" : "Laying out the pages"}
        </p>
        <p className="pa-print-stage-line">
          {pictures
            ? `${job.done} of ${counted(job.total, "picture")}${job.current ? ` · ${job.current}` : ""}`
            : `${job.done} of ${job.total} cards placed · page ${page} of ${job.pages}`}
        </p>
        <div className="pa-print-bar-row">
          <div className="pa-print-bar">
            <i style={{ width: `${percent}%` }} />
          </div>
          <span className="pa-print-percent">{percent}%</span>
        </div>
        <div className="pa-print-steps">
          <p className={`pa-print-step${pictures ? " pa-print-step-now" : ""}`}>
            <span
              className={`pa-print-step-mark ${pictures ? "pa-print-step-on" : "pa-print-step-done"}`}
            >
              {pictures ? "1" : "✓"}
            </span>
            Get the {counted(job.pictures, "card picture")} from Scryfall
          </p>
          <p className={`pa-print-step${pictures ? "" : " pa-print-step-now"}`}>
            <span className={`pa-print-step-mark${pictures ? "" : " pa-print-step-on"}`}>2</span>
            Lay out {counted(job.pages, "page")}, {counted(job.cards, "card")}
          </p>
        </div>
      </div>
      <div className="pa-db-list-foot pa-print-foot">
        <span className="pa-db-list-hint">Closing the window stops it too.</span>
        <button type="button" className="pa-btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </>
  );
}

function Ready({ job, onClose }: { job: PrintJob; onClose: () => void }) {
  const parts = [
    job.main > 0 ? `${job.main} main deck` : null,
    job.side > 0 ? `${job.side} sideboard` : null,
    job.brought > 0 ? counted(job.brought, "token") : null,
  ].filter(Boolean);
  return (
    <>
      <div className="pa-print-body">
        <p className="pa-print-ready">
          <span className="pa-print-ready-mark">✓</span>
          {job.fileName} is ready
        </p>
        <p className="pa-print-ready-line">
          {counted(job.pages, "page")}, {counted(job.cards, "card")}: {parts.join(", ")}. Kept until
          tomorrow&apos;s clean-up.
        </p>
        <p className="pa-print-ready-line">
          Print at 100% (Actual size), not Fit to page, so each card is 2.5 × 3.5 in.
        </p>
        {job.notFetched.length > 0 && (
          <p className="pa-print-ready-line pa-print-ready-bad">
            <Mark stops small />
            Scryfall did not give the picture of {andList(job.notFetched)}, so{" "}
            {job.notFetched.length === 1 ? "it is" : "they are"} left out of this PDF.
          </p>
        )}
      </div>
      <div className="pa-db-list-foot pa-print-foot">
        <span className="pa-db-list-hint" />
        <button type="button" className="pa-btn" onClick={onClose}>
          Close
        </button>
        <a className="pa-btn" href={pdfUrl(job.jobId, true)} target="_blank" rel="noreferrer">
          Open in a New Tab
        </a>
        <a className="pa-btn pa-btn-main" href={pdfUrl(job.jobId)} download={job.fileName}>
          Download PDF
        </a>
      </div>
    </>
  );
}
