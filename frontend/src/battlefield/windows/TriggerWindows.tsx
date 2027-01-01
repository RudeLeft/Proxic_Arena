// The yes/no question, a trigger's target for many copies, and putting
// different triggers in order, in the game window's frame (GameWindow.tsx).

import { useState } from "react";
import type { Snapshot, SnapshotCard } from "../../match/board";
import type { Decision, DecisionOption } from "../../match/decision";
import { Bubble, Tray, WindowButton, type Anchor } from "./GameWindow";
import type { Geometry } from "../board/layoutTypes";
import { ManaText } from "../card/ManaCost";
import { PickGem } from "../casting/PickGem";
import { BigCard, Picture, cardOf, targetName } from "./windowParts";
import { labelOf } from "./noLabel";
import { ChosenLine } from "./questionParts";
import { doneOf, doneOption, doneWords } from "../casting/choosing";
import { splitQuestion } from "../../match/questionWords";
import { targetWords } from "../../match/targetWords";
import { allWord, andList, capitalNumber, timesWord } from "../../base/words";
import {
  abilityWords,
  copiesOf,
  copiesOnStack,
  orderGroups,
  orderOf,
  sensibleOrder,
  speaksForAll,
  yesNo,
} from "./triggers";

/**
 * The card a question is about: on the stack by name, else on the battlefield, itself ([id]) before
 * its namesakes, else where everybody sees it (Dredge: the card is in your graveyard).
 */
function sourceOf(
  board: Snapshot,
  name: string,
  id: string | null | undefined,
): { card: SnapshotCard | null; art: string | null } {
  const entry = board.stack.find((s) => s.name === name);
  const card =
    (entry?.source ? board.battlefield.find((c) => c.id === entry.source) : undefined) ??
    board.battlefield.find((c) => c.id === id) ??
    [...board.battlefield, ...board.graveyard, ...board.exile].find((c) => c.name === name) ??
    null;
  return { card, art: entry?.art ?? card?.art ?? null };
}

/**
 * The owner's choice: an optional trigger's title
 * as its action ("Deal 1 damage?"), from what the game says it does; null
 * when its words don't say one.
 */
function triggerTitle(effect: string | null | undefined, name: string): string | null {
  const title = effect ? targetWords(effect, name)?.title : null;
  return title ? `${title}?` : null;
}

/**
 * A yes/no question, beside the stack: the card asking, its
 * question as a title, what it would hit. The owner's choice: one of
 * several copies of one trigger asks once for them all -- "Yes to both" /
 * "Yes to all 3", "No to both", or "Choose each one" to be asked per copy.
 */
export function ConfirmWindow({
  decision,
  board,
  anchor,
  geometry,
  busy,
  artUrl,
  onAnswer,
  alone = [],
  onEach,
  onYesToAll,
  onSkipAll,
  onInspect = null,
}: {
  decision: Decision;
  board: Snapshot;
  /** What the window points at and keeps clear (GameWindow `Anchor`). */
  anchor: Anchor;
  geometry: Geometry;
  busy: boolean;
  artUrl: (art: string) => string;
  onAnswer: (actionId: string) => void;
  /** The copies on the stack "Choose each one" was said about: each asked alone. */
  alone?: readonly string[];
  onEach: (on: string[]) => void;
  onYesToAll: (count: number, actionId: string) => void;
  /** "Skip all N", "No to both": no to this one and the rest of the batch. */
  onSkipAll: (count: number, actionId: string) => void;
  /** The owner's choice: the small picture opens the close-up. */
  onInspect?: ((id: string) => void) | null;
}) {
  const pair = yesNo(decision)!;
  const name = decision.about?.name ?? "";
  // A trigger's own cost ("you may pay {2}{R}") asked first.
  const paying = decision.kind === "confirmPayment";
  // A cost the player chose to pay (Elvish Eulogist's
  // "Sacrifice Elvish Eulogist?"): the line is what the ability does, the
  // buttons "Cancel" and the cost's own action. The game says both.
  const act = paying ? (decision.about?.act ?? null) : null;
  const copies =
    !act && (decision.kind === "confirmTrigger" || paying) && name
      ? copiesOnStack(board.stack, name)
      : 0;
  const top = name ? board.stack.find((s) => s.kind === "trigger" && s.name === name) : undefined;
  const many = copies > 1 && !(top && alone.includes(top.id));
  const source = name ? sourceOf(board, name, decision.about?.card) : null;
  // A trigger's title is its action ("Deal 1 damage?").
  // The owner's choice: otherwise the worker's question for its kind,
  // sent as the prompt ("Draw two cards?", "Use this triggered ability?"),
  // never built here from a button's words.
  const effect = decision.kind === "confirmTrigger" ? (decision.about?.effect ?? null) : null;
  const asked = splitQuestion(decision.prompt);
  // An extra cost asked by what it does ("Sacrifice a creature to copy it?").
  const extra = decision.kind === "chooseNumberForKeywordCost" ? decision.about : null;
  const title =
    triggerTitle(effect, name) ?? extra?.title ?? asked?.title ?? decision.prompt ?? "Yes or no?";
  // What it does, under a title that doesn't say (Dredge: "Mill 5 cards and return it...").
  const says = effect ?? extra?.line ?? (act ? null : (decision.about?.effect ?? null));
  // The rest of the question, under it ("Bob's bid is 5 life."); never the title again.
  const rest = asked && title === asked.title ? asked.rest : null;
  // The owner's choice (rule 603.5): a "may" trigger's one "no", asked
  // as it resolves, named for the effect: "Deal 1 damage" / "Don't deal 1
  // damage" (its words from the game, as its title is).
  const may = effect ? targetWords(effect, name) : null;
  const named = may?.title && may.decline ? may.title : null;
  // Otherwise the worker's own words for what each does ("Draw two cards" / "Don't draw").
  const yesWord = named ?? (pair.yes.label || "Yes");
  const noWord = named
    ? `Don't ${named.charAt(0).toLowerCase()}${named.slice(1)}`
    : pair.no.label || "No";
  // The owner's choice: the decline is Esc's (data-key="esc").
  const quiet = (word: string, id: string) => (
    <WindowButton look="second" data-key="esc" disabled={busy} onClick={() => onAnswer(id)}>
      <ManaText text={word} />
    </WindowButton>
  );
  return (
    <Bubble
      anchor={anchor}
      geometry={geometry}
      // The owner's choice: WHO · CARD: "BOGGART SHENANIGANS · 2 TRIGGERS".
      from={
        many
          ? `${name} · ${copies} ${paying ? "payments" : "triggers"}`
          : name || board.stack[0]?.name || "Your answer"
      }
      title={title}
      picture={
        source ? (
          <Picture
            card={source.card}
            name={name}
            art={source.art}
            artUrl={artUrl}
            onInspect={onInspect}
          />
        ) : null
      }
      actions={
        act ? (
          <>
            {quiet("Cancel", pair.no.actionId)}
            <WindowButton
              look="main"
              className="gs-cost-act"
              disabled={busy}
              onClick={() => onAnswer(pair.yes.actionId)}
            >
              <ManaText text={act} />
            </WindowButton>
          </>
        ) : paying ? (
          <>
            {quiet("Don't pay", pair.no.actionId)}
            {many && (
              <WindowButton disabled={busy} onClick={() => onSkipAll(copies, pair.no.actionId)}>
                Don't pay for {allWord(copies)}
              </WindowButton>
            )}
            <WindowButton look="main" disabled={busy} onClick={() => onAnswer(pair.yes.actionId)}>
              Pay
            </WindowButton>
          </>
        ) : many ? (
          <>
            <WindowButton
              look="second"
              data-key="esc"
              disabled={busy}
              onClick={() => onSkipAll(copies, pair.no.actionId)}
            >
              No to {allWord(copies)}
            </WindowButton>
            <WindowButton
              className="gs-copies-each"
              disabled={busy}
              onClick={() => onEach(copiesOf(board.stack, name).map((s) => s.id))}
            >
              Choose each one
            </WindowButton>
            <WindowButton
              look="main"
              disabled={busy}
              onClick={() => onYesToAll(copies, pair.yes.actionId)}
            >
              Yes to {allWord(copies)}
            </WindowButton>
          </>
        ) : (
          <>
            {quiet(noWord, pair.no.actionId)}
            <WindowButton look="main" disabled={busy} onClick={() => onAnswer(pair.yes.actionId)}>
              <ManaText text={yesWord} />
            </WindowButton>
          </>
        )
      }
    >
      {top && top.targets.length > 0 && (
        <span className="gs-win-target">
          Targeting {andList(top.targets.map((t) => targetName(board, t, "you")))}
        </span>
      )}
      {/* The card decided about, when only this player may see it (Delver's). */}
      {decision.looking.map((card) => (
        <BigCard key={card.id} card={card} artUrl={artUrl} small />
      ))}
      {act
        ? decision.about?.effect && (
            <p className="gs-win-prompt gs-cost-effect">
              <ManaText text={decision.about.effect} />
            </p>
          )
        : // A trigger keeps its sentence (it has no big card):
          // the prompt is the title, never said twice.
          (says ?? rest) && (
            <p className="gs-win-prompt">
              <ManaText text={says ?? rest ?? ""} />
            </p>
          )}
    </Bubble>
  );
}

/**
 * The target of several copies of one trigger, beside the stack.
 * The owner's choice: one window for
 * all the copies -- "BOGGART SHENANIGANS · 2 TRIGGERS", "Deal 1 damage,
 * twice" -- where the target chosen aims every copy (a copy that can't
 * take it is asked on its own), "Choose each one" asks per copy, and
 * "Don't ..." declines them all. The battlefield can still be clicked.
 */
export function CopyTargetWindow({
  decision,
  board,
  anchor,
  geometry,
  busy,
  each,
  artUrl,
  onEach,
  onAnswer,
  onDeclineAll,
  onDone,
  onInspect = null,
}: {
  decision: Decision;
  board: Snapshot;
  /** What the window points at and keeps clear (GameWindow `Anchor`). */
  anchor: Anchor;
  geometry: Geometry;
  busy: boolean;
  /** "Choose each one" was chosen: this copy is asked alone. */
  each: boolean;
  artUrl: (art: string) => string;
  onEach: () => void;
  onAnswer: (actionId: string) => void;
  /** "Don't ...": this copy declined, and every copy after it. */
  onDeclineAll: (actionId: string) => void;
  /** Done with the targets chosen so far, or none (null: a pass). */
  onDone: (actionId: string | null) => void;
  onInspect?: ((id: string) => void) | null;
}) {
  const about = decision.about!;
  const source = sourceOf(board, about.name, about.card);
  const count = about.copies ?? 1;
  const all = speaksForAll(decision) && !each;
  // What the card will do, and what to choose.
  const words = targetWords(decision.prompt, about.name, decision.arrange?.targets ?? null);
  const cancel = decision.arrange?.targets?.cancel ?? null;
  const done = doneOf(decision);
  const action = words?.title ?? "Choose a target";
  const title = all ? `${action}, ${timesWord(count)}` : action;
  const choose = words?.hint ?? "Choose a target.";
  return (
    <Bubble
      anchor={anchor}
      geometry={geometry}
      kind={decision.kind}
      from={
        all
          ? `${about.name} · ${count} triggers`
          : `${about.name} · trigger ${about.copy ?? 1} of ${count}`
      }
      title={title}
      picture={
        <Picture
          card={source.card}
          name={about.name}
          art={source.art}
          artUrl={artUrl}
          onInspect={onInspect}
        />
      }
      actions={
        <>
          {all && (
            <WindowButton className="gs-copies-each" disabled={busy} onClick={onEach}>
              Choose each one
            </WindowButton>
          )}
          {words?.decline && cancel && (
            <WindowButton
              decline
              disabled={busy}
              onClick={() => (all ? onDeclineAll(cancel) : onAnswer(cancel))}
            >
              <ManaText text={words.decline} />
            </WindowButton>
          )}
          {/* "up to": enough with none, the same Done as any target question. */}
          {done && (
            <WindowButton
              look="main"
              className="gs-targets-done"
              disabled={busy}
              onClick={() => onDone(done.actionId)}
            >
              {doneWords(done)}
            </WindowButton>
          )}
        </>
      }
    >
      {/* A trigger keeps its sentence (it has no big card). */}
      {(words?.said ?? decision.prompt) && (
        <p className="gs-win-prompt">
          <ManaText text={words?.said ?? decision.prompt ?? ""} />
        </p>
      )}
      <p className="gs-win-prompt">
        <ManaText text={all ? `${choose.replace(/\.$/, "")} for ${allWord(count)}.` : choose} />
      </p>
      <ChosenLine decision={decision} board={board} />
      <div className="gs-win-chips">
        {/* The question's own cancel and Done are not targets. */}
        {decision.options
          .filter((o) => o.actionId !== cancel && o !== doneOption(decision))
          .map((o) => (
            <button
              key={o.actionId}
              type="button"
              className="gs-win-chip"
              disabled={busy}
              onClick={() => onAnswer(o.actionId)}
            >
              <ManaText
                text={
                  // "You", never "You (you)"; never an id.
                  o.objectId === `player:${board.seat}`
                    ? o.label
                      ? `${o.label} (you)`
                      : "You"
                    : labelOf(o, decision.kind)
                }
              />
            </button>
          ))}
      </div>
    </Bubble>
  );
}

/**
 * Different triggers at once: their cards in the tray, clicked in
 * the order they should resolve (the first clicked resolves first), then
 * Done. Forge then asks "which first" once per pick; the page answers each
 * from the order clicked.
 */
export function OrderTray({
  decision,
  board,
  geometry,
  busy,
  artUrl,
  onDone,
}: {
  decision: Decision;
  board: Snapshot;
  geometry: Geometry;
  busy: boolean;
  artUrl: (art: string) => string;
  /** [always]: the same for the rest of this game. */
  onDone: (order: DecisionOption[], always?: boolean) => void;
}) {
  // Null is the suggested order, numbered from the start, so
  // Done is one click; the first tile clicked starts the player's own.
  const [picked, setPicked] = useState<string[] | null>(null);
  const options = decision.options;
  const groups = orderGroups(options);
  const suggested = sensibleOrder(groups).map((g) => g.key);
  const order = picked ?? suggested;
  // The owner's choice: Done once every one is numbered (the
  // suggested order is: one click), the last one clicked too.
  const done = picked === null || picked.length === groups.length;
  const nameOf = (group: (typeof groups)[number]) => {
    const o = group.options[0]!;
    return (
      (o.objectId ? cardOf(board, o.objectId)?.name : null) ?? (o.label ?? "").split(/ [·—] /)[0]
    );
  };
  const sameCard = (group: (typeof groups)[number], name: string) =>
    groups.some((g) => g !== group && nameOf(g) === name);
  return (
    <Tray
      geometry={geometry}
      from={`${capitalNumber(options.length)} triggers at once`}
      title="Which resolves first?"
      prompt={
        picked === null
          ? "These are in a sensible order. To change it, choose Start Over."
          : "Choose them in the order they should resolve: 1 resolves first. Click a numbered one to take it back with the ones after it."
      }
      actions={
        <>
          <WindowButton
            look="second"
            data-key="esc"
            disabled={busy || (picked !== null && picked.length === 0)}
            onClick={() => setPicked([])}
          >
            Start over
          </WindowButton>
          <WindowButton
            look="second"
            disabled={busy || !done}
            onClick={() => onDone(orderOf(groups, order), true)}
          >
            Always this order
          </WindowButton>
          <WindowButton
            look="main"
            disabled={busy || !done}
            onClick={() => onDone(orderOf(groups, order))}
          >
            Done
          </WindowButton>
        </>
      }
    >
      <p className="gs-win-prompt gs-pick-count">
        {order.length} of {groups.length}
      </p>
      <div className="gs-win-tiles">
        {groups.map((group) => {
          const o = group.options[0]!;
          const permanent = o.objectId ? cardOf(board, o.objectId) : null;
          // A mutated creature's trigger: named and
          // pictured as the card that printed it, on top or underneath.
          const source = decision.arrange?.sources?.[o.actionId] ?? null;
          const part = source ? permanent?.merged?.find((p) => p.id === source.card) : undefined;
          const card =
            source && permanent
              ? { ...permanent, name: source.name, art: part?.art ?? null, crop: null }
              : permanent;
          const name = source
            ? `${source.name} (${source.place})`
            : (card?.name ?? (o.label ?? "").split(/ [·—] /)[0] ?? "");
          const words = source?.says ?? abilityWords(o.label ?? "", permanent?.name ?? name);
          const at = order.indexOf(group.key);
          const many = group.options.length > 1 ? ` ×${group.options.length}` : "";
          return (
            <button
              key={group.key}
              type="button"
              className="gs-win-tile"
              disabled={busy}
              // The owner's choice: a numbered one clicked again takes
              // it back with the ones after it (the suggested order: starts
              // the player's own from it).
              onClick={() =>
                setPicked((list) => {
                  const now = list ?? suggested;
                  const back = now.indexOf(group.key);
                  if (back >= 0) return now.slice(0, back);
                  return [...(list ?? []), group.key];
                })
              }
            >
              {at >= 0 && <PickGem n={at + 1} />}
              {many && <span className="gs-win-tile-many">{many.trim()}</span>}
              <BigCard card={card} name={name} words={words} artUrl={artUrl} named />
              {/* Every tile's card named under it, and
                  its ability too, in words, for a mutated creature's, or
                  where another tile is the same card (two pictures alike). */}
              <span className="gs-win-tile-says">
                <b>{name}</b>
                {(source || sameCard(group, name)) && (
                  <>
                    {" "}
                    <ManaText text={words} />
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </Tray>
  );
}
