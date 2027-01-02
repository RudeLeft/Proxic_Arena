// The game screen's colours: ONE named list (the owner's choice). Every colour on the game screen is a
// name from here: the style sheets read them as CSS custom properties
// (`--c-<name>`, and `--c-<name>-rgb` for a see-through use:
// `rgb(var(--c-gold-82-rgb) / 40%)`) from colours.css, which
// `node ci/look/check-colours.mjs --write-css` writes from this list (styles.css
// reads it, so it is there at the first paint); the code reads `COLOUR` and `tint()`. A
// colour written any other way under frontend/src/battlefield, in the report
// dialog, the hourglass or the page sheets fails the build (ci/look/check-colours.mjs,
// AGENTS UI-010).
//
// Two kinds of name, one list:
// - MEANINGS (first): one colour, one meaning (the owner's choice). Gold: you can
//   click or choose it. Orange: attack and damage. Blue: block. Dark red:
//     the other player's (the owner's choice). Dark violet: something you lose (the
//     owner's choice). Green: gains and growth. Ice: protection. White ring + dark
//     halo: keyboard focus only. Plus the one window family (the owner's choice), the
//     one button set and the one number bubble.
//     - THE PALETTE (after): every other colour the screen draws -- shadows,
//   felt, card frames, mana, medallions, glows -- named by family and
//     lightness (CIE L*, 0 black to 100 white): `slate7` is a very dark
//     slate, `gold82` a light gold. Colours a player cannot tell apart
//     (a CIE76 difference under 3) share one name; the other members are
//     listed beside it.
//
// Families: black, white, grey (no hue), slate (grey-blue), moss (grey-green),
// sand (grey-gold), rose (grey-red), mauve (grey-violet), and the full hues
// red, orange, gold, yellow, green, teal, blue, violet, pink. A new colour
// needs a name here first; reuse a meaning when the job is one.
export const COLOUR = Object.freeze({
  // ---- MEANINGS. A meaning may share its value with a
  // palette colour below; where the job is the meaning, use the meaning.

  /** Gold: you can click or choose it -- choosable and playable cards, your aim, "Your turn", the step now. */
  gold: "#f2c46a",
  /** The gold of words and lines that say "yours to answer": the WHO line, a second button, a window's inner line. */
  goldLine: "#d9b26a",
  /** The small words that stay in the background: steps that have passed, a plate's zero counts, the
   *  waiting button's second line, the play log's steps (the owner's choice). The
   *  smallest lift that reads: at least 4.5:1 on the lightest ground behind them (look.test.ts). */
  quiet: "#7d8aa0",
  /** The commander's box: red velvet under its gold edge, top to bottom (the owner's choice). */
  velvetTop: "#5d1420",
  velvetBottom: "#3a0c15",
  /** The act button's edge. */
  goldEdge: "#e0a44a",
  /** The main button: a gold gradient, top to bottom, dark figures. */
  mainTop: "#e6c27a",
  mainBottom: "#c89a4c",
  mainEdge: "#f0d49a",
  mainInk: "#1a1206",
  /** Orange: attack and damage -- the blade, the attacker's glow, the attacked life circle. */
  attack: "#ff6a2a",
  attackGlow: "#ff5a1f",
  attackInk: "#1a0a02",
  /** Blue: block -- the block arrow, the blocker's glow. Nothing else. */
  block: "#3aa8ff",
  /** Dark red: the other player's (the owner's choice) -- their beams and aim, the target pointer
   *  on what they aim at, their stack card's edge, the ring while they choose, their source lit on
   *  the table. Edges and marks only: every WORD in their colour is `theirsText`, a lighter red:
   *  6.5:1 on `window`, and 4.6:1 on the stack strip's see-through aim band even over a white card
   *  (at least 4.5:1, look.test.ts; #e8605a falls to 3.7:1 there). `theirsRing` is
   *  the metal of their target corners. */
  theirs: "#a81c1c",
  theirsText: "#f47870",
  theirsRing: "#e8605a",
  /** The other players of a game of 3 or 4, one each all game (the owner's choice): none of them
   *  the red of a target, the orange of an attack or the blue of a block. You are gold. */
  player1: "#35cdb9",
  player2: "#b287ff",
  player3: "#ff73a6",
  /** Dark violet: something you lose (the owner's choice) -- picked to discard or sacrifice, the
   *  Discard act button, an empty library, the lose-group sigil rims. As words on a dark window,
   *  `loseText` (6.5:1 on `window`; at least 4.8:1, look.test.ts). */
  lose: "#6a2aa8",
  loseText: "#b48ae6",
  /** Green: gains and growth -- life gained, +1/+1, power and toughness up, a player back. */
  gain: "#7be08a",
  /** Ice: protection -- shield, ward, prevented damage, phased out. */
  ice: "#bfe3ff",
  /** Sigils (the owner's choice): rims by group -- ice, orange (attack), violet
   *  (lose; the owner's choice), and bone for everything else, never gold -- on one dark square, in one light ink. */
  bone: "#d8ccb0",
  sigil: "#161b20",
  sigilInk: "#f3efe4",
  /** The "…" of folded sigils: a dark round with a light edge (the approved sheet). */
  sigilMore: "#232a32",
  sigilMoreEdge: "#cfd6de",
  /** The owner's choice: the sigil tile: a silver metal frame (its rim light
   *  is the group's colour, above), a dark slate face, a raised ivory emblem (white to `sigilInk`
   *  to `sigilIvoryLow`) with dark cuts. Never gold, never theirs. */
  sigilIvoryLow: "#c8bea6",
  sigilCut: "#18212e",
  sigilMetal: "#cdc7ba",
  sigilMetalMid: "#77746e",
  sigilMetalLow: "#2e3034",
  sigilMetalEdge: "#a39e93",
  sigilBevel: "#3e4044",
  sigilFaceHi: "#2a3b52",
  sigilFace: "#142031",
  sigilFaceLow: "#0a111b",
  sigilEmbossLow: "#5e5340",
  /** The owner's choice: the attacking sword and the blocking shield, steel with orange or blue enamel. */
  steel: "#c3ccd6",
  steelMid: "#7c8896",
  steelLow: "#454f5c",
  enamelOrangeHi: "#ffa35c",
  enamelOrange: "#d8430f",
  enamelOrangeLow: "#4a1002",
  enamelBlueHi: "#6cc4ff",
  enamelBlue: "#2580de",
  enamelBlueLow: "#0c3f86",
  /** Keyboard focus only: a white ring with a dark halo, never colour alone. */
  focus: "#ffffff",
  focusHalo: "#000000",
  /** The one number bubble: light, dark figures, a ring of the table round it. */
  bubble: "#e9eee8",
  bubbleInk: "#101512",
  bubbleRing: "#0e1512",
  /** Hover: a light edge, not gold (gold is "you can choose it"). */
  hover: "#c6cfca",
  /** The one window family (the owner's choice): today's green question window. */
  window: "#121a17",
  windowEdge: "#3a4a42",
  windowInk: "#e3e8e4",
  windowTitle: "#f1efe6",
  windowBody: "#c6cfca",
  windowMuted: "#8d9a92",
  /** A control inside a window (chip, option, step): a raised green. */
  windowRaised: "#1b2420",
  /** Unavailable: a dim word and edge, never a faded gold. */
  offInk: "#6f7a74",
  offEdge: "#2e3a34",
  /** Paying a cost from your hand (the pay sign and edge): teal, a colour with no other meaning
   *  (it borrowed the block blue). */
  payHand: "#4fc9c0",

  // ---- THE PALETTE: every other colour, by family and lightness.
  black: "#000000", // also #040608 #030508 #050505
  navy2: "#03061a",
  mauve3: "#0d0a16",
  moss3: "#0a0e0c", // also #0b0f0d #050807 #0b100e #0d1311 #111111 #161210 #05070a
  blue10: "#141446",
  blue12: "#152130", // also #17202e #1b2230
  blue20: "#1d2f52",
  blue21: "#282878",
  blue33: "#3b4a8a",
  blue41: "#4a55c8", // also #4752c4
  blue42: "#465ac8",
  blue43: "#0e68ab",
  blue45: "#3a6ea8",
  blue50: "#3a78c8", // also #3b7fd0
  blue57: "#3b8fd6",
  blue58: "#3b8ee8",
  blue59: "#6a8cd6",
  blue69: "#a99bff", // also #a89cff
  blue69b: "#6aaee8",
  blue72: "#8fb3e8",
  blue72b: "#8fb0ff",
  blue74: "#7cbcff",
  blue77: "#6cc6ff",
  blue78: "#8cc6ff", // also #8fc6ff
  blue79: "#9fc4ff",
  blue80: "#9ccbff",
  blue82b: "#9fd0ff", // also #aad2ff
  blue84: "#c9d0ff", // also #c8d4ff #c9ccff
  blue90: "#d9e2f0",
  blue90b: "#cfe6ff", // also #c8e6ff
  blue94: "#dff0ff",
  blue95: "#eef0ff", // also #eef2ff
  blue96: "#eaf4ff", // also #e4f5ff #e6f2ff #e6f3ff #e6f4ff #e8f4ff
  gold6: "#1a1206", // also #16110a #1d1408 #1b1710 #1c160a #1b1610 #1f140c #1a1208 #1a1408 #1b1408 #1d170e
  gold19: "#3a2c12", // also #3a2a10
  gold25: "#4a3a1e", // also #4a3a22
  gold28: "#5a3c0c", // also #5a3a08
  gold29: "#5c4016",
  gold34: "#6b4a10",
  gold38: "#7a5210",
  gold44: "#8a5f22",
  gold47: "#8a6a2a", // also #8a6d2c
  gold47b: "#8a6a3a", // also #8a6d3b
  gold49: "#9a6a18",
  gold50: "#8a7440",
  gold53: "#a8730f", // also #b07a1c
  gold56: "#a7814a",
  gold60: "#c08530",
  gold64: "#c8922c",
  gold65: "#d8901a",
  gold66: "#c9973f",
  gold66b: "#c79a4c",
  gold66c: "#c99a3a",
  gold68: "#d99a35",
  gold69: "#c9a35a",
  gold69b: "#c9a46a",
  gold70: "#d4a447", // also #d6a44b
  gold72: "#d2aa5a", // also #d2a557
  gold74: "#f0a830",
  gold75b: "#e2b04a",
  gold75d: "#e3b23c",
  gold77: "#e9b54a",
  gold77b: "#e0b860",
  gold79: "#e6bd6c", // also #e7bf6d #e8c172
  gold80b: "#e9c27a",
  gold80c: "#e8c547",
  gold81: "#e9c46a",
  gold81b: "#f4c25e", // also #f0be5a
  gold82b: "#f0c869",
  gold83: "#f2c95c",
  gold84: "#ffc864",
  gold84b: "#ffc86e",
  gold85: "#f6cf7f",
  gold85b: "#ffcd6e",
  gold86: "#f2d48a", // also #f0cf84 #f8dc90 #f2d58f #f6d68a
  gold86b: "#f0d49a", // also #f3d79c #e9d39a #f0d29a #f0d79a
  gold86c: "#ffd27a",
  gold86d: "#ffd36b", // also #ffd06a #ffd36a
  gold87: "#ffd678", // also #ffd77a
  gold88b: "#f1d9ad",
  gold88c: "#ffd98a", // also #ffdc8c
  gold88d: "#e8dfb0",
  gold88e: "#f0dcb6",
  gold89: "#ffdc96",
  gold90: "#ece2c4", // also #f2e6c8 #f3e3c3 #eee2c4 #f3e4c8
  gold90b: "#ffe08a",
  gold91: "#ffe2a0", // also #fbe0a0 #ffe6a0 #fbe3a0 #ffe3a0 #ffe2a3
  gold91b: "#ffe39a", // also #ffe8a0
  gold91c: "#f2e6b0", // also #f6e7b0
  gold91d: "#ffe58a",
  gold92: "#f8e7b9",
  gold92b: "#ffe6b4",
  gold92c: "#ffe7a8", // also #ffe7a3
  gold93: "#f4ecd0", // also #f8f2d6
  gold94: "#ffecb4", // also #fbe7ad #ffe7b0 #ffe8b0 #fff2b8 #fff1b8
  gold95: "#fff0b0",
  gold96: "#fff3c4", // also #fff1c6 #fff3c8 #fff0c0 #fff1c0 #fff6c8
  gold96b: "#fff3cc", // also #fff6d0 #fff3c9 #fff3cf #fff3d0 #fff4d0
  gold96c: "#fff4d6", // also #fff6d8 #fff1d0 #fff6d6 #fff6dc #fff8d8
  gold98: "#fffaf0", // also #fbf8f1 #fffaeb #fffdf2
  green36: "#2c5e37",
  green39: "#1f6a2a",
  green40: "#2d6a3c",
  green42: "#00733e",
  green46: "#3f7a32",
  green51: "#3f8a44",
  green52: "#2f8f3a",
  green57: "#3c9a4c",
  green61: "#2aa84a",
  green69: "#4fbf6a", // also #56c271
  green75: "#6fcf3a",
  green75b: "#5fcf8a", // also #5fd08e #5fd38a
  green76: "#8cc896",
  green80: "#72dc7e",
  green80b: "#8fd8a0",
  green83: "#6ee678",
  green83b: "#9fe05a",
  green83c: "#8fe0ae",
  green86: "#86ec9a",
  green86b: "#b9e3a8",
  green86c: "#a8e6b5",
  green90: "#bff0c0",
  green94: "#d8f5de",
  green96: "#d9ffd0",
  green98: "#eaffde",
  green98b: "#e8ffeb",
  grey11: "#1d1d1d", // also #1c1a1c #1c1c1c
  grey29: "#444444",
  grey37: "#4a5a52", // also #4f5a55
  grey43: "#5d6863", // also #5a6560
  grey48: "#6b7480", // also #6c7686 #6f7782 #6f7884 #6b727d #6d7682 #6f767f
  grey50: "#6b7a72", // also #6d7a72
  grey54: "#7a828d", // also #7b8792 #7d8794
  grey57: "#7f8c85",
  grey59: "#8a8f98", // also #8d939b #8a929c
  grey62: "#8d9a92",
  grey62b: "#8f98a3", // also #8f96a0 #8f98a4
  grey64: "#9a9aa6",
  grey66: "#95a39b", // also #9aa79f #9aa59f
  grey66b: "#a69f9d",
  grey70: "#9fb0a7", // also #9fb0a8 #9fb0a6
  grey71: "#b4ada4", // also #b9b3a8
  grey72: "#aab4b0", // also #aab4ae
  grey78: "#b9c2bd", // also #b9c4bd
  grey82: "#c6cfca", // also #c9d2cc #c4ccc8
  grey92: "#e3e8e4", // also #e9eee8 #e6e6e6
  grey94: "#eeeeee",
  mauve7: "#17131f",
  mauve8: "#1a1626",
  walkerBar: "#1d1930",
  mauve16: "#2a2240",
  walkerFrame: "#3a3350",
  mauve28: "#4a3f52",
  mauve30: "#4d4166",
  mauve36: "#5a4a88",
  mauve37: "#6a4791",
  walkerText: "#d6cfe2",
  moss8: "#0f1a10", // also #0f1a0c #141a10 #0f1d15
  moss8b: "#121a17", // also #0e1512 #121614 #121916 #151d19 #0f1612 #121915 #131a17 #121b16
  moss12: "#16211a", // also #132019 #18201b #152019
  moss13: "#12261a", // also #17251b
  moss13b: "#1b2420", // also #1c2622 #1f2a25
  moss16: "#1f2b26", // also #1f2a22
  creatureFrame: "#243327",
  moss20b: "#26332d", // also #2c3430 #2a3631
  landFrame: "#2c4433",
  moss27: "#33433b", // also #34403b
  moss30: "#3a4a42",
  moss67: "#67b36b",
  moss83: "#c6d4c3",
  moss86: "#cfd8d2", // also #d5dcd8 #d6dcd8
  landText: "#cfe0cc",
  orange13: "#2a1f14", // also #2a2216 #2c1f15 #2e2119
  orange14: "#3a1a08",
  orange18: "#3a2a18", // also #3a2a1c
  orange34: "#6a4a2a", // also #6b4a2e
  orange36: "#6b5130", // also #6b5330
  orange42: "#a04822",
  orange45: "#94601c",
  orange55: "#c86a3a",
  orange66: "#ff7a3d", // also #ff783c #ff7a3a #ff7a3c
  orange67: "#e0905a",
  orange71: "#e0a07a",
  orange72: "#ff9646",
  orange74: "#e8a87c",
  orange77: "#d9b99a",
  orange78: "#f0b4a0",
  orange79: "#ffb08a",
  orange91: "#ffe1c4",
  orange93: "#ffe6db",
  orange96: "#fff1e0", // also #f8f0e2 #fff3df #fff3e0
  red12: "#3a1414", // also #3a1612 #3a1714
  red29: "#7a2a2a",
  red43: "#a93a30", // also #962822
  red45: "#d01a1a",
  red45b: "#a05449",
  red46: "#d3202a",
  red46b: "#d8162b",
  red47: "#c2453b", // also #c0443a
  red49b: "#d0452a",
  red49c: "#c2532f",
  red52: "#e63f27",
  red53: "#d0574a", // also #d0574c
  red56: "#e05a4a", // also #e5594e
  red57: "#ff3c28", // also #ff3a24
  red58: "#ff4a3a",
  red61: "#ff5a3c",
  red64b: "#ff6b5e",
  red71: "#ff8e6a",
  red78: "#f0b2a8", // also #ffc4b8
  red80: "#ffb4a8", // also #ffb3a8
  red85: "#f4cdc6", // also #f2c9c2
  red88b: "#ffd2c4",
  red90: "#ffd9d4",
  rose11: "#2a1a18",
  rose35: "#6a4a4a",
  sand5: "#141008", // also #14110d #14120e #17110a
  sand9: "#1d1a16", // also #211d16 #1a1812 #1d1b16
  sand10: "#1f1b0b", // also #231f14
  sand13: "#2a210f", // also #2a2210 #2a2214 #2b2214
  sand21: "#3f2e22",
  sand30: "#5b4232",
  sand39: "#6b5b36",
  sand46: "#7a6a4c", // also #7a6a50
  sand53: "#9c7656",
  sand59: "#a58a52", // also #a88a52
  sand69: "#c4a385",
  sand77: "#c7bea8", // also #c8c2b0
  sand81: "#cfc9be",
  sand85: "#d8d3c8",
  sand88: "#e2dccd",
  sand91: "#e9e4da", // also #e8e2d4 #f0e9dc
  slate4: "#0b0f14", // also #0c1015 #0e1218 #070a0e #0a0d12 #0a0e12 #0b0912 #0a0d11 #0b0e12 #0d1014 #0c1016 #0d1117 #0d1118 #0e1216
  slate7: "#11161d", // also #141a22 #10161b #0d1620 #0f151b #10151b #121a22 #151b22 #0f141a #0f141b #11151c #121820 #121821 #131922
  slate7b: "#0e1622", // also #0f1a26 #101a26 #121822 #121620
  slate12: "#1b2129", // also #161d26 #1c232c #171d26 #1a2029 #1d232b #161c26 #17202b #1a212a #1a212b #1b222c
  slate15: "#1d2633", // also #1f2a36 #1b2330 #1b2430 #1c2430 #1d2530
  slate18: "#262d36", // also #2a323d #2a323c #1f2a33 #20282f #232b35 #232b36 #2a2f36 #222a35 #222b36
  slate23: "#2f3742", // also #2a333c #2b343c #2a3340 #2b333f #2c3746 #33383f #2f3946 #2e3a44 #333b45
  artifactFrame: "#2f4157",
  slate28: "#39424f", // also #34414c #3a4350 #3a4452 #3a4656
  slate31: "#3e4a55", // also #3c4856
  slate35: "#4a5462", // also #4b5563 #4c545f #4c5563
  slate40: "#55606a", // also #56606c #59616c #5c626a
  slate42: "#5c6472", // also #5a6672 #5f6670 #5d6470
  slate57: "#7d8aa0",
  slate63: "#8b9aab",
  slate66: "#9aa2ad", // also #9aa7b2 #9aa3ad #9da3ab #98a1ad #9aa1ab #9aa1ac
  slate67: "#96a5b4", // also #9aa7b6
  slate72: "#a9b0ba", // also #aab1bb #a7aeb8 #a9b3bd #aeb6c1
  slate74: "#aab9c8",
  slate76: "#b7bdc6", // also #b4bbc4 #b8c1cc
  slate78: "#b4c2d2",
  slate81: "#c2c9d2", // also #c3ccd4 #c9d0da #c1c8d2 #c3cad3
  slate84: "#c9d2d8", // also #c9cfd6 #c9d0d8 #c9d1db #cfd5dd
  slate86: "#ccd8e4",
  slate88: "#d6dde3", // also #d8dde4 #d9e0e6 #d6dbe2 #d9dee4
  slate92: "#e6e9ee", // also #dfe4ea #e8ecef #dfe8f0 #e4ebf3 #e6edf0 #e2e8ef #e8eef5
  slate96: "#f1f4f8", // also #eef1f5 #eef2f7 #f2f4f6 #f4f7fb #f4f8fc
  teal58: "#2c9a99",
  violet12: "#2a1838",
  violet57: "#8f7ad6",
  violet67: "#b993e8",
  violet72: "#b9a2ff",
  violet80: "#d2bff5",
  violet84: "#d9cdf5",
  violet88: "#e2d8ff", // also #e7d9ff #e9dcff
  violet91: "#eadfff",
  white: "#ffffff",
  // The loading ring's symbol lights and the merge's mutate light.
  manaLightU: "#5aaaff",
  manaLightB: "#aa6ec8",
  manaLightR: "#ff6e32",
  manaLightG: "#5ad26e",
  manaLightFlash: "#fff8e6",
  mutateLight: "#6edc96",
  // The Deck Builder's stats -- the curve split by type (the Windows app's colors, tokens.py)
  // and by color (Arena's mana symbol colors).
  statCreatures: "#4e79a7",
  statInstants: "#59a14f",
  statSorceries: "#f28e2b",
  statArtifacts: "#9c755f",
  statEnchantments: "#b07aa1",
  statPlaneswalkers: "#edc948",
  statBattles: "#e15759",
  statOther: "#bab0ac",
  statW: "#f8f3c8",
  statU: "#a9d5f2",
  statB: "#c9bfb8",
  statR: "#f3a48a",
  statG: "#9bd3ae",
  statMulti: "#c9a94e",
  statColorless: "#cbc2bf",
  // The pages' own colours: the colours the page sheets drew that no name above holds.
  // Their near twins were merged into one name each (the owner's choice), and the pages' main
  // button is the game's (mainTop, mainBottom, mainEdge).
  blue20b: "#253040", // also #22303d #2a3240 #2b3442
  blue25: "#2b3c4c",
  blue27: "#344055", // also #2b4a6a
  blue32: "#4b3aa0",
  blue35: "#3a43b8",
  blue45b: "#4f5ae6",
  blue49: "#5a64ea",
  blue49b: "#5865f2",
  blue52: "#6d74c9",
  blue54: "#6873f5",
  blue58b: "#7680f7",
  blue59b: "#8a7ef0",
  blue59c: "#7983f5",
  blue61: "#7f88ff",
  blue66: "#8f98ff",
  blue74b: "#aab1ff",
  blue92: "#e4e6ff",
  gold37: "#6b5328", // also #6b5427
  gold41: "#7a5a2a",
  gold42: "#8a5a1c",
  gold53b: "#a8741c",
  gold65b: "#b49a6e",
  gold69c: "#c9a24a",
  gold71: "#e0a44a",
  gold73: "#c9b27c",
  gold77c: "#f0b44f",
  gold77d: "#e8b83c",
  gold79c: "#cfc3a8",
  gold81d: "#f0c44c",
  gold81e: "#f0c477", // also #f0c27a #f1c47c
  gold84c: "#efcd8a",
  gold84d: "#e0d2a8",
  gold95c: "#f6f1e6",
  green34: "#2f5a3b",
  green35b: "#2f5a44",
  green46b: "#2f7a4a",
  green47: "#3d7a5c",
  green49: "#6b7a52",
  green53b: "#2f8f5f",
  green62: "#8c9a70",
  green67: "#4fb67f",
  green74: "#62c98f",
  green78: "#b9c7a0",
  green80c: "#8fd6b0",
  green83e: "#8fe0a8",
  green87: "#bfe3bd",
  green90b: "#cfe8da",
  grey7: "#1a1416",
  mauve9: "#22171a", // also #1f1213
  mauve12: "#1a1d33",
  moss5: "#06140c",
  moss19: "#173322",
  moss28: "#3b4530",
  orange21: "#3a3226",
  orange35: "#7a4520",
  orange50: "#a06a3c",
  orange53: "#a8742e",
  orange63b: "#c58b57",
  orange63c: "#d08850", // also #d08b54
  orange87: "#ffd2a8",
  red30: "#6b3a33",
  red48b: "#b4574b",
  red60: "#e0705c",
  red63: "#f07065",
  red72: "#f19a8b",
  red74: "#f0a3a3",
  red84b: "#f0c9c9",
  sand15b: "#2b2518", // also #2a2215 #2a2318
  sand21b: "#3a3020",
  sand39b: "#6b5a3e",
  sand76: "#e0b48a",
  slate10c: "#151c22", // also #161b22 #151b24 #161c25
  slate34: "#4a5058",
  violet83: "#cfc8ff",
});

export type ColourName = keyof typeof COLOUR;

/** A colour's red, green and blue (0-255), from a list colour or its "r g b" channels. */
export function rgbOf(colour: string): [number, number, number] {
  if (!colour.startsWith("#")) {
    const [r = 0, g = 0, b = 0] = colour.trim().split(/\s+/).map(Number);
    return [r, g, b];
  }
  const h = colour.slice(1);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** A colour from the list, see-through: `tint(COLOUR.gold82, 0.4)`. */
export function tint(colour: string, alpha: number): string {
  const [r, g, b] = rgbOf(colour);
  return `rgba(${r}, ${g}, ${b}, ${+alpha.toFixed(3)})`;
}
