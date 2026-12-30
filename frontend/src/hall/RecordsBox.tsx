// The box under the leaderboard: Records, Rivalries, Latest and Past Seasons.

import { memo, useState, type ReactNode } from "react";
import { arrowKeys } from "../ui/arrowKeys";
import { Avatar } from "../ui/avatars";
import type { Hall, HallLatest, HallRecord, HallRivalry, HallSeason } from "./hall";
import { Glyph } from "./hallSymbols";
import { ICON } from "../ui/pictureSizes";
import { BLANK, type People } from "../base/people";
import { countWords, signed } from "../base/words";
import { Ago } from "./clock";
import { latestCard, recordDetail, recordValue, rivalryLast, seasonName } from "./recordWords";
import { PLACES } from "./trophies";

const TABS = ["Records", "Rivalries", "Latest", "Past Seasons"] as const;

/** Each record's mark, one of the page's drawn symbols. */
const RECORD_MARKS: Record<string, string> = {
  "fastest-win": "bolt",
  "win-streak": "flame",
  "longest-game": "glass",
  "deck-count": "cards",
  "most-games": "scroll",
  "season-wins": "star",
  "peak-rating": "crown",
  "biggest-upset": "target",
  "belt-reign": "shield",
  "belt-defences": "fist",
  "longest-time": "clock",
  "damage-game": "fist",
  "damage-turn": "burst",
  "highest-life": "heart",
  "closest-call": "brink",
  "life-gained": "fountain",
  "spells-turn": "sparkle",
  "biggest-army": "swarm",
};

function RecordCard({ record, people }: { record: HallRecord; people: People }) {
  const detail = people.ready ? recordDetail(record, people) : BLANK;
  const mark = RECORD_MARKS[record.key];
  return (
    <li className="pa-hp-rec-card">
      {mark && <Glyph name={mark} className="pa-hp-rec-mark" />}
      <span className="pa-small-label pa-hp-rec-label">{record.label}</span>
      <span className="pa-hp-rec-value">{recordValue(record)}</span>
      <span className="pa-hp-rec-holder">
        <Avatar avatar={people.avatar(record.userId)} size={ICON} first />
        <span className="pa-name">{people.start(record.userId)}</span>
      </span>
      {/* One line; a long deck name ends in "…", whole in the tooltip. */}
      {detail && (
        <small className="pa-hp-rec-detail" title={detail}>
          {detail}
        </small>
      )}
    </li>
  );
}

/** Both faces and names, the score, the games, the last result. */
function RivalryCard({ rivalry, people }: { rivalry: HallRivalry; people: People }) {
  const last = people.ready ? rivalryLast(rivalry, people) : BLANK;
  const side = (userId: string) => (
    <span className="pa-hp-rv-side">
      <Avatar avatar={people.avatar(userId)} size={ICON} />
      <span className="pa-name">{people.start(userId)}</span>
    </span>
  );
  return (
    <li className="pa-hp-card pa-hp-rv">
      {side(rivalry.a)}
      <span className="pa-hp-rv-mid">
        <span className="pa-hp-rv-score">
          {rivalry.aWins}
          <span className="pa-hp-rv-dash"> to </span>
          {rivalry.bWins}
        </span>
        <span className="pa-hp-rv-games">
          {countWords(rivalry.aWins + rivalry.bWins + rivalry.draws, "game")}
        </span>
      </span>
      {side(rivalry.b)}
      {last && <span className="pa-hp-rv-last">{last}</span>}
    </li>
  );
}

/** W or D, the winner's face, the line, turn, when, the Belt, the rating change. */
function LatestCard({
  item,
  people,
  idleDays,
}: {
  item: HallLatest;
  people: People;
  idleDays: number;
}) {
  const { head, line } = latestCard(item, people, idleDays);
  const face = item.players[0];
  const mark = item.kind === "win" ? "W" : item.kind === "draw" ? "D" : null;
  return (
    <li className={`pa-hp-card pa-hp-lt pa-hp-lt-${item.kind}`}>
      <span className="pa-hp-lt-mark">{mark ?? <Glyph name="crown" />}</span>
      {face && <Avatar avatar={people.avatar(face)} size={ICON} />}
      <span className="pa-hp-lt-what">
        <b>{people.ready ? head : BLANK}</b>
        <small>
          {people.ready ? line.map((part) => `${part} · `) : BLANK}
          {people.ready && <Ago at={item.at} />}
        </small>
      </span>
      {item.kind !== "belt" && (
        <span className={`pa-hp-lt-change${item.kind === "win" ? " pa-hp-up" : ""}`}>
          {item.kind === "win" && item.change ? signed(item.change) : "±0"}
        </span>
      )}
    </li>
  );
}

/** A finished season: its months, its games, and its three trophy holders. */
function PastCard({ season, people }: { season: HallSeason; people: People }) {
  const podium = season.places.filter((p) => p.place <= 3).sort((a, b) => a.place - b.place);
  return (
    <li className="pa-hp-card pa-hp-ps">
      <span className="pa-hp-ps-head">
        <span className="pa-name pa-hp-ps-month">
          {seasonName([season.month, ...(season.lastMonth ? [season.lastMonth] : [])])}
        </span>
        <span className="pa-hp-ps-games">{countWords(season.games, "game")}</span>
      </span>
      {podium.length === 0 ? (
        <span className="pa-hp-ps-none">Nobody was ranked</span>
      ) : (
        <span className="pa-hp-ps-places">
          {podium.map((p) => (
            <span key={p.place} className="pa-hp-ps-place">
              <img
                className="pa-hp-ps-cup"
                src={PLACES[p.place - 1]!.trophy}
                alt=""
                width={28}
                height={28}
                loading="lazy"
                fetchPriority="low"
              />
              <Avatar avatar={people.avatar(p.userId)} size={ICON} />
              <span className="pa-name">{people.start(p.userId)}</span>
            </span>
          ))}
        </span>
      )}
    </li>
  );
}

/** One tab's cards, every one shown (the box scrolls inside itself), or the line that says there are none. */
function Cards({
  className = "pa-hp-cards",
  none,
  children,
}: {
  className?: string;
  none: string;
  children: ReactNode[];
}) {
  return (
    <ul className={children.length === 0 ? "pa-hp-list" : className}>
      {children.length === 0 ? <li className="pa-group-empty">{none}</li> : children}
    </ul>
  );
}

export const RecordsBox = memo(function RecordsBox({
  hall,
  people,
  me,
}: {
  hall: Hall;
  people: People;
  me: string | null;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Records");
  const commander = hall.records.filter((record) => record.commander);
  return (
    <section className="pa-panel pa-hp-side">
      <div className="pa-hp-tabs" onKeyDown={arrowKeys("across")}>
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            className={`pa-choice${tab === t ? " pa-choice-on" : ""}`}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="pa-hp-tab-body" data-testid="hall-tab-body">
        {tab === "Records" && (
          <Cards className="pa-hp-rec-cards" none="No records yet.">
            {hall.records
              .filter((record) => !record.commander)
              .map((record) => (
                <RecordCard key={record.key} record={record} people={people} />
              ))}
          </Cards>
        )}
        {tab === "Records" && commander.length > 0 && (
          <>
            <h3 className="pa-hp-rec-head">
              <Glyph name="crown" />
              Commander
            </h3>
            <Cards className="pa-hp-rec-cards" none="">
              {commander.map((record) => (
                <RecordCard key={record.key} record={record} people={people} />
              ))}
            </Cards>
          </>
        )}
        {tab === "Rivalries" && (
          <Cards none="No games yet.">
            {hall.rivalries.map((r) => (
              <RivalryCard key={`${r.a}-${r.b}`} rivalry={r} people={people} />
            ))}
          </Cards>
        )}
        {tab === "Latest" && (
          <Cards none="No games yet.">
            {hall.latest.map((item) => (
              <LatestCard
                key={`${item.at}-${item.kind}`}
                item={item}
                people={people}
                idleDays={hall.belt.idleDays}
              />
            ))}
          </Cards>
        )}
        {tab === "Past Seasons" && (
          <Cards none="This is the first season.">
            {[...hall.past].reverse().map((season) => (
              <PastCard key={season.month} season={season} people={people} />
            ))}
          </Cards>
        )}
      </div>
      {hall.rival && me && (
        <div className="pa-hp-rival">
          <span className="pa-small-label pa-hp-rival-label">Your rival</span>
          <span className="pa-hp-h2h">
            <span className="pa-hp-h2h-side">
              <Avatar avatar={people.avatar(me)} size={ICON} />
              You
            </span>
            <span className="pa-hp-val">
              {hall.rival.aWins} to {hall.rival.bWins}
            </span>
            <span className="pa-hp-h2h-side">
              {people.start(hall.rival.b)}
              <Avatar avatar={people.avatar(hall.rival.b)} size={ICON} />
            </span>
          </span>
        </div>
      )}
    </section>
  );
});
