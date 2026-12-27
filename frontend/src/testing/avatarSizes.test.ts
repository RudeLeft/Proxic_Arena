// Spec 0168 F-0168-A, the gate of AGENTS.md UI-008 -- every player picture
// and deck icon, anywhere in the frontend, is one of the five standard sizes
// (pictureSizes.ts): XS 28, S 40, M 56, L 80, XL 120, the picture itself.
//
// It reads EVERY file under frontend/src (not a list of pages), so a page
// or window added later is held to the standard the day it is written:
// - every <Avatar> and <DeckIcon> is given its size by name (PICTURE_XS ...
//   PICTURE_XL, the lobby's ICON / CHAT_FACE / SEAT_AVATAR, inRail(...) of
//   one of them, or a value typed PictureSize), never a number;
// - every other <img> showing a face or a deck icon is drawn by a class the
//   stylesheets size with --pa-picture-*;
// - every stylesheet rule that sizes a picture, its ring or the box it sits
//   in sizes it from --pa-picture-* (or fills its box: 100%, auto);
// - every edge, border or ring is OUTSIDE the picture's standard size
//   (owner 2026-12-07, "the edge should always be on the outside").
// Since spec 0020 the sizes had been pinned for five pages only (F-0020-A).

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { CHAT_FACE } from "../lobby/lobbyView";
import {
  ICON,
  PICTURE_L,
  PICTURE_M,
  PICTURE_S,
  PICTURE_SIZES,
  PICTURE_XL,
  PICTURE_XS,
  RAIL_SCALE_AT_1080,
  SEAT_AVATAR,
  inRail,
} from "../ui/pictureSizes";

const SRC = join(__dirname, "..");

/** Every source file under frontend/src, tests left out (they are not places on screen). */
function sources(dir: string = SRC): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== "node_modules" && name !== "assets") found.push(...sources(path));
    } else if (
      /\.(tsx?|css)$/.test(name) &&
      !/\.test\.tsx?$/.test(name) &&
      !name.endsWith(".d.ts")
    ) {
      found.push(path);
    }
  }
  return found;
}
const FILES = sources().map((path) => ({
  path,
  name: relative(SRC, path).replace(/\\/g, "/"),
  text: readFileSync(path, "utf8"),
}));
const CODE = FILES.filter((f) => !f.name.endsWith(".css"));
const SHEETS = FILES.filter((f) => f.name.endsWith(".css"));

/** The JSX tags named [tag] in [text], each up to its closing `>` (braces counted). */
function tags(text: string, tag: string): string[] {
  const found: string[] = [];
  const open = new RegExp(`<${tag}\\b`, "g");
  for (let m = open.exec(text); m; m = open.exec(text)) {
    let depth = 0;
    let end = m.index + m[0].length;
    for (; end < text.length; end++) {
      const c = text[end];
      if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (c === ">" && depth === 0) break;
    }
    found.push(text.slice(m.index, end + 1));
  }
  return found;
}

/** The value of [attr] in a tag: the inside of `{...}`, or a quoted string with its quotes. */
function attribute(tag: string, attr: string): string | null {
  const at = new RegExp(`\\s${attr}=`).exec(tag);
  if (!at) return null;
  let i = at.index + at[0].length;
  if (tag[i] === '"' || tag[i] === "'") {
    const q = tag[i]!;
    return tag.slice(i, tag.indexOf(q, i + 1) + 1);
  }
  if (tag[i] !== "{") return tag.slice(i).split(/\s/)[0] ?? "";
  let depth = 0;
  const start = i + 1;
  for (; i < tag.length; i++) {
    if (tag[i] === "{") depth++;
    else if (tag[i] === "}" && --depth === 0) break;
  }
  return tag.slice(start, i).trim();
}

/**
 * Spec 0262 (B-12) -- every class that draws a face or a deck icon: what
 * <Avatar> and <DeckIcon> draw (avatars.tsx, deckIcons.tsx), the element each
 * sits in alone (`<span className="gs-life-face"><Avatar .../></span>`), and
 * the face <img>s drawn by hand.
 */
const BADGES = ["pa-medal", "pa-presence"];
function pictureClasses(): Set<string> {
  const found = new Set<string>();
  const add = (cls: string | null) => {
    for (const m of (cls ?? "").matchAll(/(?:^|[\s"`{])((?:pa|gs|bf)-[\w-]+)/g)) found.add(m[1]!);
  };
  for (const file of CODE) {
    if (file.name === "ui/avatars.tsx" || file.name === "depot/deckIcons.tsx") {
      // Each element's own class; a badge on the picture (rank medal, presence dot) sits outside it.
      for (const m of file.text.matchAll(/className=\{?["`](pa-[\w-]+)/g)) {
        if (!BADGES.includes(m[1]!)) found.add(m[1]!);
      }
    }
    for (const m of file.text.matchAll(/<(Avatar|DeckIcon)\b/g)) {
      const tag = tags(file.text.slice(m.index), m[1]!)[0]!;
      const before = file.text.slice(0, m.index);
      const after = file.text.slice(m.index + tag.length);
      const open = /<([a-z]+)\b([^<>]*?)>\s*$/.exec(before);
      if (!open || !tag.endsWith("/>") || !new RegExp(`^\\s*</${open[1]}>`).test(after)) continue;
      add(attribute(open[0], "className"));
    }
    for (const img of tags(file.text, "img")) {
      const src = attribute(img, "src") ?? "";
      const cls = attribute(img, "className") ?? "";
      if (/avatar|caster|face|deckicon|iconOf/i.test(src + cls)) add(cls);
    }
  }
  return found;
}

const NAMES = "PICTURE_XS|PICTURE_S|PICTURE_M|PICTURE_L|PICTURE_XL|ICON|CHAT_FACE|SEAT_AVATAR";
const BY_NAME = new RegExp(`^(${NAMES})$`);
const IN_RAIL = new RegExp(`^inRail\\((${NAMES})\\)$`);

/** A size given by name, or a value this file types as a standard size. */
function standard(value: string, file: string): boolean {
  if (BY_NAME.test(value) || IN_RAIL.test(value)) return true;
  // A size passed on: a parameter typed PictureSize in the same file.
  return /^[a-z]\w*$/.test(value) && new RegExp(`\\b${value}\\??:\\s*PictureSize\\b`).test(file);
}

describe("the five picture sizes (spec 0168, AGENTS UI-008)", () => {
  it("are XS 28, S 40, M 56, L 80, XL 120", () => {
    expect([PICTURE_XS, PICTURE_S, PICTURE_M, PICTURE_L, PICTURE_XL]).toEqual([
      28, 40, 56, 80, 120,
    ]);
    expect([...PICTURE_SIZES]).toEqual([28, 40, 56, 80, 120]);
  });

  it("the lobby's names are three of them", () => {
    expect([CHAT_FACE, ICON, SEAT_AVATAR]).toEqual([PICTURE_XS, PICTURE_S, PICTURE_M]);
  });

  it("the stylesheets have the same five, once", () => {
    const root = readFileSync(join(SRC, "styles.css"), "utf8");
    const step = { xs: 28, s: 40, m: 56, l: 80, xl: 120 };
    for (const [name, px] of Object.entries(step)) {
      expect(root).toContain(`--pa-picture-${name}: ${px}px;`);
    }
    const elsewhere = SHEETS.filter(
      (f) => f.name !== "styles.css" && /--pa-picture-\w+\s*:/.test(f.text),
    ).map((f) => f.name);
    expect(elsewhere).toEqual([]);
  });

  it("the game column's faces read the standard size at 1920x1080 (Q3 A, Q5 A)", () => {
    expect(RAIL_SCALE_AT_1080).toBe(1080 / 900);
    expect(inRail(PICTURE_M) * RAIL_SCALE_AT_1080).toBeCloseTo(56, 9);
    expect(inRail(PICTURE_XS) * RAIL_SCALE_AT_1080).toBeCloseTo(28, 9);
  });

  it("Avatar and DeckIcon accept only a standard size (TypeScript holds every call)", () => {
    const avatars = readFileSync(join(SRC, "ui/avatars.tsx"), "utf8");
    expect(avatars).toMatch(/\n\s+size: PictureSize \| RailSize;\n/);
    const icons = readFileSync(join(SRC, "depot/deckIcons.tsx"), "utf8");
    expect(icons).toMatch(/\bsize: PictureSize \}/);
  });

  it("reads every source file, not a list of pages", () => {
    // The pages the old check named are among them, and many more.
    const names = CODE.map((f) => f.name);
    for (const page of [
      "lobby/LobbyPage.tsx",
      "hall/HallPage.tsx",
      "depot/DecksPage.tsx",
      "account/AccountPage.tsx",
    ]) {
      expect(names).toContain(page);
    }
    expect(names).toContain("battlefield/GameScreen.tsx");
    expect(SHEETS.map((f) => f.name)).toContain("battlefield/game.css");
  });

  it("every <Avatar> and <DeckIcon>, in every file, is sized by name", () => {
    const off: string[] = [];
    let seen = 0;
    for (const file of CODE) {
      for (const tag of [...tags(file.text, "Avatar"), ...tags(file.text, "DeckIcon")]) {
        seen++;
        const size = attribute(tag, "size");
        if (size === null || !standard(size, file.text)) {
          off.push(`${file.name}: ${tag.replace(/\s+/g, " ").slice(0, 120)}`);
        }
      }
    }
    expect(seen).toBeGreaterThan(30);
    expect(off).toEqual([]);
  });

  it("a size passed on is typed PictureSize wherever it is asked for", () => {
    // whoOf(seat, size) in the game's windows: a raw number there would not
    // be a standard size.
    const off: string[] = [];
    for (const file of CODE) {
      for (const m of file.text.matchAll(/\bsize\??:\s*number\b/g)) {
        const line = file.text.slice(0, m.index).split("\n").length;
        const near = file.text
          .split("\n")
          .slice(Math.max(0, line - 4), line + 1)
          .join("\n");
        if (/avatar|whoOf|DeckIcon/i.test(near)) off.push(`${file.name}:${line}`);
      }
      for (const m of file.text.matchAll(/\bwhoOf\??\.?\(([^()]*)\)/g)) {
        const args = m[1]!.split(",").map((a) => a.trim());
        if (args.length > 1 && !standard(args[1]!, file.text)) off.push(`${file.name}: ${m[0]}`);
      }
    }
    expect(off).toEqual([]);
  });

  it("every other face or deck icon <img> is drawn by a class sized with --pa-picture-*", () => {
    const css = SHEETS.map((f) => f.text).join("\n");
    const off: string[] = [];
    for (const file of CODE) {
      if (file.name === "ui/avatars.tsx" || file.name === "depot/deckIcons.tsx") continue;
      for (const tag of tags(file.text, "img")) {
        const src = attribute(tag, "src") ?? "";
        const cls = attribute(tag, "className") ?? "";
        if (!/avatar|caster|face|deckicon|iconOf/i.test(src + cls)) continue;
        if (/\swidth=|\sheight=/.test(tag)) off.push(`${file.name}: numbers on ${tag}`);
        const name = /^"([\w-]+)"$/.exec(cls)?.[1];
        const rule =
          name && new RegExp(`\\.${name}\\s*\\{[^}]*width:[^;]*var\\(--pa-picture-`).test(css);
        if (!rule) off.push(`${file.name}: ${tag.replace(/\s+/g, " ")}`);
      }
    }
    expect(off).toEqual([]);
  });

  // The rules that size a picture, the ring round it or its own box. A
  // container of many (the avatar picker's scrolling grid) is not a picture.
  // Spec 0262 (deep dive 6 B-12): also found by what draws them -- the classes
  // <Avatar> and <DeckIcon> draw, the box each sits in alone, and the face
  // <img>s drawn without them (above) -- so a face under any other name is held.
  const PICTURE_SELECTOR = /(avatar|deck-icon|stack-by|-face\b|portrait|seat-empty)/;
  const PICTURE_CLASSES = pictureClasses();
  const NOT_A_PICTURE = /^\.pa-avatar-(grid|toggle)/;
  const isPicture = (last: string) =>
    (PICTURE_SELECTOR.test(last) ||
      [...last.matchAll(/\.([\w-]+)/g)].some((m) => PICTURE_CLASSES.has(m[1]!))) &&
    !NOT_A_PICTURE.test(last);

  it("the pictures are found by what draws them", () => {
    const drawn = [
      "pa-avatar",
      "pa-avatar-wrap",
      "pa-deck-icon",
      "gs-reveal-face",
      "pa-deck-head-icon",
    ];
    for (const name of drawn) expect(PICTURE_CLASSES.has(name), name).toBe(true);
    expect(PICTURE_CLASSES.has("pa-medal")).toBe(false);
  });
  const SIZING =
    /^(width|height|min-width|min-height|max-width|max-height|inline-size|block-size|flex-basis)$/;
  const FILLS = /^(100%|auto|none|inherit)$/;

  it.each(SHEETS.map((f) => [f.name, f.text] as const))(
    "%s: every picture is sized from --pa-picture-*",
    (_name, text) => {
      const off: string[] = [];
      const body = text.replace(/\/\*[\s\S]*?\*\//g, "");
      for (const m of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const selectors = m[1]!.split(",").map((s) => s.trim());
        const pictures = selectors.filter((s) => {
          const last =
            s
              .split(/\s+|>|\+|~/)
              .filter(Boolean)
              .pop() ?? "";
          return isPicture(last);
        });
        if (pictures.length === 0) continue;
        for (const decl of m[2]!.split(";")) {
          const [prop, ...rest] = decl.split(":");
          const value = rest.join(":").trim();
          if (!prop || !SIZING.test(prop.trim())) continue;
          if (FILLS.test(value) || /var\(--pa-picture-(xs|s|m|l|xl)\)/.test(value)) continue;
          off.push(`${pictures.join(", ")} { ${prop.trim()}: ${value} }`);
        }
      }
      expect(off).toEqual([]);
    },
  );

  // The owner, 2026-12-07 (spec 0168): "the edge should always be on the
  // outside". Every element box is border-box here (styles.css `*`), so a
  // picture's own box with a border or padding inside its width or height
  // shrinks the picture: such a rule must be content-box, add the edge to
  // the standard size (`calc(var(--pa-picture-xl) + 6px)`), or leave its
  // size to the picture inside it. A ring drawn as a shadow takes no room.
  // The empty-seat circle is a stand-in and a die's face is a die, not pictures.
  const NOT_A_FACE = /^\.(pa-room-seat-empty|gs-die-face)/;
  const EDGE_ADDED = /^calc\(var\(--pa-picture-(xs|s|m|l|xl)\) \+ [0-9.]+px\)$/;

  it.each(SHEETS.map((f) => [f.name, f.text] as const))(
    "%s: every picture's edge is outside it",
    (_name, text) => {
      const body = text.replace(/\/\*[\s\S]*?\*\//g, "");
      // Each picture selector's declarations, from every rule that names it.
      const rules = new Map<string, Map<string, string>>();
      for (const m of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        for (const selector of m[1]!.split(",").map((s) => s.trim().replace(/\s+/g, " "))) {
          const last =
            selector
              .split(/\s+|>|\+|~/)
              .filter(Boolean)
              .pop() ?? "";
          if (!isPicture(last) || NOT_A_FACE.test(last)) {
            continue;
          }
          const decls = rules.get(selector) ?? new Map<string, string>();
          for (const decl of m[2]!.split(";")) {
            const [prop, ...rest] = decl.split(":");
            if (prop?.trim()) decls.set(prop.trim(), rest.join(":").trim());
          }
          rules.set(selector, decls);
        }
      }
      const off: string[] = [];
      const some = (value: string | undefined) =>
        value !== undefined && !/^(0|0px|none)(\s|$)/.test(value);
      for (const [selector, decls] of rules) {
        const border = [...decls].some(
          ([prop, value]) =>
            /^border(-(top|right|bottom|left))?(-width)?$/.test(prop) && some(value),
        );
        const padX =
          some(decls.get("padding")) ||
          some(decls.get("padding-left")) ||
          some(decls.get("padding-right"));
        const padY =
          some(decls.get("padding")) ||
          some(decls.get("padding-top")) ||
          some(decls.get("padding-bottom"));
        const sizing = decls.get("box-sizing");
        if (sizing === "content-box") continue;
        if (sizing === "border-box" && (border || padX || padY)) {
          off.push(`${selector}: box-sizing: border-box with an edge inside`);
          continue;
        }
        for (const [dim, pad] of [
          ["width", padX],
          ["height", padY],
        ] as const) {
          const size = decls.get(dim);
          if ((border || pad) && size && !FILLS.test(size) && !EDGE_ADDED.test(size)) {
            off.push(`${selector}: ${dim} ${size} holds its own edge`);
          }
        }
      }
      expect(off).toEqual([]);
    },
  );

  it("the leaderboard's deck icon is the size of the player's picture (owner 2026-10-28)", () => {
    const source = readFileSync(join(SRC, "hall", "Leaderboard.tsx"), "utf8");
    const sizes = tags(source, "DeckIcon").map((tag) => attribute(tag, "size"));
    expect(sizes).toEqual(["ICON"]);
  });
});

// Spec 0262 (Phase 12 Decision 128 S2 A; deep dive 6 B-12) -- every small icon
// outside UI-008 is on one scale, 16, 20, 24, 28 or 40 px: an <svg> sized in
// code, an icon component's size, and a stylesheet rule sizing an icon (an svg
// or img, or a class that names one: -mark, -eye, -icon, -sign, -tick, -medal,
// -pic, -pause, -badge, -tile). Faces and deck icons are UI-008's above; mana
// symbols are words (Decision 128 S5 A) and follow the text; the act coin's
// picture is sized by its ring (Decision 122).
describe("F-0262-I · small icons on one scale (Decision 128 S2 A)", () => {
  const ICON_SIZES = [16, 20, 24, 28, 40];
  const SMALL = 40;
  const ICON =
    // Spec 0267 item 12 (B-06): a picture's own class -ticket and -cup too.
    /(?:^|[\s>+~])(?:svg|img)$|\.[\w-]+-(?:mark|eye|icon|sign|tick|medal|pic|pause|badge|tile|ticket|cup)$/;
  const MANA = /^\.(?:gs-mana-n|gs-win-colour) img$/;
  // The act coin's picture is its ring's inside less its clearance (46 - 2 x 3 - 2 x 3,
  // Decision 122: "each inside its circle"), not an icon size.
  const COIN = /^\.gs-coin-pic$/;
  const off = (n: number) => n <= SMALL && !ICON_SIZES.includes(n);

  it("every stylesheet's icons", () => {
    const found: string[] = [];
    for (const sheet of SHEETS) {
      if (sheet.name.startsWith("battlefield/catalog/")) continue;
      const body = sheet.text.replace(/\/\*[\s\S]*?\*\//g, "");
      for (const m of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const w = /(?:^|[;\s])width:\s*([\d.]+)px/.exec(m[2]!)?.[1];
        const h = /(?:^|[;\s])height:\s*([\d.]+)px/.exec(m[2]!)?.[1];
        if (!w || w !== h || !off(Number(w))) continue;
        for (const selector of m[1]!.split(",").map((s) => s.trim().replace(/\s+/g, " "))) {
          const plain = selector.replace(/::?[\w-]+(\([^)]*\))?/g, "");
          if (ICON.test(plain) && !MANA.test(plain) && !COIN.test(plain))
            found.push(`${sheet.name}: ${selector} ${w}px`);
        }
      }
    }
    expect(found).toEqual([]);
  });

  it("every icon drawn in code", () => {
    const found: string[] = [];
    for (const file of CODE) {
      if (file.name.startsWith("battlefield/catalog/") || /Dev\w*Page\.tsx$/.test(file.name))
        continue;
      for (const tag of tags(file.text, "svg")) {
        if (/\sx=/.test(tag)) continue; // a drawing inside a drawing
        const w = /\swidth="(\d+)"/.exec(tag)?.[1];
        const h = /\sheight="(\d+)"/.exec(tag)?.[1];
        if (w && w === h && Number(w) > 0 && off(Number(w))) found.push(`${file.name}: ${tag}`);
      }
      for (const m of file.text.matchAll(/<(\w*Icon|Hourglass)\b[^>]*\ssize=\{(\d+)\}/g)) {
        if (off(Number(m[2]))) found.push(`${file.name}: <${m[1]} size={${m[2]}}>`);
      }
      // Spec 0267 item 12 (B-06) -- an <img> sized in code (the Hall's trophy cups).
      for (const tag of tags(file.text, "img")) {
        const w = /\swidth=\{(\d+)\}/.exec(tag)?.[1];
        const h = /\sheight=\{(\d+)\}/.exec(tag)?.[1];
        if (w && w === h && off(Number(w))) found.push(`${file.name}: ${tag.replace(/\s+/g, " ")}`);
      }
    }
    expect(found).toEqual([]);
  });
});
