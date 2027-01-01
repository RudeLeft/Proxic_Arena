// @vitest-environment jsdom

// A question whose card is at the left opens clear of the reports column,
// not on top of it (Bonesplitter's equip, asked while a report was open).

import { useRef } from "react";
import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Bubble } from "./GameWindow";
import { useTellsReportPlace } from "./reportPlace";
import { geometry as geometryOf } from "../board/geometry";

/** The column as it lay: 440 wide at the left, its foot at 620. */
const COLUMN = { offsetLeft: 44, offsetTop: 309, offsetWidth: 440, offsetHeight: 311 };
function Column() {
  const ref = useRef<HTMLDivElement | null>(null);
  useTellsReportPlace(ref);
  return (
    <div
      ref={(el) => {
        ref.current = el;
        if (el)
          for (const [name, value] of Object.entries(COLUMN))
            Object.defineProperty(el, name, { value, configurable: true });
      }}
    />
  );
}

const geometry = geometryOf({ width: 1920, height: 1080 });
const bonesplitter = { x: 750, y: 547, w: 137, h: 192, scale: 1, rotation: 0, z: 0 };
const asked = (report: boolean) => {
  const c = render(
    <>
      {report && <Column />}
      <Bubble
        anchor={bonesplitter}
        geometry={geometry}
        from="Bonesplitter"
        title="Equip"
        actions={null}
      >
        Choose a target creature you control.
      </Bubble>
    </>,
  ).container;
  const win = c.querySelector<HTMLElement>(".gs-bubble")!;
  return { x: parseFloat(win.style.left), y: parseFloat(win.style.top), side: win.dataset["side"] };
};
afterEach(() => {
  vi.useRealTimers();
});

describe("a question and an open report", () => {
  it("opens clear of the report, still beside its card", () => {
    const at = asked(true);
    const right = COLUMN.offsetLeft + COLUMN.offsetWidth;
    const foot = COLUMN.offsetTop + COLUMN.offsetHeight;
    expect(at.x >= right || at.y >= foot).toBe(true);
    expect(at.side).not.toBe("far");
  });

  it("forgets the report once it is closed", () => {
    const c = render(<Column />);
    act(() => c.unmount());
    const before = asked(false);
    expect(before.side).toBe("right");
  });
});
