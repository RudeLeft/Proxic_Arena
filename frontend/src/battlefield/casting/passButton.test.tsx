// @vitest-environment jsdom

// Which "no" Esc presses (the owner's choice: the owner, 2026-12-26: every window's). keyButton
// presses the one button marked data-key="esc", so a window may never mark two.

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { keyButton } from "./choosing";
import { PassButton } from "../windows/questionParts";

const esc = (buttons: React.ReactNode) =>
  keyButton(render(<div className="gs-win">{buttons}</div>).container, "Escape")?.textContent ??
  null;
const pass = (word: string, beside = false) => (
  <PassButton word={word} busy={false} onPass={() => {}} escape={!beside} />
);

describe("PassButton · Esc", () => {
  it.each(["No", "Pass", "Don't Crank", "Don't Put a Sticker", "Keep Them"])(
    "%s is the window's no: Esc presses it",
    (word) => expect(esc(pass(word))).toBe(word),
  );
  it("Done is not a no: Esc leaves it", () => expect(esc(pass("Done"))).toBeNull());
  it("beside the window's own decline, Esc presses the decline", () =>
    expect(
      esc(
        <>
          <button data-key="esc">Don't Draw</button>
          {pass("Pass", true)}
        </>,
      ),
    ).toBe("Don't Draw"));
});
