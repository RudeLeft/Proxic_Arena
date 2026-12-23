# Phase 12 inventory: the look of the game screen

*A snapshot of 1.93.0 (2026-12-09), kept as it was written. Today's look is `../PHASE_12_APPROVED_STANDARDS.md` Standard 2; how each finding ended is `../register/FINDINGS_CLOSURE.md`. (2026-12-22, a documentation check.)*

Every file:line reference below is pinned to commit 54114fbe (release 1.93.0), where it was measured. <!-- pinned -->

Gate 3 (Battlefield Design System), read-only. Written 2026-12-09 from the worktree `p12-layers`, equal to `origin/main`, release 1.93.0. Nothing in the game was changed to make this.

This records how the game screen looks today, so the owner can choose a design direction. It covers colours, type, frames, buttons, icons, states and motion, then lists the biggest inconsistencies and the things to keep. It does not propose a design.

The raw data is in `look.json` beside this file: every colour with every place it is used, every type rule, every framed surface, every state rule and every timing.

## How to read the labels

- **RUN**: the counting script run for this inventory produced it.
- **SOURCE**: read in the code.
- **SEEN**: checked against one of the existing screenshots in `local/notes/phase-12/shots/` (named beside the claim). No new screenshots were taken and no server was started.
- **THINK**: an inference, not checked.

File references are `file:line` under `frontend/src/` unless a fuller path is given. Line numbers are for release 1.93.0.

## What was counted

The game screen only:

- `battlefield/game.css` (6,596 lines), `battlefield/battlefield.css` (3,743 lines) and `report.css` (539 lines), all of them.
- The parts of `styles.css`, `shell/base.css` and `shell/app.css` the game screen uses. The game page sits inside the signed-in shell, so all three are loaded. Kept: the `:root` tokens, the element rules, and every rule whose class name appears in a game-screen component (chat, notices, avatars, the report window, page buttons). That is 60, 149 and 592 declarations.
- 97 TypeScript files: every non-test, non-dev-page file in `battlefield/`, plus `closeUp.tsx`, `LobbyChat.tsx`, `LobbyVoice.tsx`, `NoticeStack.tsx`, `ReportDialog.tsx`, `avatars.tsx`, `BeltMark.tsx`, `Hourglass.tsx`, `FitName.tsx`, `shell/PageNotices.tsx`, `chatEmoji.ts`, `pictureSizes.ts` and `GamePage.tsx`.

In all, 6,783 CSS declarations and 97 TS files. Colours, sizes and timings written inside TS (SVG attributes, style objects, animation keyframes, constants) are counted alongside the CSS ones. RUN.

## Headline counts

| What | Count | Label |
|---|---|---|
| Places a colour is written | 1,930 (1,545 in CSS, 385 in TS) | RUN |
| Distinct colours, counting transparency | 821 | RUN |
| Distinct colours, ignoring transparency | 650 | RUN |
| Colour groups a player would see as "the same colour" (difference under 6) | 235 | RUN |
| ...of which hold two or more near-copies | 104 | RUN |
| Distinct golds | 138 colours, 558 uses | RUN |
| Colour literals and colour-token references in `game.css` | 832 literals, 3 token references | RUN |
| Distinct font-size values | 25, plus 3 more hidden in `font:` shorthands | RUN |
| Font weights / letter-spacings / type combinations | 4 / 14 / 120 | RUN |
| Framed surfaces (a background plus a border, corner or shadow) | 270 rules | RUN |
| Corner radii / box shadows / paddings | 39 / 168 / 109 distinct values | RUN |
| Frame families (grouped by hand) | 7 | SOURCE |
| Button looks (grouped by hand) | 31, including 5 different gold "main" buttons | SOURCE |
| Icon sources | 7: line SVG, SVG drawings, raster pictures, SVG files, Unicode glyphs, emoji, CSS-drawn shapes | RUN |
| Inline `<svg>` sites / icon grids / stroke widths | 74 / 16 / 28 | RUN |
| State rules (hover, focus, choosable, selected, target...) | 189, of which 79 change colour or glow only | RUN |
| Focus rules that remove the focus outline | 11 | RUN |
| CSS durations / CSS easings / keyframe animations | 50 / 21 / 91 | RUN |
| TS duration values / TS easings | 40 / 18 | RUN |

## A. Colours

### A1. The palette by family

RUN. A colour is in the family its hue and lightness put it in. "Uses" counts every place it is written.

| Family | Distinct colours | Uses |
|---|---|---|
| Gold, amber, orange | 138 | 558 |
| Grey (neutral) | 104 | 270 |
| Black / near-black | 92 | 442 |
| Blue / slate | 83 | 173 |
| Red / coral | 66 | 106 |
| Green | 52 | 90 |
| White / near-white | 35 | 172 |
| Brown / dark gold | 35 | 51 |
| Near-black with a tint | 24 | 32 |
| Violet / indigo | 21 | 36 |

Most of the black uses are shadows (`rgb(0 0 0 / x%)`). Blue-family uses are mostly the slate surfaces of the side rail and the slate windows. Gold is the only strong accent colour that is everywhere.

### A2. Near-duplicate groups (the 25 biggest)

RUN. A group is a seed colour plus every colour within a difference of 6 of it. A difference under about 6 is hard to tell apart at a glance. Transparency is ignored here (`look.json` lists the alpha values in each group).

| Seed | Family | Uses | Colours | Members (uses) |
|---|---|---|---|---|
| `#000000` | black | 256 | 21 | `#000000` 209, `#0b0f14` 7, `#05070a` 6, `#0a0d11` 6, `#0a0e0c` 4, `#0b0f0d` 4 ... |
| `#f2c46a` | gold | 187 | 16 | `#f2c46a` 74, `#f1c36a` 32, `#e9c46a` 22, `#f4c25e` 12, `#f0be5a` 11, `#f0c46a` 11, `#ffd27a` 8, `#ffcd6e` 6 ... |
| `#ffffff` | white | 92 | 10 | `#ffffff` 68, `#f1f4f8` 15, `#fffaf0` 2 ... |
| `#11161d` | slate surface | 78 | 30 | `#11161d` 19, `#0d1117` 8, `#1b2129` 5, `#141a22` 5, `#161c25` 4, `#131922` 4 ... |
| `#d9b26a` | gold | 70 | 5 | `#d9b26a` 49, `#c9a35a` 17, `#e9c27a` 2, `#e6c27a` 1, `#d2aa5a` 1 |
| `#e0a44a` | gold (brand) | 64 | 7 | `#e0a44a` 57, `#e6a84c` 2, `#d6a44b`, `#ebb25a`, `#d6963c`, `#dfa049`, `#d4a447` |
| `#e3e8e4` | text white | 60 | 12 | `#e3e8e4` 19, `#e6e9ee` 13, `#dfe4ea` 9, `#e9e4da` 4, `#e8ecef` 4, `#e9eee8` 3 ... |
| `#1a1206` | dark text on gold | 55 | 19 | `#1a1206` 16, `#1a1408` 9, `#16110a` 4 ... |
| `#121a17` | green surface | 47 | 16 | `#121a17` 13, `#1b2420` 9, `#1c2622` 3, `#0e1512` 3 ... |
| `#262d36` | slate line | 47 | 23 | `#262d36` 12, `#2a323d` 4, `#1b222c` 3 ... |
| `#f2d48a` | pale gold | 43 | 12 | `#f2d48a` 17, `#ffd98a` 9, `#f6cf7f` 4, `#ffdc8c` 3 ... |
| `#ffe7a8` | cream gold | 38 | 17 | `#ffe7a8` 10, `#ffe2a0` 5, `#ffecb4` 4, `#f3d79c` 3 ... |
| `#c2c9d2` | light grey text | 34 | 10 | `#c2c9d2` 13, `#cfd5dd` 6, `#ccd8e4` 5 ... |
| `#39424f` | slate edge | 31 | 9 | `#39424f` 17, `#3e4a55` 4, `#2f3742` 3 ... |
| `#8a8f98` | muted text | 26 | 8 | `#8a8f98` 15, `#7a828d` 3, `#7d8794` 3 ... |
| `#3a4a42` | green edge | 23 | 3 | `#3a4a42` 21, `#34403b`, `#33433b` |
| `#cfe6ff` | ice blue | 23 | 5 | `#cfe6ff` 10, `#bfe0ff` 8 ... |
| `#f2c95c` | yellow gold | 22 | 4 | `#f2c95c` 18, `#ffd36b` 2 ... |
| `#9aa2ad` | grey | 21 | 9 | ... |
| `#dff0ff` | pale blue | 20 | 12 | ... |
| `#fff4d6` | cream | 20 | 12 | ... |
| `#8d9a92` | green-grey muted | 19 | 5 | ... |
| `#5c6472` | grey edge | 18 | 6 | ... |
| `#7be08a` | green | 15 | 4 | ... |
| `#c6cfca` | green-grey text | 15 | 6 | ... |

The gold seed `#f2c46a` and the gold `#d9b26a`, `#e0a44a`, `#f2d48a`, `#ffe7a8` and `#f2c95c` groups are themselves only a little further apart. Together they make six "gold" groups with 61 colours and 424 uses. A player sees one gold.

### A3. What each colour means where it is used

SOURCE (read in the code). The main roles, with the colours that carry them:

| Meaning | Colours | Where (examples) |
|---|---|---|
| You may click this (choosable) | breathing glow `#ffcd6e` / `#ffd98a` / `#e9c27a`; playable `#f2c46a` / `#e9c46a` | `battlefield/game.css:1764` `.bf-card.bf-choosable`, `:1718` `.bf-breath`, `:566` `.gs-libtop-playable`, `:5666` `.gs-zone-playable`, `:4156` castable tray card | <!-- pinned -->
| Your spell's target beam and the card it lands on | `#f0a830`, `#f4c25e`, `#fff4d6`, `#ffe39a` | `battlefield/Arrows.tsx:13` GOLD, `battlefield/effects.ts:34`, `battlefield/battlefield.css:3537` lifted card | <!-- pinned -->
| Already chosen as a target | `#e0a44a` fill, `#f2d48a` edge, `#f0a830` glow | `battlefield/battlefield.css:751` TARGET tag, `battlefield/game.css:3067` life target tag, `:3057` targeted life | <!-- pinned -->
| ATTACKING tag | `#e0a44a` (the `--bf-attack` token is gold) | `battlefield/battlefield.css:12`, `:739` | <!-- pinned -->
| Attack: blade, attacker glow, attacked card and life circle | `#ff5a1f`, `#ff7a3d`, `#ffe1c4`, `#c2532f` | `battlefield/effects.ts:32`, `battlefield/battlefield.css:556`, `:779`, `:815` | <!-- pinned -->
| Block: beam, blocker glow, BLOCKING tag | `#3aa8ff`, `#6cc6ff`, `#2f6fae`, `#6aaee8`, `#3b8fd6` | `battlefield/effects.ts:33`, `battlefield/battlefield.css:745`, `:758`, `:785` | <!-- pinned -->
| The other player's beams | `#8f9cff`, `#e4e8ff`, `#c9d0ff`, `#aeb8ff` | `battlefield/Arrows.tsx:19` THEIRS, `battlefield/battlefield.css:2370` | <!-- pinned -->
| Whose turn: active seat, turn sweep, the step now | `#e0a44a`, `#f2d48a`, `#f2c46a`, `#ffe7a8` | `battlefield/game.css:142`, `:1217`, `:5614`, `:1132` | <!-- pinned -->
| Act button and the main answer of a window | `#e0a44a` edge with `#f2d48a` text; gold gradient `#e6c27a`→`#c89a4c` | `battlefield/game.css:689`, `:3498` | <!-- pinned -->
| Hover, focus and pressed on window controls | `#d9b26a`, `#e0a44a`, `#f0d49a`, `#f2c46e` | `battlefield/game.css:3491`, `:4056`, `:2583`, `:695` | <!-- pinned -->
| WHO line of a question window; counts; monarch; energy; loyalty up; won | `#d9b26a`, `#e0a44a`, `#e6a84c`, `#e8c547`, `#f2c95c` | `battlefield/game.css:3389`, `:3930`, `:6078`; `battlefield/flights.tsx:455`; `battlefield/playerMarks.tsx:64`; `battlefield/sizeTicks.ts:201` | <!-- pinned -->
| WHO line of a report window | `#8fb0ff` blue | `battlefield/game.css:3697` (SEEN: `W-050-report-host-crop.png`) | <!-- pinned -->
| Picked to lose (discard, sacrifice); discard act button; empty library | `#e5533d`, `#e6463c` | `battlefield/game.css:772`, `:748`, `:646` | <!-- pinned -->
| Damage numbers, P/T and loyalty down, hit flash | `#ff6b57`, `#d01a1a`, `#ff3c28` | `battlefield/sizeTicks.ts:198`, `battlefield/battlefield.css:1851` | <!-- pinned -->
| Warnings and failures in words | `#f4cdc6`, `#f0b2a8`, `#f0b4a0`, `#ffb4a8`, `#ffc2b6` | `battlefield/game.css:1381`, `:4345`, `:1279`; `report.css:260` | <!-- pinned -->
| Selected (multi-pick), links, card keyboard focus | `#9ccbff`, `#8fc6ff` | `battlefield/game.css:1772`, `:1427`; `battlefield/battlefield.css:545` | <!-- pinned -->
| Phased out, prevent shield, ward, paying by exile | `#cfe6ff`, `#dff0ff`, `#9fd0ff`, `#bfe3ff` | `battlefield/battlefield.css:2483`, `battlefield/game.css:474`, `battlefield/PaySign.tsx:18` | <!-- pinned -->
| Initiative, emblems, paying from library | `#b9a2ff`, `#a99bff` | `battlefield/game.css:5557`, `:5498`, `battlefield/PaySign.tsx:20` | <!-- pinned -->
| P/T up, gain, shield counter, +1/+1, player back | `#7be08a`, `#7fe08a`, `#3c9a4c`, `#4fbf6a` | `battlefield/sizeTicks.ts:197`, `battlefield/CardBadges.tsx:85`, `battlefield/game.css:6474` | <!-- pinned -->
| Poison | `#9fe05a`, `#eaffde` | `battlefield/game.css:409`, `battlefield/battlefield.css:1815` | <!-- pinned -->
| Table and green windows | `#0e1512`, `#132019`, `#121a17`, `#1b2420`, edge `#3a4a42` | `battlefield/battlefield.css:7`, `:46`, `battlefield/game.css:3295` | <!-- pinned -->
| Side rail, plates, slate windows, menus, chat | `#11161d`, `#161c25`, `#1b2129`, `#0d1117`, edges `#39424f` / `#5c6472` | `battlefield/game.css:120`, `:1298`, `:2004`, `:3009` | <!-- pinned -->

<!-- pinned --> **Mana colours are drawn three ways** (SOURCE): sparks in `battlefield/CastingCard.tsx:172` (W `#f6e7b0`, U `#7cbcff`, B `#b993e8`, R `#ff7a3c`, G `#72dc7e`); mana balls in `battlefield/manaBalls.tsx:50` (U body `#3b8ee8`, R `#e63f27`, G `#2aa84a`); and the 68 mana-symbol pictures from the Deck Builder (`battlefield/manaPictures.ts:16`). <!-- pinned -->

### A4. One colour, several meanings

SOURCE.

| Colour | Meanings | Uses |
|---|---|---|
| `#e0a44a` (also the tokens `--pa-brass` and `--bf-attack`) | ATTACKING tag, TARGET tag, active seat edge, act button edge, chat unread dot, count bubbles, log filter pressed, opening-hand tag, "your" turn words, hover edge of chat and icon buttons, page buttons | 57 |
| The `#f2c46a` gold group (16 colours) | choosable, playable, your target beam, lifted card, turn sweep, monarch, won seat, split-damage rings, a focus ring, control links | 187 |
| `#6cc6ff` | block, and paying from your hand | `battlefield/effects.ts:33`, `battlefield/PaySign.tsx:19` | <!-- pinned -->
| `#f4c25e` | your target beam, and paying by tapping | `battlefield/Arrows.tsx:13`, `battlefield/PaySign.tsx:15` | <!-- pinned -->
| `#e5533d` | a card picked to lose, and the discard act button | `battlefield/game.css:772`, `:748` | <!-- pinned -->
| `#ff7a3c` / `#ff7a3d` | attack, red mana sparks, the day wash | `battlefield/effects.ts:32`, `battlefield/CastingCard.tsx:177`, `battlefield/battlefield.css:2940` | <!-- pinned -->
| Greens `#3c9a4c` / `#7be08a` | +1/+1 and P/T up, player came back, shield counter | `battlefield/CardBadges.tsx:85`, `battlefield/game.css:6549` | <!-- pinned -->

### A5. One meaning, several colours

SOURCE, with the focus counts RUN.

| Meaning | Colours |
|---|---|
| Choosable | five golds: `#ffcd6e`, `#ffd98a`, `#e9c27a`, `#f2c46a`/`#e9c46a`, and a `#ffe7a8` outline when marked |
| Targeted | beam `#f4c25e`+`#f0a830`; TARGET tag `#e0a44a`+`#f2d48a`; life tag `#e0a44a`; targeted life glow `#f0a830` |
| Attack | the tag is gold `#e0a44a`; glow, blade and attacked circle are orange-red `#ff5a1f`/`#ff7a3d`; attack count `#c2532f`; attack act coin red gradient `#d0574c`→`#8f2620` (`battlefield/game.css:732`) | <!-- pinned -->
| Keyboard focus | 7 looks: blue `--bf-focus` (cards), white `#f1f4f8` (4 rules), `--pa-brass` (2), `#f0d49a` (2), 1px `#e0a44a` (1), a `#f2c46a` shadow ring (1), and border colour only with the outline removed (11) |
| The WHO line | gold `#d9b26a` in question windows and the status list; blue `#8fb0ff` in report windows |
| Warning text | 6 pinks: `#f4cdc6`, `#f0b2a8`, `#f0b4a0`, `#ffb4a8`, `#ffc2b6`, `#f2c9c2` |
| Count bubble | `#e0a44a`, `#d9b26a`, `#e6a84c`, light ink `#e9eee8` with black text, a gold gradient |
| Window surface | green `#121a17`; slate `rgb(17 22 29 / 96%)`, `#161c25`, `#121a22`, `rgb(17 22 29 / 97%)`, `#11161d`, `#151c22` |

### A6. Colour tokens

RUN.

| Token family | Defined in | What it holds | How it is used on the game screen |
|---|---|---|---|
| `--pa-*` | `shell/base.css:8-39`, `styles.css:127-169` | 31 colour tokens, the type scale, letter-spacing, picture sizes | Type and picture tokens: used well. Colour tokens: barely. `--pa-brass` has 11 references and `#e0a44a` is typed out 56 more times. | <!-- pinned -->
| `--bf-*` | `battlefield/battlefield.css:6-28` | 16 colours: table, rail, line, ink, muted, attack, focus, and four card-frame triples | 1 to 5 references each, all inside `battlefield.css`. `game.css` references none. | <!-- pinned -->
| `--gs-*` | (none) | No colour tokens. Only layout and state variables (`--gs-scale`, `--gs-angle`, `--gs-pointer-x`, `--gs-cast-colour`). | |
| `--layer-*` | spec 0170 | Layer names | Out of scope here. |

- Colour literals against colour-token references: `game.css` 832 to 3; `battlefield.css` 427 to 33; `report.css` 79 to 1.
- Token values typed out as literals: `--pa-panel` `#11161d` 18 times (8 references); `--pa-line-strong` `#39424f` 16 (6); `--pa-ink-bright` `#f1f4f8` 14 (6); `--pa-muted` `#8a8f98` 14 (6); `--pa-button-line` `#5c6472` 12 (2); `--pa-sub` `#c2c9d2` 12 (never referenced).
- Defined and never used on the game screen: `--pa-bad-dot`, `--pa-faint`, `--pa-header`, `--pa-off-dot`, `--pa-ok`, `--pa-ok-strong`, `--pa-sub`, `--pa-warn`, `--panel`.

Changing a token today would not reach the game screen.

## B. Type

### B1. Faces

SOURCE.

| Face | Token | Used for | Rules |
|---|---|---|---|
| Proxic Card Title | `--pa-card` (`styles.css:143`) | card names, window titles, seat names, big numbers | 43 rules + 1 with a written fallback + 14 in `font:` shorthands | <!-- pinned -->
| Barlow Condensed | `--pa-display` (`styles.css:139`) | spaced capitals: WHO lines, buttons, labels | 28 rules + 4 with written fallbacks + 3 in shorthands | <!-- pinned -->
| Segoe UI / system | `--pa-text` (`styles.css:140`) | reading text: prompts, report sentences, chat | 20 rules + 2 with written fallbacks + 3 in shorthands (one types "Segoe UI" out, `battlefield/battlefield.css:1910`) | <!-- pinned -->
| Monospace | `--pa-mono` | one rule | 1 |
| **Inter** | none | named in 11 places, never shipped; falls back to the system face | `battlefield/battlefield.css:841, 1980, 2021, 3274, 3373, 3455, 3572, 3600`; `battlefield/game.css:482`; `battlefield/CardBadges.tsx:113`; `battlefield/marks.tsx:551` | <!-- pinned -->

### B2. Sizes

RUN. 25 written font-size values:

- **9 type-scale steps:** md (64 rules), sm (63), xs (39), base (22), lg (20), xl (14), 2xl (2), result (1), panel (1).
- **2 "Bigger text" scaled steps:** xl and lg times `--bf-text-scale`.
- **13 card-height multiples** (text on a card grows with the card): 0.04, 0.046, 0.05, 0.07 (6 rules), 0.072, 0.075, 0.08, 0.09, 0.098 (scaled), 0.1, 0.11, 0.12; plus `calc(1em * --bf-text-scale)`.
- **1 em value:** 0.6em.
<!-- pinned --> - **Hidden in `font:` shorthands and off the scale:** 11px (`battlefield/battlefield.css:841`, the attack count, under the 12px floor), 12px (`:1910`), 1.45rem (`:3600`). <!-- pinned -->

<!-- pinned --> Sizes set in TS (RUN, 32 sites): SVG text 9.5 and 11 units (`battlefield/CardBadges.tsx:115`, `battlefield/marks.tsx:553`), 22 (`battlefield/Die3D.tsx:117`), and many `cardH`/`unit`-relative sizes in `battlefield/Board.tsx`. <!-- pinned -->

<!-- pinned --> `typeScale.test.ts:11-17` checks `game.css`, `report.css` and the shell sheets, but not `battlefield/battlefield.css`, and it does not read `font:` shorthands. That is how the off-scale sizes and the "Inter" face got in. <!-- pinned -->

### B3. Weight, spacing and case

RUN.

- **Weights:** 700 (60 rules), 600 (43), 500 (5), 800 (5), plus 800 in 5 shorthands.
- **Letter-spacing, 14 values:** 0.06em (10), `--pa-track-caps` 0.12em (9), `--pa-track-button` 0.08em (7), 0.1em (5), 0.04em (5), 0.08em typed out (3), 0 (3), -0.02em (2), 0.09em (2), normal (2), 0.12em typed out (2), 0.01em, 0.03em, 0.05em.
- **Case:** uppercase (33 rules), none (2).
- **Combinations:** 120 distinct face / size / weight / spacing / case combinations across rules.

### B4. Hierarchy per window family

SOURCE. Title is the window's heading, Label is its WHO / small-caps line, Body is the prompt or reading text.

| Window | Label (WHO line) | Title | Body |
|---|---|---|---|
| Question bubble / tray (`.gs-win`) | display, 12px, 600, 0.1em, caps, gold `#d9b26a` (`battlefield/game.css:3389`) | card face, 24px, `#f1efe6` (`:3397`) | reading face, 14px, `#c6cfca` (`:3404`) | <!-- pinned -->
| Fallback question (`.gs-question`) | none | card face, 24px, weight 600 (`:1364`); 18px when slim (`:1328`) | 16px, `#dfe4ea` (`:1370`); hints 13px `#8a8f98`; notice 14px pink | <!-- pinned -->
| Report window (`.gs-reveal`) | display, 13px, 700, 0.08em, caps, **blue** `#8fb0ff` (`:3690`) | card face, 18px, cream `#f0e9dc` (`:3705`); without a picture 18px **gold** `#f0c46a` (`:3674`) | 13px names | <!-- pinned -->
| Status list (`.gs-status-list`) | 12px, 0.06em, caps, gold (`:3228`) | | | <!-- pinned -->
| Close-up (`.gs-inspect`) | none | 24px in the **reading face**, `#e6e9ee` (`:2036`) | grey types line `#8a8f98` | <!-- pinned -->
| Zone tray (`.gs-ztray`) | none | card face, 24px (`:2104`) | | <!-- pinned -->
| Chat window | display, 13px, 600, caps (`:2422`) | | reading face | <!-- pinned -->
| Notices (`.pa-note`) | display, 12px, 600, 0.12em, caps (`shell/app.css:4466`) | reading face, 16px, 600 (`:4472`) | | <!-- pinned -->
| Game over | card face, 80px, 700, 0.06em, caps (`:2877`) | | | <!-- pinned -->
| Opening hand / spectator over | card face, 32px, 700 (`:4840`, `:4750`) | | | <!-- pinned -->

SEEN in `W-060-close-up-host-crop.png`: the close-up's card name is in a plain sans face, while every question window's title is in the card face.

## C. Frames and surfaces

RUN for the counts, SOURCE for the families.

- 270 rules draw a framed surface.
- **Corner radii (39 values):** 50% (74), 10px (28), 999px (26), 8px (20), 6px (18), 4px (17), 3px (10), 12px (10), 2px (7), 5px (5), 11px (4), 14px, 13px, 29px, 24px, 15px, 16px, 17px, 99px, 7px, 9px, plus percentages and card-height multiples.
- **Border widths:** 1px (149), 2px (36), 1.5px (12), 3px (6), 2.5px (2), 1.2px, 4px, 6px.
- **Shadows:** 168 distinct `box-shadow` values.
- **Paddings:** 109 distinct values.
- **Backdrop blur:** none anywhere. All transparency is plain alpha.

### C1. The seven frame families

| Family | Look | Members | Members that differ |
|---|---|---|---|
| **F1 Green game window** | `#121a17`, 1px `#3a4a42`, 12px corners, shadow `0 16px 44px rgb(0 0 0/70%)` plus a 1px inner gold line `rgb(217 178 106/20%)`, reading face `#e3e8e4` | `.gs-win` bubble and tray (`battlefield/game.css:3295`; `battlefield/GameWindow.tsx:326, 421`), `.gs-reveal` report (`:3643`), `.gs-status-list` (`:3184`) | `.gs-thisturn-list` (`:5963`): border `#33433b`, 10px, bigger shadow, inner line 12%. `.gs-watching-list` (`:4633`): gold 55% border, 10px, white inner line. `.gs-spectator-over` (`:4735`): brown `rgb(20 16 8/94%)`, 8px. | <!-- pinned -->
| **F2 Slate window** | `rgb(17 22 29/96%)` to `#161c25`, 1px `#5c6472`, 8px, shadow `0 16px 40px` | `.gs-question` fallback question (`:1298`), `.gs-inspect` close-up (`:2004`), `.gs-dock-menu` game menu (`:3009`) | `.gs-inspect` has no shadow and 20px padding. `.gs-ztray` (`:2092`): `#121a22`, border `#34414c`, 12px. `.gs-log-peek` (`:2740`): no border, 12px. | <!-- pinned -->
| **F3 Page panels on the game screen** | `#11161d` / `#151c22` / `#0d1117`, 8-12px | `.pa-note` notices (`shell/app.css:4436`), `.pa-report` report a problem (`report.css:42`, 12px, `0 20px 50px`), chat `.gs-chat-panel` / `.gs-cw` (`battlefield/game.css:2331`, `:2390`) | | <!-- pinned -->
| **F4 Act button and waiting pill** | dark gradient `#161d26`→`#0c1015`, 1px `#e0a44a`, 29px pill, coloured coin on the left | `.gs-act` / `.gs-waiting` (`:668`); combat, discard, cancel coins (`:732-781`); paused brown (`:6445`); back green (`:6474`); catching up (`:6236`) | `.gs-act-all` (`:864`): flat `#1b1710`, 6px corners, a different shape beside the pill | <!-- pinned -->
| **F5 Pills and chips** | fully rounded label | `.gs-reveal-to` (`:3817`), `.gs-cast-cost` (`:4457`), `.bf-makes` (`battlefield/battlefield.css:1935`), `.bf-read-cost` (`:177`), `.gs-chip` (`battlefield/game.css:3141`), `.gs-win-chip` (`:3517`), `.gs-inspect-chips li` (`:2235`), `.gs-count-pill` (`:5403`), `.gs-seat-away` (`:2811`), `.gs-spectating` (`:4677`), `.pa-notes-more` (`shell/app.css:4568`), `.pa-report-pill` (`report.css:198`) | Corners written as 999px, 99px, 11px, 14px or 16px; five border colours | <!-- pinned -->
| **F6 Count bubbles (×N)** | small filled bubble with a number | `.gs-ztray-many` (`battlefield/game.css:2195`, `#e0a44a`, 15px), `.gs-cw-cnt` (`:2491`, `#e0a44a`, 10px), `.gs-win-tile-many` (`:3917`, `#d9b26a`, 999px), `.gs-win-tile-num` (`:3930`, `#d9b26a`, round), `.gs-hand-num` (`:3981`), `.gs-known-n` (`:6078`, `#e6a84c`, 13px, dark ring), `.gs-report-n` (`:6201`), `.bf-stack-many` (`battlefield/battlefield.css:1463`), `.bf-pile` (`:765`, light ink with black text), `.bf-marked-n` (`battlefield/game.css:1849`, gold gradient) | All ten differ | <!-- pinned -->
| **F7 On-card plates and marks** | small plates riding on cards | `.bf-tag` (`battlefield/battlefield.css:865`), `.bf-mark` (`:2037`, dark gold coin with `#e9c46a` edge), `.bf-stack-words` (`:1311`, cream paper), `.bf-stack-owe` (`:1349`, gold ring), `.bf-fight-caption` (`:1750`), `.bf-tab-preview` (`:1155`, dashed gold), `.bf-state` word tag (`:727`) | | <!-- pinned -->

SEEN:

- `W-005-host-Bonesplitter-host-crop.png` and `W-nokind-Deal_1_damage-host-crop.png` show F1 with the bubble pointer.
- `W-060-close-up-host-crop.png` and `W-078-game-menu-host-crop.png` show F2: lighter slate, grey edge, smaller corners.
- `D-card-states-host-table.png` shows F1 (report) on the green table beside the slate side rail.

## D. Buttons and controls

SOURCE for the looks; the 62-selector scan behind them is in `look.json` (RUN). There are 31 distinct button looks. The ones that should match but do not:

| Look | Where | Normal | Hover | Focus | Pressed / disabled |
|---|---|---|---|---|---|
| Act pill (+ coin) | `battlefield/game.css:668` | dark gradient, 1px `#e0a44a`, 29px, `#f2d48a` text | border `#f2c46e` + glow | outline (`:847`) | opacity (`:701`) | <!-- pinned -->
| Yes to all | `:864` | flat `#1b1710`, 1px `#e0a44a`, 6px | background | outline | opacity | <!-- pinned -->
| Window button, outlined | `:3476` | transparent, gold 55% edge, 8px, `#d9b26a` caps | border `#d9b26a` | outline `#f0d49a` (`:3506`) | opacity (`:3493`) | <!-- pinned -->
| Window button, main | `:3498` | gold gradient `#e6c27a`→`#c89a4c` | (as outlined) | outline `#f0d49a` | | <!-- pinned -->
| PEEK | `battlefield/GameWindow.tsx:111` | gold outline + eye icon | | | | <!-- pinned -->
| Choice chips | `:3517`, `:4046` | `#1b2420`, `#3a4a42`, 999px | border `#d9b26a` | border only, outline removed (`:4063`) | filled `#d9b26a` | <!-- pinned -->
| Fallback option | `:1395` | `#1b222c`, `#39424f`, **4px** | border | | opacity (`:1409`) | <!-- pinned -->
| Ability: play / discard | `:1583`, `:1594` | gold gradient `#e8c172`→`#c9973f` / dark red | background | | | <!-- pinned -->
| List option | `:4266` | `#1b2420`, `#3a4a42`, 8px | border `#d9b26a` | outline `#f0d49a` | | <!-- pinned -->
| Colour pick, number step, name result, search | `:4309`, `:4072`, `:4123`, `:4330` | `#1b2420`, round / 6px / 8px | border | border only, outline removed (`:4327`, `:4088`, `:4139`, `:4342`) | opacity | <!-- pinned -->
| Dice pick, place, crank | `:5132`, `:5183`, `:5215` | three borders: 1px transparent, 1px `#3a4a42`, 2px transparent; all 10px | border `#d9b26a` | border only | | <!-- pinned -->
| Game menu toggle | `:1264` | `rgb(17 22 29/85%)`, `#39424f`, **3px** | | | pressed: border `#e0a44a` | <!-- pinned -->
| Game menu row | `:3019` | no frame, 5px | background | outline removed (`:3051`) | | <!-- pinned -->
| Round icon button (gear, bug) | `:2961` | round slate, `#39424f` | border `#e0a44a` | outline | | <!-- pinned -->
| Zone tray close / tab | `:2114`, `:2131` | transparent, `#3e4a55`, round / 999px | | | | <!-- pinned -->
| Chat side tab, chat icon buttons | `:2294`, `:2431` | slate, `#39424f`, 0 8 8 0 / 6px | border `#e0a44a` | outline removed (`:2321`, `:2445`) | | <!-- pinned -->
| Chat tabs, log filters, log jump | `:2463`, `:2572`, `:2721` | underline tabs / 14px pills / 16px gold pill | | | gold | <!-- pinned -->
| Spectator: switch sides / stop | `:4720`, `:4712` | gold 999px / dark red | | outline | | <!-- pinned -->
| Keep / mulligan | `:4973` | gold gradient `#e7bf6d`→`#c9973f`, 7px, 14px 24px padding | | | opacity | <!-- pinned -->
| Page buttons (CLOSE in reports and the close-up) | `shell/base.css:353-385`, `shell/app.css:21` | `#222b36`, `#5c6472`, 3px / quiet / flat `#e0a44a` | background | outline | opacity | <!-- pinned -->
| Report-a-problem buttons | `shell/base.css:393-470` | transparent 6px / gradient `#ebb25a`→`#d6963c` | background | outline | | <!-- pinned -->
| Notice buttons, chat tools, voice | `shell/app.css:4489`, `:2598`, `:6186` | brown edge / bare / violet `#1a1d33` | | | | <!-- pinned -->

**Near-duplicates:**

<!-- pinned --> - **Five gold "main" buttons:** `battlefield/game.css:3498` (`#e6c27a`→`#c89a4c`, 8px), `:4973` (`#e7bf6d`→`#c9973f`, 7px), `:1583` (`#e8c172`→`#c9973f`, 4px), `shell/base.css:432` (`#ebb25a`→`#d6963c`, 6px), `shell/app.css:21` (flat `#e0a44a`, 3px). <!-- pinned -->
- **Outlined secondary buttons in three greys and a gold:** `#39424f`, `#3e4a55`, `#5c6472`, and gold 55%.
- **Button corners:** 3, 4, 5, 6, 7, 8, 10, 14, 16, 29 and 999px, and 50%.
- **Disabled opacity, five values** (RUN): 0.35, 0.38, 0.45, 0.55, 0.6 (5 rules).

SEEN in `W-050-report-host-crop.png`: the report's CLOSE button is a dark grey page button beside a gold-outlined PEEK.

## E. Icons and graphics

RUN for the counts.

| Source | What | Style |
|---|---|---|
| Inline SVG line icons | 74 `<svg>` sites in 24 files: card badges, marks, player marks, coins, eye, gear | Mostly strokes with round caps (strokeLinecap 43, strokeLinejoin 29). Grids: 24×24 (29), 20×20 (15) and 14 other grids. 28 different stroke widths from 0.6 to 9 (1.6 ×19, 1.8 ×13, 2 ×12, 1.2 ×6, ...). |
| SVG drawings | arrows and beams (`battlefield/Arrows.tsx`), hourglass (`Hourglass.tsx`), die (`battlefield/Die3D.tsx`), day/night medallion (`battlefield/DayMedallion.tsx`), report replay ring (`battlefield/RevealTray.tsx:515`) | Filled gradients and glows, not line icons | <!-- pinned -->
| Raster pictures | zone tiles library / graveyard / exile (`battlefield/GameScreen.tsx:39-41`, painted art); card back (5 CSS `url()` + 2 imports); belt mark (`BeltMark.tsx:7`); avatars; 68 mana symbols, 48×48 PNG, from the Deck Builder (`battlefield/manaPictures.ts:16`) | Painted / illustrated | <!-- pinned -->
| SVG files | life-banner shield (`battlefield/game.css:283`), default avatar (`avatars.tsx:19`) | Painted look | <!-- pinned -->
| Unicode glyphs as icons | × as close or count (16 sites), ✕ (`ReportDialog.tsx:451`), ✓ (6), → (10, report destinations, `battlefield/RevealTray.tsx:26-46`), ⇱ ⇲ ⧉ chat window buttons (`battlefield/GameChat.tsx:525-558`), ◀ (`battlefield/CardTrays.tsx:344`), ○, ▾ ▴ ↗ (`LobbyVoice.tsx:98-124`), ✎ (`LobbyChat.tsx:582`) | Font-dependent; they change with the system face | <!-- pinned -->
| Emoji | chat reactions and picker (about 40, `chatEmoji.ts`), 🗑 delete (`LobbyChat.tsx:593`) | Colour emoji, system-drawn | <!-- pinned -->
| CSS-drawn | clip-path shapes: loyalty hexagon (`battlefield/game.css:1533`), stack stud diamond (`battlefield/battlefield.css:1186`), fight shard (`:3218`); radial-gradient coins and medallions (`.bf-mark`, `.gs-cast-xmed`, `.gs-missed-med`, `.gs-reveal-game`); noise texture on the felt (`battlefield/battlefield.css:46`) | | <!-- pinned -->

**Close is drawn five ways:**

- × text: `battlefield/GameChat.tsx:569`, `battlefield/GameScreen.tsx:6459`, `NoticeStack.tsx:61`, `ReportDialog.tsx:337/528` <!-- pinned -->
- ✕ text: `ReportDialog.tsx:451`
- a round outlined button: `battlefield/game.css:2114`
- the word CLOSE: report window and close-up
- the grey cancel coin with × in the act pill

**Arrows** (SOURCE) come from one table per kind, `battlefield/effects.ts:31-37` and `battlefield/Arrows.tsx:13-22`: <!-- pinned -->

- attack: an orange-red molten blade
- block: a steel-blue beam
- your target: a gold beam
- the other player's: blue-violet
- an ability back to its source: grey

<!-- pinned --> Numbers drawn on arrows use 800-weight SVG text at 9.5 units and at a radius-relative size (`battlefield/Arrows.tsx:234, 345`), with no face of their own (they take the board's). <!-- pinned -->

**Medallions** (SOURCE):

<!-- pinned --> - The report medallion (the player's picture in a gold ring with the seat number) is in `battlefield/RevealTray.tsx:500-556`. <!-- pinned -->
- The X medallion is in `battlefield/battlefield.css:3561` and `:3589`. <!-- pinned -->
- The day/night medallion is `battlefield/game.css:5300`. <!-- pinned -->
- The missed-turn medallion is `battlefield/game.css:6311`. <!-- pinned -->

All of them are gold radial gradients with dark rings, but each is built separately.

<!-- pinned --> **Counters** (SOURCE): a colour plus a glyph per kind (`battlefield/CardBadges.tsx:84-92`), drawn as 24×24 SVG. <!-- pinned -->

## F. States

### F1. Cards

SOURCE.

| State | Look | Where | Colour alone? |
|---|---|---|---|
| Choosable | breathing gold glow | `battlefield/game.css:1652-1770` | Yes (a glow; it also changes brightness) | <!-- pinned -->
| Selected (multi-pick) | 2px light-blue outline `#9ccbff` | `:1772` | The outline shape is the same family as the focus ring; blue is the only difference from focus | <!-- pinned -->
| Picked to lose | red outline + glow + a small lift | `:772` | No (it moves) | <!-- pinned -->
| Marked (numbered) | pale-gold outline + number bubble | `:1831-1876` | No | <!-- pinned -->
| Pay-picked | glow in the cost's colour + pay sign | `:1914`, `battlefield/PaySign.tsx:13` | No (sign) | <!-- pinned -->
| Attacking | gold ATTACKING word + orange-red edge | `battlefield/battlefield.css:556`, `:739` | No (word) | <!-- pinned -->
| Blocking | blue BLOCKING word + blue glow | `:745`, `:758` | No | <!-- pinned -->
| Target (already chosen) | gold TARGET word | `:751` | No, but it looks like ATTACKING | <!-- pinned -->
| Aimed at / attacked | orange-red glow, brighter when hot | `:779-806`, life circle `:815-828` | Yes | <!-- pinned -->
| Pointed blocker | blue glow | `:785` | Yes | <!-- pinned -->
| Tapped | turned, dimmed, TAPPED word | `:550`, `battlefield/Board.tsx:2607` | No | <!-- pinned -->
| Phased out | ice-blue edge, glow and overlay | `:2483` | Mostly | <!-- pinned -->
| Keyboard focus | 2px blue outline inside the card | `:545` | No | <!-- pinned -->
| Disabled | faded, opacity 0.35-0.6 | `:681`; `battlefield/game.css:1360`, `:4875` | Yes | <!-- pinned -->

### F2. Controls

RUN.

- 189 state rules in scope. 79 of them change only colour, background, border colour, glow or opacity: 42 of the 55 hover rules, 22 of the 44 disabled rules, 14 focus rules.
- 11 focus rules set `outline: none` and show focus by a border-colour change only, the same change as hover <!-- pinned -->. Those are the chat side tab, chat icon buttons, log card names, game menu rows, choice chips, number steps, name results, colour picks, search, this-turn and replay (`battlefield/game.css:2321, 2445, 2718, 3051, 4063, 4088, 4139, 4327, 4342, 5936, 6121`) <!-- pinned -->. The last two use a ring or glow instead <!-- pinned -->.

### F3. Where colour alone carries meaning (accessibility flags)

SOURCE, THINK where noted.

1 <!-- pinned -->. Aimed-at and attacked cards, and the attacked life circle: orange-red glow only (`battlefield/battlefield.css:779-828`) <!-- pinned -->.
2 <!-- pinned -->. Your beams against theirs: gold against blue-violet only (`battlefield/Arrows.tsx:13, 19`) <!-- pinned -->.
3 <!-- pinned -->. Choosable cards: a gold halo only (`battlefield/game.css:1764`) <!-- pinned -->. THINK: the halo is also brighter, so it is not hue alone <!-- pinned -->.
4. Hover and focus on 11 window controls: border colour only.
5 <!-- pinned -->. P/T and loyalty changes: green up, red down (`battlefield/sizeTicks.ts:196-203`) <!-- pinned -->. The number also changes, so this is partly fine <!-- pinned -->.
6. Not colour alone: counters (glyph per kind), pay signs (glyph per kind), the ATTACKING / BLOCKING / TARGET / TAPPED words.

## G. Motion

RUN.

- **CSS durations (50 values):**
  - 0ms (16; reduced motion and pace overrides)
  - 300ms (10), 150ms (10), 250ms (9), 220ms (9), 380ms (7)
  - 200 / 450 / 180 / 160ms (6 each); 1100 / 120 / 600ms (5 each); 1200ms (4)
  - 34 more values used 1 to 4 times, up to 5000ms
- **Clusters doing the same job:**
  - 120 / 140 / 150 / 160 / 180ms
  - 200 / 220 / 240 / 250 / 260 / 280ms
  - 300 / 310 / 320 / 340 / 350ms
  - 1100 / 1150 / 1200 / 1240 / 1250 / 1300ms
- **CSS easings (21):**
  - ease-out (40), ease-in-out (22), linear (20), ease (18), ease-in (3), steps(1, end)
  - 15 custom curves, several nearly the same: (0.2, 0.8, 0.2, 1), (0.2, 0.7, 0.2, 1), (0.2, 0.75, 0.25, 1), (0.2, 0.7, 0.3, 1), (0.22, 0.8, 0.3, 1)
- **TS:**
  - 40 duration values (constants such as 600, 1000, 1500, 250, 150, 90, 900ms)
  - 18 easings: linear (71), ease-out (22), ease-in-out (15), and 15 cubic-beziers, some the CSS ones written differently (`.45,0,.25,1` against `0.45, 0, 0.25, 1`)
- **Keyframe animations:** 91.
- **Speed and reduced motion:** durations follow the match-speed factor `--pa-pace` (80 references), and reduced motion is handled (`battlefield/reducedMotion.ts`). Both are good and should be kept.

## H. Findings

Ranked by how visible each is to a player.

1. **L-01 Gold means almost everything.** RUN+SOURCE. 138 golds and 558 uses. Gold marks choosable cards, your target beam, the TARGET tag, the ATTACKING tag, the active seat, the act button, the main answer, hover and pressed controls, counts, monarch, energy and won.
<!-- pinned -->    - Evidence: `battlefield/game.css:1764`, `battlefield/Arrows.tsx:13`, `battlefield/battlefield.css:739`, `:751`, `battlefield/game.css:142`, `:689`. <!-- pinned -->
   - SEEN: `D-card-states-host-table.png` shows the gold turn header, gold seat edge, gold report edge and gold NEXT button at the same moment.
2. **L-02 Two window looks for the same job.** SOURCE+SEEN. Question and report windows are green with 12px corners and a gold inner line. The fallback question, the close-up and the game menu are slate with 8px corners and a grey edge.
<!-- pinned -->    - Evidence: `battlefield/game.css:3295` against `:1298`, `:2004`, `:3009`. <!-- pinned -->
   - SEEN: `W-005-host-Bonesplitter-host-crop.png` against `W-060-close-up-host-crop.png`.
3. **L-03 ATTACKING and TARGET tags look the same.** SOURCE. Both are gold-filled with dark text; only the word differs. Attack is orange-red everywhere else, but its tag is gold because `--bf-attack` is gold.
<!-- pinned -->    - Evidence: `battlefield/battlefield.css:12`, `:739`, `:751`, `:779`. <!-- pinned -->
4. **L-04 The WHO line has two styles.** SOURCE+SEEN. Question windows: gold, 12px, weight 600. Report windows: blue, 13px, weight 700.
<!-- pinned -->    - Evidence: `battlefield/game.css:3389`, `:3690`. <!-- pinned -->
   - SEEN: `W-050-report-host-crop.png` against `W-nokind-Deal_1_damage-host-crop.png`.
5. **L-05 Window titles in five styles.** SOURCE. They are 24px or 18px, in the card face or the reading face, cream, white or gold.
<!-- pinned -->    - Evidence: `battlefield/game.css:3397`, `:1364`, `:3705`, `:3674`, `:2036`; `shell/app.css:4472`. <!-- pinned -->
6. **L-06 Five gold main-button recipes.** SOURCE.
<!-- pinned -->    - Evidence: `battlefield/game.css:3498`, `:4973`, `:1583`; `shell/base.css:432`; `shell/app.css:21`. <!-- pinned -->
7. **L-07 Ten count bubbles.** SOURCE. Three golds, a light-ink bubble and a gradient, with six corner treatments.
<!-- pinned -->    - Evidence: `battlefield/game.css:2195`, `:3917`, `:3930`, `:3981`, `:6078`; `battlefield/battlefield.css:1463`, `:765`. <!-- pinned -->
8. **L-08 Colour tokens exist but the game screen ignores them.** RUN. 1,338 literals against 37 token references in the three game sheets. `--pa-brass` has 11 references against 56 typed-out copies. 9 tokens are never used. A token change would not reach the game.
9. **L-09 Near-duplicate colours.** RUN. 104 groups of colours a player cannot tell apart. The main gold has 15 near-copies.
10. **L-10 Keyboard focus looks seven ways; 11 controls show focus by colour only.** RUN.
<!-- pinned -->     - Evidence: `battlefield/battlefield.css:545`, `battlefield/game.css:3506`, `:2321`, `:4063`. <!-- pinned -->
11. **L-11 Mixed icon styles.** RUN. Line SVGs with 28 stroke widths, painted WebP tiles, Deck Builder PNG mana, Unicode glyphs and emoji side by side. Close is drawn five ways.
<!-- pinned -->     - Evidence: `battlefield/GameChat.tsx:525-569`, `ReportDialog.tsx:451`, `battlefield/game.css:2114`. <!-- pinned -->
12. **L-12 Board text outside the type rules.** RUN. An 11px size (under the 12px floor), 12px and 1.45rem sizes, and the unshipped "Inter" face in 11 places. `battlefield.css` is not in the type test's list.
<!-- pinned -->     - Evidence: `typeScale.test.ts:11-17`, `battlefield/battlefield.css:841`, `:1910`, `:3600`, `battlefield/game.css:482`. <!-- pinned -->
13. **L-13 Pills: one shape, five corner values and five border colours.** SOURCE.
<!-- pinned -->     - Evidence: `battlefield/game.css:3817`, `:2811`, `:3141`; `report.css:198`. <!-- pinned -->
14. **L-14 Mana colours drawn three ways.** SOURCE.
<!-- pinned -->     - Evidence: `battlefield/CastingCard.tsx:172`, `battlefield/manaBalls.tsx:50`, `battlefield/manaPictures.ts:16`. <!-- pinned -->
15. **L-15 Shadows, corners and paddings are one-offs.** RUN. 168 / 39 / 109 distinct values.
16. **L-16 Motion timings are close but not shared.** RUN. 50 CSS and 40 TS durations; 21 CSS and 18 TS easings.
17. **L-17 Disabled has five opacities.** RUN. 0.35 to 0.6.
<!-- pinned -->     - Evidence: `battlefield/game.css:701`, `:1409`, `:3493`. <!-- pinned -->

## What already works and should be kept

- **The WHO · CARD gold line in question windows.** Display face, 12px spaced capitals, gold <!-- pinned -->. `battlefield/game.css:3389` <!-- pinned -->. SEEN: `W-005-host-Bonesplitter-host-crop.png` <!-- pinned -->.
- **The green game window.** Bubble, tray, report and status list share one frame, one shadow and one inner gold line since Phase 9 W-00 <!-- pinned -->. `battlefield/game.css:3295`, `:3643`, `:3184` <!-- pinned -->.
- **The report medallion.** The player's picture in a gold ring with the seat number, then the WHO line and the sentence <!-- pinned -->. `battlefield/RevealTray.tsx:500-556` <!-- pinned -->. SEEN: `W-050-report-host-crop.png` <!-- pinned -->.
- **The window button rule.** The main answer is gold, the others are outlined, all in display-face capitals <!-- pinned -->. `battlefield/game.css:3475-3507` <!-- pinned -->.
- **The bubble pointer.** It has three sides: stack, table and hand <!-- pinned -->. `battlefield/game.css:3321-3350` <!-- pinned -->.
- **PEEK and "or hold Space" in every window.** `battlefield/GameWindow.tsx:107-163` <!-- pinned -->. <!-- pinned -->
- **The type scale and the three faces** (card title, display, reading) <!-- pinned -->. `game.css` is already checked by `typeScale.test.ts` <!-- pinned -->. `styles.css:139-160` <!-- pinned -->.
- **Picture sizes 28 / 40 / 56 / 80 / 120** (UI-008), from one source <!-- pinned -->. `pictureSizes.ts:18-26` <!-- pinned -->.
- **The card frame palette per card type.** It is used through `--frame` and `--bar` <!-- pinned -->. `battlefield/battlefield.css:15-28` <!-- pinned -->.
- **One colour table per line kind.** Attack, block, target, theirs and source <!-- pinned -->. `battlefield/effects.ts:31-37`, `battlefield/Arrows.tsx:13-22` <!-- pinned -->.
- **The act pill with its coloured coin.** One shape for act and waiting <!-- pinned -->. `battlefield/game.css:668` <!-- pinned -->. SEEN: `W-032-declare-attackers-host-crop.png` <!-- pinned -->.
- **Counters with colour plus glyph.** `battlefield/CardBadges.tsx:84-92` <!-- pinned -->. <!-- pinned -->
- **Card states that carry a word:** ATTACKING, BLOCKING, TARGET, TAPPED <!-- pinned -->. `battlefield/Board.tsx:2600-2607` <!-- pinned -->.
- **Match speed (`--pa-pace`) and reduced motion on animations.**

## What could not be measured

- **Rendered colour.** Colours after filters, blending, opacity stacking and `color-mix()` were not computed; only the written values were counted.
- **Contrast ratios.** Not computed. Text sits on gradients, glows and card art, so a real check needs the rendered page.
- **Dead rules.** Rules that never match were not removed; the counts cover what is written, not what is drawn.
- **Drawn icon sizes.** The size each SVG icon is drawn at was not tied back icon by icon; only the grids were counted.
- **Run-time colours.** 10 colour values computed while the game runs are listed in `look.json` but not resolved.
- **The card-title face in screenshots.** Whether it had loaded when each screenshot was taken (it swaps in late) is unknown.
- **Grouping by hand.** The frame families, the button looks and the meanings were grouped by reading the code. The counts behind them are RUN.
