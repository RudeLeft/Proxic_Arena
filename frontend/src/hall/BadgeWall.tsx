import { memo, useState, type CSSProperties } from "react";
import { Avatar } from "../ui/avatars";
import { gameDate } from "../base/dates";
import type { Hall } from "../hall";
import {
  TIER_WORDS,
  earnedText,
  progressText,
  wallEntries,
  wallSections,
  type WallEntry,
  type WallFilter,
} from "../hallBadges";
import { Glyph } from "../hallSymbols";
import { ICON } from "../ui/pictureSizes";
import type { People } from "../base/people";
import { countWords } from "../base/words";

const FILTERS: { value: WallFilter; label: string }[] = [
  { value: "everyone", label: "Everyone's" },
  { value: "mine", label: "Mine" },
  { value: "todo", label: "Still to Earn" },
];

/**
 * The badge wall, a section for each tier: every badge as a medallion, every
 * holder as a face (hover one: when they earned it), and for one the viewer
 * hasn't, how close they are. A holder the Hall names nowhere else (none of its
 * `avatars`) has the default face: never a picture the page would not otherwise
 * fetch.
 */
export const BadgeWall = memo(function BadgeWall({
  hall,
  people,
  me,
}: {
  hall: Hall;
  people: People;
  me: string | null;
}) {
  const [filter, setFilter] = useState<WallFilter>("everyone");
  const sections = wallSections(wallEntries(hall, me), filter);
  // The day after the season's last month: from the months, so no time zone moves it.
  const [year, month] = (hall.season.lastMonth ?? hall.season.month).split("-").map(Number);
  const seasonEnds = gameDate(Date.UTC(year!, month, 1), { utc: true });
  return (
    <section className="pa-panel pa-hp-wall">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Badges</h2>
        <span className="pa-panel-actions pa-hp-seg">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={`pa-choice${filter === f.value ? " pa-choice-on" : ""}`}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
            </button>
          ))}
        </span>
      </div>
      {sections.length === 0 ? (
        <p className="pa-group-empty pa-hp-empty">
          {filter === "mine"
            ? "No badges yet: win a game for your first."
            : "You have every badge."}
        </p>
      ) : (
        <div className="pa-hp-tiers">
          {sections.map((section) => (
            <section
              key={section.tier}
              className={`pa-hp-tier-sec pa-tier-${section.tier}`}
              data-tier={section.tier}
            >
              <div className="pa-hp-tier-head">
                <span className="pa-hp-tier-dot" />
                <h3 className="pa-hp-tier-name">{TIER_WORDS[section.tier]}</h3>
                <span className="pa-small-label pa-hp-tier-count">
                  {countWords(section.count, "badge")}
                </span>
              </div>
              <ul className="pa-hp-wall-grid">
                {section.entries.map((entry) => (
                  <WallBadge
                    key={entry.info.key}
                    entry={entry}
                    pictured={hall.avatars}
                    people={people}
                    seasonLine={`This season ends ${seasonEnds}`}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
});

const SEASON_BADGES = new Set(["season-champion", "podium", "wooden-spoon"]);

function WallBadge({
  entry,
  pictured,
  people,
  seasonLine,
}: {
  entry: WallEntry;
  pictured: Hall["avatars"];
  people: People;
  seasonLine: string;
}) {
  const locked = !entry.mine;
  const progress = locked || entry.progress?.next ? entry.progress : null;
  const faces = entry.holders.length;
  return (
    <li
      className={`pa-hp-medal-card pa-tier-${entry.info.tier}${locked ? " pa-hp-locked" : ""}`}
      data-badge={entry.info.key}
    >
      <span className="pa-hp-medal">
        <Glyph name={entry.info.symbol} />
      </span>
      <span className="pa-name pa-hp-medal-name">{entry.name}</span>
      <span className="pa-hp-medal-how">{entry.info.how}</span>
      <span className="pa-small-label pa-hp-tier">{TIER_WORDS[entry.info.tier]}</span>
      {/* Every holder, overlapped more as they grow so they always fit (--n). */}
      <span className="pa-hp-medal-by" style={{ "--n": Math.max(1, faces) } as CSSProperties}>
        {faces === 0 && <span className="pa-hp-medal-none">Nobody yet</span>}
        {entry.holders.map((holder) => (
          <span key={holder.userId} className="pa-hp-face" tabIndex={0}>
            <Avatar
              avatar={holder.userId in pictured ? people.avatar(holder.userId) : null}
              size={ICON}
            />
            <span className="pa-hp-face-tip">
              {earnedText(holder, people.start(holder.userId))}
            </span>
          </span>
        ))}
      </span>
      {progress && progress.need > 0 && progress.have > 0 && (
        <span className="pa-hp-medal-prog">
          <span className="pa-hp-bar">
            <i style={{ width: `${Math.min(1, progress.have / progress.need) * 100}%` }} />
          </span>
          {progressText(progress)}
        </span>
      )}
      {locked && !progress && SEASON_BADGES.has(entry.info.key) && (
        <span className="pa-hp-medal-prog">{seasonLine}</span>
      )}
    </li>
  );
}
