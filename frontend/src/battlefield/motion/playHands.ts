// The two hands as this board leaves them: which back is new, which is gone.

import type { Item } from "../board/tableCard";
import type { Box } from "../board/layoutTypes";
import type { Point } from "./motion";
import type { Ghost } from "./ghosts";
import type { TableUpdate } from "./tableUpdate";

/** What changed in the two hands. */
export function readHands(update: TableUpdate, { hold }: { hold: number }) {
  const { items, before, returns, struckLeft, battlefield, arrivals, now, handLeft } = update;

  // A card going into the other player's hidden hand becomes the hand's
  // new card back on the way: the back flies the same path, fading in as
  // the card fades out, so it lands as a card of that hand (no pop).
  // Each such card, in the record's order, to each new back.
  const newBacks = items.filter(
    (item) => !before.mounted.has(item.id) && item.id.startsWith("hidden-hand:"),
  );
  const handOver = new Map<string, Item>();
  const flights = new Map<string, { from: Box; origin: Point; delay: number }>();
  for (const [id, ret] of returns ?? []) {
    if (ret.zone !== "hand" || !ret.hidden || newBacks.length === 0) continue;
    // On the table as itself, or in a pile (its look is the pile's).
    const look = before.drawn.get(before.itemOf.get(id) ?? id);
    const onTable = look?.table ? before.at.get(id) : undefined;
    const onStack = onTable ? undefined : before.stack.find((e) => e.s.card === id);
    if (!onTable && !onStack) continue;
    const back = newBacks.shift()!;
    const struck = struckLeft(id);
    handOver.set(id, back);
    flights.set(
      back.id,
      onTable
        ? { from: onTable.box, origin: onTable.origin, delay: Math.max(hold, struck) }
        : { from: onStack!.box, origin: { x: 0, y: 0 }, delay: hold },
    );
  }
  // When each card joining a pile lands on it, and when each
  // one leaving lifts off it: the pile's number changes then, never before.
  const landAt = new Map<string, number>();
  const leaveAt = new Map<string, number>();
  // The backs of the other player's hidden hand.
  // Their land played from it leaves from the middle of the fan, as their
  // casts do (theirCast.ts) -- which hidden card it was is never known.
  const isBack = (id: string) => id.startsWith("hidden-hand:");
  const seatOfBack = (id: string) => id.split(":")[1];
  const backs = items.filter((i) => isBack(i.id));
  // The table turned (a game of 3 or 4): these are another player's, and none of them moved.
  const seatNow = backs[0] && seatOfBack(backs[0].id);
  const backsBefore = [...before.mounted].filter(
    (id) => isBack(id) && (seatNow === undefined || seatOfBack(id) === seatNow),
  );
  const backsNow = backs.length;
  const theirLand = battlefield.filter(
    (c) => !before.cards.has(c.id) && arrivals?.get(c.id) === "opponent:hand" && now.has(c.id),
  );
  const lost = backsBefore.length === backsNow + 1;
  const landGap =
    handLeft === null && lost && theirLand.length === 1
      ? Math.floor((backsBefore.length - 1) / 2)
      : null;
  const gap = handLeft !== null && lost ? handLeft : landGap;
  const leftBack =
    landGap !== null
      ? before.at.get(`hidden-hand:${backsBefore[0]!.split(":")[1]}:${landGap}`)
      : undefined;
  const fromTheirHand = (id: string) =>
    leftBack !== undefined && theirLand.some((c) => c.id === id);
  const backGhost = (id: string, to: Box, toOrigin: Point): Ghost => ({
    name: "",
    look: "artifact",
    type: "",
    pt: "",
    art: null,
    faceDown: true,
    side: "opponent",
    id,
    box: leftBack!.box,
    origin: leftBack!.origin,
    to,
    toOrigin,
    fade: false,
    delay: hold,
    turn: "back",
  });
  return {
    newBacks,
    handOver,
    flights,
    landAt,
    leaveAt,
    isBack,
    backsBefore,
    backsNow,
    gap,
    leftBack,
    fromTheirHand,
    backGhost,
  };
}
