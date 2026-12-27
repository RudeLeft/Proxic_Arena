// @vitest-environment jsdom
// Spec 0302 A4 -- an address with a slash at its end is the same page to the
// header, the notices and the tab title.

import { describe, expect, it } from "vitest";
import { invitationPopUpOn, versionWaits } from "./notices";
import { isGameRoute } from "./PageNotices";
import { pageTitleOf } from "./tabTitle";

describe("an address with a slash at its end", () => {
  it("is the game: no header, and an update waits until the game is over", () => {
    expect(isGameRoute("/game/")).toBe(true);
    expect(isGameRoute("/watch/r-1/")).toBe(true);
    expect(isGameRoute("/decks/")).toBe(false);
    expect(versionWaits("/game/", "RUNNING")).toBe(true);
    expect(versionWaits("/game/", "ENDED")).toBe(false);
    expect(pageTitleOf("/game/")).toBe("Your Game");
  });

  it("is the Lobby: an invitation shows once, on its own card", () => {
    expect(invitationPopUpOn("/play/")).toBe(false);
    expect(invitationPopUpOn("/hall/")).toBe(true);
    expect(pageTitleOf("/play/")).toBe("Lobby");
  });
});
