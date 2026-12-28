// Build a deck package from a tracked fixture.
//
//   node scripts/decks/make-ci-deck.mjs [outputPath] [fixtureDir] [face...] [--crops]
//                                 [--printings] [--not-a-picture=<Name>...]
//                                 [--no-picture=<Name>...]
//                                 [--old-pictures] [--pictures <dir>]
//
// --pictures <dir> is LOCAL ONLY (Phase 12 Gate 9): real pictures from the
// owner's corpus, written under local/, never committed, never in ci.yml.
// See docs/build-and-test/GATE_9_REAL_PICTURES.md.
//
// --crops, --printings, --not-a-picture=, --no-picture= and --old-pictures are described
// where they are read below (specs 0051, 0053, 0114 and 0165). Every
// picture is a WebP (spec 0165), drawn by hand below. Any further arguments are face names to draw a picture for besides the
// decklist's -- the back of a card that turns over, as Deck Builder
// bundles it (spec 0008's Turn over: "Insectile Aberration" beside a
// list of "Delver of Secrets").
//
// Produces a minimal, legal Deck Builder package. Defaults to the
// CI gate deck: protocol/fixtures/ci-deck/ -> frontend/build/ci-deck.zip.
//
// A second fixture exists because the gate deck is basics only, on
// purpose (see its README: every name resolves in any Forge pool).
// A deck of 65 lands can never cast anything, so it cannot reach a
// decision that only a spell asks for. protocol/fixtures/
// planeswalker-deck/ is for those.
//
// Why this exists: the real export is gitignored because it carries
// Wizards of the Coast artwork, so on CI there is no package to
// import and every import test would skip itself. A gate that skips
// the deck pipeline has tested nothing while reporting success.
//
// Written by hand rather than with a zip library, because adding a
// dependency to produce 400 bytes of STORED entries is a worse
// trade than 60 lines of the format. Entries are stored, not
// deflated: a basics decklist compresses to nothing worth the code.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const here = dirname(fileURLToPath(import.meta.url));

// Phase 12 Gate 9 -- LOCAL ONLY: --pictures <dir> (or --pictures=<dir>) gives
// every card whose name has a picture in <dir> ("Opt [J25].png", the Mechanics
// Lab corpus's naming) that real picture instead of its colour block, so the
// owner can read a screenshot. Wizards artwork: such a package is written under
// local/ and never committed (GIT-001), and no ci.yml line may use it
// (ci/tests/ci-decks.mjs --self-test). Taken out of the arguments before anything
// else reads them, so without it every other argument means what it always did.
const args = process.argv.slice(2);
let picturesDir = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--pictures") {
    picturesDir = args[i + 1];
    if (!picturesDir) throw new Error("--pictures needs a folder");
    args.splice(i, 2);
    i--;
  } else if (args[i].startsWith("--pictures=")) {
    picturesDir = args[i].slice("--pictures=".length);
    args.splice(i, 1);
    i--;
  }
}

const out = args[0] ?? join(here, "..", "..", "frontend", "build", "ci-deck.zip");
const fixtureDir =
  args[1] ?? join(here, "..", "..", "protocol", "fixtures", "ci-deck");

// CRC-32, because a zip entry carries one and readers check it.
const table = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = table[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function u16(value) {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(value);
  return b;
}

function u32(value) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(value >>> 0);
  return b;
}

/**
 * A solid-colour PNG, generated rather than shipped.
 *
 * Artwork is optional, but leaving it out means CI never exercises
 * the art pipeline -- decode, dimension check, content-addressed
 * store, display derivative, and the Phase 4 authorization that
 * guards it. That is a lot of surface to leave untested because the
 * only real images are copyrighted.
 *
 * 60x84 keeps the card aspect and clears ArtStore's 50px minimum,
 * which exists to reject thumbnails pretending to be card scans.
 */
function png(width, height, rgb) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([u32be(data.length), body, crc]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour
  // 10-12: compression, filter, interlace all zero.

  // One filter byte per scanline, then raw RGB triples.
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * 3);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const at = row + 1 + x * 3;
      raw[at] = rgb[0];
      raw[at + 1] = rgb[1];
      raw[at + 2] = rgb[2];
    }
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Spec 0165 -- a lossless WebP (VP8L), written by hand as the PNG above is:
 * since spec 0165 Arena takes WebP card pictures and art crops only.
 *
 * No transforms, no colour cache, one group of five prefix codes (green, red,
 * blue, alpha, distance), each a "simple" code (VP8L's own shortcut for one
 * or two symbols). So every channel may hold at most two values across the
 * picture: one value costs no bits a pixel, two cost one bit (the smaller
 * value is bit 0, as a canonical code orders them). A solid colour is a few
 * dozen bytes whatever its size; the crop's two-colour checker one bit a
 * channel. `pixel(x, y)` gives [r, g, b]; alpha is always 255.
 */
function webp(width, height, pixel) {
  const bytes = [];
  let pending = 0;
  let count = 0;
  const put = (value, bits) => {
    for (let i = 0; i < bits; i++) {
      pending |= ((value >>> i) & 1) << count;
      count++;
      if (count === 8) {
        bytes.push(pending);
        pending = 0;
        count = 0;
      }
    }
  };
  const rows = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) rows.push(pixel(x, y));
  }
  // Each channel's values, smallest first: green, red, blue (VP8L's order).
  const channels = [1, 0, 2].map((c) => [...new Set(rows.map((p) => p[c]))].sort((a, b) => a - b));
  if (channels.some((values) => values.length > 2)) {
    throw new Error("webp(): at most two values a channel");
  }
  const simple = (values) => {
    put(1, 1); // simple code
    put(values.length - 1, 1);
    if (values.length === 1 && values[0] < 2) {
      put(0, 1);
      put(values[0], 1);
    } else {
      put(1, 1);
      put(values[0], 8);
      if (values.length === 2) put(values[1], 8);
    }
  };
  put(0x2f, 8); // signature
  put(width - 1, 14);
  put(height - 1, 14);
  put(0, 1); // no alpha used
  put(0, 3); // version 0
  put(0, 1); // no transform
  put(0, 1); // no colour cache
  put(0, 1); // no meta prefix codes
  for (const values of channels) simple(values);
  simple([255]); // alpha
  simple([0]); // distance (never used)
  for (const p of rows) {
    [1, 0, 2].forEach((c, i) => {
      if (channels[i].length === 2) put(p[c] === channels[i][0] ? 0 : 1, 1);
    });
  }
  if (count > 0) put(0, 8 - count);
  const data = Buffer.from(bytes);
  const padded = data.length + (data.length & 1);
  const riff = Buffer.alloc(20 + padded);
  riff.write("RIFF", 0, "ascii");
  riff.writeUInt32LE(12 + padded, 4);
  riff.write("WEBPVP8L", 8, "ascii");
  riff.writeUInt32LE(data.length, 16);
  data.copy(riff, 20);
  return riff;
}

function u32be(value) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(value >>> 0);
  return b;
}

const members = readdirSync(fixtureDir)
  // README.md is documentation for humans, and §2 of the package
  // format permits exactly one .txt at the root and nothing else.
  // Shipping the README inside the package would make it invalid.
  .filter((name) => name.endsWith(".txt"))
  .map((name) => ({ name, data: readFileSync(join(fixtureDir, name)) }));

if (members.length !== 1) {
  throw new Error(`expected exactly one .txt in ${fixtureDir}, found ${members.length}`);
}

// One image per distinct card NAME (§5), under real_cards/.
//
// READ OFF THE DECKLIST rather than listed here, so a new fixture
// needs no edit to this file and cannot be half-added -- a deck
// whose artwork list was written separately is a deck with a
// missing image, and §5 makes artwork optional in a way that
// would hide it.
//
// The set bracket is dropped because the importer matches on the
// NAME and ignores it, which is also why "[CI]" is honest here:
// these are not real card images and are not meant to pass as any
// printing.
//
// The colours exist only so a person looking at an imported deck
// sees different cards rather than identical grey rectangles.
const extra = args.slice(2);
const withCrops = extra.includes("--crops");
const withPrintings = extra.includes("--printings");
// Spec 0165 -- with --old-pictures, the card pictures are PNGs, as Deck
// Builders before 1.4.8 sent them (and the PNG writer above is kept for
// this alone): Arena refuses the whole deck with one sentence asking for
// Deck Builder 1.4.9 or later (OLD_PICTURE_FORMAT; the refusal test in
// frontend/e2e/match-wording-pages.spec.ts). Without it every picture is a
// WebP, the only kind Arena takes since spec 0165.
const oldPictures = extra.includes("--old-pictures");
const pictureKind = oldPictures ? "png" : "webp";
const picture = (rgb) =>
  oldPictures ? png(60, 84, rgb) : webp(60, 84, () => rgb);
// Spec 0114 -- with --not-a-picture=<Name>, that card's picture is a few
// bytes of text under its picture name (.webp since spec 0165), so the
// import refuses it as "not a WebP file" (F-0114-F,
// frontend/e2e/match-wording-pages.spec.ts).
const notPictures = new Set(
  extra.filter((arg) => arg.startsWith("--not-a-picture=")).map((arg) => arg.slice(16)),
);
// Spec 0220 (Decision 95 S4 A) -- with --no-picture=<Name>, that card has no
// picture in the package at all, as a Deck Builder export that could not
// fetch one: the game shows its words in the picture's place
// (frontend/e2e/match-card-words.spec.ts).
const noPictures = new Set(
  extra.filter((arg) => arg.startsWith("--no-picture=")).map((arg) => arg.slice(13)),
);
const faces = extra.filter((arg) => !arg.startsWith("--"));

const cardNames = [
  ...new Set(
    String(members[0].data)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("//"))
      // "4 Elspeth Resplendent [SNC:12]" -> "Elspeth Resplendent"
      .map((line) => line.replace(/^\d+\s+/, "").replace(/\s*\[[^\]]*\]\s*$/, ""))
      // A two-faced card's image is filed under its FRONT face, as
      // the real exporter does ("Reckless Stormseeker [MID].png");
      // the full "A // B" would put a slash in the member path. Its
      // BACK face gets its own image under its own name, as the
      // exporter does since 2026-10-21 (PHASE_07 §7.59): "Insectile
      // Aberration [CI].png" beside "Delver of Secrets [CI].png".
      .flatMap((name) => name.split(" // ").map((face) => face.trim()))
      .filter(Boolean)
      .concat(faces),
  ),
];


/**
 * --pictures: the real picture of each name that has one in `dir`, as a WebP
 * made the Deck Builder's way (Proxic_Deck_Builder mtgdb/arena/pictures.py,
 * Arena spec 0147/0165): full size, see-through corners filled with the
 * border's colour, quality 90, method 4. Arena keeps a WebP as it came and
 * makes its own table copy, so nothing is resized (the 745x1040 scans are
 * inside ArtStore's 50..4000). The match is on the name before " [SET]"; a
 * two-faced card's file is its front face's, as the exporter names it. Pillow
 * does the encoding (node has no WebP encoder, and the hand writer above draws
 * two values a channel). Returns Map name -> { set, data }.
 */
function realPictures(dir, names) {
  const files = new Map();
  for (const file of readdirSync(dir).sort()) {
    const match = file.match(/^(.+?) \[([^\]]+)\]\.(png|webp)$/i);
    if (!match) continue;
    const name = match[1].split(" // ")[0].trim();
    if (names.includes(name) && !files.has(name))
      files.set(name, { set: match[2], path: resolve(dir, file), webp: match[3].toLowerCase() === "webp" });
  }
  const found = new Map();
  const scratch = mkdtempSync(join(tmpdir(), "make-ci-deck-"));
  try {
    const jobs = [];
    for (const [name, f] of files) {
      if (f.webp) found.set(name, { set: f.set, data: readFileSync(f.path) });
      else jobs.push([f.path, join(scratch, `${jobs.length}.webp`), name]);
    }
    if (jobs.length) {
      const python = [
        "import json, sys",
        "from PIL import Image",
        "for source, target in json.loads(sys.argv[1]):",
        "    with Image.open(source) as image:",
        "        picture = image.convert('RGBA')",
        "    width, height = picture.size",
        "    r, g, b, _ = picture.getpixel((int(width * 0.02), height // 2))",
        "    opaque = Image.new('RGB', picture.size, (r, g, b))",
        "    opaque.paste(picture, mask=picture.getchannel('A'))",
        "    opaque.save(target, 'WEBP', quality=90, method=4)",
      ].join("\n");
      const run = spawnSync(
        process.env.PROXIC_PYTHON ?? "python",
        ["-I", "-c", python, JSON.stringify(jobs.map(([s, t]) => [s, t]))],
        { encoding: "utf8" },
      );
      if (run.status !== 0)
        throw new Error(`--pictures: Pillow could not make the WebPs (${run.error ?? run.stderr})`);
      for (const [, target, name] of jobs)
        found.set(name, { set: files.get(name).set, data: readFileSync(target) });
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  return found;
}

if (picturesDir && oldPictures) throw new Error("--pictures makes WebPs; it cannot go with --old-pictures");
if (picturesDir && !existsSync(picturesDir)) throw new Error(`--pictures: no folder ${picturesDir}`);
const real = picturesDir
  ? realPictures(picturesDir, cardNames.filter((name) => !notPictures.has(name)))
  : new Map();
if (picturesDir) console.log(`--pictures: ${real.size} of ${cardNames.length} names have a real picture`);

const artwork = cardNames.filter((name) => !noPictures.has(name)).map((name) => {
  const picked = real.get(name);
  // The real picture under its own set, as the exporter names it.
  if (picked) return { name: `real_cards/${name} [${picked.set}].webp`, data: picked.data };
  // A colour from the name, so it is stable across runs and
  // distinct between cards without a table to maintain.
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  const rgb = [60 + (hash % 150), 60 + ((hash >>> 8) % 150), 60 + ((hash >>> 16) % 150)];
  const data = notPictures.has(name) ? Buffer.from("this is not a picture\n") : picture(rgb);
  return { name: `real_cards/${name} [CI].${pictureKind}`, data };
});

members.push(...artwork);

// Spec 0053 -- with --printings, a picture of its own for every printing of a
// name after the deck's first, as the Deck Builder sends them:
// real_cards/<Name> [SET-NUM].webp ("4 Mountain [DD1:60]" -> "Mountain
// [DD1-60].webp"). The first printing keeps the name's picture above. Each
// gets a colour of its own, so a hand of several printings shows several.
if (withPrintings) {
  const seen = new Set();
  for (const line of String(members[0].data).split(/\r?\n/)) {
    const match = line.trim().match(/^\d+\s+(.+?)\s+\[([^:\]]+):([^\]]+)\]$/);
    if (!match) continue;
    const [, name, set, number] = match;
    if (!seen.has(name)) {
      seen.add(name);
      continue;
    }
    let hash = 7;
    for (const ch of `${name}|${set}|${number}`) hash = (hash * 131 + ch.codePointAt(0)) >>> 0;
    const rgb = [40 + (hash % 200), 40 + ((hash >>> 8) % 200), 40 + ((hash >>> 16) % 200)];
    members.push({ name: `real_cards/${name} [${set}-${number}].${pictureKind}`, data: picture(rgb) });
  }
}

// Spec 0051 -- with --crops, an art crop for every picture, as the Deck
// Builder sends them: art_crops/<Name> [CI].webp (spec 0165; a JPEG before).
// One small yellow-and-blue checker for all of them, unlike any card's solid
// colour, so a screenshot tells the crop from the zoomed picture at a
// glance: 96 by 72 in 12-pixel squares, drawn by the WebP writer above (it
// was a base64 JPEG; two colours keep each channel to the writer's two
// values).
if (withCrops) {
  const yellow = [240, 200, 40];
  const blue = [40, 80, 200];
  const crop = webp(96, 72, (x, y) => ((Math.floor(x / 12) + Math.floor(y / 12)) % 2 ? blue : yellow));
  members.push(
    ...cardNames.map((name) => ({ name: `art_crops/${name} [${real.get(name)?.set ?? "CI"}].webp`, data: crop })),
  );
}


const locals = [];
const central = [];
let offset = 0;

for (const member of members) {
  const nameBytes = Buffer.from(member.name, "utf8");
  const crc = crc32(member.data);
  const size = member.data.length;

  const local = Buffer.concat([
    u32(0x04034b50),
    u16(20), // version needed
    u16(0x0800), // UTF-8 names
    u16(0), // stored
    u16(0),
    u16(0), // time, date
    u32(crc),
    u32(size),
    u32(size),
    u16(nameBytes.length),
    u16(0),
    nameBytes,
    member.data,
  ]);
  locals.push(local);

  central.push(
    Buffer.concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0x0800),
      u16(0),
      u16(0),
      u16(0),
      u32(crc),
      u32(size),
      u32(size),
      u16(nameBytes.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      nameBytes,
    ]),
  );
  offset += local.length;
}

const centralBuffer = Buffer.concat(central);
const zip = Buffer.concat([
  ...locals,
  centralBuffer,
  Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(central.length),
    u16(central.length),
    u32(centralBuffer.length),
    u32(offset),
    u16(0),
  ]),
]);

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, zip);
console.log(`${out}  ${zip.length} bytes  ${members.length} members`);
