// Tests only. The signed-in pages' sheets as one text, and inline
// styles as jsdom gives them back: jsdom 31 keeps an element's inline
// style the way a browser does (CSSOM): numbers to six significant digits, a
// bare 0 length as "0px", -0 as 0, colours as rgb(), a shadow's colour first.
// Our code hands the browser raw strings (a keyframe's transform, a
// placement() worked out in full precision); a test that compares one with
// what an element's style now says must first put it through the same door.

import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { expect } from "vitest";

const SRC = join(__dirname, "..");

/** A sheet that is a list of others, and the sheets it brings in, in its order: paths under src/. */
export const sheetParts = (list: string): readonly string[] => [
  list,
  ...[...readFileSync(join(SRC, list), "utf8").matchAll(/^@import "([^"]+)";/gm)].map((m) =>
    posix.join(posix.dirname(list), m[1]!),
  ),
];

/** shell/app.css and the sheets it brings in, then the two pages' own that come after it. */
export const APP_SHEETS = [
  ...sheetParts("shell/app.css"),
  "admin/admin.css",
  "builder/builder.css",
];

/** The signed-in pages' look as the browser has it: every sheet of APP_SHEETS, the import lines left out. */
export const appCss = (): string =>
  APP_SHEETS.map((file) =>
    readFileSync(join(SRC, file), "utf8").replace(/^@import .*$/gm, ""),
  ).join("\n");

/** [value] as an element's inline [property] gives it back. */
export function styled(property: string, value: unknown): string {
  const probe = document.createElement("div");
  probe.style.setProperty(property, String(value));
  const kept = probe.style.getPropertyValue(property);
  // A value the style refuses reads back "": two refused values would then
  // compare equal and prove nothing.
  if (kept === "" && String(value) !== "") throw new Error(`not a ${property}: ${String(value)}`);
  return kept;
}

/** A transform as an element's inline style gives it back. */
export const asTransform = (value: unknown): string => styled("transform", value);

/** A colour as an element's inline style gives it back (#2aa84a -> rgb(42, 168, 74)). */
export const asColour = (value: string): string => styled("color", value);

/**
 * How far a length read back from a style may sit from the number written:
 * six significant digits keep 0.005 px of a coordinate under 10,000 px, and
 * a centre or a difference adds two of them.
 */
export const STYLE_PX = 0.01;

/** Each of [expected]'s numbers, as [actual] read them back from a style: within STYLE_PX. */
export function nearPx(
  actual: Readonly<Record<string, number>>,
  expected: Readonly<Record<string, number>>,
): Record<string, number> {
  // Each key keeps actual's number when it is near enough, so a miss shows both.
  return Object.fromEntries(
    Object.entries(expected).map(([key, want]) => {
      const got = actual[key];
      return [key, got !== undefined && Math.abs(got - want) <= STYLE_PX ? want : (got ?? NaN)];
    }),
  );
}

/** [actual]'s numbers are [expected]'s, as a style reads them back (within STYLE_PX). */
export function expectNearPx(
  actual: Readonly<Record<string, number>>,
  expected: Readonly<Record<string, number>>,
): void {
  expect(nearPx(actual, expected)).toEqual({ ...expected });
}
