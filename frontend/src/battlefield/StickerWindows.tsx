// Spec 0218 (Phase 12 Decision 92, Canvas 39) -- Unfinity's sticker
// questions, each in the standard window beside the card asking:
//
//   - Q1 A, which sticker: the player's three sheets laid out as on paper.
//     A sticker the game offers glows and is one click; a used one says
//     "used"; any other is dimmed, and pointing at it says the game's reason
//     ("Needs 5 tickets. You have 3."). "Don't put a sticker" only when the
//     card says "may" (the question is not mandatory);
//   - Q2 A, where a name sticker's word goes: each finished name a button.
//
// Spec 0250 -- the same sheets to look at, with nothing to choose, from the
// Stickers row on a plate (PlateRows.tsx PlateSheets). Every fact is
// the game's, in `decision.arrange` (stickers, stickerName); the answers are
// always the game's own options, by id (UI-001: nothing worked out here).

import { useState } from "react";
import { noteAttrs } from "./ControlNote";
import type { StickerLayout, WindowSticker } from "../match";
import { Bubble } from "./GameWindow";
import { CountPicture } from "./playerMarks";
import { PassButton, Picture, beingCast, sourceOf, type Common } from "./QuestionWindows";

/** The order the stickers sit on a paper sheet: names, art, abilities, sizes. */
const PAPER = ["name", "art", "ability", "pt"] as const;

/** One sticker's face: its word, its size, its ability, or "art". */
export function stickerFace(st: WindowSticker): string {
  switch (st.kind) {
    case "name":
      return st.word ?? "";
    case "pt":
      return `${st.power ?? "?"}/${st.toughness ?? "?"}`;
    case "ability":
      return (st.text ?? "").replace(/[.\s]+$/, "");
    case "art":
      return "art";
  }
}

/** The words a button is read by: "Minotaur, name sticker", "5/4, size sticker, 3 tickets". */
export function stickerLabel(st: WindowSticker, free: boolean): string {
  const kind = st.kind === "pt" ? "size" : st.kind;
  const cost =
    !free && st.tickets ? `, ${st.tickets} ${st.tickets === 1 ? "ticket" : "tickets"}` : "";
  const state = st.option ? "" : st.used ? ", used" : st.why ? `, ${st.why}` : "";
  return `${stickerFace(st)}, ${kind} sticker${cost}${state}`;
}

/** The ticket cost under a sticker, as the paper shows it: one ticket picture each. */
function Tickets({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="gs-sticker-tickets" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <CountPicture key={i} kind="ticket" className="gs-sticker-ticket" />
      ))}
    </span>
  );
}

/** "You have 3 tickets." -- the chooser's own count, with the ticket picture. */
function TicketCount({ n }: { n: number }) {
  return (
    <>
      You have <b>{n}</b>
      <CountPicture kind="ticket" className="gs-sticker-ticket" />
      {n === 1 ? " ticket" : " tickets"}.
    </>
  );
}

/** The sticker window's width: 800 at 1920x1080, never more than half the table. */
export function stickerWindowWidth(geometry: Common["geometry"]): number {
  return Math.min(800, geometry.play.w * 0.5);
}

/**
 * The sheets as on paper. With [pick] (the question), a sticker the game
 * offers is one click; without it they are only looked at, the used ones marked.
 */
export function StickerSheets({
  sheets,
  pick,
}: {
  sheets: readonly { name: string; stickers: readonly WindowSticker[] }[];
  pick?: {
    busy: boolean;
    free: boolean;
    onSay: (why: string | null) => void;
    onAnswer: (option: string) => void;
  };
}) {
  return (
    <div className="gs-sticker-sheets" data-sticker-sheets="">
      {sheets.map((sheet) => (
        <section key={sheet.name} className="gs-sticker-sheet">
          <h4 className="gs-sticker-sheet-name">{sheet.name}</h4>
          {PAPER.map((kind) => {
            const row = sheet.stickers.filter((st) => st.kind === kind);
            if (row.length === 0) return null;
            return (
              <div key={kind} className={`gs-sticker-row gs-sticker-row-${kind}`}>
                {row.map((st, i) => {
                  const key = `${kind}:${st.slot ?? i}`;
                  const className = `gs-sticker gs-sticker-${kind}`;
                  const face = (
                    <>
                      <span className="gs-sticker-face">{stickerFace(st)}</span>
                      {!pick?.free && <Tickets n={st.tickets ?? 0} />}
                      {st.used && <span className="gs-sticker-used">used</span>}
                    </>
                  );
                  if (!pick)
                    return (
                      <span
                        key={key}
                        className={className}
                        data-sticker={st.used ? "used" : "look"}
                      >
                        {face}
                      </span>
                    );
                  const offered = !!st.option;
                  return (
                    <button
                      key={key}
                      type="button"
                      className={className}
                      data-sticker={offered ? "offered" : st.used ? "used" : "dimmed"}
                      disabled={pick.busy || !offered}
                      aria-label={stickerLabel(st, pick.free)}
                      {...(st.why
                        ? noteAttrs(st.used ? "Used" : "Not now", st.why)
                        : st.used
                          ? noteAttrs("Used", "This sticker is already on a card.")
                          : {})}
                      onPointerEnter={() => pick.onSay(st.why ?? null)}
                      onPointerLeave={() => pick.onSay(null)}
                      onFocus={() => pick.onSay(st.why ?? null)}
                      onClick={() => offered && pick.onAnswer(st.option!)}
                    >
                      {face}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

/** Q1 A -- the three sheets as on paper; one click on a glowing sticker answers. */
export function StickerWindow(props: Common) {
  const { decision, board, busy, artUrl, onAnswer } = props;
  const facts: StickerLayout = decision.arrange!.stickers!;
  const source = sourceOf(board, decision);
  const [said, setSaid] = useState<string | null>(null);
  const on = facts.targetName ?? "it";
  const title = "Choose a sticker";
  return (
    <Bubble
      anchor={props.anchor}
      geometry={props.geometry}
      label={title}
      from={source?.name ?? on}
      title={title}
      titleClass="gs-question-title"
      kind={decision.kind}
      // Canvas 39 Q1 A: the three sheets side by side, every word whole --
      // the widest window (its catch, as the owner was shown it).
      width={stickerWindowWidth(props.geometry)}
      picture={
        source && !beingCast(board, decision, source) ? (
          <Picture card={source} artUrl={artUrl} />
        ) : null
      }
      actions={
        !decision.mandatory ? (
          <PassButton word="Don't put a sticker" busy={busy} onPass={() => onAnswer(null)} />
        ) : null
      }
    >
      <p className="gs-win-prompt" data-sticker-prompt="">
        It goes on {on}. {facts.free ? "No tickets needed. " : ""}
        <TicketCount n={facts.tickets} />
      </p>
      <StickerSheets
        sheets={facts.sheets}
        pick={{ busy, free: facts.free, onSay: setSaid, onAnswer }}
      />
      <p className="gs-sticker-why" data-sticker-why="" aria-live="polite">
        {said ?? " "}
      </p>
    </Bubble>
  );
}

/** Q2 A -- where a name sticker's word goes: each finished name a button. */
export function StickerNameWindow(props: Common) {
  const { decision, board, busy, artUrl, onAnswer } = props;
  const word = decision.arrange?.stickerName?.word ?? "";
  const source = sourceOf(board, decision);
  const target = decision.arrange?.stickerName?.target;
  const card = target ? board.battlefield.find((c) => c.id === target) : undefined;
  const title = word ? `Where does "${word}" go?` : "Where does the word go?";
  return (
    <Bubble
      anchor={props.anchor}
      geometry={props.geometry}
      label={title}
      from={source?.name ?? card?.name ?? "A name sticker"}
      title={title}
      titleClass="gs-question-title"
      kind={decision.kind}
      picture={card ? <Picture card={card} artUrl={artUrl} /> : null}
      actions={null}
    >
      <p className="gs-win-prompt">Choose the card&apos;s new name.</p>
      <ul className="gs-win-list gs-sticker-names">
        {decision.options.map((option) => (
          <li key={option.actionId}>
            <button
              type="button"
              className="gs-option gs-sticker-newname"
              data-sticker-name=""
              disabled={busy}
              onClick={() => onAnswer(option.actionId)}
            >
              {option.label ?? option.actionId}
            </button>
          </li>
        ))}
      </ul>
    </Bubble>
  );
}
