// The yes/no question, a trigger's target for many copies, and putting
// different triggers in order — PHASE_09 group 1 (W-04, W-05, W-06; owner
// 2026-10-30), in the W-00 frame (GameWindow.tsx).

import { useState } from "react";
import type { Decision, DecisionOption, Snapshot, SnapshotCard, TargetRef } from "../match";
import { CardFace, figure, lookOf, shortType } from "./Board";
import { SharpCard, closeUpOf } from "../closeUp";
import { Bubble, Tray, type Anchor } from "./GameWindow";
import type { Geometry } from "./layout";
import { ManaText } from "./ManaCost";
import { PickGem } from "./PickGem";
import { targetWords } from "../matchText";
import { allWord, capitalNumber, timesWord } from "../words";
import {
  abilityWords,
  confirmTitle,
  copiesOnStack,
  orderGroups,
  orderOf,
  sensibleOrder,
  yesNo,
} from "./triggers";

/** A card's picture, small, as the board draws it. */
function Picture({
  card,
  name,
  art,
  artUrl,
  onInspect = null,
}: {
  card: SnapshotCard | null;
  name: string;
  art: string | null;
  artUrl: (art: string) => string;
  /** Spec 0172 (Decision 31) -- a click opens the card's close-up. */
  onInspect?: ((id: string) => void) | null;
}) {
  const look = lookOf(card?.kind ?? "other", card?.types ?? "");
  const face = (
    <div className={`bf-card bf-look-${look}`} aria-hidden="true">
      <CardFace
        name={card?.name ?? name}
        look={look}
        type={card ? shortType(card.types) : ""}
        pt={card ? figure(card) : ""}
        art={art ? artUrl(art) : null}
        faceDown={card?.faceDown ?? false}
        known={card?.known ?? true}
      />
    </div>
  );
  if (!card || !onInspect || (card.faceDown && !card.known)) return face;
  return (
    <button
      type="button"
      className="gs-win-picture-open"
      aria-label={`Look at ${card.name}`}
      title={`Look at ${card.name}`}
      onClick={() => onInspect(card.id)}
    >
      {face}
    </button>
  );
}

/** Who or what a target is, in words. */
function targetName(board: Snapshot, ref: TargetRef): string {
  if ("player" in ref) {
    const player = board.players.find((p) => p.seat === ref.player);
    // Spec 0113 (W1-057): never "seat 2".
    return ref.player === board.seat ? "you" : (player?.name ?? "the other player");
  }
  return (
    [...board.battlefield, ...board.graveyard, ...board.exile].find((c) => c.id === ref.object)
      ?.name ?? "a card"
  );
}

/** The card a question is about: on the stack, else on the battlefield, by name. */
function sourceOf(
  board: Snapshot,
  name: string,
): { card: SnapshotCard | null; art: string | null } {
  const entry = board.stack.find((s) => s.name === name);
  const card =
    (entry?.source ? board.battlefield.find((c) => c.id === entry.source) : undefined) ??
    board.battlefield.find((c) => c.name === name) ??
    null;
  return { card, art: entry?.art ?? card?.art ?? null };
}

/**
 * Spec 0172 (Decision 31, proposal 3c row 1) -- an optional trigger's title
 * as its action ("Deal 1 damage?"), from what the game says it does; null
 * when its words don't say one.
 */
export function triggerTitle(effect: string | null | undefined, name: string): string | null {
  const title = effect ? targetWords(effect, name)?.title : null;
  return title ? `${title}?` : null;
}

/**
 * W-04 — a yes/no question, beside the stack: the card asking, its
 * question as a title, what it would hit. Spec 0172 (Decision 32): one of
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
  onYesToAll,
  onSkipAll,
  onInspect = null,
}: {
  decision: Decision;
  board: Snapshot;
  /** Spec 0173 -- what the window points at and keeps clear (GameWindow `Anchor`). */
  anchor: Anchor;
  geometry: Geometry;
  busy: boolean;
  artUrl: (art: string) => string;
  onAnswer: (actionId: string) => void;
  onYesToAll: (count: number, actionId: string) => void;
  /** Spec 0043 "Skip all N", spec 0172 "No to both": no to this one and the rest of the batch. */
  onSkipAll: (count: number, actionId: string) => void;
  /** Spec 0172 (Decision 31) -- the small picture opens the close-up. */
  onInspect?: ((id: string) => void) | null;
}) {
  const pair = yesNo(decision)!;
  const name = decision.about?.name ?? "";
  // Spec 0172 -- "Choose each one": this window asks for this copy alone.
  const [each, setEach] = useState(false);
  // Spec 0043: a trigger's own cost ("you may pay {2}{R}") asked first.
  const paying = decision.kind === "confirmPayment";
  // Spec 0057, item 3 -- a cost the player chose to pay (Elvish Eulogist's
  // "Sacrifice Elvish Eulogist?"): the line is what the ability does, the
  // buttons "Cancel" and the cost's own action. The game says both.
  const act = paying ? (decision.about?.act ?? null) : null;
  const copies =
    !act && (decision.kind === "confirmTrigger" || paying) && name
      ? copiesOnStack(board.stack, name)
      : 0;
  const many = copies > 1 && !each;
  const top = name ? board.stack.find((s) => s.kind === "trigger" && s.name === name) : undefined;
  const source = name ? sourceOf(board, name) : null;
  // Spec 0172 -- a trigger's title is its action ("Deal 1 damage?"); the
  // game's own question otherwise (Amendment 20: "Exile Grizzly Bears?").
  const effect = decision.kind === "confirmTrigger" ? (decision.about?.effect ?? null) : null;
  const yesLabel = pair.yes.label ?? "";
  const title =
    triggerTitle(effect, name) ??
    (/^Yes[,:]\s/.test(yesLabel)
      ? confirmTitle(yesLabel)
      : (decision.prompt ?? confirmTitle(yesLabel)));
  // Spec 0176 (Decision 53, rule 603.5) -- a "may" trigger's one "no", asked
  // as it resolves, named for the effect: "Deal 1 damage" / "Don't deal 1
  // damage" (its words from the game, as its title is).
  const may = effect ? targetWords(effect, name) : null;
  const named = may?.title && may.decline ? may.title : null;
  const yesWord = named ?? "Yes";
  const noWord = named ? `Don't ${named.charAt(0).toLowerCase()}${named.slice(1)}` : "No";
  // Spec 0176 (Decision 41) -- the decline is Esc's (data-key="esc").
  const quiet = (word: string, id: string) => (
    <button
      type="button"
      className="gs-win-btn gs-win-btn-quiet"
      data-key="esc"
      disabled={busy}
      onClick={() => onAnswer(id)}
    >
      {word}
    </button>
  );
  return (
    <Bubble
      anchor={anchor}
      geometry={geometry}
      label={title}
      // Spec 0172 (Decision 32) -- WHO · CARD: "BOGGART SHENANIGANS · 2 TRIGGERS".
      from={
        many ? `${name} · ${copies} ${paying ? "payments" : "triggers"}` : name || "Your answer"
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
            <button
              type="button"
              className="gs-win-btn gs-win-btn-main gs-cost-act"
              disabled={busy}
              onClick={() => onAnswer(pair.yes.actionId)}
            >
              <ManaText text={act} />
            </button>
          </>
        ) : paying ? (
          <>
            {quiet("Don't pay", pair.no.actionId)}
            {many && (
              <button
                type="button"
                className="gs-win-btn"
                disabled={busy}
                onClick={() => onSkipAll(copies, pair.no.actionId)}
              >
                Don't pay for {allWord(copies)}
              </button>
            )}
            <button
              type="button"
              className="gs-win-btn gs-win-btn-main"
              disabled={busy}
              onClick={() => onAnswer(pair.yes.actionId)}
            >
              Pay
            </button>
          </>
        ) : many ? (
          <>
            <button
              type="button"
              className="gs-win-btn gs-win-btn-quiet"
              disabled={busy}
              onClick={() => onSkipAll(copies, pair.no.actionId)}
            >
              No to {allWord(copies)}
            </button>
            <button
              type="button"
              className="gs-win-btn gs-copies-each"
              disabled={busy}
              onClick={() => setEach(true)}
            >
              Choose each one
            </button>
            <button
              type="button"
              className="gs-win-btn gs-win-btn-main"
              disabled={busy}
              onClick={() => onYesToAll(copies, pair.yes.actionId)}
            >
              Yes to {allWord(copies)}
            </button>
          </>
        ) : (
          <>
            {quiet(noWord, pair.no.actionId)}
            <button
              type="button"
              className="gs-win-btn gs-win-btn-main"
              disabled={busy}
              onClick={() => onAnswer(pair.yes.actionId)}
            >
              {yesWord}
            </button>
          </>
        )
      }
    >
      {top && top.targets.length > 0 && (
        <span className="gs-win-target">
          Targeting {top.targets.map((t) => targetName(board, t)).join(" and ")}
        </span>
      )}
      {act
        ? decision.about?.effect && (
            <p className="gs-win-prompt gs-cost-effect">
              <ManaText text={decision.about.effect} />
            </p>
          )
        : // Spec 0172 -- a trigger keeps its sentence (it has no big card).
          (effect ?? decision.prompt) && (
            <p className="gs-win-prompt">
              <ManaText text={effect ?? decision.prompt ?? ""} />
            </p>
          )}
    </Bubble>
  );
}

/**
 * W-06 — the target of several copies of one trigger, beside the stack.
 * Spec 0172 (Decision 32, canvas option c; no tick box): one window for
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
  onInspect = null,
}: {
  decision: Decision;
  board: Snapshot;
  /** Spec 0173 -- what the window points at and keeps clear (GameWindow `Anchor`). */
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
  onInspect?: ((id: string) => void) | null;
}) {
  const about = decision.about!;
  const source = sourceOf(board, about.name);
  const count = about.copies ?? 1;
  const all = (about.copy ?? 1) === 1 && !each;
  // Spec 0055: what the card will do, and what to choose.
  const words = targetWords(decision.prompt, about.name, decision.arrange?.targets ?? null);
  const cancel = decision.arrange?.targets?.cancel ?? null;
  const action = words?.title ?? "Choose a target";
  const title = all ? `${action}, ${timesWord(count)}` : action;
  const choose = words?.choose ?? "Choose a target.";
  return (
    <Bubble
      anchor={anchor}
      geometry={geometry}
      label={`${about.name}: ${title}`}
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
            <button
              type="button"
              className="gs-win-btn gs-copies-each"
              disabled={busy}
              onClick={onEach}
            >
              Choose each one
            </button>
          )}
          {words?.decline && cancel && (
            <button
              type="button"
              className="gs-win-btn gs-win-decline"
              disabled={busy}
              onClick={() => (all ? onDeclineAll(cancel) : onAnswer(cancel))}
            >
              {words.decline}
            </button>
          )}
        </>
      }
    >
      {/* Spec 0172 -- a trigger keeps its sentence (it has no big card). */}
      {(words?.said ?? decision.prompt) && (
        <p className="gs-win-prompt">
          <ManaText text={words?.said ?? decision.prompt ?? ""} />
        </p>
      )}
      <p className="gs-win-prompt">
        <ManaText text={all ? `${choose.replace(/\.$/, "")} for ${allWord(count)}.` : choose} />
      </p>
      <div className="gs-win-chips">
        {/* Amendment 17: the question's own cancel is not a target. */}
        {decision.options
          .filter((o) => o.actionId !== decision.arrange?.targets?.cancel)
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
                  // Spec 0113 (W1-358, W1-301): "You", never "You (you)"; never an id.
                  o.objectId === `player:${board.seat}`
                    ? o.label
                      ? `${o.label} (you)`
                      : "You"
                    : (o.label ?? "This choice")
                }
              />
            </button>
          ))}
      </div>
    </Bubble>
  );
}

/**
 * W-05 — different triggers at once: their cards in the tray, clicked in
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
  onDone: (order: DecisionOption[]) => void;
}) {
  // Spec 0043: null is the suggested order, numbered from the start, so
  // Done is one click; the first tile clicked starts the player's own.
  const [picked, setPicked] = useState<string[] | null>(null);
  const options = decision.options;
  const groups = orderGroups(options);
  const suggested = sensibleOrder(groups).map((g) => g.key);
  const order = picked ?? suggested;
  // Spec 0177 (Decision 42) -- Done once every one is numbered (the
  // suggested order is: one click), the last one clicked too.
  const done = picked === null || picked.length === groups.length;
  return (
    <Tray
      geometry={geometry}
      label="Choose the order your triggers resolve in"
      from={`${capitalNumber(options.length)} triggers at once`}
      title="Which resolves first?"
      prompt={
        picked === null
          ? "They are numbered in a sensible order: damage first, payments last. Choose Done, or Start over and choose them in your own order. Click a numbered one to take it back with the ones after it."
          : "Choose them in the order they should resolve: 1 resolves first. Click a numbered one to take it back with the ones after it."
      }
      actions={
        <>
          <button
            type="button"
            className="gs-win-btn gs-win-btn-quiet"
            data-key="esc"
            disabled={busy || (picked !== null && picked.length === 0)}
            onClick={() => setPicked([])}
          >
            Start over
          </button>
          <button
            type="button"
            className="gs-win-btn gs-win-btn-main"
            disabled={busy || !done}
            onClick={() => onDone(orderOf(groups, order))}
          >
            Done
          </button>
        </>
      }
    >
      <p className="gs-win-prompt gs-pick-count">
        {order.length} of {groups.length}
      </p>
      <div className="gs-win-tiles">
        {groups.map((group) => {
          const o = group.options[0]!;
          const permanent = o.objectId ? cardOfAny(board, o.objectId) : null;
          // Spec 0058, item 8 -- a mutated creature's trigger: named and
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
              aria-label={`${name}${many}${at >= 0 ? `, number ${at + 1}` : ""}`}
              // Spec 0177 (Decision 42) -- a numbered one clicked again takes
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
              <BigCard card={card} name={name} words={words} artUrl={artUrl} />
              {source && (
                // Item 8: its card and its ability, always in words.
                <span className="gs-win-tile-says">
                  <b>{name}</b> <ManaText text={words} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Tray>
  );
}

/**
 * The card itself, large enough to read (owner 2026-10-30): its picture,
 * sharp; or, with no picture (a token, a deck imported without art), its
 * name, type and the ability's words on a plain card.
 */
function BigCard({
  card,
  name,
  words,
  artUrl,
}: {
  card: SnapshotCard | null;
  name: string;
  words: string;
  artUrl: (art: string) => string;
}) {
  if (card?.art) {
    return (
      <SharpCard
        className="gs-win-bigcard"
        low={artUrl(card.art)}
        high={closeUpOf(artUrl(card.art))}
        alt=""
      />
    );
  }
  return (
    <span className="gs-win-bigcard gs-win-bigcard-words">
      <b>{name}</b>
      {card && <i>{card.types}</i>}
      <span>
        <ManaText text={words} />
      </span>
    </span>
  );
}

function cardOfAny(board: Snapshot, id: string): SnapshotCard | null {
  return (
    [...board.battlefield, ...board.graveyard, ...board.exile, ...board.hand].find(
      (c) => c.id === id,
    ) ?? null
  );
}
