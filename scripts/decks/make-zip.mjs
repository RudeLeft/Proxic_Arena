// Build a zip from files on disk, anywhere.
//
//   node scripts/decks/make-zip.mjs <out.zip> <file> [file...]
//
// Members are stored under their basename, which is what a deck
// package wants: a decklist at the root, not a path.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, dirname } from "node:path";
import { zipOf } from "./zip.mjs";

const [out, ...files] = process.argv.slice(2);

if (!out || files.length === 0) {
  console.error("usage: node scripts/decks/make-zip.mjs <out.zip> <file> [file...]");
  process.exit(2);
}

mkdirSync(dirname(out), { recursive: true });
writeFileSync(
  out,
  zipOf(files.map((file) => ({ name: basename(file), data: readFileSync(file) }))),
);
