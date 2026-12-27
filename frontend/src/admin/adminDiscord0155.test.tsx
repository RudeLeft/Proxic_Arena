// @vitest-environment jsdom

// Spec 0155 Amendment 1 -- Admin's Discord box: its badge is the Discord line
// (Not set up / Connected / Problem with Discord's words), a saved key shows
// only as "Saved ✓ (hidden)", a blank key on Save sends no key (the server
// keeps the saved one), Turn Discord off asks first, and a refusal is shown
// in the server's words. Drawn from what a stand-in Admin API answers.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DiscordPanel } from "./AdminDiscord";
import type { DiscordSettingsView } from "./discordSettings";

const OFF: DiscordSettingsView = {
  keySaved: false,
  serverId: "",
  inviteUrl: "",
  source: "NONE",
  status: { state: "NOT_SET_UP" },
};

const ON: DiscordSettingsView = {
  keySaved: true,
  serverId: "1234567890123456789",
  inviteUrl: "https://discord.gg/AbCdEf",
  source: "ADMIN",
  status: { state: "CONNECTED" },
};

let current: DiscordSettingsView = OFF;
let refuse: string | null = null;
const sent: { method: string; body: unknown }[] = [];

function json(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

beforeEach(() => {
  current = OFF;
  refuse = null;
  sent.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      if (url !== "/api/admin/discord") return json({ detail: "no" }, 404);
      const method = init?.method ?? "GET";
      const body = typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
      sent.push({ method, body });
      if (method === "PUT") {
        if (refuse) return json({ code: "INVALID_DISCORD_SETTINGS", detail: refuse }, 422);
        current = ON;
      }
      if (method === "DELETE") current = OFF;
      return json(current);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function settle() {
  for (let i = 0; i < 5; i += 1) await act(async () => Promise.resolve());
}

async function box(start: DiscordSettingsView) {
  current = start;
  render(<DiscordPanel />);
  await settle();
}

const keyBox = () => screen.getByLabelText<HTMLInputElement>("Bot Key");
const state = () => screen.getByTestId("discord-state");

describe("spec 0155 Amendment 1: the Discord box", () => {
  it("not set up: the badge, the bot key, Server ID and invite boxes, Save, and no Turn off", async () => {
    await box(OFF);
    expect(state().textContent).toBe("Not set up");
    expect(screen.getByTestId("discord-line").textContent).toContain(
      "Follow the steps in the Discord setup guide",
    );
    expect(keyBox().type).toBe("password");
    expect(keyBox().autocomplete).toBe("off");
    expect(keyBox().placeholder).toBe("Paste the bot's key");
    expect(screen.getByLabelText("Server ID")).toBeTruthy();
    expect(screen.getByLabelText("Invite Link (Optional)")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Turn Discord off" })).toBeNull();
  });

  it("connected: Saved ✓ (hidden), never the key, and the settings shown", async () => {
    await box(ON);
    expect(state().textContent).toBe("Connected");
    expect(state().className).toContain("pa-status-word-ok");
    expect(keyBox().value).toBe("");
    expect(keyBox().placeholder).toBe("Saved ✓ (hidden)");
    expect(screen.getByText(/never shown again/)).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Server ID").value).toBe(ON.serverId);
    expect(screen.getByRole("button", { name: "Turn Discord Off" })).toBeTruthy();
  });

  it("a problem: red, with Discord's reason, and the last error kept", async () => {
    await box({
      ...ON,
      status: {
        state: "PROBLEM",
        detail: "Discord refused the bot's key. Paste a new one.",
      },
    });
    expect(state().textContent).toBe("Problem");
    expect(state().className).toContain("pa-status-word-bad");
    expect(screen.getByTestId("discord-line").textContent).toBe(
      "Discord refused the bot's key. Paste a new one.",
    );
  });

  it("from the settings file: says so", async () => {
    await box({ ...ON, source: "SERVER" });
    expect(screen.getByTestId("discord-source").textContent).toContain(
      "come from the server's settings file",
    );
  });

  it("Save sends what was typed; a blank key is sent as none, so the saved one is kept", async () => {
    await box(OFF);
    fireEvent.change(keyBox(), { target: { value: "  test-key-only  " } });
    fireEvent.change(screen.getByLabelText("Server ID"), {
      target: { value: "1234567890123456789" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect(sent.at(-1)).toEqual({
      method: "PUT",
      // Spec 0156: no Client Secret typed, so none sent (the saved one is kept).
      body: {
        key: "test-key-only",
        serverId: "1234567890123456789",
        inviteUrl: "",
        clientSecret: null,
      },
    });
    // The page forgets the key at once: the box shows only that one is saved.
    expect(keyBox().value).toBe("");
    expect(keyBox().placeholder).toBe("Saved ✓ (hidden)");
    expect(document.querySelector(".pa-notice-ok")!.textContent).toContain("Saved");

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect((sent.at(-1)!.body as { key: string | null }).key).toBeNull();
  });

  it("a refusal is shown in the server's words", async () => {
    await box(OFF);
    refuse = "The server ID is a long number, 17 to 20 digits and nothing else.";
    fireEvent.change(screen.getByLabelText("Server ID"), { target: { value: "12345" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await settle();
    expect(document.querySelector(".pa-notice-bad")!.textContent).toContain("17 to 20 digits");
    expect(state().textContent).toBe("Not set up");
  });

  it("Turn Discord off asks first; Keep it on changes nothing; Turn off empties the box", async () => {
    await box(ON);
    fireEvent.click(screen.getByRole("button", { name: "Turn Discord Off" }));
    expect(screen.getByText(/Voice hides for everyone/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Keep It On" }));
    expect(sent.some((s) => s.method === "DELETE")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Turn Discord Off" }));
    fireEvent.click(screen.getByRole("button", { name: "Turn Off" }));
    await settle();
    expect(sent.at(-1)!.method).toBe("DELETE");
    expect(state().textContent).toBe("Not set up");
    expect(keyBox().placeholder).toBe("Paste the bot's key");
    expect(screen.getByLabelText<HTMLInputElement>("Server ID").value).toBe("");
    expect(screen.queryByRole("button", { name: "Turn Discord off" })).toBeNull();
  });
});
