// The Hall of Champions' page: it reads the Hall and lays its parts out. Each
// part is drawn again only when the Hall or the players change, and the words
// that count time move on their own (clock.tsx, the Belt's panel).

import { useMemo } from "react";
import { useAuth } from "../account/AuthContext";
import { HallSymbols } from "./hallSymbols";
import { NotLoaded } from "../ui/LoadState";
import { peopleOf } from "../base/people";
import { useLobbyConnection } from "../shell/LobbyConnection";
import { BadgeWall } from "./BadgeWall";
import { BeltPanel, Podium } from "./BeltAndPodium";
import { Leaderboard } from "./Leaderboard";
import { RecordsBox } from "./RecordsBox";
import { standingText } from "./seasonFacts";
import { useHall } from "./useHall";
import "./hall.css";

export default function HallPage() {
  const { players } = useLobbyConnection().lobby;
  const { state: auth } = useAuth();
  const me = auth.status === "authenticated" ? auth.user.userId : null;
  const { value: hall, failed, refresh } = useHall(me);
  const people = useMemo(() => peopleOf(players), [players]);
  const standing = hall ? standingText(hall, me) : null;

  return (
    <main className="pa-main pa-frame pa-hall-page">
      <HallSymbols />
      <div className="pa-hp-screen">
        <header className="pa-page-head">
          <div>
            <h1 className="pa-page-title">Hall of Champions</h1>
          </div>
          {standing && (
            <div className="pa-page-actions pa-hp-you" data-testid="hall-you">
              <span className="pa-small-label">You</span>
              <span className="pa-name">{standing.main}</span>
              <span className="pa-hp-you-sub">{standing.sub}</span>
            </div>
          )}
        </header>
        {!hall ? (
          <NotLoaded
            loading="Loading…"
            failed={failed}
            failure="The Hall of Champions could not be loaded."
            onRetry={refresh}
          />
        ) : (
          <>
            <div className="pa-hp-hero-row">
              <BeltPanel belt={hall.belt} people={people} />
              <Podium season={hall.season} people={people} />
            </div>
            <Leaderboard hall={hall} people={people} me={me} />
          </>
        )}
      </div>
      {hall && <RecordsBox hall={hall} people={people} me={me} />}
      {hall && <BadgeWall hall={hall} people={people} me={me} />}
    </main>
  );
}
