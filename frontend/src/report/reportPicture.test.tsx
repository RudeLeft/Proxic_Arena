// @vitest-environment jsdom

// The owner's choice: the problem report's picture
// of the screen is a JPEG (a board full of card art was over the server's
// limit as a PNG); the server then took up to 5 MB on that route (LimitsTest,
// AdminApiTest). Since 2026-12-06 (owner, by prompt) a picture may be up to
// 10 MB, the route takes 32 MiB (server `Limits.REPORT_BODY_BYTES`), and the
// page refuses a bigger picture before sending (ReportSizeApiTest on the
// server).

import { act, fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

const shots = vi.hoisted(() => ({
  jpeg: vi.fn(() => Promise.resolve("data:image/jpeg;base64,/9j/4AAQ")),
  png: vi.fn(() => Promise.resolve("data:image/png;base64,iVBORw0KGgo")),
}));
vi.mock("html-to-image", () => ({ toJpeg: shots.jpeg, toPng: shots.png }));
// jsdom opens no pictures: a real browser does (e2e/match-report.spec.ts).
const opened = vi.hoisted((): { as: string | null } => ({ as: "data:image/jpeg;base64,/9j/4AAQ" }));
vi.mock("./cleanPicture", () => ({ cleanPicture: () => Promise.resolve(opened.as) }));

import {
  MAX_PICTURE_BYTES,
  PICTURE_TOO_LARGE,
  ReportButton,
  ReportDialog,
  SCREEN_QUALITY,
} from "./ReportDialog";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  shots.jpeg.mockClear();
  shots.png.mockClear();
});

describe("the report's screen picture", () => {
  it("is taken as a JPEG at a quality that looks the same, never a PNG", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(JSON.stringify({ version: "x" }), { status: 200 }))),
    );
    const c = render(
      <MemoryRouter>
        <ReportButton place="header" />
      </MemoryRouter>,
    ).container;
    await act(() => {
      fireEvent.click(c.querySelector("button")!);
      return Promise.resolve();
    });
    expect(shots.png).not.toHaveBeenCalled();
    expect(shots.jpeg).toHaveBeenCalledTimes(1);
    const options = (shots.jpeg.mock.calls[0] as unknown as [Element, { quality: number }])[1];
    expect(options.quality).toBe(SCREEN_QUALITY);
    expect(SCREEN_QUALITY).toBeGreaterThanOrEqual(0.9);
  });
});

describe("a picture chosen for a report", () => {
  /** A PNG file that says it is [size] bytes (the bytes themselves are a few). */
  const png = (size: number) => {
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "screen.png", {
      type: "image/png",
    });
    Object.defineProperty(file, "size", { value: size });
    return file;
  };

  const dialog = () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(JSON.stringify({ version: "x" }), { status: 200 }))),
    );
    return render(
      <MemoryRouter>
        <ReportDialog picture={null} onClose={() => {}} />
      </MemoryRouter>,
    );
  };

  it("is refused before sending when it is over 10 MB, in the server's words", () => {
    expect(MAX_PICTURE_BYTES).toBe(10_000_000);
    const view = dialog();
    const input = view.container.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [png(MAX_PICTURE_BYTES + 1)] } });
    expect(view.getByText(PICTURE_TOO_LARGE).className).toBe("pa-report-failure");
    expect(PICTURE_TOO_LARGE).toBe("That picture is too large. Pictures can be up to 10 MB.");
    expect(view.queryByText(/Your picture is added/)).toBeNull();
  });

  it("is added when it is 10 MB exactly", async () => {
    const view = dialog();
    const input = view.container.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [png(MAX_PICTURE_BYTES)] } });
    expect(await view.findByText(/Your picture is added/)).toBeTruthy();
    expect(view.queryByText(PICTURE_TOO_LARGE)).toBeNull();
  });

  it("that can't be opened says so, and nothing is added", async () => {
    opened.as = null;
    const view = dialog();
    const input = view.container.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [png(100)] } });
    expect(
      await view.findByText("That picture couldn't be opened. Choose another PNG or JPEG."),
    ).toBeTruthy();
    expect(view.queryByText(/Your picture is added/)).toBeNull();
    opened.as = "data:image/jpeg;base64,/9j/4AAQ";
  });

  it("the same picture can be chosen again after Remove It", async () => {
    const view = dialog();
    const input = view.container.querySelector<HTMLInputElement>('input[type="file"]')!;
    // As a browser has it: the box keeps the file's name, and only a new value is a change.
    let value = "";
    Object.defineProperty(input, "value", { get: () => value, set: (v: string) => (value = v) });
    value = "screen.png";
    fireEvent.change(input, { target: { files: [png(100)] } });
    expect(await view.findByText(/Your picture is added/)).toBeTruthy();
    expect(value).toBe("");
  });
});

describe("the report window on a page", () => {
  const open = () =>
    render(
      <MemoryRouter initialEntries={["/game"]}>
        <ReportDialog picture={null} onClose={() => {}} />
      </MemoryRouter>,
    );

  it("asks you to do something: Cancel, and no ×", () => {
    const { container, getByRole } = open();
    expect(getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(container.querySelector(".pa-window-close")).toBeNull();
  });
});
