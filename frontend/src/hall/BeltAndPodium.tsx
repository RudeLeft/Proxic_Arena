// The top of the Hall: the Champion's Belt beside the season's podium.

import { memo } from "react";
import beltArt from "../assets/trophies/belt.webp";
import { Avatar } from "../ui/avatars";
import { FitName } from "../ui/FitName";
import type { Hall, HallPlace, HallSeason } from "../hall";
import { ICON, SEAT_AVATAR } from "../ui/pictureSizes";
import type { People } from "../base/people";
import { useMinute } from "../ui/useMinute";
import { timesWord } from "../base/words";
import { defendParts, defendShare, everyDays, heldFor } from "./beltWords";
import { TimeLeft } from "./clock";
import { ratingText } from "./recordWords";
import { PLACES } from "./trophies";

/** The Belt: its picture, the holder, how long and how often defended, the date to defend it by, the rule. */
export const BeltPanel = memo(function BeltPanel({
  belt,
  people,
}: {
  belt: Hall["belt"];
  people: People;
}) {
  const now = useMinute();
  const defend = belt.defendBy ? defendParts(belt.defendBy, now) : null;
  return (
    <section className="pa-panel pa-hp-belt">
      <img
        className="pa-hp-belt-art"
        fetchPriority="low"
        src={beltArt}
        alt=""
        width={270}
        height={108}
      />
      <div className="pa-hp-belt-text">
        <div className="pa-small-label pa-hp-belt-label">The Champion's Belt</div>
        {belt.holder ? (
          <>
            <div className="pa-hp-holder">
              <Avatar avatar={people.avatar(belt.holder)} size={SEAT_AVATAR} first eager />
              <FitName as="b" className="pa-hp-holder-name" name={people.start(belt.holder)} />
            </div>
            <div className="pa-hp-held">
              {heldFor(belt.since, now)}
              {belt.defences > 0 && (
                <>
                  {" · "}
                  <span className="pa-hp-defended">
                    defended <b>{timesWord(belt.defences)}</b>
                  </span>
                </>
              )}
            </div>
            {defend && (
              <>
                <div className="pa-hp-defend" data-testid="belt-defend">
                  Defend by <b>{defend.date}</b> · {defend.left}
                </div>
                <span className="pa-hp-defend-bar">
                  <i
                    style={{ width: `${defendShare(belt.defendBy!, now, belt.idleDays) * 100}%` }}
                  />
                </span>
              </>
            )}
          </>
        ) : (
          <b className="pa-hp-holder-none">Nobody holds the Belt</b>
        )}
        <p className="pa-hp-rule">
          {belt.holder
            ? `Beat the holder to take the Belt. Finish a game every ${everyDays(belt.idleDays)}, or the Belt passes to the top-rated active player.`
            : "The next game's winner takes it."}
        </p>
      </div>
    </section>
  );
});

/** The podium's order: Second, First (centred, tallest), Third, then Last at the end. */
const PODIUM_ORDER = [2, 1, 3, 4] as const;

export const Podium = memo(function Podium({
  season,
  people,
}: {
  season: HallSeason;
  people: People;
}) {
  return (
    <section className="pa-panel pa-hp-podium-panel">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Season {season.number} Standings</h2>
      </div>
      <ol className="pa-hp-places">
        {PODIUM_ORDER.map((place) => (
          <PodiumPlace
            key={place}
            slot={PLACES[place - 1]!}
            holder={season.places.find((p) => p.place === place)}
            people={people}
          />
        ))}
      </ol>
      <p className="pa-hp-left" data-testid="hall-countdown">
        Trophies are handed out in{" "}
        <b>
          <TimeLeft until={season.endsAt} />
        </b>
        , then everyone starts again at 1,000.
      </p>
    </section>
  );
});

function PodiumPlace({
  slot,
  holder,
  people,
}: {
  slot: (typeof PLACES)[number];
  holder: HallPlace | undefined;
  people: People;
}) {
  return (
    <li className={`pa-hp-place pa-hp-p${slot.place}${holder ? "" : " pa-hp-place-empty"}`}>
      <img
        className="pa-hp-cup"
        src={slot.trophy}
        alt=""
        width={96}
        height={96}
        fetchPriority="low"
      />
      <span className="pa-small-label pa-hp-place-label">{slot.short}</span>
      {holder ? (
        <>
          <span className="pa-hp-who">
            <Avatar
              avatar={people.avatar(holder.userId)}
              size={ICON}
              rank={slot.rank}
              first
              eager
            />
            <FitName as="b" name={people.start(holder.userId)} />
          </span>
          <span className="pa-hp-stat">{ratingText(holder.rating)}</span>
        </>
      ) : (
        <span className="pa-hp-stat">Nobody yet</span>
      )}
    </li>
  );
}
