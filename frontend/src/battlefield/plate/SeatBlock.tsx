// One player's plate, with what it says and does.

import { memo, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useShownPlate } from "../motion/lifeTicks";
import { useLobbyConnection } from "../../shell/LobbyConnection";
import { FitName, useFit } from "../../ui/FitName";
import { TargetPointer } from "../casting/TargetPointer";
import { countNote, noteAttrs } from "../sigils/ControlNote";
import type { Snapshot, SnapshotCard, SnapshotCommander, SnapshotPlayer } from "../../match/board";
import { placeOf } from "../board/around";
import { usePerson } from "../board/people";
import { exilePile } from "../board/handCards";
import { fanCards, pileGlows } from "../board/pileFan";
import { sameProps } from "../board/sameProps";
import type { Place } from "../board/sizes";
import type { Question } from "../board/interaction";
import { PickGem } from "../casting/PickGem";
import { LibraryTop } from "../windows/LibraryTop";
import { PlateFace } from "./PlateFace";
import {
  MarkTile,
  PlateDungeon,
  PlateList,
  type PlateOpen,
  PlateRows,
  PlateSheets,
  useShownPrevent,
} from "./PlateRows";
import { reducedMotion } from "../motion/reducedMotion";
import { manaLines, type MarkFacts, plateMarks, plateWho, poisonOf } from "./plateMarks";
import { usePlateLight } from "../motion/turnStart";
import { SHARD_CLIPS } from "../motion/gameEnd";
import type { PlateLink } from "../windows/pause";
import { pictureUrl } from "../../cards/closeUp";
import type { ZoneName } from "../board/zoneTray";
import { ThisTurnButton } from "../board/thisTurn";
import { KnownTop } from "../board/knownTop";
import { COLOUR } from "../look/colours";
import { SeatsContext } from "./seats";
import { type PlateEnd, usePlateEnd } from "./plateEnd";
import { CommanderBox } from "./CommanderBox";
import { smallTop } from "./plate";
import { CompanionCard, HandIcon, ZoneIcon } from "./plateIcons";
import { libraryWarning, libraryWords, pileNote } from "../board/pileWords";
import {
  LIFE_HIT_FRAMES,
  LIFE_HIT_MS,
  lifeIsLong,
  POISON_PULSE_FRAMES,
  POISON_PULSE_MS,
} from "../motion/hitFrames";

/**
 * Everything a plate reads from the board, worked out once per
 * board by the rail: the plate is drawn again only when one of these (or
 * one of its other props) changes, not on every board (a land tapping
 * elsewhere leaves both plates as they were).
 */
interface PlateFacts {
  spectator: boolean;
  active: boolean;
  priority: boolean;
  /** The stack entry in focus targets this player. */
  targeted: boolean;
  /**
   * The owner's choice: whose that entry is, for its pointer's colour
   * above the life shield: "theirs" red, else gold (the stack edges' colours).
   */
  targetedBy: "mine" | "theirs";
  /** This player's share of its divided damage. */
  targetShare: number | undefined;
  exiled: number;
  glows: ReturnType<typeof pileGlows>;
  libTop: SnapshotCard | null;
  known: readonly SnapshotCard[];
  /** The rest of what the plate's marks are read from (plateMarks.tsx). */
  marks: Pick<MarkFacts, "who" | "emblems" | "curses" | "triggers">;
  /** Which cards made the mana floating now. */
  manaFrom: readonly string[];
  /** Another player plays this turn: who, and the card that did it. */
  control: { by: number; from: SnapshotCard | null } | null;
  /** What says a turn began for this player. */
  turn: { gameEpoch: number; turn: number; activeSeat: number };
  /**
   * A hit on this player stopped by "prevent the next N"
   * on this board: the damage wave's key and how much it stopped; else null.
   */
  preventSoaked: { key: string; prevented: number } | null;
  /**
   * The owner's choice: this viewer's own sideboard, for the
   * Sideboard tile on its own plate; null on every other plate (the other
   * player's is never sent).
   */
  sideboard: readonly SnapshotCard[] | null;
  /** This player's companion waiting beside the plate, seen by both. */
  companion: SnapshotCard | null;
  /** This player's commanders, in their box beside the plate. */
  commanders: readonly SnapshotCommander[];
}

export function plateFacts(
  board: Snapshot,
  player: SnapshotPlayer,
  mine: boolean,
  stackFocus: string | null,
  stackHidden: string | null = null,
): PlateFacts {
  const seat = player.seat;
  // The stack entry in focus targets this player: their life total glows, as a
  // targeted card does on the board. The entry pointed at (the Board's focus),
  // else the front one. Never ahead of the table: not while its card is hidden
  // on its way.
  const found = board.stack.find((e) => e.id === stackFocus) ?? board.stack[0];
  const focused = found && found.id !== stackHidden ? found : undefined;
  return {
    spectator: board.spectator === true,
    active: board.activeSeat === seat,
    priority: board.prioritySeat === seat,
    targeted: (focused?.targets ?? []).some((t) => "player" in t && t.player === seat),
    targetedBy:
      focused?.controller !== undefined &&
      focused.controller !== null &&
      focused.controller !== board.seat
        ? "theirs"
        : "mine",
    targetShare: focused?.shares?.[`player:${seat}`],
    // A spell prepared on a creature is drawn on it, not in the pile.
    exiled: exilePile(board).filter((card) => card.seat === seat).length,
    // A tile glows gold while it holds a card someone may still
    // use from there (a suspended card, not playable yet, does not light it).
    glows: pileGlows(fanCards(board), placeOf(seat, board.seat, board.around)),
    // This library's top card, when the game lets this
    // viewer see it (public, or theirs to look at): small on the tile.
    libTop: (board.libraryTop ?? []).find((c) => c.seat === seat) ?? null,
    // The cards this viewer put on top of its own
    // library (sent to it alone), shown while it points at its Library tile.
    known:
      mine && !board.spectator
        ? (board.knownTop ?? []).filter((c) => (c.owner ?? c.seat) === seat)
        : [],
    marks: {
      who: plateWho(board, player, mine),
      emblems: board.emblems ?? [],
      curses: board.battlefield.filter((card) => card.attachedToPlayer === seat),
      triggers: board.stack.filter((s) => s.kind === "trigger"),
    },
    manaFrom: manaLines(player, (id) => {
      const on = [...board.battlefield, ...board.graveyard, ...board.exile];
      return (on.find((c) => c.id === id) ?? board.stack.find((e) => e.source === id))?.name;
    }),
    control:
      player.controlledBy === undefined
        ? null
        : {
            by: player.controlledBy,
            from: player.controlledFrom
              ? ([...board.graveyard, ...board.exile, ...board.battlefield].find(
                  (card) => card.id === player.controlledFrom,
                ) ?? null)
              : null,
          },
    turn: { gameEpoch: board.gameEpoch, turn: board.turn, activeSeat: board.activeSeat },
    preventSoaked: soakedOn(board, seat),
    sideboard: mine && !board.spectator && board.sideboard ? board.sideboard : null,
    companion: (board.companions ?? []).find((c) => (c.owner ?? c.seat) === seat) ?? null,
    commanders: (board.commanders ?? []).filter((c) => c.seat === seat),
  };
}

/** The hits on [seat] stopped by "prevent the next N" on this board, as one. */
function soakedOn(board: Snapshot, seat: number): { key: string; prevented: number } | null {
  const hits = (board.damage?.hits ?? []).filter(
    (h) => h.by === "prevent-next" && "player" in h.target && h.target.player === seat,
  );
  return hits.length > 0 && board.damage
    ? { key: board.damage.key, prevented: hits.reduce((n, h) => n + (h.prevented ?? 0), 0) }
    : null;
}

/** What the question (and combat's selection) makes of a plate, as plain answers. */
export function plateChoice(
  board: Snapshot,
  seat: number,
  question: Question | null,
  aim: ReadonlySet<string> | null | undefined,
  dealGems: ReadonlyMap<string, number> | null = null,
  dealable: ReadonlySet<string> | null = null,
): {
  choosable: boolean;
  chosenTarget: boolean;
  chosenGem: number | null;
  libTopChoosable: boolean;
  companionChoosable: boolean;
  castable: string;
} {
  const id = `player:${seat}`;
  const libTop = (board.libraryTop ?? []).find((c) => c.seat === seat);
  const companion = (board.companions ?? []).find((c) => (c.owner ?? c.seat) === seat);
  const at = question?.chosen.indexOf(id) ?? -1;
  return {
    choosable: Boolean(question?.onBoard.has(id) || aim?.has(id) || dealable?.has(id)),
    chosenTarget: at >= 0,
    // The owner's choice: its gold gem number (targets are numbered
    // first, choosing.ts); while dealing, the damage it takes.
    chosenGem: dealGems ? (dealGems.get(id) ?? null) : at >= 0 ? at + 1 : null,
    libTopChoosable: !!libTop && Boolean(question?.onBoard.has(libTop.id)),
    // The companion's {3} is an option on its card.
    companionChoosable: !!companion && Boolean(question?.onBoard.has(companion.id)),
    // The commanders in their box that can be cast now; one there is no mana for is only read.
    castable: (board.commanders ?? [])
      .filter((c) => c.seat === seat && c.place === "command")
      .filter((c) => question?.onBoard.get(c.card.id)?.some((o) => o.payable !== false))
      .map((c) => c.card.id)
      .join(" "),
  };
}

/**
 * The pill under a player's name while their connection is
 * down or just back. It shrinks to its room, as the name does.
 */
function AwayPill({ link }: { link: PlateLink }) {
  const ref = useRef<HTMLSpanElement>(null);
  useFit(ref, link.word);
  return (
    <span ref={ref} className={`gs-seat-away${link.ok ? " gs-seat-away-ok" : ""}`}>
      {link.word}
    </span>
  );
}

function SeatBlockView({
  player,
  facts,
  mine,
  deciding = false,
  lit = false,
  end = null,
  link = null,
  choosable,
  chosenTarget,
  chosenGem = null,
  libTopChoosable,
  companionChoosable = false,
  castable = "",
  busy,
  sideboardPile = false,
  open = null,
  small = null,
  onOpen,
  onPick,
  onView,
}: {
  player: SnapshotPlayer;
  facts: PlateFacts;
  mine: boolean;
  /** This plate's part in the end of the game. */
  end?: PlateEnd | null;
  /** (pill) this player's connection is down, or just back. */
  link?: PlateLink | null;
  /** It is this player's move and you are waiting: the plate glows. */
  deciding?: boolean;
  /** In a game of 3 or 4: what waits at the front of the stack is theirs. */
  lit?: boolean;
  /** The question (or combat's selection) can point at this player. */
  choosable: boolean;
  /** Already chosen as a target of the spell being cast. */
  chosenTarget: boolean;
  /** The owner's choice: that target's gold gem number. */
  chosenGem?: number | null;
  /** The library's top card on view can be chosen. */
  libTopChoosable: boolean;
  /** The companion beside the plate can be paid for now. */
  companionChoosable?: boolean;
  /** The ids of the commanders that can be cast from their box now. */
  castable?: string;
  busy: boolean;
  /** Your Sideboard, the fourth pile in the row. */
  sideboardPile?: boolean;
  /**
   * In a game of 3 or 4 every other player's plate is small: how many stand above it, where
   * its player sits, and what turns the table to them (a click anywhere on it).
   */
  small?: { nth: number; place: Place; onTurn: (seat: number) => void } | null;
  /** What is open beside this plate (one thing on the whole screen). */
  open?: PlateOpen | null;
  onOpen: (open: { seat: number; what: PlateOpen } | null) => void;
  onPick: (id: string) => void;
  onView: (view: { seat: number; zone: ZoneName }) => void;
}) {
  const id = `player:${player.seat}`;
  const { active, priority, targeted, exiled, glows, libTop, known, spectator } = facts;
  // The player's own picture, beside their life total.
  const { lobby } = useLobbyConnection();
  const seats = useContext(SeatsContext)?.seats ?? lobby.match?.participants;
  const seatedAs = seats?.find((p) => p.seatNumber === player.seat)?.userId;
  const person = usePerson(player.seat);
  const [pointingLibrary, setPointingLibrary] = useState(false);
  // Before the game (turn 0) a library may not be dealt yet: the
  // companion question comes before the opening hands, so "Empty: Pat loses if
  // they have to draw" would be untrue. No warning until the first turn.
  const libWarn = facts.turn.turn === 0 || player.out ? null : libraryWarning(player.libraryCount);
  // The tiles' notes: "Your graveyard" / "Bob's graveyard".
  const whosePile = mine && !spectator ? "Your " : `${player.name}'s `;
  const firstBoard = useRef(true);
  useEffect(() => {
    firstBoard.current = false;
  });
  // The life steps down at each blow of the fights
  // playing (lifeTicks), and settles on the board's when they end.
  // Every other life change steps too, and poison on its badge.
  const shown = useShownPlate(player.seat, player.life, poisonOf(player));
  const life = shown.life;
  // Every mark this player has, one list for the rows and the list window.
  const prevent = useShownPrevent(player.seat, player.preventNext ?? 0, facts.preventSoaked);
  const marks = plateMarks({ player, poison: shown.poison, prevent, ...facts.marks });
  const dungeon = marks.find((m) => m.rooms);
  const side = mine ? "viewer" : "opponent";
  const place: Place = small?.place ?? side;
  const { seat } = player;
  const onTurn = small?.onTurn;
  // Anything on the plate with a click of its own keeps it.
  const turnHere = useCallback(
    (event: { target: EventTarget }) => {
      if (!(event.target as Element).closest("button")) onTurn?.(seat);
    },
    [onTurn, seat],
  );
  const openHere = useCallback(
    (what: PlateOpen | null) => onOpen(what && { seat, what }),
    [onOpen, seat],
  );
  const closeHere = useCallback(() => onOpen(null), [onOpen]);
  // What was open has gone: closed, so it never comes back by itself.
  const emptied =
    (open === "list" && marks.length === 0) ||
    (open === "sheets" && !player.stickerSheets) ||
    (open === "dungeon" && !dungeon);
  useEffect(() => {
    if (emptied) closeHere();
  }, [emptied, closeHere]);
  const lifeRef = useRef<HTMLButtonElement>(null);
  // A turn begins for this player: the light runs along
  // the plate's top edge and the shield glows.
  const runRef = useRef<HTMLSpanElement>(null);
  usePlateLight(facts.turn, player.seat, runRef, lifeRef);
  // The end of the game, on this plate.
  const plateRef = useRef<HTMLDivElement>(null);
  const flareRef = useRef<HTMLSpanElement>(null);
  usePlateEnd(end, plateRef, lifeRef, flareRef);
  const broken = end?.role === "lost" && end.how === "life";
  const hitsSeen = useRef(shown.hits);
  useEffect(() => {
    if (shown.hits === hitsSeen.current) return;
    hitsSeen.current = shown.hits;
    const shield = lifeRef.current;
    if (!shield || typeof shield.animate !== "function" || reducedMotion()) return;
    // The canvas's A: a short red shake as the number drops.
    shield.animate(LIFE_HIT_FRAMES, { duration: LIFE_HIT_MS, easing: "ease-out" });
  }, [shown.hits]);
  // And a poison hit pulses its row's picture.
  const poisonSeen = useRef(shown.poisonHits);
  useEffect(() => {
    if (shown.poisonHits === poisonSeen.current) return;
    poisonSeen.current = shown.poisonHits;
    const tile = plateRef.current?.querySelector('[data-count-kind="poison"]');
    if (!tile || typeof tile.animate !== "function" || reducedMotion()) return;
    tile.animate(POISON_PULSE_FRAMES, { duration: POISON_PULSE_MS, easing: "ease-out" });
  }, [shown.poisonHits]);
  const rows = (
    <PlateRows
      player={player}
      marks={marks}
      manaFrom={facts.manaFrom}
      side={side}
      open={open}
      onOpen={openHere}
    />
  );
  return (
    // A raised plate: picture, name and life in a banner, the
    // piles in a row, and the player's marks on the plate's inner
    // side, so the rest never moves. Whose turn: the plate's top edge.
    <div
      ref={plateRef}
      className={`gs-seat gs-seat-${mine ? "viewer" : "opponent"}${active ? " gs-seat-active" : ""}${deciding ? " gs-seat-deciding" : ""}${end ? ` gs-seat-${end.role}` : ""}${link?.grey ? " gs-seat-dropped" : ""}${link?.glow ? " gs-seat-back" : ""}${small ? " gs-seat-small" : ""}${player.out ? " gs-seat-out" : ""}${person ? ` ${person.look}` : ""}${lit ? " gs-seat-lit" : ""}`}
      style={small ? { top: smallTop(small.nth) } : undefined}
      onClick={small && !player.out ? turnHere : undefined}
      data-link={link ? link.word : undefined}
      data-seat={player.seat}
      data-end={end ? `${end.role}:${end.how}` : undefined}
      data-library={player.libraryCount}
      data-priority={priority ? "true" : undefined}
    >
      <span ref={runRef} className="gs-seat-run" />
      {/* The owner's choice: another player plays this turn. */}
      {facts.control && <ControlChain control={facts.control} />}
      {/* The owner's choice: the companion waiting beside the plate. */}
      {facts.companion && (
        <CompanionCard
          card={facts.companion}
          mine={mine && !spectator}
          owner={player.name}
          choosable={companionChoosable}
          busy={busy}
          onPick={onPick}
        />
      )}
      {!small && facts.commanders.length > 0 && (
        <CommanderBox
          commanders={facts.commanders}
          who={facts.marks.who}
          side={mine ? "viewer" : "opponent"}
          castable={castable}
          busy={busy}
          onPick={onPick}
        />
      )}
      {end?.role === "won" && <span ref={flareRef} className="gs-seat-flare" />}
      {mine && rows}
      <div className="gs-seat-head">
        <PlateFace
          lobby={lobby}
          userId={seatedAs}
          art={person?.art ?? null}
          name={player.name}
          you={mine && !spectator}
          dropped={link?.grey === true}
        />
        <span className="gs-seat-who">
          {/* 12 characters in full, smaller if need be. */}
          <FitName
            className="gs-seat-name"
            name={player.name}
            note={noteAttrs(player.name, mine && !spectator ? "That's you." : null)}
          />
          {/* This turn's counts (spells, life gained, a permanent left) or, while the
              game is paused and nothing changes, the connection's pill ("Dropped", then
              "Away N min"; green "Catching up", "Back"). */}
          {link ? (
            <AwayPill link={link} />
          ) : (
            <ThisTurnButton
              counts={player.thisTurn}
              name={player.name}
              side={mine ? "viewer" : "opponent"}
              waiting={facts.turn.turn === 0}
            />
          )}
        </span>
        <button
          type="button"
          ref={lifeRef}
          className={`gs-life${active ? " gs-life-active" : ""}${choosable ? " gs-choosable" : ""}${targeted ? " gs-targeted" : ""}${targeted && !chosenTarget && facts.targetedBy === "theirs" ? " gs-targeted-theirs" : ""}${chosenTarget ? " gs-chosen-target" : ""}${lifeIsLong(life) ? " gs-life-long" : ""}${broken ? " gs-life-broken" : ""}`}
          data-life={life}
          data-object-id={id}
          data-choosable={choosable ? "true" : undefined}
          data-chosen-target={chosenTarget ? "true" : undefined}
          disabled={busy && choosable}
          onClick={() => (small && !choosable ? small.onTurn(seat) : onPick(id))}
        >
          {/* The shield itself (its picture), and, broken,
              its three pieces and the crack across them. */}
          <span className="gs-life-shield">
            {broken &&
              SHARD_CLIPS.map((clip) => (
                <span key={clip} className="gs-life-shard" style={{ clipPath: clip }} />
              ))}
            {broken && (
              <svg className="gs-life-crack" viewBox="0 0 55 65" preserveAspectRatio="none">
                <g
                  fill="none"
                  stroke={COLOUR.orange96}
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M14 30 L22 27 L27 31 L33 25 L41 27" />
                  <path d="M27 31 L25 41 L29 50 L27 60" />
                  <path d="M22 27 L18 16 L20 8" />
                  <path d="M33 25 L38 14" />
                  <path d="M25 41 L16 47" />
                  <path d="M29 50 L37 54" />
                </g>
              </svg>
            )}
          </span>
          <span className="gs-life-n">{life}</span>
          {/* The owner's choice: a target of the stack item
              in focus, or one you have chosen: the pointer above the shield, in
              the item's owner's colour (one you chose is yours: gold). */}
          {(targeted || chosenTarget) && (
            <TargetPointer
              inside={false}
              theirs={targeted && !chosenTarget && facts.targetedBy === "theirs"}
              share={targeted && !chosenTarget ? facts.targetShare : undefined}
            />
          )}
          {/* The owner's choice: chosen: the gold gem, never a word tag. */}
          {/* Or, while damage is dealt, the damage it takes (orange). */}
          {chosenGem !== null && <PickGem n={chosenGem} />}
        </button>
      </div>
      <div className="gs-zones">
        {small && (
          <div
            className="gs-zone"
            {...noteAttrs(`${whosePile}hand`, `${countNote(player.handCount, "card")}.`)}
            data-zone-tile={`${place}:hand`}
          >
            <HandIcon />
            <span className="gs-zone-n">{player.handCount}</span>
          </div>
        )}
        {/* Gold when nearly empty, red when empty: a draw
            from an empty library loses the game (CR 704.5b). */}
        <div
          className={`gs-zone${libWarn ? ` gs-zone-${libWarn}` : ""}`}
          // No note over the cards known on top: they open in
          // its place, and the count is on the tile. A warning still shows.
          {...(known.length > 0 && !libWarn
            ? {}
            : noteAttrs(
                `${whosePile}library`,
                (libWarn &&
                  libraryWords(player.libraryCount, mine && !spectator ? null : player.name)) ||
                  `${countNote(player.libraryCount, "card")}.`,
              ))}
          data-warning={libWarn ?? undefined}
          data-zone-tile={`${place}:library`}
          onMouseEnter={mine && !spectator ? () => setPointingLibrary(true) : undefined}
          onMouseLeave={mine && !spectator ? () => setPointingLibrary(false) : undefined}
          tabIndex={known.length > 0 ? 0 : undefined}
          onFocus={known.length > 0 ? () => setPointingLibrary(true) : undefined}
          onBlur={known.length > 0 ? () => setPointingLibrary(false) : undefined}
        >
          <ZoneIcon zone="library" />
          <span className="gs-zone-n">{player.libraryCount}</span>
          <span className="gs-zone-key">{libWarn === "empty" ? "Next draw loses" : "Library"}</span>
        </div>
        {pointingLibrary && <KnownTop cards={known} />}
        <LibraryTop
          card={libTop}
          choosable={libTopChoosable}
          busy={busy}
          quiet={firstBoard.current}
          four={sideboardPile}
          whose={mine && !spectator ? "your" : `${player.name}'s`}
          onPick={onPick}
        />
        <button
          type="button"
          className={`gs-zone${glows.graveyard ? " gs-zone-playable" : ""}`}
          {...noteAttrs(`${whosePile}graveyard`, pileNote(player.graveyardCount, glows.graveyard))}
          onClick={() => onView({ seat: player.seat, zone: "graveyard" })}
          data-zone-tile={`${place}:graveyard`}
          data-playable={glows.graveyard ? "true" : undefined}
          data-rise-from={`pile:${player.seat}:graveyard`}
        >
          <ZoneIcon zone="graveyard" />
          <span className="gs-zone-n">{player.graveyardCount}</span>
          <span className="gs-zone-key">Graveyard</span>
        </button>
        <button
          type="button"
          className={`gs-zone${glows.exile ? " gs-zone-playable" : ""}`}
          {...noteAttrs(`${whosePile}exile`, pileNote(exiled, glows.exile))}
          onClick={() => onView({ seat: player.seat, zone: "exile" })}
          data-zone-tile={`${place}:exile`}
          data-playable={glows.exile ? "true" : undefined}
          data-rise-from={`pile:${player.seat}:exile`}
        >
          <ZoneIcon zone="exile" />
          <span className="gs-zone-n">{exiled}</span>
          <span className="gs-zone-key">Exile</span>
        </button>
        {/* The owner's choice: your own sideboard's count, on your
            plate only; a click looks at it (nothing to choose). */}
        {sideboardPile && (
          <button
            type="button"
            className="gs-zone"
            {...noteAttrs(
              "Your sideboard",
              `${countNote(facts.sideboard?.length ?? 0, "card")}. Open it to look at them; nothing to choose.`,
            )}
            onClick={() => onView({ seat: player.seat, zone: "sideboard" })}
            data-zone-tile="viewer:sideboard"
          >
            <span className="gs-zone-n">{facts.sideboard?.length ?? 0}</span>
            <span className="gs-zone-key">Sideboard</span>
          </button>
        )}
      </div>
      {small && marks[0] && (
        <button
          type="button"
          className="gs-small-marks"
          data-seat={seat}
          onClick={() => openHere(open === "list" ? null : "list")}
          {...noteAttrs(marks.map((m) => m.name).join(", "), "See what they mean.")}
        >
          <MarkTile
            mark={marks[0]}
            side="opponent"
            data={{ "data-seat": seat, "data-count-kind": marks[0].kind }}
          />
          {marks[0].n !== undefined && <b>{marks[0].n}</b>}
        </button>
      )}
      {!mine && !small && rows}
      {open === "list" && marks.length > 0 && (
        <PlateList
          anchor={plateRef.current}
          side={side}
          who={facts.marks.who}
          marks={marks}
          ringTempted={player.ringTempted}
          onSheets={() => openHere("sheets")}
          onDungeon={() => openHere("dungeon")}
          onClose={closeHere}
        />
      )}
      {open === "dungeon" && dungeon && (
        <PlateDungeon anchor={plateRef.current} side={side} mark={dungeon} onClose={closeHere} />
      )}
      {open === "sheets" && player.stickerSheets && (
        <PlateSheets
          anchor={plateRef.current}
          side={side}
          who={facts.marks.who}
          player={player}
          onClose={closeHere}
        />
      )}
    </div>
  );
}

/** A plate, drawn again only when what it shows changed. */
export const SeatBlock = memo(SeatBlockView, sameProps);

/**
 * While another player controls this one (Mindslaver: `controlledBy`), a thin
 * gold chain runs round the plate, the card that did it in a gold-rimmed
 * square at its top-left corner (`controlledFrom`, when this viewer sees it).
 * It comes in as the turn begins and goes when control ends (CSS, so reduce
 * motion simply shows it).
 */
function ControlChain({ control }: { control: NonNullable<PlateFacts["control"]> }) {
  const { by: controlledBy, from } = control;
  const art = from?.crop ?? from?.art ?? null;
  return (
    <span className="gs-control" data-controlled-by={controlledBy}>
      <svg className="gs-control-chain">
        <rect className="gs-control-under" x="0" y="0" width="100%" height="100%" rx="10" />
        <rect className="gs-control-links" x="0" y="0" width="100%" height="100%" rx="10" />
        <rect className="gs-control-shine" x="0" y="0" width="100%" height="100%" rx="10" />
      </svg>
      {from && (
        <span className="gs-control-sign" data-card={from.id}>
          {art && <img src={pictureUrl(art)} alt="" draggable={false} />}
          <svg viewBox="0 0 24 24">
            <path
              d="M12 3 L20 7 V17 L12 21 L4 17 V7 Z"
              fill="none"
              stroke={COLOUR.white}
              strokeWidth="1.8"
            />
            <circle cx="12" cy="12" r="3" fill={COLOUR.white} />
          </svg>
        </span>
      )}
    </span>
  );
}
