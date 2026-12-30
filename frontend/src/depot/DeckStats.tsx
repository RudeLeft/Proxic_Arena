// The open deck's numbers in Deck Depot, under its header.

import { COMMANDER_BAND, type CardBand, type DeckDetail, type DeckSummary } from "./decks";

const STRIP: { label: string; className: string }[] = [
  { label: COMMANDER_BAND, className: "pa-mix-commander" },
  { label: "Lands", className: "pa-mix-land" },
  { label: "Creatures", className: "pa-mix-creature" },
  { label: "Spells", className: "pa-mix-spell" },
];

/** The stats bar: Cards, Different, the type strip from the sections drawn, and its 2 records. */
export function DeckStats({
  detail,
  bands,
  summary,
}: {
  detail: DeckDetail;
  bands: CardBand[];
  summary: DeckSummary | undefined;
}) {
  const parts = STRIP.map((part) => ({
    ...part,
    count: bands.find((band) => band.label === part.label)?.count ?? 0,
  })).filter((part) => part.count > 0);
  const inStrip = parts.reduce((sum, part) => sum + part.count, 0);
  return (
    <dl className="pa-deck-stats">
      <div className="pa-deck-stat">
        <dt>Cards</dt>
        <dd className="pa-number">{detail.totalCards}</dd>
      </div>
      <div className="pa-deck-stat">
        <dt>Different</dt>
        <dd className="pa-number">{detail.distinctCards}</dd>
      </div>
      <div className="pa-deck-stat pa-deck-stat-mix">
        <dt>{parts.map((part) => `${part.label} ${part.count}`).join(" · ") || "Cards by Type"}</dt>
        <dd className="pa-mix">
          {parts.map((part) => (
            <i
              key={part.label}
              className={part.className}
              style={{ width: `${(100 * part.count) / inStrip}%` }}
            />
          ))}
        </dd>
      </div>
      <Score of="Against Players" wins={summary?.wins ?? 0} losses={summary?.losses ?? 0} />
      <Score
        of="Against the Computer"
        wins={summary?.computerWins ?? 0}
        losses={summary?.computerLosses ?? 0}
      />
    </dl>
  );
}

/** A score, not a sentence: the line between is drawn, so no dash is written (PLAYER_WORDS). */
function Score({ of, wins, losses }: { of: string; wins: number; losses: number }) {
  return (
    <div className="pa-deck-stat">
      <dt>{of}</dt>
      <dd className="pa-number pa-deck-record">
        <span>{wins}</span>
        <span className="pa-deck-record-line" />
        <span>{losses}</span>
      </dd>
    </div>
  );
}
