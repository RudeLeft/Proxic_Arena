// Spec 0170 -- the battlefield's layers: ONE list (Phase 12 Standard 1,
// Decisions 18-22, owner 2026-12-09). Every layer number on the game screen
// is a name from here: the style sheets read them as CSS custom properties
// (`--layer-...`, written by `layerStyleText()` into one <style> block at
// start-up), the code reads `LAYER` and `LEVEL`. A bare number anywhere
// under frontend/src/battlefield fails the build (ci/check-layers.mjs,
// AGENTS UI-009). The tree is unchanged (direction A): the game screen stays
// one flat stacking context, no new box on any card.
//
// Bottom to top. "Marks on a card" (tabs, counters, badges, seals, pay
// ribbons) are part of the card: they follow it and are never a layer here.
export const LAYER = Object.freeze({
  /** The felt, zones, divider: the background; nothing carries it. */
  table: 0,
  /** Player plates, life shields, pile tiles, turn ladder, act button. */
  rail: 1,
  /** Battlefield cards: `cards + (line * 100 + place) * 4`, up to about 2,400. */
  cards: 10,
  /** Dims, the board-wipe sweep, dice, the steal tether, the merge burst, the day/night wash. */
  light: 4400,
  /** A card picked to attack or block, fighters, merging cards, a pile card peeking out.
   *  Interleaved with `light` by design: a dim sits under the fighters it frames, the
   *  merge burst over the merging cards (the LEVEL offsets say where). */
  raised: 4400,
  /** Stack cards (`stack - i`, the front card highest), copies arriving, Change split. */
  stack: 4900,
  /** Cards fanned beside a plate (`fans + i`), the fan float. */
  fans: 9000,
  /** Both hands (`hand + i`), the enlarged reading card (`hand + 2000 + i`), cards leaving a hand. */
  hand: 10000,
  /** ONE arrow drawing: settled blades, beams, ripples, swords, source threads AND the aiming
   *  beam and tab preview. Over every card (Decision 21, place 2); under the casting card,
   *  pop-outs, notices, prompts and every window (Decision 19). */
  arrows: 13000,
  /** Flights and effects: stack cards leaving, strikes, fizzles, damage numbers and fight
   *  marks, "N attacking", pile flights, return marks. Over the arrows (as before). */
  effects: 13500,
  /** Player marks in flight: mana balls, the crown's and emblems' flights. */
  marks: 14000,
  /** Rail pop-outs through the portal (PopOut.tsx): status list, watching list, this-turn
   *  list, known cards, the dungeon map while it steps. Over every card and arrow. */
  popouts: 14500,
  /** The casting card and its flights (`casting`), the hand numbers (`casting + 100`). */
  casting: 14800,
  /** Notices: turn flash, turn sweep, table notices, the pause dim, the "nothing to do" note. */
  notices: 15000,
  /** Prompts: spectating chip, question bar; the opening hand at `prompts + 1000`. */
  prompts: 16000,
  /** The replay: a second whole table, clipped to the table, inert. */
  replay: 28000,
  /** Report windows: the report, missed moves. */
  reports: 29000,
  /** Decision windows: bubbles, trays, the action pop-up (in the order written). */
  decision: 30000,
  /** Game-state windows: the result, the pause window, the away window. */
  state: 30001,
  /** The gear menu and the Report button (Phase 9 W-00 rule 5: over wide trays). */
  gear: 31000,
  /** The chat and play log: docked `chat`, floating `chat + 1`. On top of every game window
   *  (Decision 20). */
  chat: 35000,
  /** Close-ups: card, stack card, zone viewer, the play log's card peek, the Report dialog;
   *  the hover note at `LEVEL.note` (spec 0234). */
  closeups: 40000,
  /** The loading burst as the table arrives. */
  loading: 45000,
  /** Dev pages only (the dev note); never on the game screen. */
  dev: 100000,
});

export type LayerName = keyof typeof LAYER;

/** The list's order, bottom to top (the order of the standard's item 2). */
export const LAYER_ORDER: readonly LayerName[] = Object.freeze(Object.keys(LAYER) as LayerName[]);

/**
 * The named places inside a family: today's sibling offsets, kept so nothing
 * else shifts (the inventory's table 1d, re-expressed on the family's base).
 */
export const LEVEL = Object.freeze({
  // table light
  wash: LAYER.light,
  tether: LAYER.light,
  sweep: LAYER.light + 100,
  dice: LAYER.light + 100,
  /** The fight's and a merge's dimming of the table. */
  dim: LAYER.light + 150,
  mergeBurst: LAYER.light + 300,
  // raised cards
  /** A card wearing the target pointer (spec 0190). */
  marked: LAYER.raised,
  /** Spec 0258 item 5 -- a card picked to attack or block: over the steal tether and the wash. */
  picked: LAYER.raised + 1,
  /** A meld partner flying in, under the host and its old face. */
  mergePartner: LAYER.raised + 199,
  /** A fighting card for the fight's length; a merge's old face. */
  fight: LAYER.raised + 200,
  merge: LAYER.raised + 200,
  /** A card dying in a fight; the merge host while it runs. */
  fightGhost: LAYER.raised + 201,
  mergeHost: LAYER.raised + 201,
  /** A pile card a spell aims at, peeking out of its tile. */
  peek: LAYER.raised + 399,
  // the stack
  /** The front card; card i is `stack - i`. */
  stackFront: LAYER.stack,
  stackPointed: LAYER.stack + 1,
  stackWaiting: LAYER.stack + 2,
  stackPeel: LAYER.stack + 3,
  stackSplit: LAYER.stack + 10,
  // pile fans
  fanFloat: LAYER.fans + 800,
  // the hand
  handRead: LAYER.hand + 2000,
  handLeaving: LAYER.hand + 2000,
  // flights and effects
  /** A countered or fizzling spell at stack place p: `effects + 49 - p` (under the ones above it). */
  leaveCountered: LAYER.effects + 49,
  leaveResolving: LAYER.effects + 50,
  leaveCopy: LAYER.effects + 51,
  strike: LAYER.effects + 60,
  attackedLife: LAYER.effects + 99,
  /** The effects box: damage numbers, sparks, fight marks. */
  effectsBox: LAYER.effects + 100,
  fizzle: LAYER.effects + 105,
  discard: LAYER.effects + 180,
  /** A card shown from a pile, flickered, or swept to exile: `+ i`. */
  pileFlight: LAYER.effects + 190,
  returnMark: LAYER.effects + 200,
  // casting
  handNumbers: LAYER.casting + 100,
  /** Spec 0245: a long stack's arrow marks, over the casting card beside the stack: always in reach. */
  stackMarks: LAYER.casting + 50,
  // prompts
  opening: LAYER.prompts + 1000,
  // chat
  chatFloating: LAYER.chat + 1,
  // close-ups
  /** Spec 0234 (Decision 101 S2 A) -- the game's hover note on a control (`.gs-notes`,
   *  ControlNote.tsx): over the window or chat whose button it explains, as the play log's
   *  card peek is; never takes the pointer. */
  note: LAYER.closeups + 100,
});

/** A card leaving: its own place plus this (a table card stays under the dims; a hand card
 *  reaches LEVEL.handLeaving). */
export const LEAVING_LIFT = 2000;
/** The reading card: its hand card's place plus this (LEVEL.handRead). */
export const HAND_READ_LIFT = 2000;
/** A hand card pointed at rises by this inside the hand (motion.ts handRiseBox). */
export const HAND_RISE_LIFT = 1000;

/**
 * Order INSIDE one piece (a card slot, the rail, a window, the chat): never a
 * screen layer. Small numbers that only compete with their siblings.
 */
export const INSIDE = Object.freeze({
  behind2: -2,
  behind: -1,
  base: 1,
  low: 2,
  mid: 3,
  high: 4,
  higher: 5,
  top: 6,
  float: 8,
  hover: 99,
});

/** The game screen itself against the page (the site header is behind it). Not a layer of the list. */
export const SCREEN_OVER_PAGE = 20;

/** One key, one owner (Decision 22): Escape goes to the first of these that is open. */
export const ESCAPE_ORDER = Object.freeze({
  closeUp: 1,
  gameMenu: 2,
  popOut: 3,
  actionPopup: 4,
  cancel: 5,
  unselect: 6,
});

/** Spec 0176 (Decision 41) -- Enter: the asking window's gold button (typing and a focused button first). */
export const ENTER_ORDER = Object.freeze({
  /** Spec 0242 (Decision 105 S2 A) -- "Concede this game?": the question you just opened, before the game's. */
  gameMenu: 1,
  window: 2,
});

/** Space: typing in chat (the browser's own), then "resolve now", then Peek. */
export const SPACE_ORDER = Object.freeze({
  resolveNow: 2,
  peek: 3,
});

const dash = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** The style block that writes the list as CSS custom properties. */
export function layerStyleText(): string {
  const lines = [
    ...LAYER_ORDER.map((name) => `  --layer-${dash(name)}: ${LAYER[name]};`),
    ...Object.entries(INSIDE).map(([name, value]) => `  --inside-${dash(name)}: ${value};`),
    `  --screen-over-page: ${SCREEN_OVER_PAGE};`,
  ];
  // On :root, not only .gs-screen: the dev board (/dev/board) and the bench
  // draw the same board and sheets without a game screen round them, and a
  // `var()` with no value would make every z-index `auto`.
  return `:root {\n${lines.join("\n")}\n}\n`;
}

export const LAYER_STYLE_ID = "proxic-layers";

/** Writes the block once per document. Called when the board's module loads. */
export function ensureLayerStyles(
  doc: Document | null = typeof document === "undefined" ? null : document,
): void {
  if (!doc || doc.getElementById(LAYER_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = LAYER_STYLE_ID;
  style.textContent = layerStyleText();
  doc.head.append(style);
}
