// The owner's choice: dice, rolls and the
// Un-set choices, each a bubble beside the card asking:
//
//   - a roll question draws the rolled dice in 3D (Die3D) and you click a
//     die; it names the card that rolled and the card letting you change
//     the roll, with its price; "pass" says what it means ("Keep the 4");
//   - a sector or sprocket choice says what is in each one, counted from
//     the board, and pointing at one lights those cards on the table;
//     a sprocket says when it cranks;
//   - cranking shows the Contraption's picture: Crank / Don't crank;
//   - a two-way choice is "Call it" only when it is a coin call.
//
// The game's own facts come in `decision.arrange` (dice, crankNext,
// binary); the answers are always the game's own options.

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Snapshot, SnapshotCard, SnapshotRoll } from "../../match/board";
import type { Decision, DecisionOption } from "../../match/decision";
import { cardOf } from "./windowParts";
import { andList, capital, capitalNumber, countWords, numberWord, plural } from "../../base/words";
import { modesHeading } from "../../match/questionWords";
import { allPicked, pickGems } from "../casting/choosing";
import { payMarks } from "../casting/payPicks";
import { PickedTile } from "./ChoiceWindow";
import { Die3D } from "./Die3D";
import { DungeonChart } from "../plate/DungeonChart";
import { Bubble, WindowButton } from "./GameWindow";
import { ManaText } from "../card/ManaCost";
import { labelOf } from "./noLabel";
import { BigCard, cardNote, Picture } from "./windowParts";
import { CantMode, DoneButton, PassButton, withCantModes, type Common } from "./questionParts";
import { beingCast, sourceOf } from "./questionWords";
import { T } from "../look/lookValues";

export const DICE_KINDS = new Set([
  "chooseDiceToReroll",
  "chooseRollToModify",
  "chooseRollToSwap",
  "chooseRollSwapValue",
  "chooseRollToIgnore",
]);

/**
 * Forge's BinaryChoiceType, as a window title.
 * The owner's choice: the question the two buttons answer, naming what is called ("Heads or
 * tails?" for Stitch in Time's coin, "Odd or even?").
 */
const BINARY_TITLES: Record<string, string> = {
  HeadsOrTails: "Heads or tails?",
  TapOrUntap: "Tap or untap?",
  PlayOrDraw: "Play first or draw first?",
  OddsOrEvens: "Odd or even?",
  UntapOrLeaveTapped: "Untap it?",
  LeftOrRight: "Left or right?",
  AddOrRemove: "Add or remove?",
  IncreaseOrDecrease: "Raise or lower the roll?",
};

/** A two-way choice's title; null when the game didn't say which kind. */
export function binaryTitle(decision: Decision): string | null {
  if (decision.kind !== "chooseBinary") return null;
  const kind = decision.arrange?.binary;
  return kind ? (BINARY_TITLES[kind] ?? "Choose one") : null;
}

/** "4", "4 and 5", "1, 4 and 6". */
export function rollWords(rolls: readonly number[]): string {
  return andList(rolls.map(String));
}

/** The words of a roll window, by how the roll may change. */
export function diceWords(decision: Decision): {
  title: string;
  says: string | null;
  pass: string | null;
  main: string | null;
  dieWord: string;
} {
  const dice = decision.arrange!.dice!;
  const rolls = dice.rolls;
  const one = rolls.length === 1;
  const r = rolls[0] ?? 0;
  const by = dice.by[0]?.name ?? null;
  const price = dice.price;
  switch (dice.how) {
    case "reroll": {
      const chosen = /\(.* chosen\)/.test(decision.prompt ?? "");
      return {
        title: one ? `Reroll the ${r}${price ? ` for ${price}` : ""}?` : "Reroll which dice?",
        says: by ? `${by} lets you reroll${price ? ` for ${price}` : ""}.` : null,
        pass: chosen ? "Done" : one ? `Keep the ${r}` : "Keep them",
        main: one ? `Reroll${price ? ` for ${price}` : ""}` : null,
        dieWord: "Reroll",
      };
    }
    case "nudge":
      return {
        title: one ? `Change the ${r} by one?` : "Change a roll by one?",
        says: by ? `${by} can raise or lower a roll by one.` : null,
        pass: one ? `Keep the ${r}` : "Keep them",
        main: one ? "Change it" : null,
        dieWord: "Change",
      };
    case "swap":
      return {
        title: "Exchange a roll with a creature's power or toughness?",
        says: null,
        pass: "Don't swap",
        main: one ? "Exchange it" : null,
        dieWord: "Exchange",
      };
    case "swapValue":
      return {
        title: `Exchange the ${r} with power or toughness?`,
        says: null,
        pass: "Don't swap",
        main: null,
        dieWord: "",
      };
    case "ignore":
      return {
        title: "Ignore which roll?",
        says: "Choose the die to ignore. The other one counts.",
        pass: null,
        main: null,
        dieWord: "Ignore",
      };
    default:
      return { title: "Choose a roll", says: null, pass: "Pass", main: null, dieWord: "" };
  }
}

/** A roll question: the dice in 3D, the card asking, plain words. */
export function DiceWindow(props: Common) {
  const { decision, board, busy, artUrl, onAnswer } = props;
  const dice = decision.arrange!.dice!;
  const words = diceWords(decision);
  const source = sourceOf(board, decision);
  const changer = dice.by[0] ? cardOf(board, dice.by[0].id) : null;
  const picture = changer ?? (source && !beingCast(board, decision, source) ? source : null);
  // The card rolling is the ability resolving: the top of the stack (the
  // game's question doesn't name it).
  const rolled = board.stack[0]?.name ?? decision.about?.name ?? source?.name ?? null;
  const from = rolled
    ? `${rolled} rolled ${rollWords(dice.rolls)}`
    : `You rolled ${rollWords(dice.rolls)}`;
  // The game's options are the dice, in the order offered ("Roll: 4").
  const pickable = dice.how !== "swapValue";
  const swapButtons =
    dice.how === "swapValue"
      ? decision.options.map((o) => {
          const which = /power/i.test(o.label ?? "")
            ? // No "(?)" for a value the game didn't send.
              `Power${dice.power != null ? ` (${dice.power})` : ""}`
            : /toughness/i.test(o.label ?? "")
              ? `Toughness${dice.toughness != null ? ` (${dice.toughness})` : ""}`
              : labelOf(o, decision.kind);
          return (
            <WindowButton
              key={o.actionId}

              className="gs-option"
              disabled={busy}
              onClick={() => onAnswer(o.actionId)}
            >
              {which}
            </WindowButton>
          );
        })
      : null;
  const first = decision.options[0];
  return (
    <Bubble
      anchor={props.anchor}
      geometry={props.geometry}
      from={from}
      title={words.title}
      titleClass="gs-question-title"
      kind={decision.kind}
      picture={picture ? <Picture card={picture} artUrl={artUrl} /> : null}
      actions={
        <>
          {swapButtons}
          {!decision.mandatory && (
            <PassButton word={words.pass} busy={busy} onPass={() => onAnswer(null)} />
          )}
          {words.main && first && (
            <WindowButton look="main" disabled={busy} onClick={() => onAnswer(first.actionId)}>
              <ManaText text={words.main} />
            </WindowButton>
          )}
        </>
      }
    >
      <div className="gs-dice">
        {dice.rolls.map((value, i) => {
          const option = decision.options[i];
          const die = <Die3D value={value} sides={dice.sides} size={52} roll={1} />;
          return pickable && option ? (
            <button
              key={`${i}:${value}`}
              type="button"
              className="gs-dice-pick gs-option"
              disabled={busy}
              onClick={() => onAnswer(option.actionId)}
            >
              {die}
              <span>{words.dieWord ? `${words.dieWord} ${value}` : value}</span>
            </button>
          ) : (
            <span key={`${i}:${value}`} className="gs-dice-pick">
              {die}
              <span>your roll of {value}</span>
            </span>
          );
        })}
      </div>
      {words.says && (
        <p className="gs-win-prompt">
          <ManaText text={words.says} />
        </p>
      )}
    </Bubble>
  );
}

/** "your Savannah Lions", "their Hill Giant". */
function whose(board: Snapshot, card: SnapshotCard): string {
  return `${card.seat === board.seat ? "your" : "their"} ${card.name}`;
}

/**
 * The owner's choice: who is in a sector, repeats grouped:
 * "your Grizzly Bears, their 6 Warrior Tokens", never one name six times.
 */
function sectorWords(board: Snapshot, cards: readonly SnapshotCard[]): string {
  const groups = new Map<string, { card: SnapshotCard; n: number }>();
  for (const c of cards) {
    const key = whose(board, c);
    const was = groups.get(key);
    groups.set(key, { card: c, n: (was?.n ?? 0) + 1 });
  }
  return [...groups.values()]
    .map(({ card, n }) =>
      n === 1
        ? whose(board, card)
        : `${card.seat === board.seat ? "your" : "their"} ${countWords(n, card.name, /s$/.test(card.name) ? card.name : plural(card.name))}`,
    )
    .join(", ");
}

/** One choice of several places (a sector, a sprocket): what is there, lit when pointed at. */
function PlaceChoices({
  options,
  words,
  busy,
  onAnswer,
  onLight,
}: {
  options: readonly {
    option: DecisionOption;
    name: string;
    cards: SnapshotCard[];
    note: string | null;
  }[];
  words: (cards: SnapshotCard[]) => string;
  busy: boolean;
  onAnswer: (actionId: string) => void;
  onLight: (ids: readonly string[]) => void;
}) {
  return (
    <ul className="gs-win-list gs-places">
      {options.map(({ option, name, cards, note }) => (
        <li key={option.actionId}>
          <button
            type="button"
            className="gs-option gs-place"
            disabled={busy}
            onMouseEnter={() => onLight(cards.map((c) => c.id))}
            onMouseLeave={() => onLight([])}
            onFocus={() => onLight(cards.map((c) => c.id))}
            onBlur={() => onLight([])}
            onClick={() => {
              onLight([]);
              onAnswer(option.actionId);
            }}
          >
            <b>{name}</b>
            <span>{capital([note, words(cards)].filter(Boolean).join(", "))}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Space Beleren's sectors: each says who is in it. */
export function SectorWindow(props: Common & { onLight: (ids: readonly string[]) => void }) {
  const { decision, board, busy, artUrl, onAnswer, onLight } = props;
  const source = sourceOf(board, decision);
  const assign = /^Assign (.+) to a sector\.?$/.exec(decision.prompt ?? "");
  const title = assign ? `Put ${assign[1]} in a sector` : "Choose a sector";
  const options = decision.options.map((option) => ({
    option,
    name: option.label ?? option.actionId,
    cards: board.battlefield.filter((c) => c.sector === option.label),
    note: null,
  }));
  return (
    <Bubble
      anchor={props.anchor}
      geometry={props.geometry}
      from={source?.name ?? "Space sculptor"}
      title={title}
      titleClass="gs-question-title"
      kind={decision.kind}
      picture={
        source && !beingCast(board, decision, source) ? (
          <Picture card={source} artUrl={artUrl} />
        ) : null
      }
      actions={
        !decision.mandatory ? (
          <PassButton word={props.passWord} busy={busy} onPass={() => onAnswer(null)} />
        ) : null
      }
    >
      {assign && (
        <p className="gs-win-prompt">A creature without a sector gets one as it enters.</p>
      )}
      <PlaceChoices
        options={options}
        words={(cards) => (cards.length ? sectorWords(board, cards) : "empty")}
        busy={busy}
        onAnswer={onAnswer}
        onLight={onLight}
      />
    </Bubble>
  );
}

/** A sprocket for a Contraption: when it cranks and what is on it. */
export function SprocketWindow(props: Common & { onLight: (ids: readonly string[]) => void }) {
  const { decision, board, busy, artUrl, onAnswer, onLight } = props;
  const source = sourceOf(board, decision);
  const next = decision.arrange?.crankNext ?? null;
  const mine = board.battlefield.filter((c) => c.seat === board.seat && c.sprocket !== null);
  const options = decision.options.map((option) => {
    const n = Number(/Sprocket (\d)/.exec(option.label ?? "")?.[1] ?? 0);
    const turns = next === null || n === 0 ? null : ((n - next + 3) % 3) + 1;
    return {
      option,
      name: `Sprocket ${n || "?"}`,
      cards: mine.filter((c) => c.sprocket === n),
      note:
        turns === null
          ? null
          : turns === 1
            ? "cranks next turn"
            : `cranks in ${numberWord(turns)} turns`,
    };
  });
  const what = /^Assemble (.+) onto a sprocket/.exec(decision.prompt ?? "")?.[1] ?? "it";
  const title = `Put ${what} on a sprocket`;
  return (
    <Bubble
      anchor={props.anchor}
      geometry={props.geometry}
      from={source?.name ?? "Assemble a Contraption"}
      title={title}
      titleClass="gs-question-title"
      kind={decision.kind}
      picture={source ? <Picture card={source} artUrl={artUrl} /> : null}
      actions={null}
    >
      <p className="gs-win-prompt">
        On each of your turns, one sprocket cranks: 1, then 2, then 3, then 1 again.
      </p>
      <PlaceChoices
        options={options}
        words={(cards) => (cards.length ? cards.map((c) => c.name).join(", ") : "empty")}
        busy={busy}
        onAnswer={onAnswer}
        onLight={onLight}
      />
    </Bubble>
  );
}

/** Crank this turn's Contraptions: their pictures, Crank / Don't crank. */
export function CrankWindow(props: Common) {
  const { decision, board, busy, artUrl, onAnswer } = props;
  const cards = decision.options
    .map((o) => ({ option: o, card: o.objectId ? cardOf(board, o.objectId) : null }))
    .filter((x): x is { option: DecisionOption; card: SnapshotCard } => x.card !== null);
  // Those chosen so far stay, signed; a click takes one back.
  const picked = (decision.picking?.picked ?? []).flatMap((p) => {
    const card = p.objectId ? cardOf(board, p.objectId) : null;
    return card ? [{ card, answer: p.actionId }] : [];
  });
  const gems = pickGems(decision);
  const one = cards.length === 1 && picked.length === 0 ? cards[0]! : null;
  const sprocket = /sprocket (\d)/i.exec(decision.prompt ?? "")?.[1] ?? null;
  const title = one ? `Crank ${one.card.name}?` : "Crank which Contraptions?";
  const body: ReactNode = (
    <ul className="gs-win-list gs-crank-cards">
      {picked.map(({ card, answer }) => (
        <li key={answer}>
          <PickedTile
            card={card}
            answer={answer}
            tone={payMarks(decision).get(card.id)?.tone}
            artUrl={artUrl}
            small={cards.length + picked.length > 2}
            busy={busy}
            onAnswer={onAnswer}
            gem={gems.get(card.id)}
          />
        </li>
      ))}
      {cards.map(({ option, card }) => (
        <li key={option.actionId}>
          <button
            type="button"
            className="gs-option gs-crank-card"
            disabled={busy}
            onClick={() => onAnswer(option.actionId)}
            {...cardNote(card)}
          >
            {/* Three stand two to a row, so the buttons stay on the screen. */}
            <BigCard card={card} artUrl={artUrl} small={cards.length + picked.length > 2} named />
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <Bubble
      anchor={props.anchor}
      geometry={props.geometry}
      from={sprocket ? `Sprocket ${sprocket} cranks` : "Your sprocket cranks"}
      title={title}
      titleClass="gs-question-title"
      kind={decision.kind}
      actions={
        allPicked(decision) ? (
          <DoneButton decision={decision} busy={busy} onAnswer={onAnswer} />
        ) : (
          <>
            <PassButton word="Don't crank" busy={busy} onPass={() => onAnswer(null)} />
            {one && (
              <WindowButton
                look="main"
                disabled={busy}
                onClick={() => onAnswer(one.option.actionId)}
              >
                Crank
              </WindowButton>
            )}
          </>
        )
      }
    >
      {!allPicked(decision) && (
        <p className="gs-win-prompt">
          {one
            ? "When cranked, it does what it says right away."
            : "Choose each one you want to crank, then choose Don't crank for the rest."}
        </p>
      )}
      {body}
    </Bubble>
  );
}

/** How long a die stays after its ability has left the stack. */
export const ROLL_LINGER_MS = T[3000]; // not paced: a wait
const ROLL_SIZE = 60;

/** Says [then] once, [ms] after it is first drawn. */
function After({ ms, then }: { ms: number; then: () => void }) {
  const last = useRef(then);
  useEffect(() => {
    last.current = then;
  });
  useEffect(() => {
    const timer = window.setTimeout(() => last.current(), ms);
    return () => window.clearTimeout(timer);
  }, [ms]);
  return null;
}

/**
 * The owner's choice: a die tumbles out beside the card that rolled,
 * on the stack, on every screen, and stays until the ability resolves;
 * once it has resolved it lingers a moment, then fades. Only rolls made
 * since this page opened tumble (`since`).
 */
export function RollsOverlay({
  rolls,
  stack,
  since,
  arrived,
  now,
  at,
  spot = null,
}: {
  rolls: readonly SnapshotRoll[];
  stack: readonly { id: string; source: string | null }[];
  /** Rolls numbered this or lower were made before the page opened. */
  since: number;
  /** When each roll (by its number) was first seen. */
  arrived: ReadonlyMap<number, number>;
  now: number;
  at: (objectId: string) => { x: number; y: number; w: number; h: number } | null;
  /**
   * Where a roll whose card is no longer drawn tumbles: the
   * stack's spot (Bob's Goblin Tutor rolled and resolved in one go, now in
   * his graveyard). With the grey "Bob rolled 3" line gone, the die is how
   * the roll is told.
   */
  spot?: { x: number; y: number; w: number; h: number } | null;
}) {
  // The rolls seen beside their card on the stack: those fade
  // as it resolves; one never seen there (rolled and resolved at once) tosses
  // in and fades by itself.
  const onStack = useRef(new Set<number>());
  // Those whose ability resolved a moment ago, their moment over.
  const [gone, setGone] = useState<ReadonlySet<number>>(new Set());
  // The newest roll per card: a reroll replaces the die, it doesn't add one.
  const newest = new Map<string, (typeof rolls)[number]>();
  for (const roll of rolls) {
    if (roll.n <= since) continue;
    const key = roll.source ?? `roll:${roll.n}`;
    const before = newest.get(key);
    if (!before || before.n < roll.n) newest.set(key, roll);
  }
  return (
    <>
      {[...newest.values()].map((roll) => {
        const entry = roll.source ? stack.find((e) => e.source === roll.source) : undefined;
        const seen = arrived.get(roll.n) ?? now;
        const resolved = !entry && onStack.current.has(roll.n);
        if (resolved ? gone.has(roll.n) : !entry && now - seen > ROLL_LINGER_MS + T[600])
          return null;
        const box = entry ? at(entry.id) : ((roll.source ? at(roll.source) : null) ?? spot);
        if (!box) return null;
        if (entry) onStack.current.add(roll.n);
        const after = entry ? "" : resolved ? " gs-roll-fading" : " gs-roll-brief";
        return (
          <div
            key={roll.n}
            className={`gs-roll gs-roll-toss${after}`}
            data-roll={roll.n}
            style={{
              left: box.x - ROLL_SIZE * 0.55,
              top: box.y + box.h - ROLL_SIZE * 0.9,
            }}
          >
            {resolved && (
              <After
                ms={ROLL_LINGER_MS + T[600]}
                then={() => setGone((was) => new Set(was).add(roll.n))}
              />
            )}
            <span className="gs-roll-dice">
              {roll.results.map((value, i) => (
                <Die3D key={i} value={value} sides={roll.sides} size={ROLL_SIZE} roll={roll.n} />
              ))}
            </span>
          </div>
        );
      })}
    </>
  );
}

/** The map's window, as wide as it is at the plate. */
const ROOM_WINDOW_W = 552;

type Dungeon = NonNullable<NonNullable<Decision["arrange"]>["dungeons"]>[number];

/** How many rooms deep a dungeon is, along its longest way through. */
export function dungeonDepth(dungeon: Dungeon): number {
  const byName = new Map(dungeon.rooms.map((r) => [r.name, r]));
  const deep = (name: string, seen: Set<string>): number => {
    const room = byName.get(name);
    if (!room || seen.has(name)) return 0;
    const next = new Set(seen).add(name);
    return 1 + Math.max(0, ...room.next.map((n) => deep(n, next)));
  };
  return dungeon.rooms[0] ? deep(dungeon.rooms[0].name, new Set()) : 0;
}

/**
 * "Scry 1." -> "scry 1". The owner's choice: the room's
 * words whole, never cut; the line wraps and the window grows.
 */
const effectWords = (says: string) => says.replace(/\.$/, "").replace(/^./, (c) => c.toLowerCase());

/**
 * A dungeon in a few words: its rooms, how deep, first and
 * last room. "Four rooms, four deep: Yawning Portal
 * (gain 1 life) to Throne of the Dead Three (...)", no arrows.
 */
export function dungeonWords(dungeon: Dungeon): string {
  const first = dungeon.rooms[0];
  const last = dungeon.rooms[dungeon.rooms.length - 1];
  if (!first || !last) return "";
  return `${capitalNumber(dungeon.rooms.length)} rooms, ${numberWord(dungeonDepth(dungeon))} deep: ${first.name} (${effectWords(first.says)}) to ${last.name} (${effectWords(last.says)})`;
}

/** Which dungeon to venture into: each with its rooms, in the game's words. */
export function DungeonWindow(props: Common) {
  const { decision, board, busy, artUrl, onAnswer } = props;
  const dungeons = decision.arrange?.dungeons ?? [];
  const source = sourceOf(board, decision);
  const asking = board.stack[0]?.name ?? decision.about?.name ?? source?.name ?? "Venture";
  const title = "Venture into which dungeon?";
  return (
    <Bubble
      anchor={props.anchor}
      geometry={props.geometry}
      from={asking}
      title={title}
      titleClass="gs-question-title"
      kind={decision.kind}
      picture={
        source && !beingCast(board, decision, source) ? (
          <Picture card={source} artUrl={artUrl} />
        ) : null
      }
      actions={null}
    >
      <ul className="gs-win-list gs-places">
        {decision.options.map((option) => {
          const dungeon = dungeons.find((d) => d.name === option.label);
          return (
            <li key={option.actionId}>
              <button
                type="button"
                className="gs-option gs-place"
                disabled={busy}
                onClick={() => onAnswer(option.actionId)}
              >
                <b>{option.label}</b>
                {dungeon && <span>{dungeonWords(dungeon)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </Bubble>
  );
}

/**
 * The dungeon [decision] asks the next room of, and what each room on offer
 * answers: the game asks it as a choice of abilities, each "Lost Well: Scry 2."
 */
export function nextRooms(decision: Decision, board: Snapshot) {
  if (decision.kind !== "chooseSingleSpellForEffect") return null;
  for (const player of board.players)
    for (const { rooms } of player.commandWords ?? []) {
      const here = rooms?.find((r) => r.here);
      if (!rooms || !here) continue;
      const ways = decision.options.map((option) => ({
        id: option.actionId,
        room: here.next.find((name) => option.label?.startsWith(`${name}:`)),
      }));
      if (ways.length > 0 && ways.every((w) => w.room)) return { rooms, ways };
    }
  return null;
}

/** Which room is next: the dungeon's map, its lit rooms to click. */
export function RoomWindow(props: Common & { next: NonNullable<ReturnType<typeof nextRooms>> }) {
  const { decision, board, next, onAnswer } = props;
  return (
    <Bubble
      anchor={props.anchor}
      geometry={props.geometry}
      from={board.stack[0]?.name ?? decision.about?.name ?? "Venture"}
      title="Venture into which room?"
      titleClass="gs-question-title"
      kind={decision.kind}
      width={ROOM_WINDOW_W}
      actions={null}
    >
      <DungeonChart
        rooms={next.rooms}
        busy={props.busy}
        onEnter={Object.fromEntries(next.ways.map((w) => [w.room!, () => onAnswer(w.id)]))}
      />
    </Bubble>
  );
}

/**
 * The title of a modes window: what to choose, and how far
 * along. "Choose modes: 3 of 5 paw prints used",
 * "Choose 2 (one chosen)", "Choose one to 3 (2 chosen)"; nothing in
 * brackets before the first is chosen.
 */
export function modesTitle(
  modes: NonNullable<NonNullable<Decision["arrange"]>["modes"]>,
  count: number,
  used: number,
  offered = Infinity,
): string {
  if (modes.budget != null) return `Choose modes: ${used} of ${modes.budget} paw prints used`;
  const so = count > 0 ? ` (${numberWord(count)} chosen)` : "";
  // The owner's choice: the card's own header.
  return `${modesHeading(modes.min, modes.num, offered)}${so}`;
}

/**
 * (owner: tick them, then Done) a card that
 * chooses several modes: every mode in one window, ticked (or counted,
 * when a mode may be taken again), "Choose two (one chosen)"; modes that can't
 * be added any more dim; Done gives the screen the modes in order, which
 * answers the game's one-mode-at-a-time questions from them.
 */
export function ModesWindow(props: Common & { onDone: (labels: string[]) => void }) {
  const { decision, board, busy, artUrl, onDone } = props;
  const modes = decision.arrange!.modes!;
  const [ticked, setTicked] = useState<Record<string, number>>({});
  const source = sourceOf(board, decision);
  const name = decision.about?.name ?? source?.name ?? board.stack[0]?.name ?? "Modes";
  const paws = (i: number) => modes.paws[i] ?? 0;
  const already = modes.chosen.length;
  const count = already + Object.values(ticked).reduce((a, b) => a + b, 0);
  const used =
    (modes.spent ?? 0) +
    decision.options.reduce((sum, o, i) => sum + (ticked[o.label ?? ""] ?? 0) * paws(i), 0);
  const canAdd = (i: number) =>
    modes.budget != null ? used + paws(i) <= modes.budget : count < modes.num;
  const title = modesTitle(modes, count, used, decision.options.length);
  // "any number" may be none, when the game lets the question pass.
  const enough = count >= modes.min && (count > 0 || !decision.mandatory);
  const plan = () =>
    decision.options.flatMap(
      (o) => Array(ticked[o.label ?? ""] ?? 0).fill(o.label ?? "") as string[],
    );
  return (
    <Bubble
      anchor={props.anchor}
      geometry={props.geometry}
      from={name}
      title={title}
      titleClass="gs-question-title"
      kind={decision.kind}
      picture={
        source && !beingCast(board, decision, source) ? (
          <Picture card={source} artUrl={artUrl} />
        ) : null
      }
      actions={
        <WindowButton
          look="main"
          className="gs-modes-done"
          disabled={busy || !enough}
          onClick={() => onDone(plan())}
        >
          {enough ? "Done" : `Choose ${numberWord(Math.max(1, modes.min - count))} more`}
        </WindowButton>
      }
    >
      {modes.chosen.length > 0 && (
        <p className="gs-win-prompt">Chosen: {modes.chosen.join(", ")}</p>
      )}
      {modes.escalate && (
        <p className="gs-win-prompt">
          Each mode after the first costs: <ManaText text={modes.escalate} />
        </p>
      )}
      <ul className="gs-win-list gs-modes">
        {withCantModes(
          decision.options.map((o, i) => {
            const label = o.label ?? o.actionId;
            const n = ticked[label] ?? 0;
            const open = canAdd(i);
            const set = (to: number) => setTicked((t) => ({ ...t, [label]: Math.max(0, to) }));
            return (
              <li key={o.actionId}>
                {modes.repeat ? (
                  <div
                    className={`gs-mode${n ? " gs-mode-on" : ""}${!open && !n ? " gs-mode-off" : ""}`}
                  >
                    <span className="gs-mode-words">
                      <ManaText text={label} />
                      {paws(i) > 0 && (
                        <small>
                          {" "}
                          ({paws(i)} paw {paws(i) === 1 ? "print" : "prints"})
                        </small>
                      )}
                    </span>
                    <span className="gs-win-stepper">
                      <button
                        type="button"
                        className="gs-win-chip-btn"
                        disabled={busy || n === 0}
                        onClick={() => set(n - 1)}
                      >
                        −
                      </button>
                      <b>{n}</b>
                      <button
                        type="button"
                        className="gs-win-chip-btn"
                        disabled={busy || !open}
                        onClick={() => set(n + 1)}
                      >
                        +
                      </button>
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    className={`gs-option gs-mode${n ? " gs-mode-on" : ""}${!open && !n ? " gs-mode-off" : ""}`}
                    disabled={busy || (!open && !n)}
                    onClick={() => set(n ? 0 : 1)}
                  >
                    <span className="gs-mode-tick">{n ? "✓" : ""}</span>
                    <span className="gs-mode-words">
                      <ManaText text={label} />
                    </span>
                  </button>
                )}
              </li>
            );
          }),
          decision,
          (c, key) => (
            <CantMode key={key} text={c.text} why={c.why} tick={!modes.repeat} />
          ),
        )}
      </ul>
    </Bubble>
  );
}
