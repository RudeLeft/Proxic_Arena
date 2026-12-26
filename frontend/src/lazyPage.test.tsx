// @vitest-environment jsdom
// Spec 0296 -- a page is drawn as soon as its code is in, never held back.

import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";
import { lazyPage } from "./lazyPage";

const Hall = () => <h1>Hall of Champions</h1>;

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("a page fetched when first opened", () => {
  it("is drawn the moment its code is in, one inside another, with no time passing", async () => {
    vi.useFakeTimers(); // no clock moves here: a held-back page would never come
    const Inner = lazyPage(() => Promise.resolve({ default: Hall }));
    const Outer = lazyPage(() => Promise.resolve({ default: () => <Inner /> }));
    const { container } = render(<Outer />);
    expect(container.textContent).toBe("");
    await act(async () => {});
    expect(screen.getByRole("heading", { name: "Hall of Champions" })).toBeTruthy();
  });

  it("is there at once the second time, and its code is asked for once", async () => {
    const load = vi.fn(() => Promise.resolve({ default: Hall }));
    const Page = lazyPage(load);
    const first = render(<Page />);
    await screen.findByRole("heading", { name: "Hall of Champions" });
    first.unmount();
    render(<Page />);
    expect(screen.getByRole("heading", { name: "Hall of Champions" })).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("whose code cannot be fetched shows the error screen, and Try again fetches it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const load = vi
      .fn<() => Promise<{ default: typeof Hall }>>()
      .mockRejectedValueOnce(new Error("no answer"))
      .mockResolvedValue({ default: Hall });
    const Page = lazyPage(load);
    render(
      <ErrorBoundary fallback={(_, again) => <button onClick={again}>Try Again</button>}>
        <Page />
      </ErrorBoundary>,
    );
    const again = await screen.findByRole("button", { name: "Try Again" });
    act(() => again.click());
    await screen.findByRole("heading", { name: "Hall of Champions" });
  });
});
