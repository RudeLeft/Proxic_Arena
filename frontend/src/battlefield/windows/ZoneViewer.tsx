// A pile opened: its cards, and the ones that can be played.

import { ESCAPE_ORDER } from "../look/layers";
import { useEffect, useRef } from "react";
import { TargetPointer } from "../casting/TargetPointer";
import { cardNoteAttrs, noteAttrs } from "../sigils/ControlNote";
import { capital, countWords } from "../../base/words";
import type { Snapshot } from "../../match/board";
import { exilePile } from "../board/handCards";
import { PeekFoot, WindowButton, WindowShell } from "./GameWindow";
import { groupCopies, lookedOn, sinceThen, type ZoneName, zoneNotes } from "../board/zoneTray";
import { arrowKeys } from "../../ui/arrowKeys";
import { CloseMark } from "./CloseMark";
import { Titled } from "./Titled";

/**
 * Phase 9 W-18 (owner 2026-11-02, option A) -- a graveyard or exile as the
 * card tray: the cards as pictures, newest first, copies as one "×N";
 * tabs for each player's graveyard and exile. In exile a card says why it
 * is there (what exiled it, a suspend's time counters) and whether you may
 * play it from there. A card opens its close-up, on top.
 */
export function ZoneViewer({
  board,
  seat,
  zone,
  mySeat,
  artUrl,
  onZone,
  onInspect,
  onClose,
  nameable = null,
  onName,
  aimed = null,
  castable = null,
  onCast,
}: {
  /**
   * Spec 0106 Amendment 1 (owner 2026-11-19, "cast from the viewer") -- the
   * cards here this player may play now (the game's options, as the fan
   * offers them): they breathe as on the table, and a click plays it.
   */
  castable?: ReadonlySet<string> | null;
  onCast?: (id: string) => void;
  board: Snapshot;
  seat: number;
  zone: ZoneName;
  /**
   * Spec 0100, item 5 -- the cards here the stack entry in focus aims at
   * (they wear its corners, as on the table), and whether it is the other
   * player's.
   */
  aimed?: { ids: ReadonlySet<string>; theirs: boolean } | null;
  /** W-12: while a card is being named, the cards here it may name, and naming one. */
  nameable?: ReadonlySet<string> | null;
  onName?: (id: string) => void;
  /** -1 for a spectator: every pile is somebody else's. */
  mySeat: number;
  artUrl: (art: string) => string;
  onZone: (view: { seat: number; zone: ZoneName }) => void;
  onInspect: (id: string) => void;
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement | null>(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  // Spec 0113 (W1-288): "Their graveyard" when the name is missing, never "Their's".
  const whose = (s: number) => {
    if (s === mySeat) return "Your";
    const name = board.players.find((p) => p.seat === s)?.name;
    return name ? `${name}'s` : "Their";
  };
  const seenHand = (s: number) => (board.seenHands ?? []).find((h) => h.seat === s);
  const pile = (s: number, z: ZoneName) =>
    (z === "graveyard"
      ? board.graveyard
      : z === "exile"
        ? exilePile(board)
        : z === "sideboard"
          ? // Spec 0215 -- your own sideboard (the other player's is never sent).
            s === mySeat
            ? (board.sideboard ?? [])
            : []
          : (seenHand(s)?.cards ?? board.otherHands)
    ).filter((c) => (z === "sideboard" ? true : c.seat === s));
  // Spec 0245 (Decision 107 S9) -- a hand this player looked at and can't be
  // sure of any more: the list as it was seen, in the order it was shown.
  const asSeen = zone === "hand" ? seenHand(seat) : undefined;
  const cards = groupCopies(
    asSeen
      ? asSeen.cards
      : pile(seat, zone)
          .slice()
          // Newest first: Forge's timestamp is when it arrived where it is.
          .sort((a, b) => (b.enteredAt ?? 0) - (a.enteredAt ?? 0)),
    castable ?? undefined,
  );
  const count = pile(seat, zone).length;
  const title = asSeen
    ? `${whose(seat)} hand, as you saw it`
    : zone === "hand"
      ? `${whose(seat)} hand: the cards you can see`
      : `${whose(seat)} ${zone}`;
  // Spec 0215 -- the sideboard has no "newest": cards wait there from the start.
  const sorted = zone === "sideboard" ? "kept outside the game" : "newest first";
  // Your piles first, then theirs; a hand only when it is the one open.
  const seats = [...board.players]
    .sort((a, b) => Number(b.seat === mySeat) - Number(a.seat === mySeat))
    .map((p) => p.seat);
  const tabs = seats.flatMap((s) =>
    (["graveyard", "exile"] as ZoneName[]).map((z) => ({ seat: s, zone: z })),
  );
  if (zone === "hand") tabs.push({ seat, zone });
  // Spec 0215 -- your sideboard's tab, while you have one.
  if (mySeat >= 0 && (board.sideboard ?? []).length > 0)
    tabs.push({ seat: mySeat, zone: "sideboard" });
  else if (zone === "sideboard") tabs.push({ seat, zone });
  return (
    // Amendment 18, spec 0170, spec 0222 -- as a close-up: Peek fades it,
    // Escape and a click beside it close it, Tab stays inside it.
    <WindowShell
      frame="zone"
      holds="closeUp"
      escape={{ rank: ESCAPE_ORDER.closeUp, on: onClose }}
      backdrop={onClose}
    >
      <div className="gs-ztray-head">
        <h2 className="gs-viewer-title">
          <Titled>{title}</Titled>
        </h2>
        <span className="gs-ztray-count">
          {asSeen
            ? lookedOn(asSeen)
            : count === 0
              ? "Empty"
              : `${capital(countWords(count, "card"))}, ${sorted}`}
        </span>
        <button
          ref={close}
          type="button"
          className="gs-ztray-close"
          onClick={onClose}
          {...noteAttrs("Close")}
        >
          <CloseMark />
        </button>
      </div>
      <div className="gs-ztray-tabs" onKeyDown={arrowKeys("across")}>
        {tabs.map((t) => {
          const on = t.seat === seat && t.zone === zone;
          const n = pile(t.seat, t.zone).length;
          return (
            // Spec 0242 (Decision 105 S5 B) -- the game's button look, the open tab softly tinted.
            <WindowButton
              key={`${t.seat}:${t.zone}`}
              look="second"
              className={`gs-btn-small gs-ztray-tab${on ? " gs-btn-on" : ""}`}
              onClick={() => onZone(t)}
            >
              {t.zone === "hand"
                ? seenHand(t.seat)
                  ? "Hand As Seen"
                  : "Hand"
                : `${whose(t.seat)} ${t.zone}`}{" "}
              · {n}
            </WindowButton>
          );
        })}
      </div>
      {asSeen && asSeen.since.length > 0 && (
        <p className="gs-ztray-since">
          <b>Since then:</b> {sinceThen(asSeen)}
        </p>
      )}
      {cards.length === 0 && <p className="gs-viewer-empty">Nothing here.</p>}
      <ul className={`gs-ztray-cards${zone === "hand" ? " board-other-hand" : ""}`}>
        {cards.map(({ card, copies }) => {
          const notes = zoneNotes(card, zone);
          const naming = !!nameable?.has(card.id);
          const casts = !naming && !!castable?.has(card.id) && !!onCast;
          const picture = card.faceDown && !card.known ? null : card.art;
          return (
            <li key={card.id}>
              <button
                type="button"
                className={`gs-viewer-card gs-ztray-card${naming ? " gs-nameable" : ""}${casts ? " gs-castable" : ""}`}
                data-aimed={aimed?.ids.has(card.id) ? "true" : undefined}
                data-object-id={card.id}
                data-choosable={casts ? "true" : undefined}
                // Decision 127 -- a card drawn only as its picture: its name is its hover note,
                // in the card note's look (spec 0265, Decision 133).
                {...(picture
                  ? cardNoteAttrs({ name: card.name, seat: card.owner ?? card.seat })
                  : {})}
                onClick={() =>
                  naming && onName
                    ? onName(card.id)
                    : casts
                      ? onCast?.(card.id)
                      : onInspect(card.id)
                }
              >
                {picture ? (
                  <img src={artUrl(picture)} alt="" draggable={false} />
                ) : (
                  <span className="gs-ztray-plain">
                    <b>{card.faceDown && !card.known ? "Face Down" : card.name}</b>
                    <span>{card.types}</span>
                  </span>
                )}
                {copies > 1 && <span className="gs-ztray-many">×{copies}</span>}
                {aimed?.ids.has(card.id) && <TargetPointer theirs={aimed.theirs} />}
              </button>
              {notes.length > 0 && <span className="gs-ztray-note">{notes.join(", ")}</span>}
            </li>
          );
        })}
      </ul>
      {/* Spec 0057, item 2 -- Peek and "or hold Space", clear of the close. */}
      <PeekFoot className="gs-ztray-foot" />
    </WindowShell>
  );
}
