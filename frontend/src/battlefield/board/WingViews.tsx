// The players round the table in a game of 3 or 4: at each side a strip with their name, the
// words beside their commander and their lands (the cards themselves are the Board's own,
// placed by wings.ts), and the name of the player across. A click on a name turns the table.

import { pictureUrl } from "../../cards/closeUp";
import crown from "../../assets/deck-icons/crown.webp";
import type { SnapshotCommander, SnapshotPlayer } from "../../match/board";
import { counted } from "../../base/words";
import { PICTURE_XS } from "../../ui/pictureSizes";
import { useDealt } from "../motion/lifeTicks";
import { AWAY } from "../plate/CommanderBox";
import { noteAttrs } from "../sigils/ControlNote";
import { WINGS } from "./around";
import type { Geometry, Layout, Rect } from "./layoutTypes";
import { Face, usePeople, usePerson } from "./people";
import { UI_BASE_HEIGHT } from "./uiScale";
import { WING, acrossTag, wingInner, wingPane, wingTag } from "./wings";

const at = ({ x, y, w, h }: Rect) => ({ left: x, top: y, width: w, height: h });

const TURN = (
  <svg className="bf-seat-tag-turn" viewBox="0 0 24 24">
    <path d="M19.5 12a7.5 7.5 0 1 1-2.6-5.7M17.4 2.6v4.2h-4.2" />
  </svg>
);

function NameTag({
  player,
  active,
  box,
  onTurn,
}: {
  player: SnapshotPlayer;
  active: boolean;
  box: Rect;
  /** Turns the table to this player; none for the one across already. */
  onTurn?: (() => void) | undefined;
}) {
  const who = usePerson(player.seat);
  const inside = (
    <>
      <Face avatar={who?.avatar ?? null} art={who?.art ?? null} size={PICTURE_XS} />
      <span className="bf-seat-tag-name">{player.name}</span>
    </>
  );
  const look = `bf-seat-tag ${who?.look ?? ""}${active ? " bf-seat-tag-active" : ""}`;
  return onTurn ? (
    <button
      type="button"
      className={look}
      style={at(box)}
      onClick={onTurn}
      data-turn-to={player.seat}
      {...noteAttrs(player.name, "Turn the table to them.")}
    >
      {inside}
      {TURN}
    </button>
  ) : (
    <span className={look} style={at(box)} data-across={player.seat}>
      {inside}
    </span>
  );
}

/** The words beside a commander: who leads the deck, where it is, and what it dealt you. */
function LeadWords({
  of,
  viewer,
  box,
  short,
}: {
  of: SnapshotCommander;
  viewer: number;
  box: Rect;
  /** Under a partner's card: no room for its name. */
  short: boolean;
}) {
  const dealt = useDealt(of.card.id, of.damage).find((d) => d.seat === viewer)?.dealt ?? 0;
  return (
    <span className="bf-lead-words" style={at(box)}>
      {!short && <b>{of.card.name.split(",")[0]}</b>}
      <span>{of.place === "command" ? "Command zone" : AWAY[of.place]}</span>
      <span className={dealt > 0 ? "bf-lead-hit" : undefined}>
        {dealt > 0 ? `Hit you: ${dealt}` : "No damage"}
      </span>
    </span>
  );
}

/** Whose turn it is: their side of the table stays softly lit in their colour, under the cards. */
function TurnLight({ g, seat, look }: { g: Geometry; seat: number; look: string | undefined }) {
  const { around, halves, play } = g;
  const wing = WINGS.find((w) => around?.[w] === seat);
  const half = g.height / 2;
  const side: Rect | undefined = wing
    ? g.wings?.[wing]
    : seat === around?.across
      ? { x: halves.opponent.x, y: 0, w: halves.opponent.w, h: half }
      : { x: play.x, y: half, w: play.w, h: half };
  if (!look || !side) return null;
  return (
    <span
      key={seat}
      className={`bf-turn-light ${look}${side.y > 0 ? " bf-turn-light-near" : ""}`}
      data-turn-light={seat}
      style={at(side)}
    />
  );
}

export function WingViews({
  result,
  players,
  activeSeat,
  viewer,
  commanders,
  onTurn,
  onInspect,
}: {
  result: Layout;
  players: readonly SnapshotPlayer[];
  activeSeat: number;
  /** Whose "you" the damage is said to; null for a spectator. */
  viewer: number | null;
  commanders: readonly SnapshotCommander[];
  onTurn: (seat: number) => void;
  onInspect: (id: string) => void;
}) {
  const people = usePeople();
  const g = result.geometry;
  const { around } = g;
  if (!around) return null;
  const k = g.height / UI_BASE_HEIGHT;
  const by = (seat: number | undefined) => players.find((p) => p.seat === seat);
  const across = by(around.across);
  return (
    <>
      <TurnLight g={g} seat={activeSeat} look={people?.[activeSeat]?.look} />
      {across && !across.out && (
        <NameTag player={across} active={activeSeat === across.seat} box={acrossTag(g)} />
      )}
      {WINGS.map((wing) => {
        const player = by(around[wing]);
        const strip = g.wings?.[wing];
        const laid = result.wings?.[wing];
        if (!player || !strip || !laid) return null;
        const inner = wingInner(g, wing);
        const own = commanders.filter((c) => c.seat === player.seat);
        const two = own.length > 1;
        const active = activeSeat === player.seat;
        const { lands } = laid;
        return (
          <section
            key={wing}
            className={`bf-wing bf-wing-${wing} ${people?.[player.seat]?.look ?? ""}${active ? " bf-wing-active" : ""}`}
            data-wing={wing}
            data-wing-seat={player.seat}
          >
            <span className="bf-wing-pane" style={at(wingPane(g, wing))} />
            <NameTag
              player={player}
              active={active}
              box={wingTag(g, wing)}
              onTurn={() => onTurn(player.seat)}
            />
            {own.map((c, i) => {
              const spot = laid.leads[i];
              if (!spot) return null;
              return (
                <div key={c.card.name}>
                  {c.place !== "battlefield" && (
                    <button
                      type="button"
                      className={`bf-lead${c.place === "command" ? "" : " bf-lead-away"}`}
                      style={at(spot)}
                      data-box-spot={`${wing}:${i === 0 ? "command" : "partner"}`}
                      onClick={() => onInspect(c.card.id)}
                    >
                      {c.card.art ? (
                        <img src={pictureUrl(c.card.art)} alt="" draggable={false} />
                      ) : (
                        <img className="bf-lead-crown" src={crown} alt="" draggable={false} />
                      )}
                    </button>
                  )}
                  <LeadWords
                    of={c}
                    viewer={viewer ?? 0}
                    short={two}
                    box={
                      two
                        ? {
                            x: spot.x,
                            y: spot.y + spot.h + 2 * k,
                            w: inner.w / 2 - 2 * k,
                            h: WING.partnerWords * k,
                          }
                        : {
                            x: laid.words[i]!,
                            y: spot.y,
                            w: inner.x + inner.w - laid.words[i]!,
                            h: spot.h,
                          }
                    }
                  />
                </div>
              );
            })}
            {lands && (
              <span
                className="bf-wing-lands"
                style={at({
                  x: lands.at.x + lands.at.w + WING.leadGap * k,
                  y: lands.at.y,
                  w: inner.x + inner.w - lands.at.x - lands.at.w - WING.leadGap * k,
                  h: lands.at.h,
                })}
              >
                <span>{counted(lands.count, "land")}</span>
                <span>{`${lands.ready} ready`}</span>
              </span>
            )}
          </section>
        );
      })}
    </>
  );
}
