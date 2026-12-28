// The small window beside a clicked card: what it can do, and why not.

import { ESCAPE_ORDER } from "../look/layers";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MessageNote } from "../sigils/ControlNote";
import type { SnapshotCard } from "../../match/board";
import type { DecisionOption, NotNowRow } from "../../match/decision";
import { notePlace } from "../casting/choosing";
import type { Box, Geometry } from "../board/layoutTypes";
import { type Anchor, WindowButton, WindowShell } from "./GameWindow";
import { ManaText } from "../card/ManaCost";
import { abilityParts } from "../card/abilities";
import { screenZoom, unzoomRect } from "../board/uiScale";

/**
 * Phase 9 W-16 (owner 2026-11-03, option A) -- what a card can do: its
 * picture and name once; each ability with its cost first and large (a
 * green +1, a red -3, mana), then its words; the abilities it can't use
 * now greyed with why; and for a card that can't be played, the reason.
 */
export function ActionPopup({
  anchor,
  geometry,
  name,
  card,
  artUrl,
  options,
  notNow,
  why,
  busy,
  onChoose,
  onInspect,
  onClose,
}: {
  /** Spec 0173 (Decision 43) -- its card and what it keeps clear (pointing.ts). */
  anchor: Anchor;
  geometry: Geometry;
  name: string;
  card: SnapshotCard | null;
  artUrl: (art: string) => string;
  options: DecisionOption[];
  notNow: NotNowRow[];
  why: string | null;
  busy: boolean;
  onChoose: (actionId: string) => void;
  onInspect: () => void;
  onClose: () => void;
}) {
  const first = useRef<HTMLButtonElement | null>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  // Spec 0267 item 20 (Decision 139 Q3 B) -- a row without its own cost starts at the left (gs-ab-bare).
  const cost = (c: string | null, kind: string | null) =>
    c ? (
      <span className={`gs-ab-cost gs-ab-${kind ?? "mana"}`}>
        {kind === "mana" ? <ManaText text={c} /> : c.replace("-", "−")}
      </span>
    ) : null;
  return (
    // Amendment 22: Space or Peek fades the ability menu too (owner 2026-11-06).
    // Spec 0170 (Decision 22) -- Escape closes the pop-up, after a close-up, the
    // game menu and a plate pop-out. Spec 0173 (Decision 43, replacing the
    // owner's 2026-11-03 "centred over the card") -- a window like any other:
    // beside its card by Decision 35's order, its notch at the card with the
    // same gap, never off the table.
    <WindowShell
      frame="popup"
      escape={{ rank: ESCAPE_ORDER.actionPopup, on: onClose }}
      pointer=""
      place={{ anchor, geometry, width: POPUP_W }}
    >
      <div className="gs-popup-head">
        {card?.art && !(card.faceDown && !card.known) && (
          <img className="gs-popup-pic" src={artUrl(card.art)} alt="" draggable={false} />
        )}
        <span>
          <span className="gs-popup-name">{name}</span>
          {card?.types && <span className="gs-popup-count">{card.types}</span>}
        </span>
      </div>
      {why && (
        <p className="gs-popup-why">
          <b>Not now.</b> <ManaText text={why} />
        </p>
      )}
      {(options.length > 0 || notNow.length > 0) && (
        <ul className="gs-popup-actions">
          {/* Spec 0061, item 1 -- the play this card can't make now, first and
              greyed, with why: its only choices throw it away. */}
          {notNow
            .filter((row) => row.use)
            .map((row) => (
              <li key={row.label} className="gs-ab-no gs-ab-use-no" data-use={row.use}>
                <span className="gs-ab-words">
                  <span className="gs-ab-said gs-ab-title">{row.label}</span>
                  <em className="gs-ab-why">{row.why}</em>
                </span>
              </li>
            ))}
          {playFirst(options).map((o, i) => {
            const use = o.use ?? null;
            if (use) {
              // Spec 0057, item 5 -- play it (gold, the main choice), or
              // throw it away for something (red: says what is lost).
              const plays = use.kind === "land" || use.kind === "spell";
              const price = use.cost ?? (plays ? o.cost : null);
              return (
                <li key={o.actionId}>
                  <button
                    ref={i === 0 ? first : undefined}
                    type="button"
                    // Spec 0258 item 20 -- cast face down: neither the main play nor a discard.
                    className={`gs-option gs-ab gs-ab-use${plays ? " gs-ab-play" : use.kind === "facedown" ? "" : " gs-ab-discard"}${
                      o.payable ? "" : " gs-option-unpayable"
                    }`}
                    data-use={use.kind}
                    disabled={busy}
                    onClick={() => onChoose(o.actionId)}
                  >
                    <span className="gs-ab-words">
                      <span className="gs-ab-said gs-ab-title">
                        <ManaText text={plays || !price ? use.title : `${use.title}: ${price}`} />
                        {plays && price && (
                          <span className="gs-ab-use-cost">
                            <ManaText text={price} />
                          </span>
                        )}
                      </span>
                      {use.line && (
                        <span className="gs-ab-line">
                          <ManaText text={use.line} />
                        </span>
                      )}
                      {!o.payable && <em className="gs-ab-why">Not enough mana right now</em>}
                    </span>
                  </button>
                </li>
              );
            }
            const parts = abilityParts(o.label ?? o.actionId, name);
            return (
              <li key={o.actionId}>
                <button
                  ref={i === 0 ? first : undefined}
                  type="button"
                  className={`gs-option gs-ab${parts.cost ? "" : " gs-ab-bare"}${o.payable ? "" : " gs-option-unpayable"}`}
                  disabled={busy}
                  onClick={() => onChoose(o.actionId)}
                >
                  {cost(parts.cost, parts.kind)}
                  <span className="gs-ab-words">
                    {/* Amendment 13 (item 4) -- one paragraph, symbols inline. */}
                    <span className="gs-ab-said">
                      <ManaText text={parts.text} />
                    </span>
                    {!o.payable && <em className="gs-ab-why">Not enough mana right now</em>}
                  </span>
                </button>
              </li>
            );
          })}
          {notNow
            .filter((row) => !row.use)
            .map((row) => {
              const parts = abilityParts(row.label, name);
              return (
                <li key={row.label} className={`gs-ab gs-ab-no${parts.cost ? "" : " gs-ab-bare"}`}>
                  {cost(parts.cost, parts.kind)}
                  <span className="gs-ab-words">
                    <span className="gs-ab-said">
                      <ManaText text={parts.text} />
                    </span>
                    <em className="gs-ab-why">{row.why}</em>
                  </span>
                </li>
              );
            })}
        </ul>
      )}
      <div className="gs-popup-foot">
        <WindowButton
          look="second"
          ref={options.length === 0 ? first : null}
          className="gs-btn-small"
          onClick={onInspect}
        >
          Look Closer
        </WindowButton>
        <WindowButton look="second" className="gs-btn-small" onClick={onClose}>
          Close
        </WindowButton>
      </div>
    </WindowShell>
  );
}

/** Spec 0222 (F-LAY-14) -- the "nothing to do" note's time (game.css `.gs-nothing-note`, 2.7s). */
export const NOTHING_NOTE_MS = 2700; // not paced: a limit (spec 0106)

/** Spec 0173 -- the action pop-up's width (game.css `.gs-popup`). */
const POPUP_W = 380;

/**
 * Spec 0058, item 4 -- the note by a clicked card that has nothing to do
 * right now (it keeps its blue ring); it fades after about two seconds.
 * Spec 0189 (Decision 59) -- its words from choosing.ts `nothingWords`.
 */
export function NothingNote({ box, text, onDone }: { box: Box; text: string; onDone: () => void }) {
  return (
    <MessageNote
      className="gs-nothing-note"
      text={text}
      style={{ left: Math.max(box.x + box.w / 2, 160), top: box.y - 8 }}
      onAnimationEnd={onDone}
    />
  );
}

/**
 * Spec 0176 (Decision 40) -- a wrong click's note: the game's reason (or,
 * spec 0189, choosing.ts `nothingWords`), at the card once it has
 * shaken, for about three seconds (GameScreen's `wrong`).
 */
export function WrongNote({ box, text }: { box: Box; text: string }) {
  const self = useRef<HTMLDivElement | null>(null);
  // Spec 0177 (the 0176 note fix) -- placed once measured: never over its
  // card or any gem (choosing.ts notePlace). Above the card until then.
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const note = self.current;
    // Spec 0212 -- in the screen's own units (its zoom undone).
    const z = screenZoom(note);
    const parent = (note?.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    const frame = parent ? unzoomRect(parent, z) : undefined;
    if (!note || !frame || frame.width === 0) return;
    const gems = [...document.querySelectorAll(".bf-gem")].map((g) => {
      const r = unzoomRect(g.getBoundingClientRect(), z);
      return { x: r.left - frame.left, y: r.top - frame.top, w: r.width, h: r.height };
    });
    setAt(
      notePlace(box, { w: note.offsetWidth, h: note.offsetHeight }, gems, {
        x: 0,
        y: 0,
        w: frame.width,
        h: frame.height,
      }),
    );
  }, [box]);
  return (
    <MessageNote
      ref={self}
      className="gs-nothing-note gs-wrong-note"
      text={text}
      data-wrong-note=""
      data-placed={at ? "true" : undefined}
      style={
        at
          ? { left: at.x, top: at.y, transform: "none" }
          : { left: Math.max(box.x + box.w / 2, 160), top: box.y - 8 }
      }
    />
  );
}

/** Spec 0057, item 5 -- the card's play first, then the rest in the game's order. */
export function playFirst(options: DecisionOption[]): DecisionOption[] {
  const plays = (o: DecisionOption) => o.use?.kind === "land" || o.use?.kind === "spell";
  return [...options.filter(plays), ...options.filter((o) => !plays(o))];
}
