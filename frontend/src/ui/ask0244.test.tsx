// @vitest-environment jsdom

import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Ask } from "./Ask";
import { AccountEmail } from "../account/AccountEmail";

/** Spec 0244 (Decision 107 S1) -- "Are you sure?": one look, one order, "no" first. */
function Button({ onYes, risky }: { onYes: () => void; risky?: boolean }) {
  const [asking, setAsking] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  return asking ? (
    <Ask
      ask="Close this room?"
      why="Pat is still in it."
      no="Keep it open"
      yes="Close room"
      {...(risky === undefined ? {} : { risky })}
      back={back}
      onNo={() => setAsking(false)}
      onYes={() => {
        onYes();
        setAsking(false);
      }}
    />
  ) : (
    <button type="button" ref={back} onClick={() => setAsking(true)}>
      Close
    </button>
  );
}

describe("a question before something risky", () => {
  it("does nothing on the first click; no comes first, has the keyboard, and keeps everything", async () => {
    const onYes = vi.fn();
    render(<Button onYes={onYes} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onYes).not.toHaveBeenCalled();
    const [no, yes] = screen.getAllByRole("button");
    expect([no!.textContent, yes!.textContent]).toEqual(["Keep it open", "Close room"]);
    expect(document.activeElement).toBe(no);
    expect(yes!.className).toContain("pa-btn-danger");
    fireEvent.click(no!);
    expect(onYes).not.toHaveBeenCalled();
    await act(() => new Promise((done) => requestAnimationFrame(() => done(undefined))));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
  });

  it("Escape is no; yes does it once; gold when nothing is lost", () => {
    const onYes = vi.fn();
    render(<Button onYes={onYes} risky={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(onYes).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    const yes = screen.getByRole("button", { name: "Close room" });
    expect(yes.className).toContain("pa-btn-main");
    fireEvent.click(yes);
    expect(onYes).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Close room" })).toBeNull();
  });
});

/** Spec 0244 (Decision 107 S5) -- after a reload, the Email box says a change still waits. */
describe("an email change that waits", () => {
  const answering = (first: object, then: object = first) => {
    let n = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify(n++ === 0 ? first : then), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        ),
      ),
    );
  };
  const soon = (ms: number) => new Date(Date.now() + ms).toISOString();
  const line = () => document.querySelector(".pa-email-waiting");

  it("is one line naming the new address, and the box keeps the old one", async () => {
    answering({
      email: "pat@example.com",
      waiting: { email: "pat.new@example.com", expiresAt: soon(3_600_000) },
    });
    render(<AccountEmail />);
    expect((await screen.findByText("pat.new@example.com")).tagName).toBe("STRONG");
    expect(line()?.textContent).toContain(
      "Waiting for you to open the link we sent to pat.new@example.com. Until then, you sign in with your old email.",
    );
    expect(screen.getByLabelText<HTMLInputElement>("Email Address").value).toBe("pat@example.com");
  });

  it("goes when the link runs out", async () => {
    answering({
      email: "pat@example.com",
      waiting: { email: "pat.new@example.com", expiresAt: soon(150) },
    });
    render(<AccountEmail />);
    await screen.findByText("pat.new@example.com");
    await vi.waitFor(() => expect(line()).toBeNull());
  });

  it("goes when it was confirmed in another tab, and the box has the new address", async () => {
    answering(
      {
        email: "pat@example.com",
        waiting: { email: "pat.new@example.com", expiresAt: soon(3_600_000) },
      },
      { email: "pat.new@example.com", waiting: null },
    );
    render(<AccountEmail />);
    await screen.findByText("pat.new@example.com");
    fireEvent.focus(window);
    await vi.waitFor(() => expect(line()).toBeNull());
    expect(screen.getByLabelText<HTMLInputElement>("Email Address").value).toBe(
      "pat.new@example.com",
    );
  });

  it("with nothing waiting, there is no line", async () => {
    answering({ email: "pat@example.com", waiting: null });
    render(<AccountEmail />);
    await screen.findByText("Password resets are sent here.");
    expect(line()).toBeNull();
  });
});
