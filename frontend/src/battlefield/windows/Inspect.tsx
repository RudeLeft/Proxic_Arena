// The close-up of a card, or of what is on the stack.

import { ESCAPE_ORDER } from "../look/layers";
import { Fragment, useEffect, useRef, useState } from "react";
import { extraWords } from "../card/SpellMarks";
import { capitalNumber, ordinalWord } from "../../base/words";
import { type Snapshot, type SnapshotCard, targetKey } from "../../match/board";
import { cardOf } from "./windowParts";
import { REBALANCED_LINE } from "../../cards/cardNames";
import { PeekFoot, WindowButton, WindowShell } from "./GameWindow";
import { sameTrigger, stackWords } from "./triggers";
import { closeUpOf, SharpCard } from "../../cards/closeUp";
import { CloseUpSections } from "../card/CloseUpSections";
import { costChange, ManaCost, ManaText } from "../card/ManaCost";
import { RulesWords } from "../card/RulesWords";
import { nameOf } from "../plate/seats";

// --- looking at things --------------------------------------------------------------------

export function Inspect({
  card,
  name,
  costNow,
  artUrl,
  board,
  mySeat,
  onClose,
}: {
  card: SnapshotCard | null;
  name: string;
  /** What its cast costs right now, when Forge has said. */
  costNow: string | null;
  artUrl: (art: string) => string;
  board: Snapshot;
  /** -1 for a spectator: nobody's "yours". */
  mySeat: number;
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement | null>(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  const hidden = card && card.faceDown && !card.known;
  // Spec 0187 (Decision 49 D8) -- a two-faced card's other face, when its
  // deck brought that face's picture (`backArt`).
  const [turned, setTurned] = useState(false);
  const shownArt = card && turned && card.backArt ? card.backArt : card?.art;
  // Spec 0262 (Decision 128 S3 A) -- a picture that would not load: the card's name and type on the block.
  const [failedArt, setFailedArt] = useState<string | null>(null);
  // Turned over, the title is the other face's name (the sections still
  // describe the face that is up: the game sends no other).
  const shownName =
    card && turned && card.backArt && card.faces?.length === 2
      ? (card.faces.find((f) => f !== card.name) ?? name)
      : name;
  return (
    // Amendment 18 -- Space or Peek fades this window too. Spec 0170 (Decision
    // 22) -- a close-up owns Escape first. Spec 0222 (F-LAY-12) -- a close-up
    // holds the keyboard: Tab stays inside it.
    <WindowShell
      frame="closeUp"
      holds="closeUp"
      escape={{ rank: ESCAPE_ORDER.closeUp, on: onClose }}
      backdrop={onClose}
    >
      {shownArt && !hidden && failedArt !== shownArt ? (
        // The close-up copy (AMENDMENT 8): the table's copy is 384 px
        // wide, and this is drawn at up to 300 px times the screen's
        // scaling. The table's copy shows until it is whole (spec 0015).
        <SharpCard
          key={shownArt}
          // Spec 0230 (Decision 100) -- a flipped card: its own card upside down (Turn over shows it unflipped).
          className={`gs-inspect-art${card?.flipped && !(turned && card.backArt) ? " bf-scan-flipped" : ""}`}
          low={artUrl(shownArt)}
          high={closeUpOf(artUrl(shownArt))}
          onFailed={() => setFailedArt(shownArt)}
        />
      ) : (
        <div
          className={`gs-inspect-art gs-inspect-noart${card && !hidden ? " gs-inspect-words" : ""}`}
        >
          {hidden ? (
            "Face down"
          ) : !card ? (
            "No picture"
          ) : shownArt ? (
            <>
              <b className="gs-inspect-words-name">{shownName}</b>
              <i className="gs-inspect-words-type">{card.types}</i>
            </>
          ) : (
            // Spec 0220 (Decision 95 S4 A) -- no picture: the card's name,
            // type and rules text, with mana symbols, in the picture's place.
            <>
              <b className="gs-inspect-words-name">{shownName}</b>
              <i className="gs-inspect-words-type">{card.types}</i>
              {card.rulesText && <RulesWords text={card.rulesText} />}
            </>
          )}
        </div>
      )}
      <div className="gs-inspect-text">
        <h2 className="gs-inspect-name">
          {shownName}
          {card && !hidden && (costNow ?? card.manaCost) && (
            <ManaCost
              cost={(costNow ?? card.manaCost)!}
              change={costChange(costNow, card.manaCost)}
            />
          )}
        </h2>
        {card && !hidden && (
          <>
            <p className="gs-inspect-types">{card.types}</p>
            {card.rebalanced && (
              <p className="gs-inspect-rebalanced" data-rebalanced="">
                {REBALANCED_LINE}
              </p>
            )}
            {/* Spec 0058, item 2 -- why it costs what it does now. */}
            {card.costWhy && (
              <p className="gs-inspect-costwhy">
                <ManaText text={card.costWhy} />
              </p>
            )}
            {/* Spec 0058, item 8 -- a mutated creature: the cards in it, top first. */}
            {card.merged && card.merged.length > 1 && (
              <>
                <p className="gs-inspect-merged">
                  <b>Cards in this creature:</b>{" "}
                  {card.merged.map((p, i) => (i === 0 ? `${p.name} (top)` : p.name)).join(", ")}
                </p>
                <p className="gs-inspect-merged-note">
                  A mutated creature has every ability of its cards.
                </p>
              </>
            )}
            <InspectFacts card={card} />
            {/* Spec 0187 (Decision 50 D5) -- the fixed sections, one item per line. */}
            <CloseUpSections card={card} board={board} mySeat={mySeat} artUrl={artUrl} />
            <InspectChips card={card} thisTurn={card.seat === board.activeSeat} />
          </>
        )}
        {/* Spec 0057, item 2 -- Peek and "or hold Space" left, Close right. */}
        <PeekFoot className="gs-inspect-foot">
          {card?.backArt && !hidden && (
            <WindowButton className="gs-inspect-turn" onClick={() => setTurned(!turned)}>
              Turn over
            </WindowButton>
          )}
          <WindowButton ref={close} className="gs-inspect-close" onClick={onClose}>
            Close
          </WindowButton>
        </PeekFoot>
      </div>
    </WindowShell>
  );
}

/**
 * Phase 9 W-19 -- in exile, why it is there and whether you may play it.
 * Spec 0187: whose it is, what is attached to it and its pair are the
 * close-up's own sections now (CloseUpSections), one item per line.
 */
function InspectFacts({ card }: { card: SnapshotCard }) {
  const rows: [string, string][] = [];
  if (card.exiledBy) rows.push(["Exiled by", card.exiledBy]);
  if (card.playable) rows.push(["You may", "play it from exile"]);
  if (rows.length === 0) return null;
  return (
    <dl className="gs-inspect-facts">
      {rows.map(([k, v]) => (
        <Fragment key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

/** Phase 9 W-19 -- its state now, as chips. */
function InspectChips({ card, thisTurn }: { card: SnapshotCard; thisTurn: boolean }) {
  const chips = [
    // Spec 0187 -- tapped, attacking, blocking, the Ring, a sector and a
    // sprocket are sigils: the close-up's "Sigils on this card" says them.
    // Spec 0239 (G17) -- on the other player's turn it may have come in turns ago.
    card.sick && (thisTurn ? "New this turn: can't attack yet" : "Can't attack yet"),
    card.token && "Token",
  ].filter((c): c is string => typeof c === "string");
  if (chips.length === 0) return null;
  return (
    <ul className="gs-inspect-chips">
      {chips.map((chip) => (
        <li key={chip}>{chip}</li>
      ))}
    </ul>
  );
}

/**
 * Spec 0045 -- a stack object, close up: the card it came from, large,
 * beside what it does, why it triggered, what it targets, whose it is,
 * its place in the order and how many copies of it wait together.
 */
export function StackInspect({
  board,
  id,
  mySeat,
  artUrl,
  onClose,
}: {
  board: Snapshot;
  id: string;
  mySeat: number | null;
  artUrl: (art: string) => string;
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement | null>(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  const at = board.stack.findIndex((entry) => entry.id === id);
  const entry = board.stack[at]!;
  const source = entry.source ? cardOf(board, entry.source) : null;
  const art = source?.art && !(source.faceDown && !source.known) ? source.art : entry.art;
  let copies = 1;
  while (board.stack[at + copies] && sameTrigger(entry, board.stack[at + copies]!)) copies++;
  const whose =
    entry.controller === mySeat
      ? "Yours"
      : (board.players.find((p) => p.seat === entry.controller)?.name ?? "Theirs");
  const targets = entry.targets.map((t) => {
    const name =
      "player" in t
        ? t.player === mySeat
          ? "you"
          : (board.players.find((p) => p.seat === t.player)?.name ?? "a player")
        : nameOf(board, t.object);
    // Spec 0100, item 4 -- its share of the damage the caster divided.
    const share = entry.shares?.[targetKey(t)];
    return share !== undefined ? `${name} (${share} damage)` : name;
  });
  const kind =
    entry.kind === "trigger" ? "Triggered ability" : entry.kind === "ability" ? "Ability" : "Spell";
  return (
    // Amendment 18, spec 0170, spec 0222 -- as the card's close-up.
    <WindowShell
      frame="closeUp"
      holds="closeUp"
      escape={{ rank: ESCAPE_ORDER.closeUp, on: onClose }}
      backdrop={onClose}
    >
      {art ? (
        <SharpCard className="gs-inspect-art" low={artUrl(art)} high={closeUpOf(artUrl(art))} />
      ) : (
        <div className="gs-inspect-art gs-inspect-noart">{entry.name}</div>
      )}
      <div className="gs-inspect-text">
        <h2 className="gs-inspect-name">
          {entry.name}
          {entry.manaCost && <ManaCost cost={entry.manaCost} />}
        </h2>
        <p className="gs-inspect-types">{kind}, on the stack</p>
        <dl className="gs-inspect-facts">
          {/* A trigger's and an ability's words are the game's own. */}
          {entry.kind !== "spell" && (
            <>
              <dt>Does</dt>
              <dd>
                <ManaText text={stackWords(entry.description, entry.name)} />
              </dd>
            </>
          )}
          {/* Spec 0100 -- a spell: what its caster chose (X, the modes,
                the extra costs), in words. */}
          {entry.x !== undefined && (
            <>
              <dt>X</dt>
              <dd data-close-x={entry.x}>X is {entry.x}</dd>
            </>
          )}
          {entry.modes && entry.modes.length > 0 && (
            <>
              <dt>Modes</dt>
              <dd>
                <ul className="gs-inspect-modes">
                  {entry.modes.map((mode, i) => (
                    <li
                      key={i}
                      className={mode.chosen ? "gs-mode-on" : "gs-mode-off"}
                      data-mode={mode.chosen ? "chosen" : "not-chosen"}
                    >
                      {mode.text}
                    </li>
                  ))}
                </ul>
              </dd>
            </>
          )}
          {extraWords(entry.extra, entry.kicks).length > 0 && (
            <>
              <dt>Cast</dt>
              <dd data-close-extra={entry.extra?.join(" ")}>
                {extraWords(entry.extra, entry.kicks).join(", ")}
              </dd>
            </>
          )}
          {entry.why && (
            <>
              <dt>Why</dt>
              <dd>{entry.why}</dd>
            </>
          )}
          {targets.length > 0 && (
            <>
              <dt>{targets.length === 1 ? "Target" : "Targets"}</dt>
              <dd>{targets.join(", ")}</dd>
            </>
          )}
          <dt>Whose</dt>
          <dd>{whose}</dd>
          <dt>Order</dt>
          <dd>{at === 0 ? "Resolves next" : `Resolves ${ordinalWord(at + 1)}`}</dd>
          {copies > 1 && (
            <>
              <dt>Copies</dt>
              <dd>{capitalNumber(copies)} copies, resolving one after another</dd>
            </>
          )}
        </dl>
        {/* Spec 0057, item 2 -- Peek and "or hold Space" left, Close right. */}
        <PeekFoot className="gs-inspect-foot">
          <WindowButton ref={close} className="gs-inspect-close" onClick={onClose}>
            Close
          </WindowButton>
        </PeekFoot>
      </div>
    </WindowShell>
  );
}
