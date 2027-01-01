// A question answered by picking from cards or a list.

import type { Snapshot } from "../../match/board";
import { useMemo, useState } from "react";
import type { SnapshotCard } from "../../match/board";
import type { DecisionOption } from "../../match/decision";
import { promptOf } from "../../match/questionWords";
import { capital, countWords } from "../../base/words";
import { Bubble, Tray, WindowButton } from "./GameWindow";
import { ManaText, symbolUrl } from "../card/ManaCost";
import { payMarks, type PayTone } from "../casting/payPicks";
import { PaySign, SIGN_COLOUR } from "../casting/PaySign";
import { PickGem } from "../casting/PickGem";
import { BigCard, cardNote, cardOf, Picture } from "./windowParts";
import { labelOf, NO_LABEL } from "./noLabel";
import { withoutReminder } from "../card/abilities";
import { pickGems, targetTakeBack, type TargetTray } from "../casting/choosing";
import { Titled } from "./Titled";
import {
  beingCast,
  CHIP,
  manaChoice,
  costHint,
  fitsBubble,
  gridWidth,
  headingSays,
  listGroups,
  optionWords,
  passUnlessDone,
  saidOnce,
  SEARCH_FROM,
  shortTargetWindow,
  sortedChoices,
  sourceOf,
  withoutName,
  wordsOf,
} from "./questionWords";
import {
  CantMode,
  ChosenLine,
  type Common,
  CostLine,
  DoneButton,
  OptionButton,
  PassButton,
  withCantModes,
} from "./questionParts";

/**
 * A card picked so far in a window that picks several
 * one at a time (Escape's five from the graveyard, Delve, "up to two" from
 * a search): it stays where it was, dimmed, with the corner sign of what
 * will happen to it; clicking it takes it back (its take-back answer).
 */
export function PickedTile({
  card,
  answer,
  tone,
  artUrl,
  small,
  named,
  busy,
  onAnswer,
  gem,
}: {
  card: SnapshotCard;
  /** What a click on it sends: its take-back. */
  answer: string;
  /** What will happen to it, for its corner sign; a chosen target has only its gem. */
  tone?: PayTone | undefined;
  artUrl: (art: string) => string;
  small?: boolean;
  /** The name under the picture, as the tray's other tiles have. */
  named?: boolean;
  busy: boolean;
  onAnswer: (actionId: string) => void;
  /** The owner's choice: its gold gem number, in the order chosen. */
  gem?: number | undefined;
}) {
  return (
    <button
      type="button"
      className={`gs-option gs-win-tile gs-win-tile-picked gs-win-tile-pressed${small ? " gs-win-tile-small" : ""}`}
      disabled={busy}
      data-tile-of={card.id}
      data-picked={tone}
      style={tone && { ["--bf-pay" as string]: SIGN_COLOUR[tone] }}
      onClick={() => onAnswer(answer)}
      {...(named ? {} : cardNote(card))}
    >
      <BigCard card={card} artUrl={artUrl} small={small ?? false} named />
      {tone && <PaySign tone={tone} />}
      {gem !== undefined && <PickGem n={gem} />}
      {named && <span className="gs-win-tile-name">{card.name}</span>}
    </button>
  );
}

/**
 * A window's cards with the picks so far put back among
 * them: the options in the game's order, each picked card just before the
 * first option that comes after it on the board (so a pick stays where it
 * was, and one taken back is offered there again).
 */
function withPicked<T>(
  options: readonly T[],
  idOf: (option: T) => string | null,
  picked: readonly string[],
  boardOrder: readonly string[],
): ({ option: T; picked?: undefined } | { option?: undefined; picked: string })[] {
  const at = (id: string | null) => (id ? boardOrder.indexOf(id) : -1);
  const left = picked
    .filter((id) => !options.some((o) => idOf(o) === id))
    .sort((a, b) => at(a) - at(b));
  const out: ({ option: T; picked?: undefined } | { option?: undefined; picked: string })[] = [];
  for (const option of options) {
    const here = at(idOf(option));
    while (left.length > 0 && here >= 0 && at(left[0]!) >= 0 && at(left[0]!) < here) {
      out.push({ picked: left.shift()! });
    }
    out.push({ option });
  }
  for (const id of left) out.push({ picked: id });
  return out;
}

/**
 * Choices the table cannot show: the bubble for a few short ones
 * (colours as mana symbols), the tray for more or for cards, with a search
 * box over a long list of words.
 */
export function ChoiceWindow(props: Common & { tray?: TargetTray }) {
  const { decision, question, board, busy, artUrl, onAnswer, tray } = props;
  const [query, setQuery] = useState("");
  const source = sourceOf(board, decision);
  // When the question doesn't say, the card resolving on the stack.
  const name = decision.about?.name ?? source?.name ?? board.stack[0]?.name ?? null;
  const title = props.heading;
  const choices = useMemo(
    () => sortedChoices(decision, question.listed),
    [decision, question.listed],
  );
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? choices.filter((o) => (o.label ?? "").toLowerCase().includes(q)) : choices;
  }, [choices, query]);
  // One extra to take or leave (Entwine): its own gold button beside the No.
  const extra =
    decision.kind === "chooseOptionalCosts" && choices.length === 1 && props.passWord
      ? choices[0]!
      : null;
  // A target list says what the card will do, and what to choose.
  const words = wordsOf(decision, name);
  // The owner's choice: beside your own spell's big card (Counterspell),
  // the choice window drops the card's sentence too.
  const short = words !== null && shortTargetWindow(decision, board);
  // The game's hint ("not cast, nothing paid"), and the table as the
  // other way to answer when it can.
  // Said once: not again under a heading that says it,
  // nor under the short window's own "Choose ..." line.
  const told = headingSays(words, title);
  // An extra is its title already ("Entwine {2}?"): never the game's "Pay any optional costs".
  const said = saidOnce(
    words?.said ?? (extra && !decision.about?.line ? "" : promptOf(decision)),
    title,
  );
  const rest = [
    // The coin words belong to a coin call alone.
    decision.kind === "chooseBinary" &&
    decision.arrange?.binary &&
    decision.arrange.binary !== "HeadsOrTails"
      ? ""
      : words
        ? ""
        : costHint(decision, board),
    question.onBoard.size > 0 && decision.kind !== "chooseManaAbility"
      ? "Or choose a highlighted card or player on the battlefield."
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  const hint = [told ? "" : saidOnce(words?.hint, title, said), rest].filter(Boolean).join(" ");
  // The tray's prompt already says the short window's "Choose ...".
  const trayHint = short ? rest : hint;
  const pass = (
    <>
      <DoneButton decision={decision} busy={busy} onAnswer={onAnswer} />
      <PassButton
        word={passUnlessDone(decision, props.passWord)}
        busy={busy}
        onPass={() => onAnswer(null)}
      />
      {extra && (
        <WindowButton look="main" disabled={busy} onClick={() => onAnswer(extra.actionId)}>
          <ManaText text={optionWords(extra, name)} />
        </WindowButton>
      )}
    </>
  );
  const colours = choices.length > 0 && choices.every((o) => manaChoice(o) !== null);
  const chips = choices.every((o) => (o.label ?? NO_LABEL).length <= CHIP);
  const chipList = (list: readonly DecisionOption[]) => (
    <ul className="gs-win-list gs-win-chips">
      {list.map((o) => (
        <li key={o.actionId}>
          <button
            type="button"
            className="gs-option gs-win-chip"
            disabled={busy}
            onClick={() => onAnswer(o.actionId)}
          >
            <Titled>
              <ManaText text={labelOf(o, decision.kind)} />
            </Titled>
          </button>
        </li>
      ))}
    </ul>
  );

  // Picks held in a tray wait for Done there (the picked tiles
  // stay, a click takes one back), even with nothing left to choose.
  // Not a mana payment's picks (lands tapped for it, on the table).
  const holding =
    !!tray || (decision.kind !== "applyManaToCost" && (decision.picking?.picked.length ?? 0) > 0);
  if ((colours || fitsBubble(choices, board)) && !holding) {
    return (
      <Bubble
        anchor={props.anchor}
        geometry={props.geometry}
        from={name ?? "Choose"}
        title={title}
        titleClass="gs-question-title"
        kind={decision.kind}
        picture={
          source && !beingCast(board, decision, source) ? (
            <Picture card={source} artUrl={artUrl} onInspect={props.onInspect ?? null} />
          ) : null
        }
        actions={pass}
      >
        {!short && said && (
          <p className="gs-win-prompt gs-question-prompt decision-prompt">
            <ManaText text={said} />
          </p>
        )}
        <CostLine decision={decision} />
        {extra ? null : colours ? (
          <ul className="gs-win-list gs-win-colours">
            {choices.map((o) => {
              const { symbol, name: color, extra } = manaChoice(o)!;
              return (
                <li key={o.actionId}>
                  <button
                    type="button"
                    className="gs-option gs-win-colour"
                    disabled={busy}
                    onClick={() => onAnswer(o.actionId)}
                  >
                    <img src={symbolUrl(symbol)} alt="" />
                    <span>{color}</span>
                    {extra && (
                      <small>
                        <ManaText text={extra} />
                      </small>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : chips ? (
          chipList(choices)
        ) : (
          <ul className="gs-win-list">
            {withCantModes(
              choices.map((o) => (
                <OptionButton
                  key={o.actionId}
                  option={o}
                  name={name}
                  busy={busy}
                  onAnswer={onAnswer}
                />
              )),
              decision,
              (c, key) => (
                <CantMode key={key} text={c.text} why={c.why} tick={false} />
              ),
            )}
          </ul>
        )}
        {hint && (
          <p className="gs-win-prompt">
            <ManaText text={hint} />
          </p>
        )}
      </Bubble>
    );
  }

  // The owner's choice: the creature types you have come first, most first; all of them follow.
  const yours = query.trim()
    ? []
    : choices.filter((o) => o.yours).sort((a, b) => (b.yours ?? 0) - (a.yours ?? 0));

  // Several things one card can do (a land's 5 kinds of mana): its picture again and again
  // would not say which is which, so their words are listed.
  const cards =
    choices.every((o) => cardOf(board, o.objectId)) &&
    new Set(choices.map((o) => o.objectId)).size === choices.length;
  // The picks so far stay in the window, signed.
  const marks = payMarks(decision);
  const boardOrder = [...board.battlefield, ...board.hand, ...board.graveyard, ...board.exile].map(
    (c) => c.id,
  );
  const tiles: {
    option?: DecisionOption | undefined;
    picked?: string | undefined;
    shut?: string;
  }[] = tray
    ? tray.cards.map((id) => {
        if (targetTakeBack(decision, [id])) return { picked: id };
        const option = shown.find((o) => o.objectId === id);
        return option ? { option } : { shut: id };
      })
    : withPicked(shown, (o) => o.objectId, [...marks.keys()], boardOrder);
  const gems = pickGems(decision);
  // The owner's choice: whose graveyard each card lies in, unless they are all in yours.
  const whose = tiles.some((t) => {
    const id = t.option?.objectId ?? t.shut ?? t.picked;
    return board.graveyard.some((c) => c.id === id && c.seat !== board.seat);
  });
  // Many cards (Escape's graveyard of eleven): smaller cards, as the search
  // tray's, and they scroll under the title and question, which stay put.
  const smallTiles = tiles.length > 4;
  const scrollTiles = tiles.length > 8;
  return (
    <Tray
      geometry={props.geometry}
      from={name ?? capital(countWords(choices.length, "choice"))}
      title={title}
      titleClass="gs-question-title"
      kind={decision.kind}
      // The owner's choice: beside your own spell's big card, only what to choose.
      prompt={short ? (told ? null : words.hint) : promptOf(decision)}
      actions={pass}
    >
      {!cards && choices.length > SEARCH_FROM && (
        <input
          className="gs-win-search"
          type="search"
          placeholder={`Search ${choices.length} choices…`}
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      {cards ? (
        <ul
          ref={(list) => {
            if (list && tray) list.scrollTop = tray.scroll;
          }}
          onScroll={(event) => {
            if (tray) tray.scroll = event.currentTarget.scrollTop;
          }}
          className={`gs-win-tiles gs-win-list${tray ? " gs-win-target-tray" : ""}${scrollTiles ? " gs-win-tiles-scroll" : ""}`}
          data-scrolls={scrollTiles ? "" : undefined}
        >
          {tiles.map((t) => {
            if (t.picked !== undefined) {
              const card = cardOf(board, t.picked);
              const mark = marks.get(t.picked);
              const answer = mark?.actionId ?? targetTakeBack(decision, [t.picked]);
              if (!card || !answer) return null;
              return (
                <li key={answer}>
                  <PickedTile
                    card={card}
                    answer={answer}
                    tone={mark?.tone}
                    artUrl={artUrl}
                    small={smallTiles}
                    busy={busy}
                    onAnswer={onAnswer}
                    gem={gems.get(t.picked)}
                  />
                </li>
              );
            }
            const o = t.option;
            const card = cardOf(board, o?.objectId ?? t.shut);
            return (
              <li key={o?.actionId ?? t.shut}>
                <button
                  type="button"
                  className={`gs-option gs-win-tile${smallTiles ? " gs-win-tile-small" : ""}`}
                  disabled={busy || !o}
                  data-tile-of={card?.id}
                  onClick={() => o && onAnswer(o.actionId)}
                  {...cardNote(card)}
                >
                  <BigCard card={card} artUrl={artUrl} small={smallTiles} named />
                  {whose && card && (
                    <span className="gs-win-tile-caption">
                      {card.seat === board.seat ? "Yours" : ownerSaid(board, card.seat)}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : chips ? (
        chipList(shown)
      ) : (
        // A long list scrolls under its title and search box.
        <div className={choices.length > SEARCH_FROM ? "gs-win-tiles-scroll" : undefined}>
          {yours.length > 0 && (
            <>
              <h3 className="gs-win-part">In Your Deck or on the Battlefield</h3>
              <ul className="gs-win-list gs-win-yours">
                {yours.map((o) => (
                  <li key={o.actionId}>
                    <button
                      type="button"
                      className="gs-option gs-win-chip"
                      disabled={busy}
                      onClick={() => onAnswer(o.actionId)}
                    >
                      {o.label} <b>{o.yours}</b>
                    </button>
                  </li>
                ))}
              </ul>
              <h3 className="gs-win-part">All Types</h3>
            </>
          )}
          <ul className="gs-win-list gs-win-grid" style={{ maxWidth: gridWidth(shown.length) }}>
            {shown.map((o) => (
              <OptionButton
                key={o.actionId}
                option={o}
                name={name}
                busy={busy}
                onAnswer={onAnswer}
              />
            ))}
          </ul>
        </div>
      )}
      {/* The cards wear their gems: naming them again added a line and moved them. */}
      <ChosenLine decision={decision} board={board} named={!tray} />
      {trayHint && (
        <p className="gs-win-prompt">
          <ManaText text={trayHint} />
        </p>
      )}
    </Tray>
  );
}

/** "The Computer's", "Bob's". */
function ownerSaid(board: Snapshot, seat: number): string {
  const name = board.players.find((p) => p.seat === seat)?.name;
  return name ? `${name}'s` : "Theirs";
}

/**
 * "List choices": every option of the question, grouped by its card
 * with the card's picture, in plain words; those that cannot be paid now
 * dimmed with the reason.
 */
export function ListTray(props: Common & { onClose: () => void }) {
  const { decision, board, busy, artUrl, onAnswer } = props;
  // The target question's own cancel is the Cancel button, not a choice.
  const options = useMemo(
    () => decision.options.filter((o) => o.actionId !== props.question.cancel),
    [decision, props.question.cancel],
  );
  const groups = useMemo(
    () => listGroups(options, board, decision.notNow),
    [options, board, decision.notNow],
  );
  const title =
    decision.kind === "chooseSpellAbilityToPlay" ? "Everything you can do" : props.heading;
  return (
    <Tray
      geometry={props.geometry}
      from={capital(countWords(options.length, "choice"))}
      title={title}
      titleClass="gs-question-title"
      kind={decision.kind}
      prompt={promptOf(decision)}
      onClose={props.onClose}
      actions={
        <>
          <DoneButton decision={decision} busy={busy} onAnswer={onAnswer} />
          {/* A target question's own cancel, else a pass. */}
          <PassButton
            word={props.passWord}
            busy={busy}
            onPass={() => onAnswer(props.question.cancel ?? null)}
          />
        </>
      }
    >
      {!decision.prompt && decision.kind === "chooseSpellAbilityToPlay" && (
        <p className="gs-win-prompt">Dimmed ones can't be paid for right now.</p>
      )}
      {/* A hint that is the game's question is not said twice. */}
      {decision.kind !== "chooseSpellAbilityToPlay" &&
        costHint(decision, board) !== promptOf(decision) && (
          <p className="gs-win-prompt">
            <ManaText text={costHint(decision, board)} />
          </p>
        )}
      <div className="gs-win-groups">
        {groups.map(({ card, count, options, notNow }) => (
          <div className="gs-win-group" key={card?.id ?? "other"}>
            {card && (
              <span className="gs-win-group-card">
                <BigCard card={card} artUrl={artUrl} small />
                {count > 1 && <span className="gs-win-tile-many">×{count}</span>}
              </span>
            )}
            <ul className="gs-win-list">
              {options.map((o) => (
                <OptionButton
                  key={o.actionId}
                  option={o}
                  name={card?.name ?? null}
                  card={card}
                  busy={busy}
                  onAnswer={onAnswer}
                />
              ))}
              {notNow.map((row) => (
                <li key={`${row.label}|${row.why}`}>
                  <div className="gs-option gs-win-option gs-win-option-no">
                    <ManaText text={withoutReminder(withoutName(row.label, card?.name ?? null))} />
                    <span className="gs-option-note"> ({row.why})</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Tray>
  );
}
