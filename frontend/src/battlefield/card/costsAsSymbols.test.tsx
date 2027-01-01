// @vitest-environment jsdom
// Every kind of game message that can name a cost draws it as mana symbols (the owner's choice).
// (testing/test-setup.ts also refuses a cost shown as text in any other page test.)

import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { MessageNote } from "../sigils/ControlNote";
import { SaidWords } from "../sigils/SigilParts";
import { PlayLogView } from "../windows/GameChat";
import { WindowButton, WindowHead } from "../windows/GameWindow";
import { NothingNote } from "../windows/ActionPopup";

const box = { x: 0, y: 0, w: 100, h: 140, scale: 1, rotation: 0, z: 1 };
const log = (parts: unknown[]) => (
  <PlayLogView
    lines={[{ n: 1, rev: 1, turn: 1, active: 1, step: "Main 1", kind: "cast", parts }] as never}
    nameOf={() => "Pat"}
    mySeat={1}
    onInspect={() => false}
  />
);

const SAID: Record<string, ReactNode> = {
  "a window's title": <WindowHead from="Ward" title="Pay {5}{B}{B}?" />,
  "a window's button": <WindowButton>Pay {"{5}{B}{B}"}</WindowButton>,
  "a note with its reason": (
    <MessageNote className="x" text="Ward: pay {5}{B}{B}, or it is countered." />
  ),
  "a wrong click's note": (
    <NothingNote box={box} text="You can't pay {5}{B}{B}." onDone={() => undefined} />
  ),
  "a sigil's words": <SaidWords text="Pat must pay {5}{B}{B}" theirs="Pat" />,
  "the play log": log([{ player: 1 }, " paid {5}{B}{B}"]),
  "an ability in the play log": log([{ name: "Scar", label: "Flashback {5}{B}{B}" }]),
};

describe("a cost is drawn as its mana symbols in", () => {
  it.each(Object.keys(SAID))("%s", (where) => {
    const c = render(<>{SAID[where]}</>).container;
    expect(c.querySelectorAll(".bf-pip")).toHaveLength(3);
    expect(c.textContent).not.toMatch(/[{}]/);
  });
});
