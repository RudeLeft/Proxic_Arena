// The owner's choice: the small pieces
// every game window draws, written once: a card's small picture, a card large
// enough to read, what a chosen target is called, and an option's words when
// it has none. They were copied in the question windows and TriggerWindows.tsx,
// and copies drift apart.

import type { Snapshot, SnapshotCard, TargetRef } from "../../match/board";
import { useState } from "react";
import type { NamedFace } from "../../match/decision";
import { SharpCard, closeUpOf, namedPictureUrl } from "../../cards/closeUp";
import { CardFace, figure, lookOf } from "../card/CardFace";
import { ManaText } from "../card/ManaCost";
import { SmallPlaque, StackPlaque } from "../card/StackPlaque";
import { RulesWords } from "../card/RulesWords";
import { cardNoteAttrs, noteAttrs, type NoteAttrs } from "../sigils/ControlNote";

/**
 * An option with no words of its own: "This choice",
 * never its actionId (a protocol key).
 */
export const NO_LABEL = "This choice";

/**
 * A card the screen can show, by id: on the battlefield, in your hand, in another
 * player's hand where the game shows it to you (Telepathy, Mindslaver), in a
 * graveyard or exile, a companion or a commander beside a plate, or your own sideboard.
 * The one lookup: the windows' copy and the dice windows' copy searched
 * fewer piles than the game screen's, so a window could name a card the screen showed
 * as "a card". A board built by hand (a test's, the catalog's) may leave out the other
 * hands, as the windows' copy never read them.
 */
export function cardOf(board: Snapshot, id: string | null | undefined): SnapshotCard | null {
  if (!id) return null;
  return (
    [
      ...board.battlefield,
      ...board.hand,
      ...((board.otherHands as SnapshotCard[] | undefined) ?? []),
      ...board.graveyard,
      ...board.exile,
      ...(board.companions ?? []),
      ...(board.sideboard ?? []),
      // A commander in its box, or gone where only its box still shows it.
      ...(board.commanders ?? []).map((c) => c.card),
      // A hand as this viewer saw it, opened from the list.
      ...(board.seenHands ?? []).flatMap((hand) => hand.cards),
    ].find((c) => c.id === id) ?? null
  );
}

/**
 * What one target is called: a player's name (or "you", where the window
 * says so for your own seat), a spell's, a card's -- never a seat number,
 * never the name of a face-down card this
 * player may not know.
 */
export function targetName(
  board: Snapshot,
  target: string | TargetRef,
  yourSeat: "you" | "name" = "name",
): string {
  const id =
    typeof target === "string"
      ? target
      : "player" in target
        ? `player:${target.player}`
        : target.object;
  if (id.startsWith("player:")) {
    const seat = Number(id.slice("player:".length));
    if (yourSeat === "you" && seat === board.seat) return "you";
    return board.players.find((p) => p.seat === seat)?.name ?? "the other player";
  }
  const entry = board.stack.find((s) => s.id === id);
  if (entry) return entry.name;
  const card = cardOf(board, id);
  if (!card) return "a card";
  return card.faceDown && !card.known ? "a face-down card" : card.name;
}

/**
 * A card's picture, small, as the board draws it. `name` and `art` stand in
 * for the card's own (a trigger's: its stack entry's picture); with no card,
 * the name alone. A click opens the close-up (the owner's choice).
 */
export function Picture({
  card,
  name,
  art,
  artUrl,
  onInspect = null,
}: {
  card: SnapshotCard | null;
  name?: string;
  art?: string | null;
  artUrl: (art: string) => string;
  /** The owner's choice: a click on the small picture opens the card's close-up. */
  onInspect?: ((id: string) => void) | null;
}) {
  const look = lookOf(card?.kind ?? "other", card?.types ?? "");
  const shown = art !== undefined ? art : (card?.art ?? null);
  const face = (
    // The owner's choice: its whole name (wrapping to a
    // second line), its foot only power and toughness (gs-win-face).
    <div className={`bf-card bf-look-${look} gs-win-face`}>
      {/* The owner's choice: a trigger or ability with no picture: its plaque, small. */}
      {!card && !shown ? (
        <SmallPlaque name={name ?? ""} />
      ) : (
        <CardFace
          name={card?.name ?? name ?? ""}
          look={look}
          type=""
          pt={card ? figure(card) : ""}
          art={shown ? artUrl(shown) : null}
          faceDown={card?.faceDown ?? false}
          known={card?.known ?? true}
          // The owner's choice: a flipped card's picture upside down.
          flipped={!!card?.flipped && shown === card.art}
          // The owner's choice: no picture: the card's words in its place.
          text={shown ? null : (card?.rulesText ?? null)}
        />
      )}
    </div>
  );
  // A face-down card this player may not know opens nothing (its close-up would show only its back).
  if (!card || !onInspect || (card.faceDown && !card.known)) return face;
  return (
    <button
      type="button"
      className="gs-win-picture-open"
      {...noteAttrs(`Look at ${card.name}`, "Opens its close-up.")}
      onClick={() => onInspect(card.id)}
    >
      {face}
    </button>
  );
}

/**
 * The owner's choice: the hover note of a card drawn only as its picture, for the
 * button that holds it, so the Tab key's focus shows it too.
 * A card drawn in words, or its back, needs none.
 */
export function cardNote(
  card: SnapshotCard | null,
  name?: string,
): NoteAttrs | Record<string, never> {
  if (!card?.art || (card.faceDown && !card.known)) return {};
  // The owner's choice: the card note's look, its pointer at the card.
  return cardNoteAttrs({ name: name ?? card.name, seat: card.seat });
}

/**
 * The card itself, large enough to read: its sharp
 * picture; or, with no picture (a token, a deck imported without art), its
 * name, type and -- where the window gives them -- the ability's words on a
 * plain card. A card this player may not know is its back.
 * The owner's choice: a picture whose name is written nowhere beside it carries
 * the card's name as its hover note.
 */
export function BigCard({
  card,
  name,
  words,
  artUrl,
  small,
  named,
}: {
  card: SnapshotCard | null;
  /** The name on the plain card, when not the card's own ("Goblin (graveyard)"). */
  name?: string;
  /** The ability's words on the plain card (a trigger's). */
  words?: string;
  artUrl: (art: string) => string;
  small?: boolean;
  /** Its name is written beside it, or its button carries its note (`cardNote`): the picture takes none. */
  named?: boolean;
}) {
  const cls = `gs-win-bigcard${small ? " gs-win-bigcard-small" : ""}`;
  if (card?.faceDown && !card.known) {
    return <span className={`${cls} gs-win-bigcard-back`} />;
  }
  if (card?.art) {
    return (
      <SharpCard
        // The owner's choice: a flipped card: its own card upside down.
        className={`${cls}${card.flipped ? " bf-scan-flipped" : ""}`}
        low={artUrl(card.art)}
        high={closeUpOf(artUrl(card.art))}
        data={named ? undefined : cardNoteAttrs({ name: name ?? card.name, seat: card.seat })}
      />
    );
  }
  return (
    <span className={`${cls} gs-win-bigcard-words`}>
      <b>{name ?? card?.name ?? ""}</b>
      {card && <i>{card.types}</i>}
      {words !== undefined && (
        <span>
          <ManaText text={words} />
        </span>
      )}
      {/* The owner's choice: else the card's own rules text, with mana symbols. */}
      {words === undefined && card?.rulesText && <RulesWords text={card.rulesText} />}
    </span>
  );
}

/**
 * A card known by its name alone (a name being chosen, a card in no deck): its real picture from
 * Arena's own copy, or the plaque with its words where Arena has no picture of it.
 */
export function NamedCard({ name, types, text }: NamedFace) {
  const [missing, setMissing] = useState<string | null>(null);
  if (missing === name) {
    return (
      <span className="gs-win-bigcard bf-plaque-frame">
        <StackPlaque name={name} text={text ?? ""} kind={types ?? ""} />
      </span>
    );
  }
  const url = namedPictureUrl(name);
  return (
    <SharpCard
      key={name}
      className="gs-win-bigcard"
      low={url}
      high={closeUpOf(url)}
      onFailed={() => setMissing(name)}
    />
  );
}
