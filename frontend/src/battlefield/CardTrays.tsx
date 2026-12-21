// PHASE_09 group 3 (owner 2026-11-01, canvas
// https://claude.ai/artifact/YYJjyLHDPYwmv5cRyxCDSR) -- the trays where you
// handle cards nobody else sees, all in the W-00 tray from the bottom, the
// cards as pictures:
//
// W-07  putting cards back in order (Ponder, Sensei's Divining Top,
//       Impulse's rest): click them in the order they go -- a gold number
//       each; a numbered card clicked again is taken back, with the ones
//       after it. Ponder: "Shuffle instead". The bottom: "Any order".
//       Spec 0177 (Decision 42): the number is the gold gem, "2 of 3",
//       Start over, and the last card is clicked too.
// W-08  scry and surveil: two rows, top and bottom (or graveyard); a click
//       moves a card across; two or more on top are numbered in draw
//       order, "Sooner" moves one up. One window for the cards and their
//       order.
// W-09  choosing from a hidden zone (a search, the top few, another
//       player's hand): one picture per card with a count, lands last,
//       All / Spells / Lands for a mixed library (spec 0251: no search box); cards that can't be chosen
//       dimmed, with why.
// W-10  Fact or Fiction: the split (click a card to move it between the
//       piles) and the choice (the two piles, "Take this pile").
// (W-11's split "divided as you choose" and the damage tray are gone: spec
// 0177, Decision 38, deals them by clicking on the table -- dealing.ts.)
//
// Where the game asks one card at a time, the tray asks once and hands
// the page a plan (cardPlans.ts) that answers the rest.

import { useMemo, useRef, useState, type CSSProperties } from "react";
import type { Decision, Snapshot, SnapshotCard } from "../match";
import { Tray, WindowButton } from "./GameWindow";
import { capital, countWords, numberWord } from "../words";
import type { Geometry } from "./layout";
import { BigCard, PickedTile } from "./QuestionWindows";
import { payMarks, payWords } from "./payPicks";
import { doneOf, doneWords, pickGems } from "./choosing";
import { PickGem } from "./PickGem";
import { askedTitle } from "../matchText";
import {
  askingName,
  cardGroups,
  notOffered,
  orderSteps,
  placeWords,
  plainPrompt,
  rowSteps,
  splitSteps,
  type PlanStep,
} from "./cardPlans";

interface TrayProps {
  decision: Decision;
  board: Snapshot;
  geometry: Geometry;
  busy: boolean;
  artUrl: (art: string) => string;
  onAnswer: (actionId: string | null) => void;
  /** Answers for this question and the ones that follow from it. */
  onPlan: (steps: PlanStep[]) => void;
}

/** The cards a question shows, in its order, and which of them are still open. */
function cardsOf(decision: Decision) {
  const open = new Set(decision.options.map((o) => o.objectId).filter((id): id is string => !!id));
  return { cards: decision.looking, open };
}

function Tile({
  card,
  artUrl,
  num,
  many,
  caption,
  small,
  disabled,
  pressed,
  lit,
  label,
  onClick,
}: {
  card: SnapshotCard;
  artUrl: (art: string) => string;
  num?: number | null;
  many?: number;
  caption?: string | null;
  small?: boolean;
  disabled?: boolean;
  pressed?: boolean;
  /** Spec 0104 -- an offered card among dimmed ones: it breathes gold, the choosable look. */
  lit?: boolean;
  label?: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className={`gs-win-tile${small ? " gs-win-tile-small" : ""}${lit ? " gs-win-tile-lit" : ""}`}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={label ?? card.name}
      data-object-id={card.id}
      onClick={onClick}
    >
      {/* Spec 0177 (Decision 42) -- an order's number is the gold gem. */}
      {num != null && <PickGem n={num} />}
      {many != null && many > 1 && <span className="gs-win-tile-many">×{many}</span>}
      <BigCard card={card} artUrl={artUrl} small={small ?? false} />
      <span className="gs-win-tile-name">{card.name}</span>
      {caption && <span className="gs-win-tile-caption">{caption}</span>}
    </button>
  );
}

function MainButton({
  busy,
  disabled,
  onClick,
  children,
}: {
  busy: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <WindowButton look="main" disabled={busy || disabled} onClick={onClick}>
      {children}
    </WindowButton>
  );
}

function QuietButton({
  busy,
  onClick,
  children,
}: {
  busy: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <WindowButton look="quiet" disabled={busy} onClick={onClick}>
      {children}
    </WindowButton>
  );
}

/** Spec 0177 (Decisions 38, 41, 42) -- clears every number or point; Esc presses it. */
function StartOver({
  busy,
  disabled,
  onClick,
}: {
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <WindowButton look="quiet" data-key="esc" disabled={busy || disabled} onClick={onClick}>
      Start over
    </WindowButton>
  );
}

/** W-07 -- put cards in order: click them in the order they go. */
export function OrderCardsTray(props: TrayProps) {
  const { decision, board, busy, artUrl } = props;
  const { cards, open } = cardsOf(decision);
  const choosable = cards.filter((c) => open.has(c.id));
  const [numbered, setNumbered] = useState<string[]>([]);
  // Scry's and surveil's second half ("which goes on top?") is to the top.
  const ordering = decision.kind === "orderMoveToZoneList";
  const to = ordering ? (decision.arrange?.to ?? null) : "top";
  const first = ordering ? (decision.arrange?.first ?? "top") : "top";
  const shuffle = decision.arrange?.shuffle === true;
  const name = askingName(board, decision);
  // Spec 0177 (Decision 42) -- each card clicked in turn, the last one too
  // (Done only when every card has its number); a numbered one clicked
  // again takes it back with the ones after it.
  const click = (id: string) =>
    setNumbered((list) => {
      const at = list.indexOf(id);
      return at >= 0 ? list.slice(0, at) : [...list, id];
    });
  const done = numbered.length === choosable.length;
  const thenNo: PlanStep[] = shuffle ? [{ kind: "confirmAction", yes: false }] : [];
  const title =
    to === "top"
      ? "Put them back in order"
      : to === "bottom"
        ? "Put them on the bottom"
        : to === "graveyard"
          ? "Choose the order they go to your graveyard"
          : "Put them in order";
  const prompt =
    to === "top"
      ? "Choose them in the order you'll draw them: 1 is the top card. Click a numbered card to take it back."
      : to === "bottom" && first === "bottom"
        ? "Choose them in order: 1 goes to the very bottom. Or choose Any order. Click a numbered card to take it back."
        : to === "bottom"
          ? "Choose them in order: 1 ends up nearest the top. Or choose Any order. Click a numbered card to take it back."
          : "Choose them in the order they go: 1 goes first. Click a numbered card to take it back.";
  return (
    <Tray
      geometry={props.geometry}
      label={title}
      from={name ? `${name}: only you can see these` : "Only you can see these"}
      title={title}
      kind={decision.kind}
      prompt={prompt}
      actions={
        <>
          {shuffle && (
            <QuietButton
              busy={busy}
              onClick={() =>
                props.onPlan([
                  ...orderSteps(
                    decision.kind,
                    choosable.map((c) => c.id),
                  ),
                  { kind: "confirmAction", yes: true },
                ])
              }
            >
              Shuffle instead
            </QuietButton>
          )}
          {to === "bottom" && (
            <QuietButton
              busy={busy}
              onClick={() =>
                props.onPlan(
                  orderSteps(
                    decision.kind,
                    choosable.map((c) => c.id),
                  ),
                )
              }
            >
              Any order
            </QuietButton>
          )}
          <StartOver busy={busy} disabled={numbered.length === 0} onClick={() => setNumbered([])} />
          <MainButton
            busy={busy}
            disabled={!done}
            onClick={() => props.onPlan([...orderSteps(decision.kind, numbered), ...thenNo])}
          >
            Done
          </MainButton>
        </>
      }
    >
      <p className="gs-win-prompt gs-pick-count">
        {numbered.length} of {choosable.length}
      </p>
      <div className="gs-win-tiles">
        {choosable.map((card) => {
          const at = numbered.indexOf(card.id);
          return (
            <Tile
              key={card.id}
              card={card}
              artUrl={artUrl}
              num={at >= 0 ? at + 1 : null}
              caption={at >= 0 ? placeWords(at, to, first) : null}
              pressed={at >= 0}
              disabled={busy}
              label={`${card.name}${at >= 0 ? `, number ${at + 1}` : ""}`}
              onClick={() => click(card.id)}
            />
          );
        })}
      </div>
    </Tray>
  );
}

/** W-08 -- scry and surveil: two rows, top and the other. */
export function RowsTray(props: TrayProps) {
  const { decision, board, busy, artUrl } = props;
  const { cards, open } = cardsOf(decision);
  const single = decision.options.every((o) => !o.objectId);
  // Cards already sent away (a scry asked again part way) stay there.
  const gone = single ? [] : cards.filter((c) => !open.has(c.id)).map((c) => c.id);
  const [top, setTop] = useState<string[]>(() =>
    cards.filter((c) => !gone.includes(c.id)).map((c) => c.id),
  );
  const [away, setAway] = useState<string[]>([]);
  const surveil = decision.kind === "arrangeForSurveil" || decision.arrange?.to === "graveyard";
  const other = surveil ? "Graveyard" : "Bottom of library";
  const name = askingName(board, decision);
  // Spec 0204 (Decision 73, Canvas 29 A) -- a clash's top or bottom: both
  // players saw the revealed cards, and the line is the game's own question.
  const clash = decision.kind === "willPutCardOnTop" && decision.arrange?.clash === true;
  // Spec 0221 (Decision 95 S6) -- the question the tray answers.
  const title = clash
    ? "Clash: top or bottom?"
    : surveil
      ? "Surveil: top or graveyard?"
      : "Scry: top or bottom?";
  const seen = clash ? "both players saw these cards" : "only you can see these";
  const byId = (id: string) => cards.find((c) => c.id === id)!;
  const move = (id: string) => {
    if (top.includes(id)) {
      setTop((list) => list.filter((x) => x !== id));
      setAway((list) => [...list, id]);
    } else {
      setAway((list) => list.filter((x) => x !== id));
      setTop((list) => [...list, id]);
    }
  };
  const sooner = (i: number) =>
    setTop((list) => {
      const next = [...list];
      [next[i - 1], next[i]] = [next[i]!, next[i - 1]!];
      return next;
    });
  const finish = () => {
    if (single) {
      // One card: the game's own two answers, top first.
      const o = decision.options[top.length > 0 ? 0 : 1];
      if (o) props.onAnswer(o.actionId);
      return;
    }
    const still = cards.filter((c) => open.has(c.id)).map((c) => c.id);
    props.onPlan(rowSteps(decision.kind, still, away, top));
  };
  return (
    <Tray
      geometry={props.geometry}
      label={title}
      from={name ? `${name}: ${seen}` : capital(seen)}
      title={title}
      kind={decision.kind}
      prompt={
        clash
          ? decision.prompt
          : `Choose a card to move it to the other row.${top.length > 1 ? " In the top row, card 1 is drawn first. Sooner moves a card up." : ""}`
      }
      actions={
        <MainButton busy={busy} onClick={finish}>
          Done
        </MainButton>
      }
    >
      <div className="gs-win-rows">
        <div className="gs-win-row" aria-label="Top of library">
          <span className="gs-win-row-name">
            Top of library{top.length > 1 ? ", in draw order" : ""}
          </span>
          <div className="gs-win-tiles">
            {top.map((id, i) => (
              <div key={id} className="gs-win-row-slot">
                <Tile
                  card={byId(id)}
                  artUrl={artUrl}
                  small
                  num={top.length > 1 ? i + 1 : null}
                  disabled={busy}
                  label={`${byId(id).name}, on top${top.length > 1 ? `, number ${i + 1}` : ""}`}
                  onClick={() => move(id)}
                />
                {top.length > 1 && i > 0 && (
                  <button
                    type="button"
                    className="gs-win-chip-btn"
                    disabled={busy}
                    onClick={() => sooner(i)}
                  >
                    ◀ Sooner
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className={`gs-win-row${surveil ? " gs-win-row-grave" : ""}`}>
          <span className="gs-win-row-name">{other}</span>
          <div className="gs-win-tiles">
            {[...gone, ...away].map((id) => (
              <Tile
                key={id}
                card={byId(id)}
                artUrl={artUrl}
                small
                disabled={busy || gone.includes(id)}
                label={`${byId(id).name}, ${surveil ? "to the graveyard" : "to the bottom"}`}
                onClick={() => move(id)}
              />
            ))}
          </div>
        </div>
      </div>
    </Tray>
  );
}

/** Spec 0113 (W1-302) -- a tile's spoken name: "Island, three copies, can't be chosen". */
export function tileLabel(name: string, copies: number, why?: string | null): string {
  return `${name}${copies > 1 ? `, ${numberWord(copies)} copies` : ""}${why ? `, ${why}` : ""}`;
}

/** W-09 -- choosing from a hidden zone: one picture per card, with a count. */
export function HiddenZoneTray(props: TrayProps) {
  const { decision, board, busy, artUrl } = props;
  const { cards, open } = cardsOf(decision);
  const offered = cards.filter((c) => open.has(c.id));
  // Spec 0071, item 3 -- the cards picked so far stay, dimmed and signed.
  const marks = payMarks(decision);
  const picked = cards.filter((c) => !open.has(c.id) && marks.has(c.id));
  const zone = decision.arrange?.zone ?? "library";
  // Another player's hand: the cards it showed that are not offered, dimmed.
  // Spec 0104 -- they come with the question itself (its `looking`, beside
  // the offered ones), each with the game's reason in `arrange.why`; the
  // page infers none (UI-001).
  const shownOnly = useMemo(() => {
    if (zone !== "hand") return [];
    return cards.filter((c) => !open.has(c.id) && !marks.has(c.id));
  }, [zone, cards, open, marks]);
  const few = zone === "hand" || cards.length <= 7;
  const [filter, setFilter] = useState<"all" | "spells" | "lands">("all");
  // A pick stays where it was among the few; above the groups of a library.
  const groups: { card: SnapshotCard; ids: string[]; why: string | null; picked?: boolean }[] = few
    ? [
        ...cards
          .filter((c) => open.has(c.id) || marks.has(c.id))
          .map((card) => ({
            card,
            ids: [card.id],
            why: null as string | null,
            picked: !open.has(card.id),
          })),
        ...shownOnly.map((card) => ({
          card,
          ids: [] as string[],
          why: notOffered(card.id, decision.arrange?.why),
        })),
      ]
    : [
        ...picked.map((card) => ({ card, ids: [card.id], why: null, picked: true })),
        ...cardGroups(offered),
      ];
  const shown = groups.filter(
    (g) => filter === "all" || (filter === "lands") === /\bLand\b/.test(g.card.types),
  );
  // Spec 0251 -- filtered to fewer cards, the window keeps its size: the
  // button just clicked stays under the pointer.
  const list = useRef<HTMLDivElement | null>(null);
  const [held, setHeld] = useState<CSSProperties | undefined>(undefined);
  const name = askingName(board, decision);
  const several = decision.kind === "chooseEntitiesForEffect";
  // Spec 0176 (Standard 4 item 2) -- each picked tile's gold gem, in the order picked.
  const gems = pickGems(decision);
  const done = doneOf(decision);
  // Spec 0104 (canvas Q1) -- "Look at Bob's hand.": whose hand, from the game.
  const ownerName =
    zone === "hand" && decision.arrange?.owner != null
      ? (board.players.find((p) => p.seat === decision.arrange?.owner)?.name ?? null)
      : null;
  const libraryOf =
    zone === "library" &&
    decision.arrange?.owner != null &&
    decision.arrange.owner !== decision.actedForSeat
      ? (board.players.find((p) => p.seat === decision.arrange?.owner)?.name ?? null)
      : null;
  // Spec 0215 (Phase 12 Decision 90) -- the engine's companion question
  // before the opening hands (S2), and a wish reaching into your sideboard (S1 A).
  // Spec 0227 (Decision 98 S6 A): the companion title asks, from the card's name.
  const companion = zone === "sideboard" && decision.arrange?.companion === true;
  const lone = companion && offered.length === 1 ? offered[0] : null;
  const loneOption = lone ? decision.options.find((o) => o.objectId === lone.id) : undefined;
  // Spec 0221 (Decision 95 S7, F-WIN-06) -- a few cards: the game's own
  // question for this card is the title ("Choose a card to put into your
  // hand"), not "Choose from these"; the rest of it stays the line.
  const said = plainPrompt(decision.prompt, name);
  const asked =
    (few || zone === "other") && !companion && zone !== "sideboard" && zone !== "hand"
      ? askedTitle({ kind: decision.kind, prompt: said })
      : null;
  const title = companion
    ? lone
      ? `Use ${lone.name} as your companion?`
      : "Choose your companion"
    : zone === "sideboard"
      ? "Choose a card from your sideboard"
      : zone === "hand"
        ? ownerName
          ? `Look at ${ownerName}'s hand`
          : "Choose a card from their hand"
        : few || zone === "other"
          ? (asked?.title ?? "Choose from these")
          : // Spec 0239 (G13) -- Bribery searches theirs: whose, from the game.
            libraryOf
            ? `Search ${libraryOf}'s library`
            : "Search your library";
  // Spells / Lands only when there are both.
  const mixed =
    groups.some((g) => /\bLand\b/.test(g.card.types)) &&
    groups.some((g) => !/\bLand\b/.test(g.card.types));
  // The game's own word for declining ("up to 1, or pass"); Done once
  // something is chosen.
  const chosenAny = cards.some((c) => !open.has(c.id));
  const passWord =
    several && chosenAny
      ? "Done"
      : companion
        ? "Not this game"
        : zone === "sideboard"
          ? "Don't take a card"
          : zone === "library" && !few && !several
            ? "Find nothing"
            : "Pass";
  // Spec 0215 (S2) -- the companion's rule, in plain words (CR 702.139).
  const companionWords = companion
    ? `Your deck meets ${lone ? `${lone.name}'s` : "a companion's"} condition. It starts outside the game, shown to both players; once per game, pay {3} any time you could cast a sorcery to put it into your hand.`
    : null;
  return (
    <Tray
      geometry={props.geometry}
      label={title}
      from={
        companion
          ? "Before the opening hands"
          : zone === "other"
            ? // Several places at once, and some were shown to everyone (Turtles Forever).
              (name ?? "Choose")
            : name
              ? `${name}: only you can see these`
              : "Only you can see these"
      }
      title={title}
      kind={decision.kind}
      prompt={companionWords ?? (asked ? asked.rest : said)}
      wide={zone === "hand"}
      actions={
        // Spec 0215 (S2) -- one companion: "Not this game" and "Use Lurrus".
        loneOption && lone ? (
          <>
            {!decision.mandatory && (
              <WindowButton look="quiet" disabled={busy} onClick={() => props.onAnswer(null)}>
                {passWord}
              </WindowButton>
            )}
            <WindowButton
              look="main"
              data-companion-use={lone.id}
              disabled={busy}
              onClick={() => props.onAnswer(loneOption.actionId)}
            >
              {`Use ${lone.name}`}
            </WindowButton>
          </>
        ) : // Spec 0176 (Standard 4 item 3) -- once something is picked, the gold
        // Done with the count, as every question needing several picks.
        done ? (
          <WindowButton
            look="main"
            className="gs-targets-done"
            data-done={done.actionId ?? "pass"}
            disabled={busy}
            onClick={() => props.onAnswer(done.actionId)}
          >
            {doneWords(done)}
          </WindowButton>
        ) : !decision.mandatory ? (
          <WindowButton look="quiet" disabled={busy} onClick={() => props.onAnswer(null)}>
            {passWord}
          </WindowButton>
        ) : null
      }
    >
      {!few && mixed && (
        <div className="gs-win-filters">
          {(["all", "spells", "lands"] as const).map((f) => (
            <button
              key={f}
              type="button"
              className="gs-win-chip-btn"
              aria-pressed={filter === f}
              onClick={() => {
                const now = list.current;
                setHeld((was) => was ?? { width: now?.offsetWidth, minHeight: now?.offsetHeight });
                setFilter(f);
              }}
            >
              {f === "all" ? "All" : f === "spells" ? "Spells" : "Lands"}
            </button>
          ))}
        </div>
      )}
      <div
        ref={list}
        className={`gs-win-tiles${few ? "" : " gs-win-tiles-scroll"}`}
        data-scrolls={few ? undefined : ""}
        style={held}
      >
        {shown.map((g) => {
          const mark = g.picked ? marks.get(g.card.id) : undefined;
          if (mark) {
            return (
              <PickedTile
                key={mark.actionId}
                card={g.card}
                answer={mark.actionId}
                says={payWords(mark)}
                tone={mark.tone}
                label={g.card.name}
                artUrl={artUrl}
                small={!few || groups.length > 4}
                named
                busy={busy}
                onAnswer={props.onAnswer}
                gem={gems.get(g.card.id)}
              />
            );
          }
          const option = decision.options.find((o) => o.objectId && g.ids.includes(o.objectId));
          return (
            <Tile
              key={g.ids[0] ?? `${g.card.id}-${g.card.name}`}
              card={g.card}
              artUrl={artUrl}
              small={!few || groups.length > 4}
              many={g.ids.length}
              caption={g.why}
              disabled={busy || !option}
              lit={zone === "hand" && !!option && !busy}
              label={tileLabel(g.card.name, g.ids.length, g.why)}
              onClick={() => option && props.onAnswer(option.actionId)}
            />
          );
        })}
      </div>
    </Tray>
  );
}

/** W-10 -- Fact or Fiction's split: click a card to move it between the piles. */
export function SplitTray(props: TrayProps) {
  const { decision, board, busy, artUrl } = props;
  const { cards, open } = cardsOf(decision);
  // Picked already (asked again part way): in pile 1 for good.
  const locked = cards.filter((c) => !open.has(c.id)).map((c) => c.id);
  const [two, setTwo] = useState<string[]>([]);
  const one = cards.filter((c) => !two.includes(c.id)).map((c) => c.id);
  const byId = (id: string) => cards.find((c) => c.id === id)!;
  const name = askingName(board, decision) ?? "The spell";
  const caster = board.players.find((p) => p.seat === board.stack[0]?.controller)?.name;
  const pile = (label: string, ids: string[]) => (
    <div className="gs-win-pile" aria-label={label}>
      <span className="gs-win-row-name">
        {label}: {countWords(ids.length, "card")}
      </span>
      <div className="gs-win-tiles">
        {ids.length === 0 && <span className="gs-win-pile-empty">empty</span>}
        {ids.map((id) => (
          <Tile
            key={id}
            card={byId(id)}
            artUrl={artUrl}
            small
            disabled={busy || locked.includes(id)}
            label={`${byId(id).name}, in ${label.toLowerCase()}`}
            onClick={() =>
              setTwo((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))
            }
          />
        ))}
      </div>
    </div>
  );
  return (
    <Tray
      geometry={props.geometry}
      label="Split these into 2 piles"
      from={
        caster
          ? `${name}, ${caster}'s ${board.stack[0]?.kind === "spell" ? "spell" : "ability"}`
          : name
      }
      title="Split these into 2 piles"
      kind={decision.kind}
      // Spec 0239 (G12) -- what becomes of the piles, in the card's own words:
      // only Fact or Fiction puts them into a hand and a graveyard.
      prompt={`Choose a card to move it to the other pile.${decision.arrange?.says ? ` ${decision.arrange.says}` : ""}`}
      actions={
        <MainButton
          busy={busy}
          onClick={() =>
            props.onPlan(
              splitSteps(
                decision.kind,
                cards.filter((c) => open.has(c.id)).map((c) => c.id),
                one,
              ),
            )
          }
        >
          Done
        </MainButton>
      }
    >
      <div className="gs-win-piles">
        {pile("Pile 1", one)}
        {pile("Pile 2", two)}
      </div>
    </Tray>
  );
}

/** W-10 -- choose a pile: both as pictures, "Choose this pile" under each. */
export function PilesTray(props: TrayProps) {
  const { decision, board, busy, artUrl } = props;
  const piles = decision.arrange?.piles ?? [];
  const byId = (id: string) => decision.looking.find((c) => c.id === id);
  const name = askingName(board, decision) ?? "Choose a pile";
  return (
    <Tray
      geometry={props.geometry}
      label="Choose a pile"
      from={name}
      title="Choose a pile"
      kind={decision.kind}
      prompt={decision.arrange?.says ?? null}
      actions={null}
    >
      <div className="gs-win-piles">
        {piles.map((pile, i) => {
          const option = decision.options[i];
          const label = `Pile ${i + 1}`;
          const hidden = pile.count - pile.cards.length;
          return (
            <div key={label} className="gs-win-pile" aria-label={label}>
              <span className="gs-win-row-name">
                {/* Spec 0113 (W1-069, W1-361): "Pile 1: three cards, one face down". */}
                {label}: {countWords(pile.count, "card")}
                {hidden > 0 ? `, ${numberWord(hidden)} face down` : ""}
              </span>
              <div className="gs-win-tiles">
                {pile.count === 0 && <span className="gs-win-pile-empty">empty</span>}
                {pile.cards.map((id) => {
                  const card = byId(id);
                  return card ? (
                    <div key={id} className="gs-win-tile gs-win-tile-small">
                      <BigCard card={card} artUrl={artUrl} small />
                      <span className="gs-win-tile-name">{card.name}</span>
                    </div>
                  ) : null;
                })}
              </div>
              {option && (
                <MainButton busy={busy} onClick={() => props.onAnswer(option.actionId)}>
                  Choose this pile
                </MainButton>
              )}
            </div>
          );
        })}
      </div>
    </Tray>
  );
}
