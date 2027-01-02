// The owner's choice: every entry of the component catalog,
// family by family, in the standards' order. Each entry draws its piece with
// the game's own component (named in `file` and `component`) fed the made-up
// cards in madeUp.ts and fixture.ts. What governs it and whether it meets its
// standard are NOT here: they are the entry's row in the compliance matrix
// (docs/register/compliance-matrix.json, scripts/card-groups/matrix.py).
//
// Every entry's id is written out as `id: "..."` (the matrix script reads
// them from this file); a new piece on the game screen needs an entry here
// and a row in the matrix, or `matrix.py --check` fails.

import type { ReactNode } from "react";
import { COLOUR, type ColourName } from "../look/colours";
import {
  ESCAPE_ORDER,
  ENTER_ORDER,
  INSIDE,
  LAYER,
  LEVEL,
  SPACE_ORDER,
  type LayerName,
} from "../look/layers";
import { SIGILS, type SigilId } from "../sigils/sigils";
import { SigilTile } from "../sigils/SigilTile";
import {
  HasteSigil,
  HASTE_MARK,
  Sigil,
  SigilNote,
  StateStrip,
  noteOf,
  sigilClass,
  sigilH,
} from "../sigils/SigilParts";
import type { CardMark } from "../sigils/marks";
import { GemTone, PickGem } from "../casting/PickGem";
import { PaySign } from "../casting/PaySign";
import { PAY_TONES } from "../casting/payPicks";
import { TargetPointer } from "../casting/TargetPointer";
import { AimPointer } from "../casting/AimPointer";
import { ChoiceWindow, ListTray } from "../windows/ChoiceWindow";
import { LookingWindow } from "../windows/LookingWindow";
import { NamedCardsWindow } from "../windows/NamedCardsWindow";
import { NameWindow } from "../windows/NameWindow";
import { NumberWindow } from "../windows/NumberWindow";
import { PassButton } from "../windows/questionParts";
import { TableQuestionWindow } from "../windows/TableQuestionWindow";
import {
  CrankWindow,
  DiceWindow,
  DungeonWindow,
  RoomWindow,
  ModesWindow,
  SectorWindow,
  SprocketWindow,
} from "../windows/DiceWindows";
import { DealWindow } from "../windows/DealWindow";
import {
  HiddenZoneTray,
  OrderCardsTray,
  PilesTray,
  RowsTray,
  SplitTray,
} from "../windows/CardTrays";
import type { FanCard } from "../board/pileFan";
import { StickerNameWindow, StickerWindow } from "../windows/StickerWindows";
import { ConfirmWindow, CopyTargetWindow, OrderTray } from "../windows/TriggerWindows";
import { Bubble, PeekButton } from "../windows/GameWindow";
import { RevealTray } from "../windows/RevealTray";
import { PlateDungeon, PlateList, PlateNote, PlateSheets, MarkTile } from "../plate/PlateRows";
import { plateMarks, plateWho } from "../plate/plateMarks";
import { ABILITY_PAY_SCALE } from "../casting/leaving";
import { AbilityPaying } from "../casting/AbilityPaying";
import { CastingCard, castingStackBox } from "../casting/CastingCard";
import { CloseMark } from "../windows/CloseMark";
import { ActionPopup, NothingNote, WrongNote } from "../windows/ActionPopup";
import { ATTACK_ALL_WORDS } from "../casting/combatWords";
import { CAST_PLACE } from "../casting/castOnItsWay";
import { companionSides, Coin } from "../plate/plateIcons";
import { DiscardAct } from "../plate/quietActs";
import { EndAsk } from "../windows/GameMenu";
import { Inspect, StackInspect } from "../windows/Inspect";
import { Rail } from "../plate/Rail";
import { ResultBanner } from "../windows/ResultBanner";
import { SPECTATE_LOADING_WORDS, SpectatorOver } from "../windows/Spectating";
import { ZoneViewer } from "../windows/ZoneViewer";
import { pileNote } from "../board/pileWords";
import { AbandonWindow } from "../windows/AbandonWindow";
import { AwayWindow } from "../windows/AwayWindow";
import { OutWindow } from "../windows/OutWindow";
import { ControlNote, noteAttrs } from "../sigils/ControlNote";
import { popOutHolder } from "../plate/PopOut";
import { ChatPanel } from "../../lobby/LobbyChat";
import { EMPTY_LOBBY } from "../../lobby/state";
import { PauseWindow } from "../windows/pause";
import { OpeningHand } from "../windows/OpeningHand";
import { Avatar } from "../../ui/avatars";
import { PICTURE_M, PICTURE_XL } from "../../ui/pictureSizes";
import { RESTING_WORDS } from "../plate/stops";
import { NOTHING_NOW, WAIT_YOUR_TURN } from "../casting/choosing";
import { NO_LABEL } from "../windows/noLabel";
import type { BoardCard, BoardHandCard, CombatView, StackView } from "../board/boardTypes";
import type { Snapshot, SnapshotCard, SnapshotCommander, SnapshotPlayer } from "../../match/board";
import {
  BoardStage,
  Felt,
  NoLobby,
  ScreenStage,
  WithAnchor,
  asIs,
  useCtx,
  type Ctx,
} from "./stage";
import {
  common,
  decision,
  lands,
  option,
  player,
  question,
  snapCard,
  snapshot,
  stackEntry,
  stackItem,
  tableCard,
} from "./madeUp";

export type FamilyId =
  | "colours"
  | "layers"
  | "sigils"
  | "card-marks"
  | "arrows"
  | "windows"
  | "stack"
  | "player-plate"
  | "buttons"
  | "words";

type Draw = (ctx: Ctx) => ReactNode;

export interface EntryDef {
  id: string;
  name: string;
  /** One line: what it is and what it means. */
  what: string;
  /** The file under frontend/src/ and the component that draws it. */
  file: string;
  component: string;
  /** The made-up example it is fed. */
  example: string;
  draw: Draw;
  /** Its states, each drawn live; a state it can't have is not listed. */
  states?: readonly { label: string; draw: Draw }[];
  /** Pieces with no owner look the same for both players (the seat switch changes nothing). */
  same?: boolean;
}

export interface FamilyDef {
  fid: FamilyId;
  name: string;
  blurb: string;
  entries: readonly EntryDef[];
}

// ---------------------------------------------------------------- helpers

/** A component used as an entry's drawing, so hooks run inside React. */
function D({ draw }: { draw: Draw }) {
  return <>{draw(useCtx())}</>;
}
export const Drawn = D;

// ------------------------------------------------------ 1. colours and tokens

/** The meanings (Standard 2 item 4) are the names before the palette's first ("black"). */
const NAMES = Object.keys(COLOUR) as ColourName[];
export const MEANING_NAMES: readonly ColourName[] = NAMES.slice(0, NAMES.indexOf("black"));
const PALETTE_NAMES: readonly ColourName[] = NAMES.slice(NAMES.indexOf("black"));

function Swatches({ names }: { names: readonly ColourName[] }) {
  return (
    <div className="ct-swatches">
      {names.map((n) => (
        <span key={n} className="ct-swatch" data-colour={n}>
          <i style={{ background: COLOUR[n] }} />
          <b>{n}</b>
          <code>{COLOUR[n]}</code>
        </span>
      ))}
    </div>
  );
}

function colourEntry(
  id: string,
  name: string,
  what: string,
  pick: (n: ColourName) => boolean,
  from: readonly ColourName[],
): EntryDef {
  const names = from.filter(pick);
  COLOUR_PICKS.set(id, names);
  return {
    id,
    name,
    what,
    file: "battlefield/look/colours.ts",
    component: "COLOUR",
    example: `${names.length} names`,
    same: true,
    draw: () => <Swatches names={names} />,
  };
}

const COLOUR_PICKS = new Map<string, readonly ColourName[]>();

const starts = (prefix: string) => (n: ColourName) =>
  n === prefix || (n.startsWith(prefix) && /^[A-Z0-9]/.test(n.slice(prefix.length)));
const family = (prefix: string) => (n: ColourName) =>
  n.startsWith(prefix) && /^[0-9]/.test(n.slice(prefix.length));

const COLOURS: EntryDef[] = [
  colourEntry(
    "colour-gold",
    "Gold: you can choose it",
    "Choosable and playable cards, your aim, your turn, the step now.",
    starts("gold"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-main-button",
    "The main button",
    "The one gold button set: top, bottom, edge, ink.",
    starts("main"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-velvet",
    "Red velvet: the commander's box",
    "The box beside a plate and in the Deck Builder: top and bottom, under its gold edge.",
    starts("velvet"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-attack",
    "Orange: attack and damage",
    "Attackers, the attack blade, damage.",
    starts("attack"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-block",
    "Blue: block",
    "Blockers, the block tether and its shield.",
    starts("block"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-theirs",
    "Dark red: the other player's",
    "Their stack edge, their pointer, their names.",
    starts("theirs"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-player",
    "Teal, violet and rose: each other player",
    "In a game for 3 or 4: their plate, their side, their cards on the stack, their name.",
    starts("player"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-lose",
    "Dark violet: something you lose",
    "Sacrifice, discard, can't / must sigils.",
    starts("lose"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-gain",
    "Green: gains and growth",
    "Life gained, counters added.",
    starts("gain"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-ice",
    "Ice: protection",
    "Protection sigils' rims.",
    starts("ice"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-bone",
    "Bone: everything else",
    "The rest of the sigils' rims.",
    starts("bone"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-sigil",
    "The sigil tile",
    "The tile's metal, face, bevel and ivory.",
    starts("sigil"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-combat-emblem",
    "The combat emblems",
    "The attacking sword's and the blocking shield's steel, and their orange and blue enamel.",
    (n) => starts("steel")(n) || starts("enamel")(n),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-focus",
    "The keyboard focus ring",
    "White ring and dark halo: keyboard focus only.",
    starts("focus"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-bubble",
    "The number bubble",
    "The one number bubble.",
    starts("bubble"),
    MEANING_NAMES,
  ),
  colourEntry("colour-hover", "Hover", "A light edge, never gold.", starts("hover"), MEANING_NAMES),
  colourEntry(
    "colour-window",
    "The window family",
    "Surface, edge, inner line, title, body, raised controls.",
    starts("window"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-off",
    "Unavailable",
    "A dim word and edge, never a faded gold.",
    starts("off"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-quiet",
    "Quiet words",
    "Small words that stay in the background: passed steps, zero counts, the waiting button's second line.",
    starts("quiet"),
    MEANING_NAMES,
  ),
  colourEntry(
    "colour-pay-hand",
    "Paying from your hand",
    "Teal, a colour with no other meaning.",
    starts("payHand"),
    MEANING_NAMES,
  ),
  ...(
    [
      ["black", "Black"],
      ["white", "White"],
      ["grey", "Grey"],
      ["slate", "Slate (grey-blue)"],
      ["moss", "Moss (grey-green)"],
      ["sand", "Sand (grey-gold)"],
      ["rose", "Rose (grey-red)"],
      ["mauve", "Mauve (grey-violet)"],
      ["navy", "Navy"],
      ["red", "Red"],
      ["orange", "Orange"],
      ["gold", "Gold (palette)"],
      ["green", "Green"],
      ["teal", "Teal"],
      ["blue", "Blue"],
      ["violet", "Violet"],
    ] as const
  ).map(([f, name]) =>
    colourEntry(
      `colour-palette-${f}`,
      `Palette: ${name}`,
      "Named by family and lightness (CIE L*).",
      (n) => n === f || family(f)(n),
      PALETTE_NAMES,
    ),
  ),
  colourEntry(
    "colour-palette-frames",
    "Palette: card frames",
    "The made-up card frames' colours by kind.",
    (n) => /(?:Frame|Text|Bar)$/.test(n),
    PALETTE_NAMES,
  ),
  colourEntry(
    "colour-palette-lights",
    "Palette: mana and mutate lights",
    "The lights mana and a mutate merge glow with.",
    (n) => /Light/.test(n),
    PALETTE_NAMES,
  ),
  colourEntry(
    "colour-palette-stats",
    "Palette: the deck stats",
    "The Deck Builder's mana curve split by card type and by color.",
    starts("stat"),
    PALETTE_NAMES,
  ),
];
// Written out for the matrix script (the ids above are built from these):
// id: "colour-gold" id: "colour-main-button" id: "colour-velvet" id: "colour-attack" id: "colour-block"
// id: "colour-theirs" id: "colour-player" id: "colour-lose" id: "colour-gain" id: "colour-ice" id: "colour-bone"
// id: "colour-sigil" id: "colour-combat-emblem" id: "colour-focus" id: "colour-bubble" id: "colour-hover"
// id: "colour-window" id: "colour-off" id: "colour-quiet" id: "colour-pay-hand"
// id: "colour-palette-black" id: "colour-palette-white" id: "colour-palette-grey"
// id: "colour-palette-slate" id: "colour-palette-moss" id: "colour-palette-sand"
// id: "colour-palette-rose" id: "colour-palette-mauve" id: "colour-palette-navy"
// id: "colour-palette-red" id: "colour-palette-orange" id: "colour-palette-gold"
// id: "colour-palette-green" id: "colour-palette-teal" id: "colour-palette-blue"
// id: "colour-palette-violet" id: "colour-palette-frames" id: "colour-palette-lights"
// id: "colour-palette-stats"

/** Which colour names each colour entry shows (every name in exactly one: the unit test holds it). */
export const COLOUR_ENTRY_NAMES: ReadonlyMap<string, readonly ColourName[]> = COLOUR_PICKS;

// ----------------------------------------------------------------- 2. layers

const LAYER_NAMES = Object.keys(LAYER) as LayerName[];

function LayerTower({ name }: { name: LayerName }) {
  const i = LAYER_NAMES.indexOf(name);
  const near = LAYER_NAMES.slice(Math.max(0, i - 1), i + 2);
  return (
    <div className="ct-tower" data-layer={name}>
      {near.map((n, k) => (
        <div
          key={n}
          className={`ct-tower-box${n === name ? " ct-tower-this" : ""}`}
          style={{ zIndex: LAYER[n], left: k * 46, top: k * 26 }}
        >
          <b>{n}</b>
          <code>{LAYER[n]}</code>
        </div>
      ))}
    </div>
  );
}

const LAYER_WHAT: Partial<Record<LayerName, string>> = {
  table: "The felt, zones and divider.",
  rail: "Player plates, life shields, pile tiles, the act button.",
  cards: "Battlefield cards.",
  arrows: "The one arrow drawing: over every card, under windows.",
  chat: "Chat, over the game.",
  closeups: "A card's close-up.",
  dev: "The dev pages' own notes.",
};

const LAYERS: EntryDef[] = [
  ...LAYER_NAMES.map((n): EntryDef => ({
    id: `layer-${n.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`,
    name: `Layer: ${n}`,
    what: LAYER_WHAT[n] ?? `The ${n} layer, at ${LAYER[n]}, between its neighbours.`,
    file: "battlefield/look/layers.ts",
    component: `LAYER.${n}`,
    example: "the layer and its neighbours, drawn at their real z-index",
    same: true,
    draw: () => <LayerTower name={n} />,
  })),
  {
    id: "layer-levels",
    name: "Levels inside the table",
    what: "The named steps inside a layer (marked cards, the dim, the stack caption...).",
    file: "battlefield/look/layers.ts",
    component: "LEVEL",
    example: "every LEVEL name",
    same: true,
    draw: () => <NumberList values={LEVEL} />,
  },
  {
    id: "layer-inside",
    name: "Inside a piece",
    what: "The order of parts inside one piece (behind, base, top, hover).",
    file: "battlefield/look/layers.ts",
    component: "INSIDE",
    example: "every INSIDE name",
    same: true,
    draw: () => <NumberList values={INSIDE} />,
  },
  {
    id: "layer-keys",
    name: "Key owners: Escape, Enter, Space",
    what: "One key, one owner: who gets Escape, Enter and Space first.",
    file: "battlefield/look/layers.ts",
    component: "ESCAPE_ORDER, ENTER_ORDER, SPACE_ORDER",
    example: "the three orders",
    same: true,
    draw: () => (
      <div className="ct-row">
        <NumberList values={ESCAPE_ORDER} title="Escape" />
        <NumberList values={ENTER_ORDER} title="Enter" />
        <NumberList values={SPACE_ORDER} title="Space" />
      </div>
    ),
  },
];
// id: "layer-table" id: "layer-rail" id: "layer-cards" id: "layer-light" id: "layer-raised"
// id: "layer-stack" id: "layer-fans" id: "layer-hand" id: "layer-arrows" id: "layer-effects"
// id: "layer-marks" id: "layer-popouts" id: "layer-casting" id: "layer-notices"
// id: "layer-prompts" id: "layer-replay" id: "layer-reports" id: "layer-decision"
// id: "layer-state" id: "layer-gear" id: "layer-chat" id: "layer-closeups" id: "layer-loading"
// id: "layer-dev"

function NumberList({
  values,
  title,
}: {
  values: Readonly<Record<string, number>>;
  title?: string;
}) {
  return (
    <ol className="ct-numbers">
      {title && <li className="ct-numbers-title">{title}</li>}
      {Object.entries(values)
        .sort((a, b) => a[1] - b[1])
        .map(([k, v]) => (
          <li key={k}>
            <code>{v}</code> {k}
          </li>
        ))}
    </ol>
  );
}

// ----------------------------------------------------------------- 3. sigils

/** What a made-up mark carries for the sigils that show a letter, colour or number. */
const SAMPLE: Partial<Record<SigilId, Partial<CardMark>>> = {
  protection: { colours: ["R"] },
  sector: { letter: "A" },
  sprocket: { n: 2 },
  classlevel: { n: 2 },
  // The owner's choice: its note as a card shows it, "Other abilities" and the list.
  more: { n: 3, words: "Other abilities", meaning: "Prowess, Exalted, Bushido 2" },
  used: { n: 2 },
};

/**
 * The owner's choice: what a protection or hexproof sigil
 * holds, and several regeneration shields as one sigil with the count.
 */
function heldMark(id: SigilId, words: string, over: Partial<CardMark>): CardMark {
  return { ...markOf(id), key: `ct:${id}:${words}`, words, ...over };
}
function HeldPair({ mark }: { mark: CardMark }) {
  return (
    <Felt>
      <span className="ct-sigil-card">
        <Sigil mark={mark} />
      </span>
      <span className={`${sigilClass(mark)} ct-sigil-full`}>
        <SigilTile
          mode="full"
          id={mark.sigil}
          colours={mark.colours}
          letter={mark.letter}
          holds={mark.holds}
        />
      </span>
    </Felt>
  );
}
const HOLDS_STATES: Partial<Record<SigilId, { label: string; draw: () => ReactNode }[]>> = {
  hexproof: [
    {
      label: "hexproof from black: the black mana symbol",
      draw: () => (
        <HeldPair mark={heldMark("hexproof", "Hexproof from black", { colours: ["B"] })} />
      ),
    },
  ],
  protection: (
    [
      ["creatures", "Protection from creature", "a claw"],
      ["artifacts", "Protection from artifact", "a gear"],
      ["everything", "Protection from everything", "a star"],
    ] as const
  ).map(([holds, words, what]) => ({
    label: `${words.toLowerCase()}: ${what}`,
    draw: () => <HeldPair mark={heldMark("protection", words, { colours: [], holds })} />,
  })),
  regen: [
    {
      label: "two regeneration shields: one sigil, its count",
      draw: () => <HeldPair mark={heldMark("regen", "Two regeneration shields", { n: 2 })} />,
    },
  ],
};

export function markOf(id: SigilId): CardMark {
  return {
    key: `ct:${id}`,
    sigil: id,
    words: SIGILS[id].name,
    meaning: SIGILS[id].meaning,
    ...SAMPLE[id],
  };
}

/** A sigil at card size (this screen's) and full size (52 px, the close-up's large note). */
function SigilPair({ id }: { id: SigilId }) {
  const mark = markOf(id);
  return (
    <Felt>
      <span className="ct-sigil-card" data-sigil-card={id}>
        <Sigil mark={mark} />
      </span>
      <span className={`${sigilClass(mark)} ct-sigil-full`} data-sigil-full={id}>
        <SigilTile
          mode="full"
          id={id}
          colours={mark.colours}
          letter={mark.letter}
          holds={mark.holds}
        />
      </span>
    </Felt>
  );
}

/** A noted control and its note, shown at rest (the stage's own ControlNotes draws it live too). */
function ControlNoteShown({ title, line }: { title: string; line: string }) {
  return (
    <ScreenStage height={130} width={420}>
      <div className="ct-note-at" style={{ left: 30, top: 40 }}>
        <WithAnchor
          anchor={
            <button type="button" className="gs-zone" {...noteAttrs(title, line)}>
              <span className="gs-zone-key">{title}</span>
            </button>
          }
          render={(el) => {
            const holder = popOutHolder(el);
            return holder ? (
              <ControlNote anchor={el} text={{ title, line }} holder={holder} />
            ) : null;
          }}
        />
      </div>
    </ScreenStage>
  );
}

function SigilNoteShown({ mark }: { mark: CardMark }) {
  return (
    <ScreenStage height={150} width={380}>
      <div className="ct-note-at" style={{ left: 30, top: 50 }}>
        <WithAnchor
          anchor={<Sigil mark={mark} />}
          render={(el) => <SigilNote anchor={el} note={noteOf(mark)} />}
        />
      </div>
    </ScreenStage>
  );
}

const SIGIL_ENTRIES: EntryDef[] = (Object.keys(SIGILS) as SigilId[]).map((id) => ({
  id: `sigil-${id}`,
  name: SIGILS[id].name,
  what: SIGILS[id].meaning,
  file: "battlefield/sigils/SigilTile.tsx, battlefield/sigils/SigilParts.tsx",
  component: '<Sigil> (card tile), <SigilTile mode="full">',
  example: `markOf("${id}")`,
  same: true,
  draw: () => <SigilPair id={id} />,
  states: [
    { label: "pointed at: its note", draw: () => <SigilNoteShown mark={markOf(id)} /> },
    ...(HOLDS_STATES[id] ?? []),
  ],
}));
// id: "sigil-hexproof" id: "sigil-shroud" id: "sigil-protection" id: "sigil-ward"
// id: "sigil-indestructible" id: "sigil-umbra" id: "sigil-absorb" id: "sigil-regen"
// id: "sigil-prevent" id: "sigil-phased" id: "sigil-noattack" id: "sigil-noblock"
// id: "sigil-noboth" id: "sigil-mustattack" id: "sigil-lure" id: "sigil-mustblock"
// id: "sigil-decayed" id: "sigil-perpetual" id: "sigil-sticker"
// id: "sigil-goaded" id: "sigil-detained" id: "sigil-nountap" id: "sigil-exerted"
// id: "sigil-lost" id: "sigil-borrowed" id: "sigil-flying" id: "sigil-menace" id: "sigil-fear"
// id: "sigil-intimidate" id: "sigil-shadow" id: "sigil-horsemanship" id: "sigil-skulk"
// id: "sigil-mountainwalk" id: "sigil-forestwalk" id: "sigil-islandwalk"
// id: "sigil-swampwalk" id: "sigil-plainswalk" id: "sigil-unblockable"
// id: "sigil-firststrike" id: "sigil-doublestrike" id: "sigil-deathtouch" id: "sigil-trample"
// id: "sigil-lifelink" id: "sigil-infect" id: "sigil-wither" id: "sigil-toxic" id: "sigil-haste"
// id: "sigil-vigilance" id: "sigil-reach" id: "sigil-defender" id: "sigil-banding"
// id: "sigil-bandswith" id: "sigil-flanking" id: "sigil-paired" id: "sigil-copy" id: "sigil-ring"
// id: "sigil-commander"
// id: "sigil-prepared" id: "sigil-leaves" id: "sigil-classlevel" id: "sigil-chosen"
// id: "sigil-monstrous" id: "sigil-renowned" id: "sigil-suspected" id: "sigil-saddled"
// id: "sigil-casesolved" id: "sigil-harnessed" id: "sigil-used" id: "sigil-protector"
// id: "sigil-sector" id: "sigil-sprocket" id: "sigil-more" id: "sigil-attacking"
// id: "sigil-blocking" id: "sigil-tapped" id: "sigil-seen" id: "sigil-foretold"
// id: "sigil-plotted" id: "sigil-usable"

const SIGILS_FAMILY: EntryDef[] = [
  ...SIGIL_ENTRIES,
  {
    id: "sigil-column",
    name: "The sigil column on a card",
    what: 'A card\'s sigils up its left column, by group, folding into a "…" mark when they don\'t fit; pointing at it says "Also on this card" and names each.',
    file: "battlefield/board/Board.tsx, battlefield/sigils/marks.tsx",
    component: "<Board> (columnSigils)",
    example: "a creature with flying, first strike, trample, hexproof, vigilance and lifelink",
    same: true,
    draw: () => (
      <BoardStage
        focus='[data-object-id="card:101"]'
        battlefield={[
          ...lands(),
          tableCard("card:101", 1, "Serra Angel", {
            power: 4,
            toughness: 4,
            keywords: [
              "Flying",
              "First strike",
              "Trample",
              "Hexproof",
              "Vigilance",
              "Lifelink",
              "Deathtouch",
              "Reach",
            ],
          }),
        ]}
      />
    ),
  },
  {
    id: "sigil-state-strip",
    name: "The state strip",
    what: "Attacking or blocking across the middle of the card (tapped is the tap mark on the top-left corner since spec 0211).",
    file: "battlefield/sigils/SigilParts.tsx",
    component: "<StateStrip>",
    example: "attacking",
    same: true,
    draw: (ctx) => (
      <Felt>
        <span className="ct-card-box" style={{ height: ctx.cardH, width: ctx.cardH * 0.7143 }}>
          <StateStrip marks={[markOf("attacking")]} h={sigilH(ctx.cardH)} />
        </span>
      </Felt>
    ),
  },
  {
    id: "sigil-tap-mark",
    name: "The tap mark",
    what: "Every tapped card, however it was tapped, wears the grey tapped sigil on its top-left corner; the name starts after it.",
    file: "battlefield/sigils/SigilParts.tsx",
    component: "<TapMark> (through Board)",
    example: "a tapped creature",
    draw: () => oneCard({ tapped: true }),
  },
  {
    id: "sigil-tap-mark-gem",
    name: "The tap mark beside a gem",
    what: "A tapped card that is also picked: the gem keeps the corner and the tap mark stands just right of it, never on top.",
    file: "battlefield/sigils/SigilParts.tsx",
    component: "<TapMark gem> (through Board gems)",
    example: "a tapped creature chosen first as a target",
    draw: () =>
      oneCard(
        { tapped: true },
        { gems: new Map([["card:101", 1]]), chosenTargets: new Set(["card:101"]) },
      ),
  },
  {
    id: "sigil-haste-now",
    name: "Haste, on the turn it matters",
    what: "Where the zZz would be: the bone-rimmed bolt.",
    file: "battlefield/sigils/SigilParts.tsx",
    component: "<HasteSigil>",
    example: "HASTE_MARK",
    same: true,
    draw: (ctx) => (
      <Felt>
        <span className="ct-card-box" style={{ height: ctx.cardH, width: ctx.cardH * 0.7143 }}>
          <HasteSigil h={sigilH(ctx.cardH)} />
        </span>
      </Felt>
    ),
  },
  {
    id: "sigil-note",
    name: "The sigil note",
    what: "Pointing at a sigil: its full tile, name and one line.",
    file: "battlefield/sigils/SigilParts.tsx",
    component: "<SigilNote>",
    example: "haste",
    same: true,
    draw: () => <SigilNoteShown mark={HASTE_MARK} />,
  },
];

// -------------------------------------------------------- 4. card marks and badges

/** A made-up card in your hand ([seen]: the other player has seen it). */
function handOf(id: string, name: string, manaCost: string, seen = false): BoardHandCard {
  return {
    id,
    name,
    kind: name === "Grizzly Bears" ? "creature" : "instant",
    types: name === "Grizzly Bears" ? "Creature — Bear" : "Instant",
    power: name === "Grizzly Bears" ? 2 : null,
    toughness: name === "Grizzly Bears" ? 2 : null,
    art: null,
    manaCost,
    ...(seen ? { seen: true } : {}),
  };
}

/** One creature (yours, or theirs with the seat switch), on a table. */
function oneCard(over: Partial<BoardCard>, extra: Partial<Parameters<typeof BoardStage>[0]> = {}) {
  return (
    <BoardStage
      focus='[data-object-id="card:101"]'
      battlefield={[...lands(), tableCard("card:101", 1, "Grizzly Bears", over)]}
      {...extra}
    />
  );
}

const MARKS: EntryDef[] = [
  {
    id: "marks-counters",
    name: "Counters as pictures",
    what: "A card's counters as pictured badges, the count beside each.",
    file: "battlefield/card/CardBadges.tsx",
    component: "<CardBadges> (through Board)",
    example: "three +1/+1 counters and two shield counters",
    draw: () =>
      oneCard({
        counters: [
          { name: "P1P1", count: 3 },
          { name: "SHIELD", count: 2 },
        ],
      }),
  },
  {
    id: "marks-counter-word",
    name: "A rare counter as a plain counter",
    what: "A counter kind with no picture of its own: a plain counter and its number; pointing names the kind.",
    file: "battlefield/card/CardBadges.tsx",
    component: "<CardBadges>",
    example: "two velocity counters",
    draw: () => oneCard({ counters: [{ name: "VELOCITY", count: 2 }] }),
  },
  {
    id: "marks-damage",
    name: "Damage marked on a creature",
    what: 'Power and toughness with the damage taken: "4/3" in orange.',
    file: "battlefield/card/SizeFigure.tsx",
    component: "<SizeFigure> (through Board)",
    example: "a 4/5 with 2 damage",
    draw: () => oneCard({ power: 4, toughness: 5, damage: 2 }),
  },
  {
    id: "marks-given",
    name: 'Given, not printed: the "+" corner',
    what: 'An ability another card gave: its sigil wears a "+".',
    file: "battlefield/sigils/marks.tsx, battlefield/sigils/SigilParts.tsx",
    component: "<Sigil> (given)",
    example: "flying given by an Aura",
    same: true,
    draw: () => (
      <Felt>
        <Sigil
          mark={{ ...markOf("flying"), given: { by: ["card:7"], line: "Given by Arcane Flight." } }}
        />
      </Felt>
    ),
  },
  {
    id: "marks-pick-gem",
    name: "The number banner",
    what: "Chosen, and in what order: a dark blue banner with its number, or a tick.",
    file: "battlefield/casting/PickGem.tsx",
    component: "<PickGem>",
    example: "1, 2 and a tick",
    same: true,
    draw: () => (
      <Felt>
        <PickGem n={1} />
        <PickGem n={2} />
        <PickGem />
      </Felt>
    ),
  },
  {
    id: "marks-damage-gem",
    name: "The orange damage banner",
    what: 'Damage you assign, on its creature: orange, with a "−" to take one back.',
    file: "battlefield/casting/PickGem.tsx",
    component: '<PickGem> in GemTone "damage"',
    example: "3 damage",
    same: true,
    draw: () => (
      <Felt>
        <GemTone.Provider value="damage">
          <PickGem n={3} />
        </GemTone.Provider>
      </Felt>
    ),
  },
  {
    id: "marks-gem-on-card",
    name: "A gem on its card",
    what: "A chosen card on the table wears its gem at the top left.",
    file: "battlefield/board/Board.tsx",
    component: "<Board gems>",
    example: "chosen first",
    draw: () => oneCard({}, { gems: new Map([["card:101", 1]]), choosable: new Set(["card:101"]) }),
  },
  {
    id: "marks-pay-signs",
    name: "Pay signs",
    what: "A cost's corner sign in its colour: tap, untap, sacrifice, exile, hand, library, discard, reveal. On the table a card tapped to pay wears no tap sign since spec 0211 (its gold edge and the tap mark); the tap sign stays in windows.",
    file: "battlefield/casting/PaySign.tsx",
    component: "<PaySign>",
    example: "every tone",
    same: true,
    draw: () => (
      <Felt>
        {PAY_TONES.map((t) => (
          <span key={t} className="ct-sign" title={t}>
            <PaySign tone={t} />
            <small>{t}</small>
          </span>
        ))}
      </Felt>
    ),
  },
  {
    id: "marks-seen-sign",
    name: 'The "seen" eye',
    what: "A hand card the other player has seen: the eye on the cut-corner mark tile, a bone rim, no ring; its top bar starts after it.",
    file: "battlefield/sigils/SigilParts.tsx",
    component: "<SeenMark> (through Board hand)",
    example: "the middle card of three, seen",
    draw: () => (
      <BoardStage
        focus='[data-object-id="card:202"]'
        height={300}
        battlefield={lands()}
        hand={[
          handOf("card:201", "Grizzly Bears", "{1}{G}"),
          handOf("card:202", "Giant Growth", "{G}", true),
          handOf("card:203", "Shock", "{R}"),
        ]}
      />
    ),
  },
  {
    id: "marks-pay-on-card",
    name: "A pay sign on its card",
    what: "A card picked to pay a cost: the sign at its top right and a thin outline. Tapped to pay: no sign, the gold edge and the tap mark.",
    file: "battlefield/board/Board.tsx",
    component: "<Board payPicks>",
    example: "tapped to pay",
    draw: () =>
      oneCard(
        { tapped: true },
        {
          payPicks: new Map([
            ["card:101", { word: "Tap", tone: "tap", lean: false, actionId: "pay:1", mana: true }],
          ]),
        },
      ),
  },
  {
    id: "marks-choosable",
    name: "The choosable gold glow",
    what: "A card you can choose breathes gold.",
    file: "battlefield/motion/Breath.tsx",
    component: "<Breath> (through Board choosable)",
    example: "one choosable creature",
    draw: () => oneCard({}, { choosable: new Set(["card:101"]) }),
  },
  {
    id: "marks-attacker",
    name: "An attacker",
    what: "A creature attacking: turned to the attack, orange.",
    file: "battlefield/board/Board.tsx",
    component: "<Board combat>",
    example: "attacking the other player",
    draw: (ctx) =>
      oneCard(
        { attacking: true, tapped: true },
        {
          combat: {
            attackers: [{ id: "card:101", target: { player: ctx.viewer === 1 ? 2 : 1 } }],
            blocks: [],
          },
        },
      ),
  },
  {
    id: "marks-marked",
    name: "Selected to attack or block (the check)",
    what: "A creature chosen to attack or block, not yet sent: a check mark, and on a pile how many.",
    file: "battlefield/board/Board.tsx",
    component: "<Board marked>",
    example: "one creature selected to attack",
    draw: () => oneCard({}, { marked: ["card:101"] }),
  },
  {
    id: "marks-prevent",
    name: "Prevent the next N damage (card)",
    what: "The pale round shield square with N.",
    file: "battlefield/card/CardBadges.tsx",
    component: "<CardBadges> (preventNext)",
    example: "prevent the next 3",
    draw: () => oneCard({ preventNext: 3 }),
  },
  {
    id: "card-words",
    name: "A card with no picture (its words)",
    what: "A card or token the deck brought no picture for shows its name, type and rules text, mana symbols drawn, in the picture's place.",
    file: "battlefield/card/CardFace.tsx, battlefield/card/RulesWords.tsx",
    component: "<CardFace> (text)",
    example: "Llanowar Elves, {T}: Add {G}.",
    draw: () =>
      oneCard({
        name: "Llanowar Elves",
        types: "Creature — Elf Druid",
        power: 1,
        toughness: 1,
        art: null,
        rulesText: "{T}: Add {G}.",
      }),
  },
  {
    id: "marks-sick",
    name: "Came in this turn (zZz)",
    what: "A creature that can't attack yet this turn.",
    file: "battlefield/board/Board.tsx",
    component: "<Board> (sick)",
    example: "sick",
    draw: () => oneCard({ sick: true }),
  },
  {
    id: "marks-tapped",
    name: "A tapped card",
    what: "Turned sideways, the grey tap mark on its top-left corner.",
    file: "battlefield/board/Board.tsx",
    component: "<Board> (tapped)",
    example: "tapped",
    draw: () => oneCard({ tapped: true }),
  },
  {
    id: "marks-pile-fan",
    name: "Cards in the pile fan, and their marks",
    what: "A card you may still use from a graveyard or an exile stands in a small fan beside its plate, with its pile's corner sign (tombstone or exile star) and, where it has one, its mark on the mark tile with the bone rim, the seen eye's size (foretold an eye, plotted a clock, an ability usable from there a bolt; spec 0227, Decision 98 S4 A, was the gold-rimmed square) or a suspended card's round time badge.",
    file: "battlefield/board/FanCards.tsx",
    component: "<FanCardView> (Board fans)",
    example: "Think Twice (flashback), a foretold, a plotted, an unearth and a suspended card",
    draw: (ctx) => <FanTable seat={ctx.viewer} />,
    states: [
      {
        // The owner's choice: past the fan's places, an "Open pile" card; pointing names the rest.
        label: "more than fit: Open pile",
        draw: (ctx) => <FanTable seat={ctx.viewer} crowded />,
      },
    ],
  },
];

/** One fan card, made up from a snapshot card (pileFan.ts fanCards' fields). */
function fanCard(
  id: string,
  name: string,
  seat: number,
  over: Partial<FanCard> & { zone: FanCard["zone"] },
): FanCard {
  const card = snapCard(id, name);
  return {
    id,
    side: seat === 1 ? "viewer" : "opponent",
    how: "cast",
    mine: seat === 1,
    name,
    kind: card.kind,
    types: card.types,
    power: card.power,
    toughness: card.toughness,
    manaCost: card.manaCost,
    art: card.art,
    crop: null,
    faceDown: false,
    known: true,
    time: null,
    square: null,
    at: 0,
    ...over,
  };
}

/** The viewer's fan: every kind of card it stands, each with its marks. */
function FanTable({ seat, crowded = false }: { seat: number; crowded?: boolean }) {
  // The seat switch: the same fan as the other player's, beside their plate.
  const side = seat === 1 ? 1 : 2;
  const fans: FanCard[] = [
    fanCard("card:301", "Think Twice", side, { zone: "graveyard", at: 1 }),
    fanCard("card:302", "Saw It Coming", side, { zone: "exile", square: "foretold", at: 2 }),
    fanCard("card:303", "Fell the Profane", side, { zone: "exile", square: "plotted", at: 3 }),
    fanCard("card:304", "Dregscape Zombie", side, { zone: "graveyard", how: "ability", at: 4 }),
    fanCard("card:305", "Ancestral Vision", side, {
      zone: "exile",
      how: "suspended",
      mine: false,
      time: 3,
      at: 5,
    }),
    ...(crowded
      ? [
          fanCard("card:306", "Deep Analysis", side, { zone: "graveyard", at: 6 }),
          fanCard("card:307", "Lingering Souls", side, { zone: "graveyard", at: 7 }),
          fanCard("card:308", "Faithless Looting", side, { zone: "graveyard", at: 8 }),
          fanCard("card:309", "Unearth", side, { zone: "graveyard", how: "ability", at: 9 }),
        ]
      : []),
  ];
  return (
    <NoLobby>
      <BoardStage
        focus={crowded ? "[data-fan-more]" : ".bf-fan-card"}
        height={360}
        battlefield={lands()}
        fans={fans}
      />
    </NoLobby>
  );
}

// --------------------------------------------------------- 5. arrows and pointers

const COMBAT: CombatView = {
  attackers: [{ id: "card:201", target: { player: 1 } }],
  blocks: [{ blocker: "card:101", attacker: "card:201" }],
};

/** Their attacker and your blocker (the seat switch turns the table round). */
function combatTable(blocked: boolean): BoardCard[] {
  return [
    ...lands(),
    tableCard("card:201", 2, "Hill Giant", {
      power: 3,
      toughness: 3,
      attacking: true,
      tapped: true,
    }),
    tableCard("card:101", 1, "Grizzly Bears", { blocking: blocked }),
  ];
}

/** Pointing at a piece with a made-up mouse: what pointing in a game draws. */
function pointAt(selector: string) {
  return (table: HTMLElement) => {
    const el = table.querySelector<HTMLElement>(selector);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const at = { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    for (const type of ["pointerover", "pointerenter", "mouseover", "pointermove"])
      el.dispatchEvent(
        typeof PointerEvent === "function" ? new PointerEvent(type, at) : new MouseEvent(type, at),
      );
  };
}

const ARROWS: EntryDef[] = [
  {
    id: "attack-blade",
    name: "Attack arrow",
    what: "The steel blade from the attackers to what they attack, joined into one; shown as the attack is declared and when an attacker is pointed at.",
    file: "battlefield/casting/Arrows.tsx",
    component: "<BladeArrow> (through Board)",
    example: "Hill Giant attacks you",
    draw: () => (
      <BoardStage
        focus='[data-object-id="card:201"]'
        battlefield={combatTable(false)}
        combat={{ attackers: COMBAT.attackers, blocks: [] }}
        after={pointAt('[data-object-id="card:201"]')}
      />
    ),
  },
  {
    id: "block-tether",
    name: "Block tether",
    what: "A steel chain from each blocker's foot to a steel shield above its attacker.",
    file: "battlefield/casting/Arrows.tsx, battlefield/board/layout.ts",
    component: "<Board combat> (block lines)",
    example: "Grizzly Bears blocks Hill Giant",
    draw: () => (
      <BoardStage
        focus='[data-object-id="card:101"]'
        battlefield={combatTable(true)}
        combat={COMBAT}
      />
    ),
  },
  {
    id: "target-pointer",
    name: "Target pointer",
    what: "4 corners round what a stack item targets: gold yours, red theirs.",
    file: "battlefield/casting/TargetPointer.tsx",
    component: "<TargetPointer>",
    example: "Lightning Bolt at Grizzly Bears",
    draw: (ctx) => (
      <BoardStage
        focus='[data-object-id="card:101"]'
        battlefield={[...lands(), tableCard("card:101", 1, "Grizzly Bears")]}
        stack={[
          stackItem("stack:1", ctx.viewer === 1 ? 2 : 1, "Lightning Bolt", {
            targets: [{ object: "card:101" }],
          }),
        ]}
      />
    ),
    states: [
      {
        label: "yours",
        draw: () => (
          <Felt>
            <span className="ct-pointer">
              <TargetPointer drawnH={84} />
            </span>
          </Felt>
        ),
      },
      {
        label: "theirs",
        draw: () => (
          <Felt>
            <span className="ct-pointer">
              <TargetPointer theirs drawnH={84} />
            </span>
          </Felt>
        ),
      },
      {
        label: "with a share of damage",
        draw: () => (
          <Felt>
            <span className="ct-pointer">
              <TargetPointer share={2} drawnH={84} />
            </span>
          </Felt>
        ),
      },
    ],
  },
  {
    id: "aim-beam",
    name: "Aim ribbon while choosing",
    what: "While you choose a target, a gold ribbon from the card to where you point, and 4 corners round what you can choose there.",
    file: "battlefield/casting/AimPointer.tsx",
    component: "<AimPointer>",
    example: "your Shock, pointing at their Hill Giant",
    draw: () => (
      <BoardStage
        focus='[data-object-id="card:201"]'
        battlefield={[
          ...lands(),
          tableCard("card:201", 2, "Hill Giant", { power: 3, toughness: 3 }),
          tableCard("card:101", 1, "Prodigal Pyromancer", { power: 1, toughness: 1 }),
        ]}
        choosable={new Set(["card:201"])}
        overlay={(at, g) => <AimPointer geometry={g} from={at("card:101")} attach={null} />}
        after={pointAt('[data-object-id="card:201"]')}
      />
    ),
  },
];

// ----------------------------------------------------------------- 6. windows

/** A table to hold a window, the window drawn where the game draws it (its `top` layer). */
function WindowTable({
  focus,
  win,
  cards = [],
  height = 460,
}: {
  focus: string;
  win: (
    anchor: {
      x: number;
      y: number;
      w: number;
      h: number;
      scale: number;
      rotation: number;
      z: number;
    },
    ctx: Ctx,
  ) => ReactNode;
  cards?: BoardCard[];
  height?: number;
}) {
  const ctx = useCtx();
  return (
    <BoardStage
      focus={focus}
      height={height}
      battlefield={[
        ...lands(),
        tableCard("card:101", 1, "Grizzly Bears"),
        tableCard("card:201", 2, "Hill Giant", { power: 3, toughness: 3 }),
        ...cards,
      ]}
      overlay={(at, g) => {
        const box = at("card:101") ?? {
          x: g.play.w / 2,
          y: g.height / 2,
          w: g.cardW,
          h: g.cardH,
          scale: 1,
          rotation: 0,
          z: 0,
        };
        return (
          // The table's height, as the game's window holder has: a tray stands
          // on the table's bottom edge (GameWindow.tsx Tray), a bubble by its card.
          <div
            className="bf-top"
            style={{
              width: g.play.w,
              height: g.height,
              ["--rail-scale" as string]: String(g.height / 900),
            }}
          >
            {win({ ...box, scale: 1, rotation: 0, z: 0 }, ctx)}
          </div>
        );
      }}
    />
  );
}

function orderWindow(_ctx: Ctx, focus = ".gs-win, .gs-tray"): ReactNode {
  return (
    <WindowTable
      focus={focus}
      win={(_, ctx) => (
        <OrderTray
          decision={decision({
            kind: "orderSimultaneousAbilities",
            options: [
              option("o:1", { label: "Soul Warden: gain 1 life" }),
              option("o:2", { label: "Ajani's Pridemate: put a counter" }),
              option("o:3", { label: "Goblin Arsonist: deal 1 damage" }),
            ],
          })}
          board={snapshot()}
          geometry={ctx.g}
          busy={false}
          artUrl={asIs}
          onDone={() => {}}
        />
      )}
    />
  );
}

const TABLE = snapshot({
  battlefield: [
    snapCard("card:101", "Grizzly Bears"),
    snapCard("card:201", "Hill Giant", { seat: 2 }),
  ],
});

/** [n] different cards for the card windows, so their margins can be measured at any count. */
function manyCards(n: number): SnapshotCard[] {
  return Array.from({ length: n }, (_, i) => snapCard(`card:${600 + i}`, `Card ${i + 1}`));
}

/** A card window over [n] cards, each one a choice. */
function cardWindow(
  draw: (props: ReturnType<typeof common> & { onPlan: () => void }) => ReactNode,
  n: number,
  asked: Parameters<typeof decision>[0],
): ReactNode {
  const cards = manyCards(n);
  return (
    <WindowTable
      focus=".gs-win"
      win={(a, ctx) =>
        // Called, not drawn as a component: a new one each time would start the
        // window again (and its search box take the keyboard) on every redraw.
        draw({
          ...common(
            decision({
              about: { name: "Demonic Tutor", kind: "spell" },
              looking: cards,
              options: cards.map((c) => option(`pick:${c.id}`, { objectId: c.id, label: c.name })),
              ...asked,
            }),
            snapshot({ battlefield: cards }),
            ctx.g,
            a,
            "Choose",
          ),
          onPlan: () => {},
        })
      }
    />
  );
}

const searchWindow = (n: number) =>
  cardWindow((props) => <HiddenZoneTray {...props} />, n, {
    kind: "chooseSingleCardForZoneChange",
    prompt: "Search your library for a card, put it into your hand, then shuffle.",
    arrange: { zone: "library" },
  });

const scryWindow = (n: number) =>
  cardWindow((props) => <RowsTray {...props} />, n, {
    kind: "arrangeForScry",
    arrange: { to: "bottom" },
  });

const splitWindow = (n: number) =>
  cardWindow((props) => <SplitTray {...props} />, n, {
    kind: "chooseCardsPile",
    arrange: { split: true, says: "" },
  });

const pilesWindow = () =>
  cardWindow((props) => <PilesTray {...props} />, 3, {
    kind: "willPutCardsInPile",
    options: [option("pile:1", { label: "Pile 1" }), option("pile:2", { label: "Pile 2" })],
    arrange: {
      says: "The pile you choose goes to your hand.",
      piles: [
        { count: 1, cards: ["card:600"] },
        { count: 2, cards: ["card:601", "card:602"] },
      ],
    },
  });

const orderCardsWindow = () =>
  cardWindow((props) => <OrderCardsTray {...props} />, 3, {
    kind: "orderMoveToZoneList",
    arrange: { to: "top" },
  });

const crankWindow = (n: number) =>
  cardWindow((props) => <CrankWindow {...props} />, n, {
    kind: "chooseContraptionsToCrank",
    prompt: "Crank sprocket 2",
  });

const typesWindow = (n: number) =>
  cardWindow((props) => <ChoiceWindow {...props} />, 0, {
    kind: "chooseSomeType",
    about: { name: "Adaptive Automaton", kind: "spell" },
    options: Array.from({ length: n }, (_, i) => option(`type:${i}`, { label: `Type ${i + 1}` })),
  });

/** A graveyard of [n] cards, opened. */
const graveyardWindow = (n: number) => (
  <ScreenStage height={940}>
    <ZoneViewer
      board={snapshot({ graveyard: manyCards(n) })}
      seat={1}
      zone="graveyard"
      mySeat={1}
      artUrl={asIs}
      onZone={() => {}}
      onInspect={() => {}}
      onClose={() => {}}
    />
  </ScreenStage>
);

/** Two of the game's dungeons, room by room (the dungeon window's example). */
const DUNGEONS = [
  {
    name: "Lost Mine of Phandelver",
    rooms: [
      { name: "Cave Entrance", says: "Scry 1.", next: ["Goblin Lair", "Mine Tunnels"] },
      {
        name: "Goblin Lair",
        says: "Create a 1/1 red Goblin creature token.",
        next: ["Storeroom", "Dark Pool"],
      },
      {
        name: "Mine Tunnels",
        says: "Create a Treasure token.",
        next: ["Dark Pool", "Fungi Cavern"],
      },
      {
        name: "Storeroom",
        says: "Put a +1/+1 counter on target creature.",
        next: ["Temple of Dumathoin"],
      },
      {
        name: "Dark Pool",
        says: "Each opponent loses 1 life and you gain 1 life.",
        next: ["Temple of Dumathoin"],
      },
      {
        name: "Fungi Cavern",
        says: "Target creature gets -4/-0 until your next turn.",
        next: ["Temple of Dumathoin"],
      },
      { name: "Temple of Dumathoin", says: "Draw a card.", next: [] },
    ],
  },
  {
    name: "Tomb of Annihilation",
    rooms: [
      {
        name: "Trapped Entry",
        says: "Each player loses 1 life.",
        next: ["Veils of Fear", "Oubliette"],
      },
      {
        name: "Veils of Fear",
        says: "Each player loses 2 life unless they discard a card.",
        next: ["Sandfall Cell"],
      },
      {
        name: "Sandfall Cell",
        says: "Each player loses 2 life unless they sacrifice an artifact, a creature, or a land.",
        next: ["Cradle of the Death God"],
      },
      {
        name: "Oubliette",
        says: "Discard a card and sacrifice an artifact, a creature, and a land.",
        next: ["Cradle of the Death God"],
      },
      {
        name: "Cradle of the Death God",
        says: "Create The Atropal, a legendary 4/4 black God Horror creature token with deathtouch.",
        next: [],
      },
    ],
  },
];
/** The first of them, its first room entered. */
const IN_CAVE = DUNGEONS[0]!.rooms.map((r, i) => ({ ...r, here: i === 0 }));

const WINDOWS: EntryDef[] = [
  {
    id: "win-library",
    name: "Search your library",
    what: "The cards a search shows, centered, with even space left and right; more than a few scroll.",
    file: "battlefield/windows/CardTrays.tsx",
    component: "<HiddenZoneTray>",
    example: "one card found",
    same: true,
    draw: () => searchWindow(1),
    states: [
      { label: "2 cards", draw: () => searchWindow(2) },
      { label: "3 cards", draw: () => searchWindow(3) },
      { label: "7 cards", draw: () => searchWindow(7) },
      { label: "20 cards", draw: () => searchWindow(20) },
      { label: "36 cards", draw: () => searchWindow(36) },
    ],
  },
  {
    id: "win-scry",
    name: "Scry: top or bottom",
    what: "The cards you look at, in a row for each place they can go.",
    file: "battlefield/windows/CardTrays.tsx",
    component: "<RowsTray>",
    example: "scry 1",
    same: true,
    draw: () => scryWindow(1),
    states: [
      { label: "scry 3", draw: () => scryWindow(3) },
      { label: "seven cards: the rows wrap", draw: () => scryWindow(7) },
    ],
  },
  {
    id: "win-split",
    name: "Split cards into two piles",
    what: "A click moves a card to the other pile.",
    file: "battlefield/windows/CardTrays.tsx",
    component: "<SplitTray>",
    example: "three cards",
    same: true,
    draw: () => splitWindow(3),
    states: [{ label: "seven cards", draw: () => splitWindow(7) }],
  },
  {
    id: "win-piles",
    name: "Choose a pile",
    what: "Two piles side by side, each with its own button.",
    file: "battlefield/windows/CardTrays.tsx",
    component: "<PilesTray>",
    example: "piles of one and two",
    same: true,
    draw: () => pilesWindow(),
  },
  {
    id: "win-order-cards",
    name: "Put cards back in order",
    what: "Click the cards in the order you will draw them.",
    file: "battlefield/windows/CardTrays.tsx",
    component: "<OrderCardsTray>",
    example: "three cards",
    same: true,
    draw: () => orderCardsWindow(),
  },
  {
    id: "win-crank",
    name: "Crank your Contraptions",
    what: "The Contraptions on the sprocket that cranks this turn.",
    file: "battlefield/windows/DiceWindows.tsx",
    component: "<CrankWindow>",
    example: "one Contraption",
    same: true,
    draw: () => crankWindow(1),
    states: [{ label: "three Contraptions, small", draw: () => crankWindow(3) }],
  },
  {
    id: "win-types",
    name: "Choose a type",
    what: "A long list of words: the search box is ready to type in, and the list scrolls under it.",
    file: "battlefield/windows/ChoiceWindow.tsx",
    component: "<ChoiceWindow>",
    example: "60 creature types",
    same: true,
    draw: () => typesWindow(60),
    states: [{ label: "seven short answers", draw: () => typesWindow(7) }],
  },
  {
    id: "win-choice",
    name: "Choose a target",
    what: "The question window that asks for targets, pointing at its card; Done with the count.",
    file: "battlefield/windows/ChoiceWindow.tsx",
    component: "<ChoiceWindow>",
    example: "Lightning Bolt: choose a target",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win"
        win={(a, ctx) => (
          <ChoiceWindow
            {...common(
              decision({
                kind: "chooseTargetsFor",
                about: { name: "Lightning Bolt", kind: "spell" },
                options: [
                  option("t:1", { objectId: "card:201", label: "Hill Giant" }),
                  option("t:2", { objectId: "player:2", label: "RudeLeft" }),
                ],
                arrange: { targets: { chosen: [], max: 1, min: 1 } },
              }),
              TABLE,
              ctx.g,
              a,
              "Choose a target",
            )}
          />
        )}
      />
    ),
  },
  {
    id: "win-table-question",
    name: "A question answered on the battlefield",
    what: "A short window that says what to click on the battlefield.",
    file: "battlefield/windows/TableQuestionWindow.tsx",
    component: "<TableQuestionWindow>",
    example: "Pacifism: choose a creature",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win, .gs-bubble"
        win={(a, ctx) => {
          const d = decision({
            kind: "chooseSingleEntityForEffect",
            about: { name: "Pacifism", kind: "spell" },
            options: [option("c:1", { objectId: "card:201", label: "Hill Giant" })],
          });
          // As the game asks it: the creature is on the table, so it is
          // chosen there (Standard 4 item 4), never listed in the window.
          return (
            <TableQuestionWindow
              {...common(d, TABLE, ctx.g, a, "Choose a creature")}
              question={question(d, { listed: [], onBoard: new Map([["card:201", d.options]]) })}
            />
          );
        }}
      />
    ),
  },
  {
    id: "win-list",
    name: "The choices list",
    what: "Choices no card on the battlefield can show, listed so every one stays reachable.",
    file: "battlefield/windows/ChoiceWindow.tsx",
    component: "<ListTray>",
    example: "Forgotten Cave: cycle or play",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win, .gs-tray"
        win={(a, ctx) => (
          <ListTray
            {...common(
              decision({
                kind: "chooseSpellAbilityToPlay",
                options: [
                  option("play:1", { objectId: "card:101", label: "Grizzly Bears · Cast it" }),
                  option("play:2", {
                    objectId: "card:101",
                    label: "Grizzly Bears · Cycling {2}",
                    payable: false,
                  }),
                ],
              }),
              TABLE,
              ctx.g,
              a,
              "Choose one",
            )}
            onClose={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-number",
    name: "Choose a number",
    what: "The number dial, with what each number costs.",
    file: "battlefield/windows/NumberWindow.tsx",
    component: "<NumberWindow>",
    example: "Fireball: X",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win"
        win={(a, ctx) => (
          <NumberWindow
            {...common(
              decision({
                kind: "announceRequirements",
                about: { name: "Fireball", kind: "spell" },
                options: [0, 1, 2, 3].map((n) => option(`n:${n}`, { label: String(n) })),
                arrange: { number: { values: [0, 1, 2, 3], canMake: 3, says: null } },
              }),
              TABLE,
              ctx.g,
              a,
              "Choose X",
            )}
          />
        )}
      />
    ),
  },
  {
    id: "win-name",
    name: "Name a card",
    what: "The name window: type, see the cards that match.",
    file: "battlefield/windows/NameWindow.tsx",
    component: "<NameWindow>",
    example: "Pithing Needle",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win"
        win={(a, ctx) => (
          <NameWindow
            {...common(
              decision({
                kind: "chooseCardName",
                about: { name: "Pithing Needle", kind: "trigger" },
                arrange: { name: { title: "Name a card", says: null, objects: [] } },
                results: { query: "", total: 0, options: [] },
              }),
              TABLE,
              ctx.g,
              a,
              "Name a card",
            )}
            onSearch={() => {}}
            naming={null}
          />
        )}
      />
    ),
  },
  {
    id: "win-named-cards",
    name: "A short list of cards to cast",
    what: "The cards side by side with their real pictures, and what choosing one does; 1 click.",
    file: "battlefield/windows/NamedCardsWindow.tsx",
    component: "<NamedCardsWindow>",
    example: "The Duke of Midrange",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win"
        win={(a, ctx) => (
          <NamedCardsWindow
            {...common(
              decision({
                kind: "chooseCardName",
                about: { name: "The Duke of Midrange", kind: "trigger" },
                arrange: {
                  named: {
                    cards: [
                      { name: "Lightning Bolt", types: "Instant", text: "3 damage to any target." },
                    ],
                    does: "cast",
                  },
                },
                options: [option("value:Lightning Bolt", { label: "Lightning Bolt" })],
              }),
              TABLE,
              ctx.g,
              a,
              "Choose a card to cast",
            )}
          />
        )}
      />
    ),
  },
  {
    id: "win-confirm",
    name: "Use it? (a trigger's yes or no)",
    what: 'A trigger\'s yes / no, with "Yes to all" for copies.',
    file: "battlefield/windows/TriggerWindows.tsx",
    component: "<ConfirmWindow>",
    example: "Goblin Arsonist",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win, .gs-bubble"
        win={(a, ctx) => (
          <ConfirmWindow
            decision={decision({
              kind: "confirmTrigger",
              // The worker's question and its buttons' words.
              prompt: "Use this triggered ability?",
              about: { name: "Goblin Arsonist", kind: "trigger" },
              options: [
                option("yes", { label: "Use it", role: "yes" } as never),
                option("no", { label: "Don't use it", role: "no" } as never),
              ],
            })}
            board={snapshot({
              stack: [stackEntry("stack:1", "Goblin Arsonist", 1, { kind: "trigger" })],
            })}
            anchor={a}
            geometry={ctx.g}
            busy={false}
            artUrl={asIs}
            onAnswer={() => {}}
            onEach={() => {}}
            onYesToAll={() => {}}
            onSkipAll={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-copy-target",
    name: "New targets for a copy",
    what: "A copy may choose new targets: change them or keep them.",
    file: "battlefield/windows/TriggerWindows.tsx",
    component: "<CopyTargetWindow>",
    example: "a copied Lightning Bolt",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win, .gs-bubble"
        win={(a, ctx) => (
          <CopyTargetWindow
            decision={decision({
              kind: "confirmCopyTargets",
              about: { name: "Lightning Bolt", kind: "spell" },
              options: [option("yes", { label: "Yes" }), option("no", { label: "No" })],
            })}
            board={snapshot({
              stack: [stackEntry("stack:1", "Lightning Bolt", 1, { targets: [{ player: 2 }] })],
            })}
            anchor={a}
            geometry={ctx.g}
            busy={false}
            each={false}
            artUrl={asIs}
            onEach={() => {}}
            onAnswer={() => {}}
            onDeclineAll={() => {}}
            onDone={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-order",
    name: "Order your triggers",
    what: 'Triggers at once: numbered in a sensible order, Done "3 of 3".',
    file: "battlefield/windows/TriggerWindows.tsx",
    component: "<OrderTray>",
    example: "three triggers",
    same: true,
    draw: (ctx) => orderWindow(ctx),
  },
  {
    id: "win-modes",
    name: "Choose modes",
    what: "A spell's modes: choose as many as it allows.",
    file: "battlefield/windows/DiceWindows.tsx",
    component: "<ModesWindow>",
    example: "Cryptic Command",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win"
        win={(a, ctx) => (
          <ModesWindow
            {...common(
              decision({
                kind: "chooseModeForAbility",
                mandatory: true,
                about: { name: "Cryptic Command", kind: "spell" },
                prompt: "Choose a mode for Cryptic Command.",
                options: [
                  { actionId: "mode:0", label: "Counter target spell." },
                  { actionId: "mode:1", label: "Return target permanent to its owner's hand." },
                  { actionId: "mode:2", label: "Tap all creatures your opponents control." },
                  { actionId: "mode:3", label: "Draw a card." },
                ],
                arrange: {
                  modes: {
                    num: 2,
                    min: 2,
                    repeat: false,
                    budget: null,
                    spent: null,
                    chosen: [],
                    paws: [0, 0, 0, 0],
                    escalate: null,
                  },
                },
              }),
              snapshot(),
              ctx.g,
              a,
              "Choose two",
            )}
            onDone={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-dice",
    name: "Dice",
    what: "The dice window: each die in its own shape, the choice beside it.",
    file: "battlefield/windows/DiceWindows.tsx",
    component: "<DiceWindow>",
    example: "ignore one of two rolls",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win"
        win={(a, ctx) => (
          <DiceWindow
            {...common(
              decision({
                kind: "chooseRollToIgnore",
                mandatory: true,
                options: [
                  { actionId: "i:0", label: "Roll: 4" },
                  { actionId: "i:1", label: "Roll: 5" },
                ],
                arrange: {
                  dice: {
                    how: "ignore",
                    sides: 6,
                    rolls: [4, 5],
                    by: [],
                    price: null,
                    power: null,
                    toughness: null,
                  },
                },
              }),
              snapshot(),
              ctx.g,
              a,
              "Choose a roll to ignore",
            )}
          />
        )}
      />
    ),
  },
  // The owner's choice: the four windows the second analysis left out.
  {
    id: "win-deal",
    name: "Deal damage by clicking",
    what: 'Damage dealt by clicking: "Divide 3 damage" and what is left; the points are the orange gems on the table. Start over, and Done once all are given.',
    file: "battlefield/windows/DealWindow.tsx",
    component: "<DealWindow>",
    example: "Arc Lightning: 1 on the Hill Giant, 2 left",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win"
        win={(a, ctx) => (
          <DealWindow
            dealing={{
              kind: "divide",
              decisionKind: "divideAsYouChoose",
              total: 3,
              what: "damage",
              attacker: null,
              targets: [
                { id: "card:201", needs: 3 },
                { id: "player:2", needs: null },
              ],
              player: null,
              trample: false,
              divides: true,
            }}
            clicks={["card:201"]}
            from="Arc Lightning"
            anchor={a}
            geometry={ctx.g}
            busy={false}
            onStartOver={() => {}}
            onDone={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-sector",
    name: "Choose a sector",
    what: "Space Beleren's sectors: each says who is in it, repeats grouped; pointing at one lights its cards.",
    file: "battlefield/windows/DiceWindows.tsx",
    component: "<SectorWindow>",
    example: "Space Beleren: Alpha, Beta, Gamma",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win"
        win={(a, ctx) => (
          <SectorWindow
            {...common(
              decision({
                kind: "chooseSector",
                mandatory: true,
                prompt: "Choose a sector.",
                about: { name: "Space Beleren", card: "card:300" },
                options: ["Alpha", "Beta", "Gamma"].map((label, i) =>
                  option(`chooseSector:${i}`, { label }),
                ),
              }),
              snapshot({
                battlefield: [
                  snapCard("card:300", "Space Beleren", {
                    kind: "planeswalker",
                    types: "Legendary Planeswalker — Beleren",
                  }),
                  snapCard("card:101", "Grizzly Bears", { sector: "Alpha" }),
                  snapCard("card:201", "Hill Giant", { seat: 2, sector: "Gamma" }),
                  snapCard("card:202", "Warrior Token", { seat: 2, sector: "Gamma" }),
                  snapCard("card:203", "Warrior Token", { seat: 2, sector: "Gamma" }),
                ],
              }),
              ctx.g,
              a,
              "Choose a sector",
            )}
            onLight={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-sprocket",
    name: "Put a Contraption on a sprocket",
    what: "Assembling a Contraption: each sprocket says when it cranks and what is on it.",
    file: "battlefield/windows/DiceWindows.tsx",
    component: "<SprocketWindow>",
    example: "Goblin Slingshot, Boomflinger on sprocket 3",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win"
        win={(a, ctx) => (
          <SprocketWindow
            {...common(
              decision({
                kind: "chooseSprocket",
                mandatory: true,
                prompt: "Assemble Goblin Slingshot onto a sprocket.",
                options: ["Sprocket 1", "Sprocket 2", "Sprocket 3"].map((label, i) =>
                  option(`chooseSprocket:${i}`, { label }),
                ),
                arrange: { crankNext: 1 },
              }),
              snapshot({
                battlefield: [
                  snapCard("card:68", "Boomflinger", {
                    kind: "artifact",
                    types: "Artifact — Contraption",
                    sprocket: 3,
                  }),
                ],
              }),
              ctx.g,
              a,
              "Put Goblin Slingshot on a sprocket",
            )}
            onLight={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-dungeon",
    name: "Venture into which dungeon?",
    what: "Venturing: each dungeon in a few words, its rooms, how deep, the first and last room.",
    file: "battlefield/windows/DiceWindows.tsx",
    component: "<DungeonWindow>",
    example: "Nadaar, Selfless Paladin: two dungeons",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win"
        win={(a, ctx) => (
          <DungeonWindow
            {...common(
              decision({
                kind: "chooseSingleCardFace",
                mandatory: true,
                prompt: "Which dungeon do you want to venture into?",
                about: { name: "Nadaar, Selfless Paladin", kind: "ability" },
                options: ["Lost Mine of Phandelver", "Tomb of Annihilation"].map((label, i) =>
                  option(`chooseSingleCardFace:${i}`, { label }),
                ),
                arrange: { dungeons: DUNGEONS },
              }),
              snapshot(),
              ctx.g,
              a,
              "Venture into which dungeon?",
            )}
          />
        )}
      />
    ),
  },
  {
    id: "win-dungeon-room",
    name: "Venture into which room?",
    what: "Venturing on where the way parts: the dungeon's map, and a click on a lit room enters it.",
    file: "battlefield/windows/DiceWindows.tsx",
    component: "<RoomWindow>",
    example: "Nadaar, Selfless Paladin, from the Cave Entrance",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win"
        win={(a, ctx) => (
          <RoomWindow
            {...common(
              decision({
                kind: "chooseSingleSpellForEffect",
                mandatory: true,
                about: { name: "Nadaar, Selfless Paladin", kind: "ability" },
              }),
              snapshot(),
              ctx.g,
              a,
              "Venture into which room?",
            )}
            next={{
              rooms: IN_CAVE,
              ways: IN_CAVE[0]!.next.map((room) => ({ id: room, room })),
            }}
          />
        )}
      />
    ),
  },
  {
    id: "win-sticker",
    name: "Stickers",
    what: 'The sticker window: the three sheets as on paper; a sticker the game offers glows, a used one says "used", the rest are dimmed with the reason on pointing.',
    file: "battlefield/windows/StickerWindows.tsx",
    component: "<StickerWindow>",
    example: "Aerialephant: any kind, 3 tickets",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win"
        win={(a, ctx) => (
          <StickerWindow
            {...common(
              decision({
                kind: "chooseSticker",
                mandatory: false,
                options: [
                  { actionId: "chooseSticker:0", label: "Ancestral (name)" },
                  { actionId: "chooseSticker:1", label: "Flying (ability), 3 tickets" },
                ],
                arrange: {
                  stickers: {
                    target: "card:7",
                    targetName: "Aerialephant",
                    tickets: 3,
                    free: false,
                    only: null,
                    sheets: [
                      {
                        name: "Ancestral Hot Dog Minotaur",
                        stickers: [
                          { kind: "name", word: "Ancestral", option: "chooseSticker:0" },
                          { kind: "name", word: "Hot Dog", why: "Not offered now." },
                          { kind: "name", word: "Minotaur", used: true },
                          { kind: "art", why: "Not offered now." },
                          {
                            kind: "ability",
                            text: "Flying",
                            tickets: 3,
                            option: "chooseSticker:1",
                          },
                          {
                            kind: "pt",
                            power: 8,
                            toughness: 6,
                            tickets: 5,
                            why: "Needs 5 tickets. You have 3.",
                          },
                        ],
                      },
                      {
                        name: "Spooky Clown Mox",
                        stickers: [
                          { kind: "name", word: "Spooky", why: "Not offered now." },
                          {
                            kind: "pt",
                            power: 5,
                            toughness: 4,
                            tickets: 3,
                            why: "Not offered now.",
                          },
                        ],
                      },
                      {
                        name: "Weird Angel Flame",
                        stickers: [
                          { kind: "name", word: "Weird", why: "Not offered now." },
                          { kind: "ability", text: "Heroic", tickets: 2, why: "Not offered now." },
                        ],
                      },
                    ],
                  },
                },
              }),
              snapshot(),
              ctx.g,
              a,
              "Choose a sticker",
            )}
          />
        )}
      />
    ),
    states: [
      {
        label: "where the word goes",
        draw: () => (
          <WindowTable
            focus=".gs-win"
            win={(a, ctx) => (
              <StickerNameWindow
                {...common(
                  decision({
                    kind: "chooseStickerNamePosition",
                    mandatory: true,
                    options: [
                      { actionId: "chooseStickerNamePosition:0", label: "Hot Dog Aerialephant" },
                      { actionId: "chooseStickerNamePosition:1", label: "Aerialephant Hot Dog" },
                    ],
                    arrange: { stickerName: { word: "Hot Dog", target: "card:7" } },
                  }),
                  snapshot(),
                  ctx.g,
                  a,
                  "Choose the new name",
                )}
              />
            )}
          />
        ),
      },
    ],
  },
  {
    id: "win-pop-up",
    name: "The action pop-up (a pointing window)",
    what: "A window beside its card with the pointing notch.",
    file: "battlefield/windows/GameWindow.tsx",
    component: "<Bubble>",
    example: "Sacrifice Elvish Eulogist?",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-bubble"
        win={(a, ctx) => (
          <Bubble
            anchor={a}
            geometry={ctx.g}
            from="Elvish Eulogist"
            title="Sacrifice Elvish Eulogist?"
            actions={<PassButton word="Don't sacrifice" busy={false} onPass={() => {}} />}
          />
        )}
      />
    ),
  },
  {
    id: "win-report-column",
    name: "The report column",
    what: "Reports wait for CLOSE in a column at the top left, 440 px wide, cards centred.",
    file: "battlefield/windows/RevealTray.tsx",
    component: "<RevealTray>",
    example: "RudeLeft searched their library",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-report-column"
        win={(_, ctx) => (
          <RevealTray
            reveal={{
              key: "action:1",
              title: "RudeLeft used Many Partings.",
              said: "RudeLeft searched their library, putting a Forest into their hand.",
              stamp: 1,
              by: 2,
              source: "Many Partings",
              cards: [
                snapCard("card:301", "Forest", {
                  seat: 2,
                  kind: "land",
                  types: "Basic Land — Forest",
                  power: null,
                  toughness: null,
                }),
              ],
            }}
            geometry={ctx.g}
            artUrl={asIs}
            onClose={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-closeup",
    name: "The close-up",
    what: "A card's close-up: the big picture, its power and toughness rows, sigils, counters and links.",
    file: "battlefield/windows/Inspect.tsx, battlefield/card/CloseUpSections.tsx",
    component: "<Inspect>",
    example: "Grizzly Bears with a counter",
    same: true,
    draw: () => (
      <ScreenStage height={560}>
        <Inspect
          card={snapCard("card:101", "Grizzly Bears", {
            counters: [{ name: "P1P1", count: 1 }],
            keywords: ["Trample"],
          })}
          name="Grizzly Bears"
          costNow={null}
          artUrl={asIs}
          board={snapshot({
            battlefield: [
              snapCard("card:101", "Grizzly Bears", {
                counters: [{ name: "P1P1", count: 1 }],
                keywords: ["Trample"],
              }),
            ],
          })}
          mySeat={1}
          onClose={() => {}}
        />
      </ScreenStage>
    ),
    states: [
      // The owner's choice: a stickered card's close-up.
      {
        label: "a stickered card: Stickers and the printed name",
        draw: () => {
          const goblin = snapCard("card:103", "Minotaur Goblin", {
            printedName: "_____ Goblin",
            keywords: ["Flying"],
            gained: ["Flying"],
            power: 5,
            toughness: 4,
            basePower: 2,
            baseToughness: 2,
            pt: {
              set: { power: 5, toughness: 4, from: "a sticker (Spooky Clown Mox)" },
              pumps: [{ from: "a sticker (Ancestral Hot Dog Minotaur)", keywords: ["Flying"] }],
            },
            states: {
              stickers: [
                { kind: "name", word: "Minotaur", sheet: "Ancestral Hot Dog Minotaur" },
                { kind: "pt", power: 5, toughness: 4, tickets: 3, sheet: "Spooky Clown Mox" },
                {
                  kind: "ability",
                  text: "Flying",
                  tickets: 3,
                  sheet: "Ancestral Hot Dog Minotaur",
                },
              ],
            },
          });
          return (
            <ScreenStage height={620}>
              <Inspect
                card={goblin}
                name="Minotaur Goblin"
                costNow={null}
                artUrl={asIs}
                board={snapshot({ battlefield: [goblin] })}
                mySeat={1}
                onClose={() => {}}
              />
            </ScreenStage>
          );
        },
      },
      // The owner's choice: a card with no picture shows its words.
      {
        label: "a card with no picture: its words",
        draw: () => {
          const elves = snapCard("card:104", "Llanowar Elves", {
            art: null,
            types: "Creature — Elf Druid",
            power: 1,
            toughness: 1,
            rulesText: "{T}: Add {G}.",
          });
          return (
            <ScreenStage height={560}>
              <Inspect
                card={elves}
                name="Llanowar Elves"
                costNow={null}
                artUrl={asIs}
                board={snapshot({ battlefield: [elves] })}
                mySeat={1}
                onClose={() => {}}
              />
            </ScreenStage>
          );
        },
      },
      // The owner's choice: Mind Bend's "Changed" line.
      {
        label: "a text change: Changed",
        draw: () => {
          const knight = snapCard("card:102", "Black Knight", {
            keywords: ["First Strike", "Protection from green"],
            states: {
              changed: { words: [{ was: "White", now: "Green" }], from: "Mind Bend", how: "game" },
            },
          });
          return (
            <ScreenStage height={560}>
              <Inspect
                card={knight}
                name="Black Knight"
                costNow={null}
                artUrl={asIs}
                board={snapshot({ battlefield: [knight] })}
                mySeat={1}
                onClose={() => {}}
              />
            </ScreenStage>
          );
        },
      },
    ],
  },
  {
    id: "win-stack-inspect",
    name: "A stack card opened",
    what: "Clicking a stack card: whose, what it does, at what.",
    file: "battlefield/windows/Inspect.tsx",
    component: "<StackInspect>",
    example: "RudeLeft's Lightning Bolt at Grizzly Bears",
    draw: (ctx) => (
      <ScreenStage height={520}>
        <StackInspect
          board={snapshot({
            battlefield: [snapCard("card:101", "Grizzly Bears")],
            stack: [
              stackEntry("stack:1", "Lightning Bolt", ctx.viewer === 1 ? 2 : 1, {
                targets: [{ object: "card:101" }],
              }),
            ],
          })}
          id="stack:1"
          mySeat={1}
          artUrl={asIs}
          onClose={() => {}}
        />
      </ScreenStage>
    ),
  },
  {
    id: "win-sigil-note",
    name: "The sigil note",
    what: "Pointing at a card's sigil: the full tile, its name and one line.",
    file: "battlefield/sigils/SigilParts.tsx",
    component: "<SigilNote>",
    example: "trample",
    same: true,
    draw: () => <SigilNoteShown mark={markOf("trample")} />,
  },
  {
    id: "win-control-note",
    name: "The hover note on a control",
    what: "Pointing at a control (or Tab to it): the game's note with a title and a line, never the browser's grey box.",
    file: "battlefield/sigils/ControlNote.tsx",
    component: "<ControlNotes>, <ControlNote>, noteAttrs",
    example: "the graveyard tile, 3 cards",
    same: true,
    draw: () => <ControlNoteShown title="Your graveyard" line={pileNote(3, false)} />,
    states: [
      {
        label: "the gear",
        draw: () => (
          <ControlNoteShown
            title="Game menu"
            line="Bigger text, Join voice, Concede and Abandon match."
          />
        ),
      },
      {
        label: "power and toughness",
        draw: () => <ControlNoteShown title="Power and toughness" line="4/5 with 2 damage" />,
      },
    ],
  },
  {
    id: "win-player-note",
    name: "The player note",
    what: "Pointing at a mark's row on a plate: its picture, name and what it means.",
    file: "battlefield/plate/PlateRows.tsx",
    component: "<PlateNote>",
    example: "the monarch",
    same: true,
    draw: () => {
      const [mark] = marksOf({ designations: ["monarch"] });
      return (
        <ScreenStage height={170}>
          <div className="ct-note-at" style={{ left: 30, top: 60 }}>
            <WithAnchor
              anchor={<MarkTile mark={mark!} />}
              render={(el) => (
                <PlateNote
                  anchor={el}
                  of="monarch"
                  name={mark!.name}
                  lines={mark!.lines}
                  tile={<MarkTile mark={mark!} />}
                />
              )}
            />
          </div>
        </ScreenStage>
      );
    },
  },
  {
    id: "win-wrong-note",
    name: "The wrong-click note",
    what: "A wrong click shakes, then says why, at the card.",
    file: "battlefield/windows/ActionPopup.tsx",
    component: "<WrongNote>",
    example: '"Wait for your turn to act"',
    same: true,
    draw: () => (
      <ScreenStage height={160}>
        <WrongNote
          box={{ x: 220, y: 90, w: 60, h: 84, scale: 1, rotation: 0, z: 0 }}
          text={WAIT_YOUR_TURN}
        />
      </ScreenStage>
    ),
  },
  {
    id: "win-nothing-note",
    name: "The nothing-to-do note",
    what: "A clicked card that can't do anything says so.",
    file: "battlefield/windows/ActionPopup.tsx",
    component: "<NothingNote>",
    example: '"This card can\'t do anything right now"',
    same: true,
    draw: () => (
      <ScreenStage height={160}>
        <NothingNote
          box={{ x: 260, y: 90, w: 60, h: 84, scale: 1, rotation: 0, z: 0 }}
          text={NOTHING_NOW}
          onDone={() => {}}
        />
      </ScreenStage>
    ),
  },
  {
    id: "win-looking",
    name: "Cards you are looking at",
    what: "Spec 0222 (F-WIN-05): cards a question shows with no tray of their own, in the standard tray -- a card you can choose glows and a click chooses it, one only shown stays at full strength -- the question's other answers as buttons below.",
    file: "battlefield/windows/LookingWindow.tsx",
    component: "<LookingWindow>",
    example:
      "look at four cards, choose two: three can be chosen, the Forest already chosen (its gem)",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win, .gs-tray"
        win={(a, ctx) => (
          <LookingWindow
            {...common(
              decision({
                kind: "chooseSingleEntityForEffect",
                about: { name: "Gonti, Lord of Luxury", kind: "trigger" },
                prompt: "Choose two cards to exile face down.",
                looking: [
                  snapCard("card:401", "Lightning Bolt"),
                  snapCard("card:402", "Grizzly Bears"),
                  snapCard("card:403", "Counterspell"),
                  snapCard("card:404", "Forest", { kind: "land", types: "Basic Land - Forest" }),
                ],
                options: [
                  option("look:1", { objectId: "card:401", label: "Lightning Bolt" }),
                  option("look:2", { objectId: "card:402", label: "Grizzly Bears" }),
                  option("look:3", { objectId: "card:403", label: "Counterspell" }),
                ],
              }),
              TABLE,
              ctx.g,
              a,
              "Choose two cards to exile",
            )}
          />
        )}
      />
    ),
  },
  {
    id: "win-companion",
    name: "Your companion, before the opening hands",
    what: 'Spec 0215: a deck that meets a companion\'s condition is offered it before the opening hands, in the choosing tray -- "Use Lurrus of the Dream-Den" or "Not this game" -- with the rule in plain words.',
    file: "battlefield/windows/CardTrays.tsx",
    component: "<HiddenZoneTray> (companion)",
    example: "Lurrus of the Dream-Den",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-win, .gs-tray"
        win={(_, ctx) => (
          <HiddenZoneTray
            decision={decision({
              kind: "chooseSingleEntityForEffect",
              arrange: { zone: "sideboard", companion: true },
              looking: [
                snapCard("card:61", "Lurrus of the Dream-Den", {
                  kind: "creature",
                  types: "Legendary Creature - Cat Nightmare",
                  manaCost: "{1}{W/B}{W/B}",
                  power: 3,
                  toughness: 2,
                }),
              ],
              options: [option("pick:card:61", { objectId: "card:61" })],
            })}
            board={TABLE}
            geometry={ctx.g}
            busy={false}
            artUrl={asIs}
            onAnswer={() => {}}
            onPlan={() => {}}
          />
        )}
      />
    ),
  },
  // The owner's choice: the windows that were built by hand before the
  // one shell, each drawn here so the shell's move is proved on every one.
  {
    id: "win-away",
    name: "The other player is away",
    what: "Phase 9 W-26: the other player gone the away time -- beside their plate, Keep waiting and End the game, with Peek.",
    file: "battlefield/windows/AwayWindow.tsx",
    component: "<AwayWindow>",
    example: "Pat has been gone five minutes",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-away-win"
        win={() => (
          <AwayWindow
            name="Pat"
            face={<Avatar avatar={null} size={PICTURE_M} eager />}
            minutes={5}
            note={null}
            sent={false}
            onWait={() => {}}
            onEnd={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-away-play-on",
    name: "Play on without them",
    what: "With 3 or 4 players: someone gone the away time. The others play on once everyone here agrees.",
    file: "battlefield/windows/AwayWindow.tsx",
    component: "<AwayWindow>",
    example: "Pat has been gone ten minutes; Alex agreed",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-away-win"
        win={() => (
          <AwayWindow
            name="Pat"
            face={<Avatar avatar={null} size={PICTURE_M} eager />}
            minutes={10}
            note={null}
            sent={false}
            playOn={{ agreed: ["Alex"], waiting: ["you"] }}
            onWait={() => {}}
            onEnd={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-out",
    name: "You are out of the game",
    what: "With 3 or 4 players: why you lost, and Keep watching or Leave the game while the others play on.",
    file: "battlefield/windows/OutWindow.tsx",
    component: "<OutWindow>",
    example: "your life fell to 0",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-away-win"
        win={() => (
          <OutWindow
            why="Your life fell to 0."
            onStay={() => {}}
            onLeave={() => Promise.resolve(null)}
          />
        )}
      />
    ),
  },
  {
    id: "win-pause",
    name: "The connection dropped",
    what: "The other player's connection dropped -- the away window's look and place, OK to close it.",
    file: "battlefield/windows/pause.tsx",
    component: "<PauseWindow>",
    example: "Pat's connection dropped",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-pause-win"
        win={() => (
          <PauseWindow
            name="Pat"
            face={<Avatar avatar={null} size={PICTURE_M} eager />}
            onClose={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-game-over",
    name: "The game is over",
    what: "Phase 9 W-24: the result across the table, said once, with the winner's picture: Play Again, Back to the Room and Look at the Battlefield.",
    file: "battlefield/windows/ResultBanner.tsx",
    component: "<ResultBanner>",
    example: "Victory",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-over-why"
        height={560}
        win={() => (
          <ResultBanner
            over={{
              word: "You won",
              sub: "Pat conceded",
              turn: "Turn 7",
              won: true,
              aside: false,
              leaveWord: "Back to the room",
              face: <Avatar avatar={null} size={PICTURE_XL} eager />,
              onShow: () => {},
            }}
            onLeave={() => {}}
            onAside={() => {}}
            again={{ word: "Play Again", line: "Pat wants to play again", run: () => {} }}
          />
        )}
      />
    ),
  },
  {
    id: "win-spectator-over",
    name: "The game is over, for a spectator",
    what: "Spec 0067 (item 9, B): one slim card over the final board -- who won and why, Back to the lobby, Spectate another game.",
    file: "battlefield/windows/Spectating.tsx",
    component: "<SpectatorOver>",
    example: "RudeLeft won",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-spectator-over"
        win={() => (
          <SpectatorOver
            over={{
              word: "RudeLeft won",
              sub: "Pat's life reached 0.",
              turn: "Turn 9",
              won: false,
              aside: false,
              leaveWord: "Back to the lobby",
              onShow: () => {},
            }}
            onLeave={() => {}}
            onAnother={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-concede",
    name: "Concede this game?",
    what: "Beside the gear; Escape, Enter and the gold button keep playing, and it says who wins.",
    file: "battlefield/windows/GameMenu.tsx",
    component: "<EndAsk>",
    example: "you clicked Concede in the gear's menu",
    same: true,
    draw: () => (
      <ScreenStage height={280}>
        <div className="gs-dock-anchor">
          <EndAsk what="concede" opponent="Pat" busy={false} onEnd={() => {}} onKeep={() => {}} />
        </div>
      </ScreenStage>
    ),
  },
  {
    id: "win-abandon",
    name: "End this game for both players?",
    what: "The same window for Abandon game, before the first turn; nobody wins.",
    file: "battlefield/windows/GameMenu.tsx",
    component: "<EndAsk>",
    example: "you clicked Abandon game in the gear's menu",
    same: true,
    draw: () => (
      <ScreenStage height={280}>
        <div className="gs-dock-anchor">
          <EndAsk what="abandon" opponent="Pat" busy={false} onEnd={() => {}} onKeep={() => {}} />
        </div>
      </ScreenStage>
    ),
  },
  {
    id: "win-abandon-asked",
    name: "Pat wants to end this game",
    what: "The other player pressed Abandon Game: beside their plate, answered before anything else is pressed.",
    file: "battlefield/windows/AbandonWindow.tsx",
    component: "<AbandonWindow>",
    example: "Pat asked to end the game",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-away-win"
        win={() => (
          <AbandonWindow
            shown="asked"
            name="Pat"
            face={<Avatar avatar={null} size={PICTURE_M} eager />}
            note={null}
            sent={false}
            onEnd={() => {}}
            onPlay={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-abandon-declined",
    name: "Pat wants to keep playing",
    what: "The answer to your Abandon Game: no.",
    file: "battlefield/windows/AbandonWindow.tsx",
    component: "<AbandonWindow>",
    example: "you asked, and Pat plays on",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-away-win"
        win={() => (
          <AbandonWindow
            shown="declined"
            name="Pat"
            face={<Avatar avatar={null} size={PICTURE_M} eager />}
            note={null}
            sent={false}
            onEnd={() => {}}
            onPlay={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-abandon-late",
    name: "Pat hasn't answered for 2 minutes",
    what: "Your Abandon Game unanswered: Keep waiting, or End the game with no winner.",
    file: "battlefield/windows/AbandonWindow.tsx",
    component: "<AbandonWindow>",
    example: "you asked 2 minutes ago",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-away-win"
        win={() => (
          <AbandonWindow
            shown="late"
            name="Pat"
            face={<Avatar avatar={null} size={PICTURE_M} eager />}
            note={null}
            sent={false}
            onEnd={() => {}}
            onPlay={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-action-popup",
    name: "What a card can do",
    what: "The action pop-up: a card's abilities, each with its cost first, beside its card with the pointing notch; Look closer and Close.",
    file: "battlefield/windows/ActionPopup.tsx",
    component: "<ActionPopup>",
    example: "Grizzly Bears: a pump, and a mana ability it can't pay for now",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-popup"
        win={(a, ctx) => (
          <ActionPopup
            anchor={a}
            geometry={ctx.g}
            name="Grizzly Bears"
            card={snapCard("card:101", "Grizzly Bears")}
            artUrl={asIs}
            options={[
              option("act:1", { label: "Grizzly Bears — {1}{G}: Grizzly Bears gets +1/+1." }),
              option("act:2", {
                label: "Grizzly Bears — {T}: Add {G}.",
                payable: false,
              }),
            ]}
            notNow={[]}
            why={null}
            busy={false}
            onChoose={() => {}}
            onInspect={() => {}}
            onClose={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-zone-viewer",
    name: "A graveyard or exile, opened",
    what: "Phase 9 W-18: a pile as the card tray -- pictures newest first, copies as one, a tab for each player's graveyard and exile.",
    file: "battlefield/windows/ZoneViewer.tsx",
    component: "<ZoneViewer>",
    example: "your graveyard: two Shocks and a Grizzly Bears",
    same: true,
    draw: () => (
      <ScreenStage height={520}>
        <ZoneViewer
          board={snapshot({
            graveyard: [
              snapCard("card:501", "Shock", { kind: "instant", types: "Instant", seat: 1 }),
              snapCard("card:502", "Shock", { kind: "instant", types: "Instant", seat: 1 }),
              snapCard("card:503", "Grizzly Bears", { seat: 1 }),
            ],
          })}
          seat={1}
          zone="graveyard"
          mySeat={1}
          artUrl={asIs}
          onZone={() => {}}
          onInspect={() => {}}
          onClose={() => {}}
        />
      </ScreenStage>
    ),
    states: [1, 7, 36].map((n) => ({ label: `${n} cards`, draw: () => graveyardWindow(n) })),
  },
  {
    id: "win-opening-hand",
    name: "Your opening hand",
    what: "The opening hand over the table: Keep these seven or Mulligan, how many lands, the other player's mulligans.",
    file: "battlefield/windows/OpeningHand.tsx",
    component: "<OpeningHand>",
    example: "Keep this hand?",
    same: true,
    draw: () => (
      <WindowTable
        focus=".gs-opening-head"
        height={620}
        win={(_, ctx) => (
          <OpeningHand
            area={{ x: ctx.g.play.x, w: ctx.g.play.w, h: ctx.g.height }}
            decision={decision({
              kind: "mulliganKeepHand",
              options: [
                option("mulligan:keep", { label: "Keep" }),
                option("mulligan:again", { label: "Mulligan" }),
              ],
            })}
            board={snapshot({
              hand: [
                snapCard("card:601", "Forest", { kind: "land", types: "Basic Land - Forest" }),
                snapCard("card:602", "Mountain", { kind: "land", types: "Basic Land - Mountain" }),
                snapCard("card:603", "Grizzly Bears"),
                snapCard("card:604", "Shock", { kind: "instant", types: "Instant" }),
                snapCard("card:605", "Hill Giant"),
                snapCard("card:606", "Forest", { kind: "land", types: "Basic Land - Forest" }),
                snapCard("card:607", "Giant Growth", { kind: "instant", types: "Instant" }),
              ],
            })}
            busy={false}
            artUrl={asIs}
            onAnswer={() => {}}
            onPutBack={() => {}}
            onBegin={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-status-list",
    name: "In effect for a player",
    what: "A click on a mark's row or on See all: every mark the player has, in the plate's order, each with what it means; Peek and Close.",
    file: "battlefield/plate/PlateRows.tsx",
    component: "<PlateList>",
    example: "every kind of mark",
    same: true,
    draw: () => (
      <WindowBesidePlate
        height={760}
        render={(el) => (
          <PlateList
            anchor={el}
            side="opponent"
            who={whoOf()}
            marks={marksOf(EVERY_MARK)}
            ringTempted={2}
            onSheets={() => {}}
            onDungeon={() => {}}
            onClose={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-plate-dungeon",
    name: "The dungeon a player is in, as its map",
    what: "A click on the Dungeon row: the room they are in is gold, the ones that can be next are lit, and the room pointed at is read below.",
    file: "battlefield/plate/PlateRows.tsx",
    component: "<PlateDungeon>",
    example: "Lost Mine, in Goblin Lair",
    same: true,
    draw: () => (
      <WindowBesidePlate
        height={560}
        render={(el) => (
          <PlateDungeon
            anchor={el}
            side="opponent"
            mark={marksOf(EVERY_MARK).find((m) => m.rooms)!}
            onClose={() => {}}
          />
        )}
      />
    ),
  },
  {
    id: "win-plate-sheets",
    name: "A player's sticker sheets, to look at",
    what: "A click on the Stickers row: that player's sheets, the used ones marked; both players may look, nothing to choose.",
    file: "battlefield/plate/PlateRows.tsx",
    component: "<PlateSheets>",
    example: "one sticker used, two tickets",
    same: true,
    draw: () => (
      <WindowBesidePlate
        height={420}
        render={(el) => (
          <PlateSheets
            anchor={el}
            side="opponent"
            who={whoOf()}
            player={player(1, EVERY_MARK)}
            onClose={() => {}}
          />
        )}
      />
    ),
  },
];

// ------------------------------------------------------------------ 7. stack

function stackOf(n: number, theirs: boolean): StackView[] {
  const names = [
    "Lightning Bolt",
    "Shock",
    "Counterspell",
    "Opt",
    "Giant Growth",
    "Duress",
    "Ponder",
    "Brainstorm",
    "Mana Leak",
  ];
  return Array.from({ length: n }, (_, i) => names[i % names.length]!).map((name, i) =>
    stackItem(
      `stack:${i + 1}`,
      (i % 2 === 0) === theirs ? 2 : 1,
      name,
      i === 0 ? { targets: [{ object: "card:101" }] } : {},
    ),
  );
}

const STACK: EntryDef[] = [
  {
    id: "stack-card",
    name: "A stack card",
    what: "A spell or ability on the stack: gold edge yours, dark red theirs; its numbered badge and caster.",
    file: "battlefield/board/Board.tsx",
    component: "<Board stack>",
    example: "Lightning Bolt",
    draw: (ctx) => (
      <BoardStage
        focus=".bf-stack-card"
        battlefield={[...lands(), tableCard("card:101", 1, "Grizzly Bears")]}
        stack={stackOf(1, ctx.theirs)}
      />
    ),
  },
  {
    id: "stack-fold",
    name: "A long stack's arrow mark",
    what: "How many are out of sight at that end; the wheel, a drag or a click rolls the name strips behind the front card. Gold when one of them can be chosen.",
    file: "battlefield/board/Board.tsx",
    component: "<Board stack> (bf-stack-more)",
    example: "twenty-four spells",
    draw: (ctx) => (
      <BoardStage
        focus=".bf-stack-more"
        height={560}
        battlefield={[...lands(), tableCard("card:101", 1, "Grizzly Bears")]}
        stack={stackOf(24, ctx.theirs)}
      />
    ),
  },
  {
    id: "stack-next",
    name: "The Next label",
    what: "Under the act button: what resolves next, whose it is and every target.",
    file: "battlefield/board/NextLabel.tsx",
    component: "<NextLabel>",
    example: "Next: Your Lightning Bolt → Grizzly Bears",
    draw: (ctx) => (
      <BoardStage
        focus=".gs-next"
        battlefield={[...lands(), tableCard("card:101", 1, "Grizzly Bears")]}
        stack={stackOf(1, ctx.theirs)}
      />
    ),
  },
  {
    id: "stack-casting-card",
    name: "The card being cast",
    what: "Your spell raised beside the stack while you pay and choose, its cost under it.",
    file: "battlefield/casting/CastingCard.tsx",
    component: "<CastingCard>",
    example: "Lightning Bolt, owing {R}",
    same: true,
    draw: () => (
      <BoardStage
        focus=".gs-cast, [data-casting]"
        battlefield={[...lands(), tableCard("card:101", 1, "Grizzly Bears")]}
        overlay={(_, g) => (
          <CastingCard
            card={snapCard("card:401", "Lightning Bolt", {
              kind: "other",
              types: "Instant",
              power: null,
              toughness: null,
              manaCost: "{R}",
            })}
            geometry={g}
            box={castingStackBox(g, 0, CAST_PLACE)}
            from={null}
            owing={["R"]}
            artUrl={asIs}
          />
        )}
      />
    ),
  },
  {
    id: "stack-ability-paying",
    name: "An ability being paid",
    what: "An activated ability's card raised while its cost is paid.",
    file: "battlefield/casting/AbilityPaying.tsx",
    component: "<AbilityPaying>",
    example: "Bonesplitter's equip",
    same: true,
    draw: (ctx) => (
      <ScreenStage height={Math.ceil(ctx.g.cardH * ABILITY_PAY_SCALE) + 60}>
        {/* The game's own slot for it (Board.tsx bf-stack-paying): a card's
            box at the table's size, raised to ABILITY_PAY_SCALE. Its cost
            pips (Board's PayPips) are drawn by the Board, not here. */}
        <div
          className="ct-note-at"
          style={{
            left: 40,
            top: 20,
            width: ctx.g.cardW,
            height: ctx.g.cardH,
            transformOrigin: "0 0",
            transform: `scale(${ABILITY_PAY_SCALE})`,
          }}
        >
          <AbilityPaying
            ability={{
              id: "card:216",
              name: "Bonesplitter",
              art: snapCard("card:216", "Bonesplitter").art,
              manaCost: "{1}",
            }}
            artUrl={asIs}
            face={null}
            pips={null}
          />
        </div>
      </ScreenStage>
    ),
  },
];

// ------------------------------------------------------------ 8. player plate

/** Every kind of mark on one player (plateMarks.tsx). */
const EVERY_MARK: Partial<SnapshotPlayer> = {
  counters: [
    { name: "POISON", count: 4 },
    { name: "RAD", count: 2 },
    { name: "ENERGY", count: 6 },
    { name: "EXPERIENCE", count: 3 },
    { name: "TICKET", count: 2 },
    { name: "OIL", count: 2 },
  ],
  ringTempted: 2,
  coolness: 60,
  designations: ["monarch", "initiative", "city's blessing"],
  command: ["The Ring", "Emblem — Sorin, Lord of Innistrad", "Lost Mine (room: Goblin Lair)"],
  commandWords: [
    { name: "The Ring" },
    { name: "Emblem — Sorin, Lord of Innistrad", says: "Creatures you control get +1/+0." },
    {
      name: "Lost Mine",
      rooms: [
        { name: "Cave Entrance", says: "Scry 1.", next: ["Goblin Lair"], here: false },
        { name: "Goblin Lair", says: "Create a 1/1 Goblin.", next: ["Dark Pool"], here: true },
        { name: "Dark Pool", says: "Each opponent loses 1 life.", next: [], here: false },
      ],
    },
  ],
  dungeonsCompleted: ["Tomb of Annihilation"],
  states: [
    { kind: "hexproof", from: "Leyline of Sanctity", how: "while" },
    { kind: "cantLose", from: "Platinum Angel", how: "while" },
    { kind: "lifeCantChange", from: "Platinum Emperion", how: "while" },
    { kind: "speed", n: 2 },
    { kind: "extraLand", n: 1, from: "Dryad of the Ilysian Grove", how: "while" },
    { kind: "noMaxHand", from: "Reliquary Tower", how: "while" },
    { kind: "cantGainLife", from: "Erebos, God of the Dead", how: "while" },
    { kind: "cantCast", from: "Silence", how: "eot" },
    { kind: "cantCast", what: "creature", from: "Aether Storm", how: "while" },
    {
      kind: "cantCast",
      what: "some",
      from: "Drannith Magistrate",
      how: "while",
      says: "Your opponents can't cast spells from anywhere other than their hands.",
    },
    { kind: "castLimit", n: 1, from: "Rule of Law", how: "while" },
    { kind: "drawLimit", n: 1, from: "Narset, Parter of Veils", how: "while" },
    { kind: "cantPlayLands", from: "Aggressive Mining", how: "while" },
    { kind: "skipTurn", n: 2, from: "Eater of Days" },
    { kind: "skipStep", what: "untap", from: "Yosei, the Morning Star" },
    { kind: "handLimit", n: 4, from: "Gnat Miser", how: "while" },
    { kind: "extraTurn", n: 1, from: "Time Warp" },
    { kind: "preventAll", from: "Glacial Chasm", how: "while" },
    { kind: "preventAll", what: "combat", from: "Fog", how: "eot" },
  ],
  preventNext: 3,
  stickerSheets: [
    {
      name: "Eldrazi Guacamole Tightrope",
      stickers: [
        { kind: "name", word: "Tightrope", used: true },
        { kind: "name", word: "Guacamole" },
        { kind: "ability", says: "Flying", tickets: 2 },
        { kind: "pt", power: 4, toughness: 4, tickets: 3 },
      ],
    },
  ] as never,
};
const whoOf = () => plateWho(snapshot(), player(1), true);
function marksOf(me: Partial<SnapshotPlayer>) {
  const p = player(1, me);
  return plateMarks({
    player: p,
    who: whoOf(),
    poison: me.counters?.find((c) => c.name === "POISON")?.count ?? 0,
    prevent: me.preventNext ?? 0,
    emblems: [],
    curses: [],
    triggers: [],
  });
}

/** A plate's window, beside a plate standing at the stage's right edge. */
function WindowBesidePlate({
  height,
  render,
}: {
  height: number;
  render: (el: HTMLElement) => ReactNode;
}) {
  return (
    <ScreenStage height={height}>
      <div className="ct-note-at" style={{ right: 8, top: 10 }}>
        <WithAnchor anchor={<span />} render={render} />
      </div>
    </ScreenStage>
  );
}

/** Both plates in the game's own rail, on a table at this size. */
function PlateTable({
  focus,
  me = {},
  them = {},
  combat = null,
  battlefield = [],
  extra = {},
  castable,
}: {
  focus: string;
  me?: Partial<SnapshotPlayer>;
  them?: Partial<SnapshotPlayer>;
  combat?: CombatView | null;
  battlefield?: BoardCard[];
  /** More of the board the plate reads (a companion, your sideboard). */
  extra?: Partial<Snapshot>;
  /** Your commander's id, when it can be cast now. */
  castable?: string;
}) {
  const ctx = useCtx();
  const board = snapshot({
    seat: ctx.viewer,
    players: [player(1, me), player(2, them)],
    ...extra,
  });
  return (
    <NoLobby>
      <BoardStage
        focus={focus}
        height={420}
        battlefield={[...lands(), ...battlefield]}
        combat={combat}
        companions={companionSides(board)}
        rail={
          <RailOf
            board={board}
            question={
              castable
                ? {
                    ...PRIORITY,
                    onBoard: new Map([
                      [
                        castable,
                        [
                          {
                            actionId: "cast",
                            label: "Cast",
                            objectId: castable,
                            payable: true,
                            cost: null,
                          },
                        ],
                      ],
                    ]),
                  }
                : null
            }
          />
        }
      />
    </NoLobby>
  );
}

/** One of your commanders. */
const leader = (
  name: string,
  over: Partial<SnapshotCommander> & { dealt?: number } = {},
): SnapshotCommander => ({
  seat: 1,
  place: "command",
  card: snapCard(name.startsWith("Raffine") ? "card:61" : `card:${name}`, name),
  manaCost: "{W}{U}{B}",
  casts: 0,
  damage: over.dealt ? [{ seat: 2, dealt: over.dealt }] : [],
  ...over,
});

/** The other player's name and the line under it, at their plainest and their fullest. */
const FULL_PLATE: Partial<SnapshotPlayer> = {
  name: "Wandermaster",
  life: 104,
  thisTurn: {
    spells: 12,
    drawn: 5,
    landPlayed: true,
    lifeGained: 24,
    lifeLost: 3,
    attacked: true,
    leftBattlefield: true,
    crime: false,
  },
};
const PLAIN_PLATE: Partial<SnapshotPlayer> = {
  name: "Pat",
  thisTurn: {
    spells: 0,
    drawn: 0,
    landPlayed: false,
    lifeGained: 0,
    lifeLost: 0,
    attacked: false,
    leftBattlefield: false,
    crime: false,
  },
};
function NamePlate({
  full = false,
  bigger = false,
  word = null,
}: {
  full?: boolean;
  bigger?: boolean;
  /** The connection's pill, when it is down. */
  word?: string | null;
}) {
  const board = snapshot({
    players: [player(1), player(2, full ? FULL_PLATE : PLAIN_PLATE)],
  });
  return (
    <NoLobby>
      <div className={bigger ? "gs-screen ct-screen gs-bigger" : undefined}>
        <BoardStage
          focus=".gs-seat-opponent .gs-seat-who"
          height={260}
          battlefield={[]}
          rail={
            <RailOf
              board={board}
              seat={1}
              link={(seat) =>
                word && seat === 2 ? { word, ok: false, grey: true, glow: false } : null
              }
            />
          }
        />
      </div>
    </NoLobby>
  );
}
const NAME_CASES = [false, true].flatMap((bigger) =>
  [false, true].flatMap((full) =>
    [null, "Dropped", full ? "Away 12 min" : "Away 3 min"].map((word) => ({
      label: [
        full ? "fullest" : "plain",
        ...(word ? [word] : []),
        ...(bigger ? ["Bigger text"] : []),
      ].join(", "),
      draw: () => <NamePlate {...{ full, bigger, word }} />,
    })),
  ),
);

/** The turn between the plates, with this of the board. */
function Ladder({
  focus,
  over,
  watching,
}: {
  focus: string;
  over: Partial<Snapshot>;
  watching?: number;
}) {
  const ctx = useCtx();
  const board = {
    ...snapshot({ seat: ctx.viewer, players: [player(1), player(2)] }),
    ...over,
  };
  return (
    <NoLobby>
      <BoardStage
        focus={focus}
        height={420}
        battlefield={lands()}
        rail={<RailOf board={board} {...(watching ? { watching } : {})} />}
      />
    </NoLobby>
  );
}
/** Eon Hub's upkeep skipped this turn. */
const SKIPPED = {
  phase: "DRAW",
  skipped: [{ step: "UPKEEP", from: "Eon Hub", card: "card:81" }],
  battlefield: [snapCard("card:81", "Eon Hub")],
};

function RailOf({
  board,
  question = null,
  asking = null,
  countdown = null,
  cancel = null,
  discard = null,
  combat = null,
  ask = null,
  seat,
  link,
  watching,
}: {
  board: Snapshot;
  watching?: number;
  /** The viewer's seat, when not the seat switch's; and a plate's connection. */
  seat?: number;
  link?: NonNullable<Parameters<typeof Rail>[0]["link"]>;
  /** The combat act button (attack orange, block blue). */
  combat?: Parameters<typeof Rail>[0]["combat"];
  question?: Parameters<typeof Rail>[0]["question"];
  asking?: { seat: number | null } | null;
  countdown?: number | null;
  cancel?: Parameters<typeof Rail>[0]["cancel"];
  discard?: Parameters<typeof Rail>[0]["discard"];
  /** A window holds your choice: "Your move". */
  ask?: Parameters<typeof Rail>[0]["ask"];
}) {
  const ctx = useCtx();
  return (
    <Rail
      board={board}
      question={question}
      mySeat={seat ?? ctx.viewer}
      {...(link ? { link } : {})}
      {...(watching ? { watching } : {})}
      asking={asking}
      busy={false}
      onPick={() => {}}
      onPass={() => {}}
      combat={combat}
      cancel={cancel}
      onAnswer={() => {}}
      countdown={countdown}
      onResolveAll={() => {}}
      onView={() => {}}
      over={null}
      onLeave={() => {}}
      discard={discard}
      onDiscard={() => {}}
      ask={ask}
    />
  );
}

const PLATE: EntryDef[] = [
  {
    id: "plate-life-shield",
    name: "The life shield",
    what: "Your life in its shield on your plate; the gold ring on the shield of the player whose turn it is.",
    file: "battlefield/plate/Rail.tsx, battlefield/plate/SeatBlock.tsx",
    component: "<Rail> (SeatBlock, gs-life)",
    example: "Alice at 20, RudeLeft at 14",
    draw: () => <PlateTable focus=".gs-seat-viewer .gs-life" them={{ life: 14 }} />,
  },
  {
    id: "plate-attack-glow",
    name: "Attack the player: the shield's glow",
    what: "A player being attacked: the life shield glows in its own shape and breathes.",
    file: "battlefield/board/Board.tsx",
    component: "<Board combat> (bf-attacked-life)",
    example: "Hill Giant attacks the player",
    draw: (ctx) => (
      <PlateTable
        focus=".bf-attacked-life"
        battlefield={[
          tableCard("card:201", ctx.viewer === 1 ? 1 : 2, "Hill Giant", {
            power: 3,
            toughness: 3,
            attacking: true,
            tapped: true,
          }),
        ]}
        combat={{
          attackers: [{ id: "card:201", target: { player: ctx.viewer === 1 ? 2 : 1 } }],
          blocks: [],
        }}
      />
    ),
  },
  {
    id: "plate-marks",
    name: "A player's marks",
    what: "A row each, its own box, the number in a shaded end; violet hurts you, ice protects you, bone the rest. At most six rows, five while mana floats; the rest behind See all.",
    file: "battlefield/plate/PlateRows.tsx",
    component: "<PlateRows>",
    example: "poison, energy and the monarch, with mana floating",
    draw: () => (
      <PlateTable
        focus=".gs-seat-viewer .gs-marks"
        me={{
          counters: [
            { name: "POISON", count: 3 },
            { name: "ENERGY", count: 4 },
          ],
          designations: ["monarch"],
          manaPool: { R: 2, G: 1 },
        }}
      />
    ),
    states: [
      {
        label: "more than fit: See all",
        draw: () => <PlateTable focus=".gs-seat-viewer .gs-marks" me={EVERY_MARK} />,
      },
      ...marksOf(EVERY_MARK).map((mark) => ({
        label: mark.name,
        draw: () => (
          <Felt>
            <MarkTile mark={mark} />
          </Felt>
        ),
      })),
    ],
  },
  {
    id: "ladder-skipped",
    name: "A skipped step",
    what: "A step a card skipped this turn, hatched on the turn bar; pointing at it names the card.",
    file: "battlefield/plate/TurnBar.tsx",
    component: "<TurnBar> (skippedRows)",
    example: "Eon Hub: Upkeep skipped",
    draw: () => <Ladder focus=".gs-steps" over={SKIPPED} />,
  },
  {
    id: "ladder-extra-combat",
    name: "Extra combat next",
    what: "Another combat phase still waits this turn, said under the turn bar; how many, past one.",
    file: "battlefield/plate/TurnBar.tsx",
    component: "<TurnBar> (gs-more-combats)",
    example: "Relentless Assault",
    draw: () => <Ladder focus=".gs-ladder" over={{ phase: "COMBAT_DAMAGE", extraCombats: 1 }} />,
    states: [
      {
        label: "two, in a second game, watched",
        draw: () => (
          <Ladder
            focus=".gs-ladder"
            over={{ phase: "MAIN2", extraCombats: 2, gameEpoch: 2 }}
            watching={3}
          />
        ),
      },
    ],
  },
  {
    id: "plate-this-turn",
    name: "This turn, in words",
    what: "Specs 0103 and 0252: pointing at the counts under a name opens everything the game keeps of that player's turn; how many cards were drawn, never which.",
    file: "battlefield/board/thisTurn.tsx",
    component: "<ThisTurnCounts>",
    example: "a busy turn",
    draw: () => (
      <PlateTable focus=".gs-seat-viewer .gs-thisturn" me={{ thisTurn: FULL_PLATE.thisTurn }} />
    ),
  },
  {
    id: "plate-name",
    name: "A player's name and the line under it",
    what: "The This turn button under the name, or the connection's pill while the game waits for them; a long name shrinks and is never cut.",
    file: "battlefield/plate/Rail.tsx, battlefield/plate/SeatBlock.tsx",
    component: "<Rail> (SeatBlock, gs-seat-who)",
    example: "Pat",
    same: true,
    draw: () => <NamePlate />,
    states: NAME_CASES,
  },
  {
    id: "plate-zones",
    name: "Library, graveyard and exile tiles",
    what: "The piles in one row; the library a light violet edge and number when nearly empty (3 or fewer), the full violet when empty; never gold.",
    file: "battlefield/plate/Rail.tsx, battlefield/plate/SeatBlock.tsx",
    component: "<Rail> (SeatBlock, gs-zones)",
    example: "3 cards left in the library",
    draw: () => <PlateTable focus=".gs-seat-viewer .gs-zones" me={{ libraryCount: 3 }} />,
    states: [
      {
        label: "empty",
        draw: () => <PlateTable focus=".gs-seat-viewer .gs-zones" me={{ libraryCount: 0 }} />,
      },
    ],
  },
  {
    id: "plate-sideboard",
    name: "Your Sideboard tile",
    what: "Your own sideboard's count, the fourth pile beside your Library, Graveyard and Exile, on your plate only (the other player never sees it); a click opens it to look.",
    file: "battlefield/plate/Rail.tsx, battlefield/plate/SeatBlock.tsx",
    component: "<Rail> (SeatBlock, gs-zones)",
    example: "a sideboard of three",
    draw: () => (
      <PlateTable
        focus=".gs-seat-viewer .gs-zones"
        extra={{
          sideboard: [
            snapCard("card:71", "Lava Axe"),
            snapCard("card:72", "Flame Slash"),
            snapCard("card:73", "Lurrus of the Dream-Den"),
          ],
        }}
      />
    ),
  },
  {
    id: "plate-companion",
    name: "A companion waiting beside its plate",
    what: 'Spec 0215: a chosen companion waits face up beside its owner\'s plate, seen by both players; on your own, "Pay {3}" under it, and it glows gold while you can pay to put it into your hand.',
    file: "battlefield/plate/plateIcons.tsx, battlefield/plate/SeatBlock.tsx",
    component: "<CompanionCard> (SeatBlock)",
    example: "Lurrus of the Dream-Den, yours",
    draw: () => (
      <PlateTable
        focus=".gs-companion"
        extra={{
          companions: [
            snapCard("card:61", "Lurrus of the Dream-Den", { kind: "creature", owner: 1 }),
          ],
        }}
      />
    ),
  },
  {
    id: "plate-command",
    name: "The commander's box, ready to cast",
    what: "A red banner beside the plate, always there: who leads the deck, the cost to cast it with the 2 extra mana of each cast before ringed in gold, and the combat damage it dealt each player. Gold while it can be cast.",
    file: "battlefield/plate/CommanderBox.tsx, battlefield/plate/commander.css",
    component: "<CommanderBox> (SeatBlock)",
    example: "Raffine, cast once before, has dealt 9 to Pat",
    draw: () => (
      <PlateTable
        focus=".gs-command"
        castable="card:61"
        extra={{ commanders: [leader("Raffine, Scheming Seer", { casts: 1, dealt: 9 })] }}
      />
    ),
  },
  {
    id: "plate-command-away",
    name: "The commander's box, its card away",
    what: "The box stays when the card goes: dimmed, with where it is and how often it was cast. The bar turns red from 16 damage.",
    file: "battlefield/plate/CommanderBox.tsx, battlefield/plate/commander.css",
    component: "<CommanderBox> (SeatBlock)",
    example: "Raffine on the battlefield, has dealt 18 to Pat",
    draw: () => (
      <PlateTable
        focus=".gs-command"
        extra={{
          commanders: [
            leader("Raffine, Scheming Seer", { place: "battlefield", casts: 2, dealt: 18 }),
          ],
        }}
      />
    ),
  },
  {
    id: "plate-command-partners",
    name: "The commander's box, two partners",
    what: "Two partners share one wider box, each with its own cost and its own damage.",
    file: "battlefield/plate/CommanderBox.tsx, battlefield/plate/commander.css",
    component: "<CommanderBox> (SeatBlock)",
    example: "Tymna the Weaver and Thrasios, Triton Hero",
    draw: () => (
      <PlateTable
        focus=".gs-command"
        extra={{
          commanders: [
            leader("Tymna the Weaver", { manaCost: "{1}{W}{B}", dealt: 6 }),
            leader("Thrasios, Triton Hero", { manaCost: "{G}{U}", casts: 1 }),
          ],
        }}
      />
    ),
  },
  {
    id: "plate-command-companion",
    name: "The commander's box, and a companion",
    what: "A companion waits on the left of the box, never under it: the table keeps clear of both.",
    file: "battlefield/plate/SeatBlock.tsx, battlefield/windows/stickers.css",
    component: "<CompanionCard>, <CommanderBox> (SeatBlock)",
    example: "Tymna and Thrasios, with Lurrus waiting",
    draw: () => (
      <PlateTable
        focus=".gs-companion"
        extra={{
          companions: [
            snapCard("card:62", "Lurrus of the Dream-Den", { kind: "creature", owner: 1 }),
          ],
          commanders: [
            leader("Tymna the Weaver", { manaCost: "{1}{W}{B}", dealt: 6 }),
            leader("Thrasios, Triton Hero", { manaCost: "{G}{U}", casts: 1 }),
          ],
        }}
      />
    ),
  },
];

// ------------------------------------------------------- 9. buttons and act bar

/**
 * The Discard act on the rail at the rail's scale, as the game draws it (and the
 * other act entries, on their table): 259 x 70 at 1920.
 */
function DiscardStage({ children }: { children: ReactNode }) {
  const ctx = useCtx();
  const rail = ctx.g.height / 900;
  return (
    <ScreenStage height={Math.ceil(92 * rail)}>
      <div
        className="gs-rail ct-rail ct-rail-act"
        style={{ ["--rail-scale" as string]: String(rail) }}
      >
        {children}
      </div>
    </ScreenStage>
  );
}

function ActTable(props: Omit<Parameters<typeof RailOf>[0], "board"> & { stack?: number }) {
  const ctx = useCtx();
  const { stack = 0, ...rest } = props;
  const board = snapshot({
    seat: ctx.viewer,
    activeSeat: ctx.viewer,
    prioritySeat: ctx.viewer,
    stack: stack ? [stackEntry("stack:1", "Lightning Bolt", ctx.viewer)] : [],
  });
  return (
    <NoLobby>
      <BoardStage
        focus=".gs-act, .gs-waiting"
        height={300}
        battlefield={lands()}
        rail={<RailOf board={board} {...rest} />}
      />
    </NoLobby>
  );
}

const PRIORITY = {
  context: "priority",
  onBoard: new Map(),
  listed: [],
  canPass: true,
  cancel: null,
  chosen: [],
} as unknown as NonNullable<Parameters<typeof Rail>[0]["question"]>;

const COINS = [
  "next",
  "end",
  "resolve",
  "sword",
  "shield",
  "cancel",
  "wait",
  "flag",
  "ask",
  "leave",
  "pause",
  "play",
] as const;

/** The combat act button while choosing attackers, or blockers. */
function combatAct(kind: "declareAttackers" | "declareBlockers") {
  const attack = kind === "declareAttackers";
  return {
    kind,
    word: attack ? "Attack with 2" : "Block with one",
    sub: attack ? "5 power" : "2 power gets through",
    note: attack
      ? "Choose more, or click one to take it back."
      : "2 power still gets through. Choose more, or click a blocker to take it back.",
    onAll: null,
    marked: 0,
    canPass: true,
    notice: null,
  };
}

const BUTTONS: EntryDef[] = [
  {
    id: "act-pass",
    name: "The act button: pass",
    what: 'Your move: what passing does next, in words, with its coin ("To combat", "Resolve").',
    file: "battlefield/plate/Rail.tsx",
    component: "<Rail> (gs-act)",
    example: "your main phase, nothing on the stack",
    draw: () => <ActTable question={PRIORITY} />,
  },
  {
    id: "act-countdown",
    name: "The act button: the countdown",
    what: "Your own spell on top: it resolves when the ring runs out; click to resolve now.",
    file: "battlefield/plate/Rail.tsx",
    component: "<Rail> (gs-act-window)",
    example: "Lightning Bolt, 3 seconds",
    draw: () => <ActTable question={PRIORITY} countdown={3} stack={1} />,
  },
  {
    id: "act-waiting",
    name: "The act bar: their move",
    what: "Nothing asked of you: whose move it is, in plain letters.",
    file: "battlefield/plate/Rail.tsx",
    component: "<Rail> (gs-waiting)",
    example: "RudeLeft's move",
    draw: (ctx) => <ActTable asking={{ seat: ctx.viewer === 1 ? 2 : 1 }} />,
  },
  {
    id: "act-your-move",
    name: "The act bar: your move",
    what: "A window holds your choice: whose move it is and what the window asks, quiet.",
    file: "battlefield/plate/Rail.tsx",
    component: "<Rail ask> (gs-waiting)",
    example: "Your move / Keep this hand?",
    draw: () => (
      <ActTable
        question={{ ...PRIORITY, context: "choose" }}
        ask={{ sub: "Keep this hand?", note: "Keep this hand? Choose in the window." }}
      />
    ),
  },
  {
    id: "act-cancel",
    name: "The act button: cancel",
    what: "Backing out where it is legal: Cancel, with what it undoes.",
    file: "battlefield/plate/Rail.tsx",
    component: "<Rail> (cancel)",
    example: "Cancel Lightning Bolt",
    draw: () => (
      <ActTable
        cancel={{
          word: "Cancel",
          of: "Lightning Bolt",
          sub: "It goes back to your hand. Nothing is spent.",
          act: { word: "Cancel", sub: "Back to your hand (Esc)" },
          kind: "applyManaToCost",
          answer: null,
        }}
      />
    ),
  },
  {
    id: "act-discard",
    name: "The Discard act",
    what: "Discarding to hand size: the violet Discard act.",
    file: "battlefield/plate/quietActs.tsx",
    component: "<DiscardAct>",
    example: "discard two",
    same: true,
    draw: () => (
      <DiscardStage>
        <DiscardAct
          discard={{
            word: "Discard 2 cards",
            sub: "Or choose another",
            note: "Discard 2 cards, or choose another card.",
            ready: true,
          }}
          busy={false}
          onDiscard={() => {}}
        />
      </DiscardStage>
    ),
    states: [
      {
        label: "not ready",
        draw: () => (
          <DiscardStage>
            <DiscardAct
              discard={{
                word: "Discard 2",
                sub: "Choose 2 cards",
                note: "Choose 2 cards in your hand.",
                ready: false,
              }}
              busy={false}
            />
          </DiscardStage>
        ),
      },
    ],
  },
  {
    id: "act-combat",
    name: "The act button in combat",
    what: "Choosing attackers: attack orange, the dark sword. Choosing blockers: block blue, the light shield. Never red.",
    file: "battlefield/plate/Rail.tsx",
    component: "<Rail combat> (gs-act-combat gs-act-attack / gs-act-block)",
    example: "attack with two",
    draw: () => <ActTable combat={combatAct("declareAttackers")} />,
    states: [
      {
        label: "choosing blockers",
        draw: () => <ActTable combat={combatAct("declareBlockers")} />,
      },
    ],
  },
  {
    id: "act-coins",
    name: "The act button's coins",
    what: "The coin's emblem says what the button does.",
    file: "battlefield/plate/plateIcons.tsx",
    component: "<Coin>",
    example: "every emblem",
    same: true,
    draw: () => (
      <ScreenStage height={90}>
        <div className="ct-coins">
          {COINS.map((c) => (
            <span key={c} className="ct-coin">
              <Coin emblem={c} />
              <small>{c}</small>
            </span>
          ))}
        </div>
      </ScreenStage>
    ),
  },
  {
    id: "btn-window-quiet",
    name: "A window's second button",
    what: 'The second (outlined) button beside the gold one ("Pass", "Don\'t …").',
    file: "battlefield/windows/questionParts.tsx",
    component: "<PassButton>",
    example: "Pass",
    same: true,
    draw: () => (
      <ScreenStage height={80}>
        <div className="ct-buttons">
          <PassButton word="Pass" busy={false} onPass={() => {}} />
          <PassButton word="Don't sacrifice" busy={true} onPass={() => {}} />
        </div>
      </ScreenStage>
    ),
  },
  {
    id: "btn-done-count",
    name: "The gold button with its count",
    what: 'The window\'s main gold button: Done "3 of 3"; unavailable until enough are chosen.',
    file: "battlefield/windows/TriggerWindows.tsx",
    component: "<OrderTray> (gs-win-btn-main)",
    example: "three triggers",
    same: true,
    draw: (ctx) => orderWindow(ctx, ".gs-win-btn-main"),
  },
  {
    id: "btn-peek",
    name: "Peek",
    what: "Hold to fade every window and see the battlefield (or hold Space).",
    file: "battlefield/windows/GameWindow.tsx",
    component: "<PeekButton>",
    example: "Peek",
    same: true,
    draw: () => (
      <ScreenStage height={80}>
        <div className="ct-buttons">
          <PeekButton />
        </div>
      </ScreenStage>
    ),
  },
  {
    id: "btn-close",
    name: "CLOSE and the one close mark",
    what: "The one close mark; a report window closes only with CLOSE.",
    file: "battlefield/windows/CloseMark.tsx",
    component: "<CloseMark>",
    example: "the mark in a window button",
    same: true,
    draw: () => (
      <ScreenStage height={80}>
        <div className="ct-buttons">
          <button type="button" className="gs-win-btn">
            <CloseMark />
          </button>
        </div>
      </ScreenStage>
    ),
  },
];

/** The game's own page button family, as base.css draws it on every page. */
function PageButtons({ small = false }: { small?: boolean }) {
  const sm = small ? " pa-btn-sm" : "";
  return (
    <ScreenStage height={80}>
      <div className="ct-buttons">
        <button type="button" className={`pa-btn pa-btn-main${sm}`}>
          Open a room
        </button>
        <button type="button" className={`pa-btn pa-btn-second${sm}`}>
          Invite
        </button>
        <button type="button" className={`pa-btn${sm}`}>
          Sign out
        </button>
      </div>
    </ScreenStage>
  );
}

BUTTONS.push(
  {
    id: "btn-chat",
    name: "The game chat's buttons",
    what: "The chat's buttons are the game's set: Send the main gold, the others outlined.",
    file: "lobby/LobbyChat.tsx",
    component: '<ChatPanel look="game">',
    example: "the empty game chat with Close",
    same: true,
    draw: () => (
      <ScreenStage height={170} width={420}>
        <ChatPanel
          lobby={EMPTY_LOBBY}
          me={null}
          lines={[]}
          title="Game chat"
          className="gs-chat-panel"
          look="game"
          onSay={() => {}}
          onReact={() => {}}
          onClose={() => {}}
        />
      </ScreenStage>
    ),
  },
  {
    id: "btn-page",
    name: "The page buttons",
    what: "Every page's buttons in the game's look: its gold, 8 px corners, the white ring, the outlined second; the pages' own 40 px and 32 px sizes.",
    file: "shell/base.css",
    component: "pa-btn, pa-btn-main, pa-btn-second, pa-btn-sm",
    example: "Open a room, Invite, Sign out",
    same: true,
    draw: () => <PageButtons />,
    states: [{ label: "small (32 px)", draw: () => <PageButtons small /> }],
  },
);

// ------------------------------------------------------------------ 10. words

const SENTENCES: readonly [string, string][] = [
  ["a card that can't act now", NOTHING_NOW],
  ["the other player's turn", WAIT_YOUR_TURN],
  ["nothing can answer the stack", RESTING_WORDS],
  ["the attack-all button", ATTACK_ALL_WORDS],
  ["a choice with no words", NO_LABEL],
  ["a spectator's page loading", SPECTATE_LOADING_WORDS],
];

const WORDS: EntryDef[] = [
  {
    id: "words-list",
    name: "The word list",
    what: '"Choose" for every decision, "battlefield" for the zone, names never "Seat N", straight apostrophes, one middle dot. The retired words are ci/look/check-words.mjs RULES.',
    file: "battlefield/casting/choosing.ts, battlefield/plate/stops.ts, battlefield/GameScreen.tsx, battlefield/windows/questionWords.ts",
    component: "the fixed sentences",
    example: "every fixed sentence, read from the code",
    same: true,
    draw: () => (
      <dl className="ct-words">
        {SENTENCES.map(([when, said]) => (
          <div key={when}>
            <dt>{when}</dt>
            <dd>{said}</dd>
          </div>
        ))}
      </dl>
    ),
  },
];

// --------------------------------------------------------------- the families

export const FAMILIES: readonly FamilyDef[] = [
  {
    fid: "colours",
    name: "Colours and tokens",
    blurb: "The one named colour list: meanings first, then the palette.",
    entries: COLOURS,
  },
  {
    fid: "layers",
    name: "Layers",
    blurb: "The layer list bottom to top, each at its real z-index; the key owners.",
    entries: LAYERS,
  },
  {
    fid: "sigils",
    name: "Sigils",
    blurb: "Every sigil, card tile and full tile; the column, the strip, haste and the note.",
    entries: SIGILS_FAMILY,
  },
  {
    fid: "card-marks",
    name: "Card marks and badges",
    blurb: 'Counters, damage, the given "+", gems, pay signs and the glows.',
    entries: MARKS,
  },
  {
    fid: "arrows",
    name: "Arrows and pointers",
    blurb: "Attack arrow, block tether, target pointer and aim beam.",
    entries: ARROWS,
  },
  {
    fid: "windows",
    name: "Windows",
    blurb: "Question windows, the report column, the close-up and the notes.",
    entries: WINDOWS,
  },
  {
    fid: "stack",
    name: "Stack",
    blurb: "Stack cards, the strip, the fold, the Next label, the casting card.",
    entries: STACK,
  },
  {
    fid: "player-plate",
    name: "Player plate",
    blurb: "The life shield and its glow, player sigils, poison, prevent, the tiles.",
    entries: PLATE,
  },
  {
    fid: "buttons",
    name: "Buttons and act bar",
    blurb: "The act button's states and coins, the Discard act, window buttons, Peek, CLOSE.",
    entries: BUTTONS,
  },
  {
    fid: "words",
    name: "Words",
    blurb: "The word list and the fixed sentences the screen uses.",
    entries: WORDS,
  },
];
