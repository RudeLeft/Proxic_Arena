// The Lobby's Around the Arena panel.

import { Link } from "react-router";
import { peopleOf, BLANK } from "../base/people";
import type { LobbyState } from "./state";
import { avatarOf, rankOf, resultWords } from "./lobbyView";
import { Avatar } from "../ui/avatars";
import { SEAT_AVATAR } from "../ui/pictureSizes";
import { BeltMark } from "../hall/BeltMark";
import { gameDay } from "../base/dates";
import { timesWord } from "../base/words";

/**
 * "Around the Arena": the Belt holder, their defences and defend-by date, and
 * the last three finished games, all from STANDINGS. Until it arrives, only the
 * labels stand: "nobody" and "none" are said only of an answer that came.
 */
export function AroundTheArena({ lobby }: { lobby: LobbyState }) {
  const standings = lobby.standings;
  const people = peopleOf(lobby.players);
  const holder = standings?.belt ?? null;
  const defences = standings?.beltDefences ?? 0;
  const defendBy = standings?.beltDefendBy ?? null;
  const results = people.ready ? standings?.results : undefined;
  return (
    <section className="pa-panel pa-around">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Around the Arena</h2>
        {/* Spec 0140 (3) -- a link styled as a second button, no arrow;
            spec 0157 -- named as the top menu names the Hall, on one line. */}
        <span className="pa-panel-actions">
          <Link className="pa-btn pa-btn-sm pa-btn-second pa-btn-hall" to="/hall">
            Open Hall of Champions
          </Link>
        </span>
      </div>
      <div className="pa-around-body">
        <div className="pa-around-belt">
          {holder ? (
            <>
              <Avatar
                avatar={avatarOf(lobby, holder)}
                size={SEAT_AVATAR}
                rank={rankOf(lobby, holder)}
              />
              <div>
                <div className="pa-small-label">Belt holder</div>
                <div className="pa-name pa-name-lg pa-around-holder">
                  {people.start(holder)}
                  <BeltMark />
                </div>
                <div className="pa-around-sub">
                  {defences === 0 ? "Not defended yet" : `Defended ${timesWord(defences)}`}
                  {defendBy ? ` · defend by ${gameDay(defendBy)}` : ""}
                </div>
              </div>
            </>
          ) : (
            <div>
              <div className="pa-small-label">Belt holder</div>
              <div className="pa-around-sub">{standings ? "Nobody holds the Belt." : BLANK}</div>
            </div>
          )}
        </div>
        <div className="pa-around-latest">
          <div className="pa-small-label">Latest Games</div>
          {!results?.length ? (
            <div className="pa-around-sub">{results ? "No games have finished yet." : BLANK}</div>
          ) : (
            <ul className="pa-around-results">
              {results.map((result, index) => {
                const words = resultWords(result, people);
                return (
                  <li
                    key={`${result.winner}-${result.loser}-${index}`}
                    className="pa-around-result"
                  >
                    <span className={`pa-around-mark${result.draw ? " pa-around-mark-draw" : ""}`}>
                      {result.draw ? "D" : "W"}
                    </span>
                    <span>
                      <b>{words.first}</b> {words.rest}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
