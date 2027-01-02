// What the game screen draws over the table: the card being cast, mana, rolls and the windows.

import type { TrayBeside } from "../windows/GameWindow";
import { commandCardBox } from "./companion";
import { isWing } from "./around";
import { ManaBalls } from "../casting/manaBalls";
import { TurnSweep } from "../motion/turnStart";
import { PlayerFlights } from "../motion/flights";
import type { People } from "./people";
import { sameProps } from "./sameProps";
import { RollsOverlay } from "../windows/DiceWindows";
import { OPPONENT_HAND_ORIGIN } from "./sizes";
import { preparedMarkBox } from "./copies";
import { libraryTopBox } from "../windows/LibraryTop";
import { anchors, boxAt } from "../motion/motion";
import { memo } from "react";
import type { ComponentProps, Dispatch, JSX, RefObject, SetStateAction } from "react";
import type { Box, Geometry } from "./layoutTypes";
import type { Snapshot, SnapshotCard, SnapshotReveal, StackEntry } from "../../match/board";
import { circlesCover, type AsideRun, type Offset } from "../casting/stepAside";
import type { BoardData } from "./boardData";
import type { CastOrigin } from "../casting/theirCast";
import type { TheirGlide } from "../casting/castingTimes";
import type { PayMark } from "../casting/payPicks";
import type { BallLedger, PaymentGroup } from "../casting/manaBalls";
import type { Decision, DecisionOption } from "../../match/decision";
import { ReplayLayer, type ReplayPair } from "./replay";
import type { MatchState } from "../../match/state";
import { PICTURE_M, type PictureSize } from "../../ui/pictureSizes";
import type { LobbyState, MatchSeatView } from "../../lobby/state";
import type { MatchSocket } from "../../match/connection";
import { stackSpotBoxes } from "../motion/stackPlaces";
import { turnOf } from "../plate/TurnBar";
import { CombatAim } from "../casting/CombatAim";
import { AimPointer } from "../casting/AimPointer";
import { spellOf } from "../casting/castOnItsWay";
import { CastingCard } from "../casting/CastingCard";
import { CastingFlight } from "../casting/CastingFlight";
import { RevealTray, REPLAY_RING_C } from "../windows/RevealTray";
import { RESTART_HOLD_MS } from "../windows/restart";
import { WindowFacts } from "../windows/GameWindow";
import { playingFor, voteLine } from "../windows/playersWords";
import { AbandonTold, type useAbandonShown } from "../windows/AbandonWindow";
import { AwayWindow } from "../windows/AwayWindow";
import { Avatar } from "../../ui/avatars";
import { avatarOf, rankOf } from "../../lobby/lobbyView";
import { awayEndText } from "../../match/words";
import { theirRing } from "../casting/theirRing";
import { ActionPopup, NothingNote, WrongNote } from "../windows/ActionPopup";
import { windowAsk } from "../casting/pointing";
import { cardOf } from "../windows/windowParts";
import { pictureUrl } from "../../cards/closeUp";

/**
 * Where the other player's spell was cast from, on the table:
 * the back that left their fan (as it was drawn), a card of theirs you were
 * shown, their hand's place (a spectator's bottom player, whose hand is not
 * drawn), or their pile's tile.
 */
function placeOf(
  origin: CastOrigin,
  fan: { hidden: readonly Box[]; shown: ReadonlyMap<string, Box> },
  g: Geometry,
  at?: (objectId: string) => Box | null,
  card?: string,
): TheirGlide {
  const where = anchors(g);
  // A card cast from a fan beside a plate (Light Up the
  // Stage's, a foretold card, a suspended one at 0) rises from where it
  // stood there, as one cast from the hand does.
  // One cast from the top of a library its viewer saw
  // on the tile (Future Sight's) rises from the small card there.
  if (origin.zone === "library" && origin.faceUp && !isWing(origin.side))
    return { box: libraryTopBox(g, origin.side), origin: { x: 0, y: 0 } };
  if ((origin.zone === "graveyard" || origin.zone === "exile") && card && at) {
    const stood = at(card);
    if (stood) return { box: stood, origin: { x: 0, y: 0 } };
  }
  // Out of the commander's box.
  const command =
    origin.zone === "command" || origin.zone === "partner"
      ? commandCardBox(g, origin.side, origin.zone)
      : null;
  if (command) return { box: command, origin: { x: 0, y: 0 } };
  // Out of the prepared mark on its creature.
  if (origin.zone === "prepared") {
    const creature = origin.on && at ? at(origin.on) : null;
    if (creature)
      return { box: preparedMarkBox(creature, g.cardW, g.cardH), origin: { x: 0, y: 0 } };
    return { box: boxAt(where[`${origin.side}:exile`], g), origin: { x: 0.5, y: 0.5 } };
  }
  if (origin.zone === "hand") {
    if (origin.side === "opponent") {
      const box =
        (origin.shown ? fan.shown.get(origin.shown) : undefined) ??
        (origin.back !== null ? fan.hidden[origin.back] : undefined);
      if (box) return { box, origin: OPPONENT_HAND_ORIGIN };
    }
    const at = where[`${origin.side}:hand`];
    return {
      box: {
        x: at.x - g.cardW / 2,
        y: at.y - g.cardH / 2,
        w: g.cardW,
        h: g.cardH,
        scale: 1,
        rotation: 0,
        z: 0,
      },
      origin: { x: 0.5, y: 0.5 },
    };
  }
  return { box: boxAt(where[`${origin.side}:${origin.zone}`], g), origin: { x: 0.5, y: 0.5 } };
}

/** A roll has been made since this page opened ([since]: the newest before it). */
function rollsSince(board: Snapshot, since: number | null): boolean {
  const newest = since ?? Number.MAX_SAFE_INTEGER;
  return (board.rolls ?? []).some((roll) => roll.n > newest);
}

/**
 * The overlay's parts, drawn again only when what they are given
 * changed: not for the board's own marks and ghosts coming and going. The
 * dice and the turn's sweep by what they show (the sweep by whose turn it
 * is); the flights and the mana balls on every new board, as before (each
 * compares the board with the last, or notes where the pool's mana is).
 */
const KeptRollsOverlay = memo(RollsOverlay, sameProps);

const KeptPlayerFlights = memo(PlayerFlights);

const KeptTurnSweep = memo(TurnSweep, sameProps);

const KeptManaBalls = memo(ManaBalls);

const NO_PAYMENTS: NonNullable<Snapshot["payments"]> = [];

/**
 * The medallion's ring, filled to [progress] (0..1) as
 * the replay plays: set on the ring itself, so the screen is not redrawn for it.
 */
function replayRing(progress: number) {
  const ring = document.querySelector<SVGCircleElement>(".gs-reveal-replaying .gs-reveal-ring-pg");
  if (ring) ring.style.strokeDashoffset = String(REPLAY_RING_C * (1 - progress));
}

/** Everything over the table, in its order. */
export function tableOverlay({
  atRef,
  at,
  geometryRef,
  geometry,
  casting,
  asideRun,
  data,
  theirCast,
  theirOrigin,
  riseFrom,
  lastFan,
  board,
  rollsBefore,
  rollsArrived,
  rollsNow,
  payPicks,
  balls,
  ballsLanded,
  declaring,
  aimAt,
  marked,
  aiming,
  decision,
  aimCopy,
  aimCard,
  castBox,
  castShown,
  aimSource,
  aimAttach,
  flight,
  departing,
  artUrl,
  departingHidden,
  asideDone,
  flyingOnto,
  backInHand,
  goneTile,
  landFlight,
  castFrom,
  ownPileRise,
  castOwing,
  castCost,
  castPaid,
  castingHiddenBy,
  freeCasting,
  freeRisen,
  setRisen,
  theirBack,
  setBackDone,
  replayNow,
  setReplaying,
  awayRefusal,
  setGame,
  reveal,
  catching,
  replayOffered,
  startReplay,
  acting,
  actingAs,
  closeReports,
  setChatOpen,
  setLogAsk,
  holdingWindow,
  game,
  mine,
  gameWindow,
  traySubject,
  awayLong,
  abandon,
  matchId,
  finished,
  theirName,
  theirId,
  lobby,
  people,
  started,
  setKeptWaiting,
  waitKey,
  playOn,
  manyLeft,
  socketRef,
  wrong,
  nothing,
  selected,
  offer,
  setNothing,
  why,
  castingAt,
  theirHand,
  objectName,
  busy,
  answer,
  setInspecting,
  setSelected,
  setOffer,
  setWhy,
}: {
  atRef: RefObject<((objectId: string) => Box | null) | null>;
  at: (objectId: string) => Box | null;
  geometryRef: RefObject<Geometry | null>;
  geometry: Geometry;
  casting: SnapshotCard | null;
  asideRun: RefObject<AsideRun | null>;
  data: BoardData;
  theirCast: SnapshotCard | null;
  theirOrigin: CastOrigin | null;
  riseFrom: RefObject<{ id: string; glide: TheirGlide } | null>;
  lastFan: RefObject<{ hidden: Box[]; shown: Map<string, Box> }>;
  board: Snapshot;
  rollsBefore: RefObject<number | null>;
  rollsArrived: RefObject<Map<number, number>>;
  rollsNow: number;
  payPicks: ReadonlyMap<string, PayMark>;
  balls: RefObject<BallLedger>;
  ballsLanded: () => void;
  declaring: Decision | null;
  aimAt: Set<string> | null;
  marked: string[];
  aiming: boolean;
  decision: Decision | null;
  aimCopy: StackEntry | null;
  aimCard: SnapshotCard | null;
  castBox: (geometry: Geometry, card: SnapshotCard) => Box;
  /** Its outline there: a card printed lying down is turned to be read. */
  castShown: (geometry: Geometry, card: SnapshotCard) => Box;
  aimSource: SnapshotCard | null;
  aimAttach: string | null;
  flight: {
    card: SnapshotCard;
    reveal: boolean;
    hidden: boolean;
    key: number;
    battlefield: Set<string>;
    from?: Offset | null;
    spot?: Box | null;
    landed?: boolean;
  } | null;
  departing: SnapshotCard | null;
  artUrl: (sha: string) => string;
  departingHidden: boolean;
  asideDone: (key: string) => void;
  flyingOnto: string | null;
  backInHand: boolean;
  goneTile: (card: SnapshotCard, geometry: Geometry) => Box | null;
  landFlight: (key: number) => void;
  castFrom: RefObject<{ id: string; box: Box } | null>;
  ownPileRise: (card: SnapshotCard, geometry: Geometry) => Box | null;
  castOwing: string[] | null;
  castCost: string[] | null;
  castPaid: PaymentGroup | null;
  castingHiddenBy: string | null;
  freeCasting: SnapshotCard | null;
  freeRisen: () => void;
  setRisen: Dispatch<SetStateAction<string | null>>;
  theirBack: RefObject<{
    id: string;
    key: number;
    card: SnapshotCard;
    origin: CastOrigin;
    faceUp: boolean;
    backId: string | null;
  } | null>;
  setBackDone: Dispatch<SetStateAction<number>>;
  replayNow: { pair: ReplayPair; n: number } | null;
  setReplaying: Dispatch<SetStateAction<{ pair: ReplayPair; n: number } | null>>;
  awayRefusal: SnapshotReveal | null;
  setGame: Dispatch<SetStateAction<MatchState>>;
  reveal: SnapshotReveal | null;
  catching: boolean;
  replayOffered: boolean;
  startReplay: () => void;
  acting: { name: string; face: JSX.Element } | null;
  actingAs: (
    actingSeat: number | null,
    size?: PictureSize,
  ) => { name: string; face: JSX.Element } | null;
  closeReports: (shown: SnapshotReveal) => void;
  setChatOpen: Dispatch<SetStateAction<boolean>>;
  setLogAsk: Dispatch<SetStateAction<number>>;
  holdingWindow: string | null;
  game: MatchState;
  mine: MatchSeatView | undefined;
  gameWindow: (geometry: Geometry) => JSX.Element;
  /** The stack or casting card asked about (GameWindow WindowFacts). */
  traySubject: (geometry: Geometry) => TrayBeside | null;
  awayLong: boolean;
  abandon: ReturnType<typeof useAbandonShown>;
  matchId: string;
  finished: boolean;
  theirName: string;
  theirId: string | null;
  lobby: LobbyState;
  people: People | null;
  started: boolean;
  setKeptWaiting: Dispatch<SetStateAction<string | null>>;
  /** What Keep waiting is about: this drop, and how many have agreed to play on. */
  waitKey: string | null;
  playOn: NonNullable<ComponentProps<typeof AwayWindow>["playOn"]> | null;
  /** More than one other player is still in the game. */
  manyLeft: boolean;
  socketRef: RefObject<MatchSocket | null>;
  wrong: { objectId: string; text: string; n: number } | null;
  nothing: { objectId: string; n: number; text: string } | null;
  selected: string | null;
  offer: DecisionOption[] | null;
  setNothing: Dispatch<SetStateAction<{ objectId: string; n: number; text: string } | null>>;
  why: { objectId: string; text: string } | null;
  castingAt: (geometry: Geometry) => Box | null;
  theirHand: () => Box[];
  objectName: (id: string) => string;
  busy: boolean;
  answer: (actionId: string | null) => boolean;
  setInspecting: Dispatch<SetStateAction<string | null>>;
  setSelected: (next: SetStateAction<string | null>) => void;
  setOffer: (next: SetStateAction<DecisionOption[] | null>) => void;
  setWhy: Dispatch<SetStateAction<{ objectId: string; text: string } | null>>;
}) {
  atRef.current = at;
  geometryRef.current = geometry;
  const aside = casting && asideRun.current?.card === casting.id ? asideRun.current : null;
  // Their fan as drawn now; the casting card, first
  // seen, rises from the fan as it was drawn just before.
  const fan = { hidden: [] as Box[], shown: new Map<string, Box>() };
  for (const card of data.opponentHand) {
    const box = at(card.id);
    if (!box) continue;
    if (card.shown) fan.shown.set(card.id, box);
    else fan.hidden.push(box);
  }
  if (theirCast && theirOrigin && riseFrom.current?.id !== theirCast.id) {
    riseFrom.current = {
      id: theirCast.id,
      glide: placeOf(theirOrigin, lastFan.current, geometry, at, theirCast.id),
    };
  }
  lastFan.current = fan;
  // Made only where a window shows it.
  const theirFace = () => (
    <Avatar
      avatar={theirId ? avatarOf(lobby, theirId) : null}
      size={PICTURE_M}
      rank={theirId ? rankOf(lobby, theirId) : undefined}
      noted
    />
  );
  return (
    <>
      {/* Only once a roll has been made since the page opened. */}
      {board && rollsSince(board, rollsBefore.current) && (
        <KeptRollsOverlay
          rolls={board.rolls ?? []}
          stack={board.stack}
          since={rollsBefore.current ?? Number.MAX_SAFE_INTEGER}
          arrived={rollsArrived.current}
          now={rollsNow}
          at={at}
          spot={stackSpotBoxes(geometry, 1)[0] ?? null}
        />
      )}
      {/* The crown, the initiative, emblems, the Ring,
                    energy's sparks and mana coming in, flying (flights.tsx);
                    and, when the turn becomes yours, the band of light. */}
      {board && <KeptPlayerFlights board={board} />}
      {board && <KeptTurnSweep board={turnOf(board)} geometry={geometry} />}
      {board && (
        <KeptManaBalls
          payments={board.payments ?? NO_PAYMENTS}
          battlefield={board.battlefield}
          picked={payPicks}
          at={at}
          geometry={geometry}
          ledger={balls.current}
          onLanded={ballsLanded}
          aside={aside}
        />
      )}
      {/* The blade from the
                      attackers (blockers, blue) chosen so far to the pointer. */}
      {declaring && aimAt && (
        <CombatAim
          geometry={geometry}
          from={[...new Set(marked.map(at))].filter((box) => box !== null)}
          targets={aimAt}
          tone={declaring.kind === "declareBlockers" ? "block" : "attack"}
        />
      )}
      {aiming && decision && (
        <AimPointer
          key={decision.decisionId}
          geometry={geometry}
          from={
            aimCopy && at(aimCopy.id)
              ? at(aimCopy.id)
              : aimCard
                ? castShown(geometry, aimCard)
                : aimSource
                  ? at(aimSource.id)
                  : board?.stack[0]
                    ? at(board.stack[0].id)
                    : null
          }
          attach={aimAttach}
        />
      )}
      {/* The owner's choice: one card, one
                      journey: the card cast (or cancelled) goes on as the SAME
                      element, keyed by its card, from its place to where it
                      went; never replaced by a second drawing. One list, so the
                      key carries the element from "being cast" to "on its way". */}
      {[
        ...(flight && !flight.hidden && flight.card.id !== casting?.id ? [flight.card] : [])
          .concat(departing && departing.id !== flight?.card.id ? [departing] : [])
          .map((card) => {
            const journey = flight && flight.card.id === card.id ? flight : null;
            const onStack = journey
              ? board?.stack.find((entry) => spellOf(entry, card.id))
              : undefined;
            return (
              <CastingCard
                key={card.id}
                card={card}
                edge={card.seat === board?.seat ? "mine" : "theirs"}
                look={people?.[card.seat ?? -1]?.look}
                geometry={geometry}
                box={castBox(geometry, card)}
                from={null}
                owing={null}
                artUrl={artUrl}
                hiddenBy={
                  (journey ? journey.reveal : departingHidden)
                    ? (board?.players.find((p) => p.seat === card.seat)?.name ?? "Your opponent")
                    : null
                }
                aside={asideRun.current?.card === card.id ? asideRun.current : null}
                onAsideDone={asideDone}
                going={!journey}
                leave={
                  journey
                    ? {
                        key: journey.key,
                        to: at(onStack?.id ?? flyingOnto ?? card.id) ?? journey.spot ?? null,
                        reveal: journey.reveal,
                        landing: flyingOnto !== null && !backInHand && !onStack,
                        fromOffset: journey.from ?? null,
                        x: onStack?.x,
                        gone: goneTile(card, geometry),
                        onDone: () => landFlight(journey.key),
                      }
                    : null
                }
              />
            );
          }),
        casting && (
          <CastingCard
            key={casting.id}
            card={casting}
            edge={casting.seat === board?.seat ? "mine" : "theirs"}
            look={people?.[casting.seat ?? -1]?.look}
            geometry={geometry}
            box={castBox(geometry, casting)}
            from={
              castFrom.current?.id === casting.id
                ? castFrom.current.box
                : ownPileRise(casting, geometry)
            }
            owing={castOwing}
            cost={castCost}
            paid={castPaid?.mana ?? null}
            costBeside={circlesCover(
              castShown(geometry, casting),
              (board?.battlefield ?? []).flatMap((c) => at(c.id) ?? []),
            )}
            artUrl={artUrl}
            hiddenBy={castingHiddenBy}
            asking={decision?.decisionId ?? null}
            theirs={
              theirCast && riseFrom.current?.id === theirCast.id ? riseFrom.current.glide : null
            }
            onRisen={() => {
              if (casting.id === freeCasting?.id) freeRisen();
              setRisen(casting.id);
            }}
            aside={aside}
            onAsideDone={asideDone}
          />
        ),
      ]}
      {theirBack.current &&
        (() => {
          const going = theirBack.current;
          const place = placeOf(going.origin, fan, geometry, at);
          const own = going.backId ? at(going.backId) : null;
          const shown = going.origin.shown ? at(going.origin.shown) : null;
          return (
            <CastingFlight
              key={`back:${going.key}`}
              card={going.card}
              edge={going.card.seat === board?.seat ? "mine" : "theirs"}
              look={people?.[going.card.seat ?? -1]?.look}
              geometry={geometry}
              box={castBox(geometry, going.card)}
              to={null}
              artUrl={artUrl}
              hidden={!going.faceUp}
              back={{
                box: own ?? shown ?? place.box,
                origin: place.origin,
                // Into their hand it lands as the card there (the
                // fan's new back, turning round on the way to face
                // him as his backs do); into a pile, it shrinks and
                // fades there, as a spell going to the stack.
                opacity: going.origin.zone === "hand" ? 1 : 0.3,
                turn: own !== null,
              }}
              onDone={() => {
                if (theirBack.current?.key === going.key) theirBack.current = null;
                setBackDone((n) => n + 1);
              }}
            />
          );
        })()}
      {/* A hidden card going home (a cancelled cast seen as a back): its own drawing. */}
      {flight?.hidden && (
        <CastingFlight
          key={flight.key}
          card={flight.card}
          edge={flight.card.seat === board?.seat ? "mine" : "theirs"}
          look={people?.[flight.card.seat ?? -1]?.look}
          geometry={geometry}
          box={castBox(geometry, flight.card)}
          to={at(flyingOnto ?? flight.card.id) ?? flight.spot ?? null}
          gone={goneTile(flight.card, geometry)}
          fromOffset={flight.from ?? null}
          artUrl={artUrl}
          onDone={() => landFlight(flight.key)}
          hidden
        />
      )}
      {/* The replay's layer, over the table. */}
      {replayNow && (
        <ReplayLayer
          key={replayNow.n}
          pair={replayNow.pair}
          playW={geometry.play.w}
          artUrl={artUrl}
          onProgress={replayRing}
          onDone={() => setReplaying(null)}
        />
      )}
      {/* "End the game" refused by the game: the report window, until closed. */}
      {awayRefusal && (
        <RevealTray
          reveal={awayRefusal}
          geometry={geometry}
          artUrl={artUrl}
          onClose={() => setGame((previous) => ({ ...previous, awayEnd: null }))}
        />
      )}
      {/* Reports gather while the table catches up, and open once it is live. */}
      {reveal && !catching && !awayRefusal && (
        <RevealTray
          viewerSeat={board?.seat ?? 0}
          replay={
            replayOffered || (replayNow && replayNow.pair.key === reveal.key)
              ? {
                  key: reveal.key,
                  offered: replayOffered,
                  playing: !!replayNow,
                  onReplay: startReplay,
                }
              : null
          }
          reveal={reveal}
          who={acting}
          whoOf={actingAs}
          geometry={geometry}
          artUrl={artUrl}
          onClose={() => closeReports(reveal)}
          onEarlier={() => {
            setChatOpen(true);
            setLogAsk((n) => n + 1);
          }}
          drainMs={holdingWindow === reveal.key ? RESTART_HOLD_MS : null}
        />
      )}
      {/* Every window shows a refusal, and who it answers for. */}
      <WindowFacts.Provider
        value={{
          notice: game.notice,
          playing:
            decision && mine && decision.actedForSeat !== mine.seatNumber
              ? playingFor(board, decision.actedForSeat)
              : null,
          vote: decision ? voteLine(decision, board) : null,
          beside: traySubject(geometry),
        }}
      >
        {gameWindow(geometry)}
      </WindowFacts.Provider>
      {awayLong && !finished && (
        // A game window beside their plate.
        // The owner's choice: in front of this player's
        // own windows (the opening questions), so End the game can
        // be pressed without answering first; Keep waiting puts it
        // away and their question is in front again. Its own layer,
        // placed as the table's top layer (.bf-top) is.
        <div
          className="gs-away-front"
          style={{
            width: geometry.play.w,
            ["--rail-scale" as string]: String(geometry.height / 900),
          }}
        >
          <AwayWindow
            name={theirName}
            face={theirFace()}
            minutes={game.awayMinutes}
            playOn={playOn}
            // With others to agree the window says who has.
            note={
              playOn && game.awayEnd === "SENT"
                ? null
                : awayEndText(game.awayEnd, theirName, game.awayMinutes, started)
            }
            sent={playOn ? playOn.agreed.includes("You") : game.awayEnd === "SENT"}
            started={started}
            onWait={() => setKeptWaiting(waitKey)}
            onEnd={() => {
              setGame((previous) => ({ ...previous, awayEnd: null }));
              socketRef.current?.endForAway();
            }}
          />
        </div>
      )}
      {abandon.shown && !awayLong && (
        <div
          className="gs-away-front"
          style={{
            width: geometry.play.w,
            ["--rail-scale" as string]: String(geometry.height / 900),
          }}
        >
          <AbandonTold
            shown={abandon.shown}
            matchId={matchId}
            name={theirName}
            face={theirFace()}
            many={manyLeft}
            onClose={() => {
              if (abandon.shown === "late") abandon.keepWaiting();
              else setGame((previous) => ({ ...previous, abandon: null }));
            }}
          />
        </div>
      )}
      {(() => {
        // The owner's choice: the card the other player is
        // choosing for, ringed on this screen (only what the
        // server says everyone can see; never a hidden card).
        // The owner's choice: red, theirs; none on a
        // card shown on the stack (it wears its own outline) or
        // on the card being cast (it shows big, floating).
        const ring = board ? theirRing(game.asking, board) : null;
        if (!ring) return null;
        const { subject } = ring;
        const box = at(subject);
        return box ? (
          <span
            key={`their-ring-${subject}`}
            className={`gs-asking-ring gs-their-ring${ring.theirs ? "" : " gs-their-ring-mine"}`}
            data-subject={subject}
            style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
          />
        ) : null;
      })()}
      {wrong &&
        (() => {
          // The owner's choice: the reason, after the shake.
          const box = at(wrong.objectId);
          return box ? <WrongNote key={wrong.n} box={box} text={wrong.text} /> : null;
        })()}
      {nothing &&
        nothing.objectId === selected &&
        !offer &&
        (() => {
          const box = at(selected);
          return box ? (
            <NothingNote
              key={nothing.n}
              box={box}
              text={nothing.text}
              onDone={() => setNothing(null)}
            />
          ) : null;
        })()}
      {selected && (offer || why || (decision?.notNow?.[selected]?.length ?? 0) > 0) ? (
        // One panel -- what it can do, cost first;
        // what it can't do now, greyed with why; or, for a card
        // that can't be played, the reason, until clicked away.
        <ActionPopup
          anchor={(() => {
            // The owner's choice: beside its card, like every window.
            const box = at(selected);
            const casting = castingAt(geometry);
            return windowAsk({
              subject: box
                ? {
                    id: selected,
                    box,
                    inHand: !!board?.hand.some((c) => c.id === selected),
                  }
                : null,
              question: null,
              board,
              geometry,
              at,
              casting,
              extra: theirHand(),
              choosable: false,
            });
          })()}
          geometry={geometry}
          name={objectName(selected)}
          card={board ? cardOf(board, selected) : null}
          artUrl={pictureUrl}
          options={offer ?? []}
          notNow={decision?.notNow?.[selected] ?? []}
          why={why && why.objectId === selected ? why.text : null}
          busy={busy}
          onChoose={answer}
          onInspect={() => setInspecting(selected)}
          onClose={() => {
            setSelected(null);
            setOffer(null);
            setWhy(null);
          }}
        />
      ) : null}
    </>
  );
}
