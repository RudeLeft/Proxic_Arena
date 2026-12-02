// Spec 0130 step 8a -- Vite 8 minifies the built CSS with Lightning CSS
// (Vite 7 used esbuild). Lightning CSS 1.33 turns an `animation` shorthand
// that names no keyframes ("animation: 2.4s ease-in-out infinite", with
// `animation-name` set by another rule) into "animation: none": the duration
// and the repeat are lost and the look stands still. The waiting player's
// plate glow stopped breathing that way (CI run 46900349424). Every style
// file is put through the same minifier here, and no animation may come out
// as "none" that was not "none" going in.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { transform } from "lightningcss";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "../../src");

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? cssFiles(join(dir, e.name))
      : e.name.endsWith(".css")
        ? [join(dir, e.name)]
        : [],
  );
}

// Vite 8's default CSS target, "baseline-widely-available".
const targets = {
  chrome: 111 << 16,
  edge: 111 << 16,
  firefox: 114 << 16,
  safari: (16 << 16) | (4 << 8),
};

const nones = (css: string) => (css.match(/(?<![\w-])animation\s*:\s*none\s*[;}!]/g) ?? []).length;

describe("spec 0130 step 8a: the CSS minifier keeps every animation", () => {
  const files = cssFiles(SRC);

  it("finds the style files", () => {
    expect(files.length).toBeGreaterThan(3);
  });

  it.each(files.map((f) => [f.slice(SRC.length + 1)]))("%s: no animation becomes none", (rel) => {
    const code = readFileSync(join(SRC, rel));
    const out = transform({ filename: rel, code, minify: true, targets }).code.toString();
    expect(nones(out)).toBe(nones(code.toString()));
  });

  it("the shorthand without a name is what it drops (the cause, as found)", () => {
    const out = transform({
      filename: "a.css",
      code: Buffer.from(
        ".a:before{animation:2.4s ease-in-out infinite}.b:before{animation-name:x}",
      ),
      minify: true,
      targets,
    }).code.toString();
    expect(nones(out)).toBe(1);
  });
});
