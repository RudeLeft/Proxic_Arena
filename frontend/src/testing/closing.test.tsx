// @vitest-environment jsdom
// How things are put away (the owner's choice): one × for what you only look at, a word for what asks you
// to do something, and one rule for Escape and a click outside.

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { AwayWindow } from "../battlefield/windows/AwayWindow";
import { OutWindow } from "../battlefield/windows/OutWindow";
import { PauseWindow } from "../battlefield/windows/pause";
import { BuilderFromList } from "../builder/BuilderFromList";
import { BuilderWindow } from "../builder/BuilderWindow";
import { ReportDialog } from "../report/ReportDialog";

const src = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = readdirSync(src, { recursive: true, encoding: "utf8" })
  .map((n) => n.replace(/\\/g, "/"))
  .filter((n) => n.endsWith(".tsx") && !n.includes(".test."))
  .map((name) => ({ name, text: readFileSync(join(src, name), "utf8") }));

const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

describe("one × button", () => {
  /** A cross that takes one thing out, or marks a line: none of them closes anything. */
  const OTHER_CROSSES = [
    "battlefield/catalog/entries.tsx",
    "builder/BuilderCompare.tsx",
    "builder/BuilderDeckLines.tsx",
    "builder/FilterTag.tsx",
    "report/ReportDialog.tsx",
    "ui/WindowClose.tsx",
  ];

  it("the cross is drawn in WindowClose, and nowhere else but on a filter's tag, a picked card and a mark", () => {
    const drawn = files.filter(({ text }) => text.includes("<CloseMark />")).map((f) => f.name);
    expect(drawn.sort()).toEqual(OTHER_CROSSES);
  });

  it("every × on the game screen says Close in the game's own note, never the browser's grey box", () => {
    const grey = files
      .filter(({ name }) => name.startsWith("battlefield/"))
      .filter(({ text }) =>
        (text.match(/<WindowClose\b[^>]*>/g) ?? []).some((x) => !/\sgame\b/.test(x)),
      );
    expect(grey.map((f) => f.name)).toEqual([]);
  });
});

describe("a window you only look at", () => {
  it("has the ×, and Escape and a click outside close it; a click inside does not", () => {
    const close = vi.fn();
    const { container } = render(
      <BuilderWindow title="Deck Stats" onClose={close}>
        <p>Curve</p>
      </BuilderWindow>,
    );
    fireEvent.click(screen.getByText("Curve"));
    expect(close).toHaveBeenCalledTimes(0);
    fireEvent.click(screen.getByTitle("Close"));
    escape();
    fireEvent.click(container.querySelector(".pa-db-veil")!);
    expect(close).toHaveBeenCalledTimes(3);
  });
});

describe("a window with typing in it", () => {
  const list = () => {
    const close = vi.fn();
    const view = render(<BuilderFromList onMade={() => {}} onClose={close} />);
    return { close, outside: () => fireEvent.click(view.container.querySelector(".pa-db-veil")!) };
  };

  it("From a List: no ×; empty, Escape closes it and a click outside does not", () => {
    const { close, outside } = list();
    expect(screen.queryByTitle("Close")).toBeNull();
    outside();
    expect(close).not.toHaveBeenCalled();
    escape();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("From a List with a list in it: Escape asks, and keeps it or throws it away", () => {
    const { close, outside } = list();
    const box = screen.getByLabelText<HTMLTextAreaElement>("The List");
    fireEvent.change(box, { target: { value: "4 Lightning Bolt" } });
    outside();
    escape();
    expect(screen.getByText("Throw Away Your List?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Keep List" }));
    expect(screen.queryByText("Throw Away Your List?")).toBeNull();
    expect(box.value).toBe("4 Lightning Bolt");
    escape();
    // Escape is "no" here too.
    escape();
    expect(screen.queryByText("Throw Away Your List?")).toBeNull();
    expect(close).not.toHaveBeenCalled();
    escape();
    fireEvent.click(screen.getByRole("button", { name: "Throw It Away" }));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("Report a Problem: closes when empty, asks once something is written", () => {
    const close = vi.fn();
    const view = render(
      <MemoryRouter>
        <ReportDialog picture={null} onClose={close} />
      </MemoryRouter>,
    );
    escape();
    expect(close).toHaveBeenCalledTimes(1);
    fireEvent.change(view.container.querySelector("textarea")!, { target: { value: "It froze" } });
    escape();
    expect(close).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Throw Away Your Report?")).toBeTruthy();
  });
});

describe("the game's own messages: Escape is the safe button, and there is no ×", () => {
  const safe = vi.fn();
  const other = vi.fn();
  const windows = {
    "You're Out": (
      <OutWindow why="" onStay={safe} onLeave={() => (other(), Promise.resolve(null))} />
    ),
    "Connection Dropped": <PauseWindow name="Pat" face={null} onClose={safe} />,
    Away: (
      <AwayWindow
        name="Pat"
        face={null}
        minutes={10}
        note={null}
        sent={false}
        onWait={safe}
        onEnd={other}
      />
    ),
  };
  for (const [name, window] of Object.entries(windows))
    it(name, () => {
      safe.mockClear();
      const { container } = render(window);
      fireEvent.pointerDown(document.body);
      fireEvent.click(document.body);
      expect(safe).not.toHaveBeenCalled();
      escape();
      expect(safe).toHaveBeenCalledTimes(1);
      expect(other).not.toHaveBeenCalled();
      expect(container.querySelector(".pa-window-close")).toBeNull();
    });
});
