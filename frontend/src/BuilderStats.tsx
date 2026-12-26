// The deck stats window -- spec 0277 (Phase 13 step 7, Decision 153, Canvas
// 79). Deck stats in the results header opens a window 1600 x 900 in the
// printings window's frame (Q1 B): the deck's cards, average mana value and
// lands on a top line with Show a sample hand, then three columns, all in view
// at 1920 x 1080 (Q2 A): card types with the mana symbols against the cards
// that make them (Q4 A); the curve with its Total / By type / By color switch
// (Q3 A) and the lands in the opening hand (Q5 B); the draw odds of every card
// (Q6 A). Show a sample hand puts seven cards of the main deck in the stats'
// place (Q7 A). The numbers are the Windows app's (deckStats.ts), worked out
// when the window opened, main deck only.

import { useEffect, useMemo, useRef, useState } from "react";
import { CloseMark } from "./battlefield/CloseMark";
import { ManaCost } from "./battlefield/ManaCost";
import { COLOUR } from "./battlefield/colours";
import { Mark } from "./BuilderDeckLines";
import { CardPicture, CardWords } from "./cardPicture";
import {
  analyzeDeck,
  cardDrawOdds,
  classifyType,
  COLOR_LETTERS,
  curveBreakdown,
  isLight,
  landChances,
  percent,
  shuffled,
  type StatCard,
} from "./deckStats";
import { pictureOf } from "./printingPick";

/** One main-deck line: its numbers, and the printing its picture comes from. */
export interface StatLine {
  card: StatCard;
  printingId: string | null;
}

type CurveMode = "total" | "type" | "color";

const COLOR_NAMES: Record<string, string> = {
  W: "White",
  U: "Blue",
  B: "Black",
  R: "Red",
  G: "Green",
  Multi: "Multicolor",
  Colorless: "Colorless",
};
/** The Windows app's type colors (tokens.py), and Arena's mana symbol colors. */
const SEGMENT_COLOURS: Record<string, string> = {
  Creatures: COLOUR.statCreatures,
  Instants: COLOUR.statInstants,
  Sorceries: COLOUR.statSorceries,
  Artifacts: COLOUR.statArtifacts,
  Enchantments: COLOUR.statEnchantments,
  Planeswalkers: COLOUR.statPlaneswalkers,
  Battles: COLOUR.statBattles,
  Other: COLOUR.statOther,
  W: COLOUR.statW,
  U: COLOUR.statU,
  B: COLOUR.statB,
  R: COLOUR.statR,
  G: COLOUR.statG,
  Multi: COLOUR.statMulti,
  Colorless: COLOUR.statColorless,
};
/** Card types top to bottom, lands last (Canvas 79). */
const TYPE_ROWS = [
  "Creatures",
  "Planeswalkers",
  "Battles",
  "Instants",
  "Sorceries",
  "Artifacts",
  "Enchantments",
  "Other",
  "Lands",
];
const ONE: Record<string, string> = {
  Creatures: "a creature",
  Planeswalkers: "a planeswalker",
  Battles: "a battle",
  Instants: "an instant",
  Sorceries: "a sorcery",
  Artifacts: "an artifact",
  Enchantments: "an enchantment",
  Lands: "a land",
};

/** Curve chart: 170 high, bars 62% of each slot (Canvas 79 q3); the land chart 150. */
const CURVE_H = 170;
const LANDS_H = 150;
/** The bar labels' and the axis' room in a chart. */
const LABEL_ROOM = 24;
const AXIS_ROOM = 22;
const HAND_SIZE = 7;

const cards = (n: number) => (n === 1 ? "1 card" : `${n} cards`);
const listed = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

export function BuilderStats({
  name,
  lines,
  onClose,
}: {
  name: string;
  lines: StatLine[];
  onClose: () => void;
}) {
  const frame = useRef<HTMLDivElement | null>(null);
  const [hand, setHand] = useState<{ pool: StatLine[]; count: number } | null>(null);
  useEffect(() => frame.current?.focus(), []);

  const deal = () => {
    const pool = shuffled(lines.map((l) => ({ ...l, quantity: l.card.quantity })));
    setHand({ pool, count: Math.min(HAND_SIZE, pool.length) });
  };

  return (
    <div
      className="pa-db-veil"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="pa-db-window pa-db-stats"
        tabIndex={-1}
        ref={frame}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <div className="pa-db-window-head">
          <h2 className="pa-db-window-title">
            {name}: {hand ? "Sample Hand" : "Deck Stats"}
          </h2>
          {hand && (
            <span className="pa-db-stats-hand-buttons">
              <button type="button" className="pa-btn pa-btn-sm" onClick={() => setHand(null)}>
                Back to Stats
              </button>
              <button type="button" className="pa-btn pa-btn-sm pa-btn-main" onClick={deal}>
                New Hand
              </button>
              <button
                type="button"
                className="pa-btn pa-btn-sm"
                disabled={hand.count >= hand.pool.length}
                onClick={() => setHand({ ...hand, count: hand.count + 1 })}
              >
                Draw a Card
              </button>
            </span>
          )}
          <button
            type="button"
            className="pa-zoom-close pa-db-window-close"
            title="Close"
            onClick={onClose}
          >
            <CloseMark />
          </button>
        </div>
        {hand ? (
          <SampleHand shown={hand.pool.slice(0, hand.count)} />
        ) : (
          <Stats lines={lines} onHand={deal} />
        )}
      </div>
    </div>
  );
}

function Stats({ lines, onHand }: { lines: StatLine[]; onHand: () => void }) {
  const deck = useMemo(() => lines.map((l) => l.card), [lines]);
  const a = useMemo(() => analyzeDeck(deck), [deck]);
  const [mode, setMode] = useState<CurveMode>("total");
  const average = a.averageManaValue.toFixed(2);
  if (a.total === 0)
    return (
      <p className="pa-db-window-empty">The main deck is empty: add cards to see its stats.</p>
    );
  const different = new Set(deck.map((c) => c.name)).size;
  const spells = a.total - a.lands;
  return (
    <div className="pa-db-stats-body">
      <div className="pa-db-stats-top">
        <div className="pa-db-stats-big">
          <span>
            <b>{a.total}</b>
            {a.total === 1 ? "card" : "cards"}
          </span>
          <span>
            <b>{average}</b>average mana value
          </span>
          <span>
            <b>{a.lands}</b>
            {a.lands === 1 ? "land" : "lands"}
          </span>
        </div>
        <button type="button" className="pa-btn pa-btn-sm pa-btn-main" onClick={onHand}>
          Show a Sample Hand
        </button>
      </div>
      <div className="pa-db-stats-cols">
        <div className="pa-db-stats-col">
          <Types deck={deck} types={a.types} total={a.total} different={different} />
          <Mana pips={a.pips} sources={a.sources} makers={a.manaSourceCards} />
        </div>
        <div className="pa-db-stats-col">
          <section className="pa-db-stats-sec">
            <h3 className="pa-db-stats-head">
              Mana Curve
              <span className="pa-db-stats-switch">
                {(
                  [
                    ["total", "Total"],
                    ["type", "By Type"],
                    ["color", "By Color"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`pa-db-stats-mode${key === mode ? " pa-db-on" : ""}`}
                    onClick={() => setMode(key)}
                  >
                    {label}
                  </button>
                ))}
              </span>
            </h3>
            <Curve deck={deck} curve={a.curve} mode={mode} />
            <p className="pa-db-stats-note">
              Average Mana Value <b>{average}</b>
              {spells > 0 && a.lands > 0
                ? a.lands === 1
                  ? " · the 1 land is not counted."
                  : ` · the ${a.lands} lands are not counted.`
                : "."}
            </p>
          </section>
          <Lands total={a.total} lands={a.lands} average={a.landAverage} chance={a.landChance} />
        </div>
        <div className="pa-db-stats-col">
          <Odds deck={deck} />
        </div>
      </div>
    </div>
  );
}

function Types({
  deck,
  types,
  total,
  different,
}: {
  deck: StatCard[];
  types: Record<string, number>;
  total: number;
  different: number;
}) {
  const twoFaced = deck.find((c) => c.typeLine.includes("//"));
  const label = twoFaced ? classifyType(twoFaced.typeLine) : null;
  return (
    <section className="pa-db-stats-sec">
      <h3 className="pa-db-stats-head">
        Card Types
        <span className="pa-db-stats-sub">
          {cards(total)} · {different} different
        </span>
      </h3>
      {TYPE_ROWS.filter((t) => types[t]).map((t) => (
        <div key={t} className="pa-db-stats-type">
          <span>{t}</span>
          <b>{types[t]}</b>
          <span className="pa-db-stats-bar">
            <u style={{ width: `${(100 * types[t]!) / total}%` }} />
          </span>
          <i>{Math.round((100 * types[t]!) / total)}%</i>
        </div>
      ))}
      <p className="pa-db-stats-note">
        {twoFaced && label && ONE[label]
          ? `${twoFaced.name} counts as ${ONE[label]}: a double-faced card counts by its front face.`
          : twoFaced
            ? `${twoFaced.name} counts by its front face, as every double-faced card does.`
            : "A double-faced card counts by its front face."}
      </p>
    </section>
  );
}

function Mana({
  pips,
  sources,
  makers,
}: {
  pips: Record<string, number>;
  sources: Record<string, number>;
  makers: number;
}) {
  const shown = COLOR_LETTERS.filter((c) => pips[c] || sources[c]);
  const light = shown.filter((c) => isLight(pips[c]!, sources[c]!));
  const names = light.map((c) => COLOR_NAMES[c]!);
  return (
    <section className="pa-db-stats-sec">
      <h3 className="pa-db-stats-head">Mana Symbols and Sources</h3>
      {shown.length > 0 && (
        <table className="pa-db-stats-table">
          <thead>
            <tr>
              <th>Color</th>
              <th>Symbols in Costs</th>
              <th>Cards That Make It</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c}>
                <td>
                  <span className="pa-db-stats-color">
                    <ManaCost cost={`{${c}}`} />
                    {COLOR_NAMES[c]}
                  </span>
                </td>
                <td>{pips[c]}</td>
                <td className={light.includes(c) ? "pa-db-stats-light" : undefined}>
                  <span className="pa-db-stats-made">
                    {sources[c]}
                    {light.includes(c) && <Mark stops={false} small />}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="pa-db-stats-note">
        {makers === 1 ? "1 card makes" : `${makers} cards make`} mana.
        {names.length > 0 && (
          <>
            {" "}
            <span className="pa-db-stats-bad">
              {listed(names)} {names.length === 1 ? "is" : "are"} light:
            </span>{" "}
            fewer cards make {names.length === 1 ? "it than half its" : "them than half their"}{" "}
            symbols.
          </>
        )}
      </p>
    </section>
  );
}

/** Eight bars with their numbers on top and 0 to 7+ under them. */
function Chart({
  height,
  bars,
  axis,
}: {
  height: number;
  bars: {
    label: string;
    value: number;
    parts: { colour: string; share: number }[];
    dim?: boolean;
  }[];
  axis: string[];
}) {
  const peak = Math.max(...bars.map((b) => b.value), 0);
  const room = height - LABEL_ROOM - AXIS_ROOM;
  return (
    <div className="pa-db-chart">
      <div className="pa-db-chart-plot" style={{ height: height - AXIS_ROOM }}>
        {bars.map((bar, i) => {
          const h = peak > 0 ? Math.max((bar.value / peak) * room, bar.value > 0 ? 2 : 0) : 0;
          return (
            <span key={i} className="pa-db-chart-slot">
              <b className={bar.dim ? "pa-db-chart-dim" : undefined}>{bar.label}</b>
              <span className="pa-db-chart-bar" style={{ height: h }}>
                {bar.parts.map((part, k) => (
                  <u key={k} style={{ height: `${part.share * 100}%`, background: part.colour }} />
                ))}
              </span>
            </span>
          );
        })}
      </div>
      <div className="pa-db-chart-axis">
        {axis.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </div>
  );
}

const AXIS = ["0", "1", "2", "3", "4", "5", "6", "7+"];

function Curve({ deck, curve, mode }: { deck: StatCard[]; curve: number[]; mode: CurveMode }) {
  const split = useMemo(() => (mode === "total" ? null : curveBreakdown(deck, mode)), [deck, mode]);
  const bars = curve.map((value, i) => ({
    label: String(value),
    value,
    dim: value === 0,
    parts: !value
      ? []
      : split
        ? split.labels
            .filter((l) => split.buckets[i]![l])
            .map((l) => ({ colour: SEGMENT_COLOURS[l]!, share: split.buckets[i]![l]! / value }))
        : [{ colour: COLOUR.gold69c, share: 1 }],
  }));
  const kinds = split
    ? split.labels
        .map((l) => ({ l, n: split.buckets.reduce((sum, b) => sum + b[l]!, 0) }))
        .filter((k) => k.n > 0)
    : [];
  return (
    <>
      <Chart height={CURVE_H} bars={bars} axis={AXIS} />
      {split && (
        <p className="pa-db-stats-legend">
          {kinds.map(({ l, n }) => (
            <span key={l}>
              <u style={{ background: SEGMENT_COLOURS[l] }} />
              {COLOR_NAMES[l] ?? l} {n}
            </span>
          ))}
        </p>
      )}
    </>
  );
}

/** A bar's chance: 32%, 4.8%, 0.02%. */
const barPercent = (p: number) =>
  p === 0
    ? "0%"
    : p < 0.0005
      ? `${(100 * p).toFixed(2)}%`
      : `${(100 * p).toFixed(p < 0.1 ? 1 : 0)}%`;

function Lands({
  total,
  lands,
  average,
  chance,
}: {
  total: number;
  lands: number;
  average: number;
  chance: number;
}) {
  const chances = landChances(total, lands);
  const low = chances[0]! + chances[1]!;
  const high = chances[5]! + chances[6]! + chances[7]!;
  return (
    <section className="pa-db-stats-sec">
      <h3 className="pa-db-stats-head">
        Lands in the Opening Hand
        <span className="pa-db-stats-sub">
          {lands} of {cards(total)}
        </span>
      </h3>
      <div className="pa-db-stats-big pa-db-stats-big-lands">
        <span>
          <b>{average.toFixed(1)}</b>lands on average
        </span>
        <span>
          <b>{percent(chance)}</b>chance of 2 to 4
        </span>
      </div>
      <Chart
        height={LANDS_H}
        bars={chances.map((p, k) => ({
          label: barPercent(p),
          value: p,
          dim: k < 2 || k > 4,
          parts: [{ colour: k >= 2 && k <= 4 ? COLOUR.gold69c : COLOUR.slate35, share: 1 }],
        }))}
        axis={["0", "1", "2", "3", "4", "5", "6", "7"]}
      />
      <p className="pa-db-stats-note">
        Lands in the first 7 cards. Gold: 2 to 4 lands. 0 or 1 land: <b>{percent(low)}</b> · 5 or
        more: <b>{percent(high)}</b>.
      </p>
    </section>
  );
}

function Odds({ deck }: { deck: StatCard[] }) {
  // One row a card, however many printings: the deck column's order.
  const names = [...new Set(deck.map((c) => c.name))];
  return (
    <section className="pa-db-stats-sec pa-db-stats-odds">
      <h3 className="pa-db-stats-head">
        Draw Odds<span className="pa-db-stats-sub">Every card</span>
      </h3>
      <div className="pa-db-stats-odds-scroll">
        <table className="pa-db-stats-table">
          <thead>
            <tr>
              <th>Card</th>
              <th>Copies</th>
              <th>Opening 7</th>
              <th>By turn 3</th>
              <th>By turn 6</th>
            </tr>
          </thead>
          <tbody>
            {names.map((n) => {
              const odds = cardDrawOdds(deck, n);
              return (
                <tr key={n}>
                  <td className="pa-db-stats-name">{n.split(" // ")[0]}</td>
                  <td className="pa-db-stats-copies">{odds.copies}</td>
                  <td>{percent(odds.opening)}</td>
                  <td>{percent(odds.turn3)}</td>
                  <td>{percent(odds.turn6)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="pa-db-stats-note">Going first: 7, 9 and 12 cards seen.</p>
      </div>
    </section>
  );
}

function SampleHand({ shown }: { shown: StatLine[] }) {
  return (
    <div className="pa-db-hand">
      <div className="pa-db-hand-row">
        {shown.map((line, i) => (
          <span key={i} className="pa-card-art pa-db-hand-card">
            {line.printingId ? (
              <CardPicture
                src={pictureOf(line.printingId, false)}
                name={line.card.name}
                typeLine={line.card.typeLine}
              />
            ) : (
              <CardWords name={line.card.name} typeLine={line.card.typeLine} />
            )}
          </span>
        ))}
      </div>
      <p className="pa-db-stats-note">
        7 cards from the main deck, drawn at random. Draw a card adds the next card from the same
        shuffle; New hand shuffles the whole deck again.
      </p>
    </div>
  );
}
