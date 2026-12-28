// @vitest-environment jsdom

// Spec 0176 (Phase 12 Standard 4, the rest; Decisions 36, 37, 40, 41) -- the
// pure rules: a target's take-back, what a wrong click is and what it says,
// which button a key presses, and what Cancel says comes back. The real game
// screen: fixes0176screen; a real game: e2e/match-clicks.spec.ts.

import { describe, expect, it } from "vitest";
import type { Decision, DecisionAbout } from "../../match/decision";
import { cancelWords, spentWords } from "../../match/cancelWords";
import { isWrongClick, keyButton, NOTHING_NOW, targetTakeBack, wrongWords } from "./choosing";

function decision(over: Record<string, unknown> = {}): Decision {
  return {
    decisionId: 1,
    actedForSeat: 1,
    authorisedSeat: 1,
    kind: "chooseTargetsFor",
    options: [],
    mandatory: false,
    prompt: null,
    unavailable: {},
    ...over,
  } as unknown as Decision;
}

describe("F-0176-B · a chosen target's take-back is the game's own answer", () => {
  const d = decision({
    arrange: {
      targets: {
        chosen: ["card:60", "player:2"],
        back: ["unpick:card:60", "unpick:player:2"],
        enough: true,
        more: 0,
        cancel: null,
      },
    },
  });
  it("by the chosen one's place, a pile's member included", () => {
    expect(targetTakeBack(d, ["player:2"])).toBe("unpick:player:2");
    expect(targetTakeBack(d, ["card:99", "card:60"])).toBe("unpick:card:60");
  });
  it("none for a card not chosen, a question without take-backs, or another kind", () => {
    expect(targetTakeBack(d, ["card:61"])).toBeNull();
    expect(
      targetTakeBack(
        decision({
          arrange: { targets: { chosen: ["card:60"], enough: true, more: 0, cancel: null } },
        }),
        ["card:60"],
      ),
    ).toBeNull();
    expect(targetTakeBack(decision({ kind: "CostSacrifice" }), ["card:60"])).toBeNull();
    expect(targetTakeBack(null, ["card:60"])).toBeNull();
  });
});

describe("F-0176-A · what a wrong click is, and what it says", () => {
  const offered = new Map([["card:60", []]]);
  it("a card the question does not offer, while the game asks for a choice", () => {
    expect(isWrongClick(decision(), offered, "card:61")).toBe(true);
    expect(isWrongClick(decision(), offered, "card:60")).toBe(false);
    expect(isWrongClick(decision({ kind: "declareAttackers" }), offered, "card:61")).toBe(true);
  });
  it("never on your move, on a stack card, or with no question", () => {
    expect(isWrongClick(decision({ kind: "chooseSpellAbilityToPlay" }), offered, "card:61")).toBe(
      false,
    );
    expect(isWrongClick(decision(), offered, "stack:3")).toBe(false);
    expect(isWrongClick(null, offered, "card:61")).toBe(false);
  });
  it("the game's reason, else today's words", () => {
    const d = decision({ unavailable: { "card:61": "Shroud: nothing can target it." } });
    expect(wrongWords(d, "card:61")).toBe("Shroud: nothing can target it.");
    expect(wrongWords(d, "card:62")).toBe(NOTHING_NOW);
  });
});

describe("F-0176-C · the button a key presses", () => {
  function windowWith(html: string): HTMLElement {
    const root = document.createElement("div");
    root.innerHTML = html;
    return root;
  }
  it("Enter: the one lit gold button in a window; Esc: the one marked decline", () => {
    const root = windowWith(
      `<div class="gs-win"><button class="gs-win-btn gs-win-btn-main" id="go">Done</button>` +
        `<button class="gs-win-btn" data-key="esc" id="no">Don't</button></div>`,
    );
    expect(keyButton(root, "Enter")?.id).toBe("go");
    expect(keyButton(root, "Escape")?.id).toBe("no");
  });
  it("nothing when unlit, peeked through, outside a window, or two of them", () => {
    expect(
      keyButton(
        windowWith(
          `<div class="gs-win"><button class="gs-win-btn-main" disabled>Done</button></div>`,
        ),
        "Enter",
      ),
    ).toBeNull();
    expect(
      keyButton(
        windowWith(
          `<div class="gs-win gs-win-peek"><button class="gs-win-btn-main">Done</button></div>`,
        ),
        "Enter",
      ),
    ).toBeNull();
    expect(
      keyButton(windowWith(`<button class="gs-win-btn-main">Leave</button>`), "Enter"),
    ).toBeNull();
    expect(
      keyButton(
        windowWith(
          `<div class="gs-win"><button class="gs-win-btn-main">A</button></div>` +
            `<div class="gs-win"><button class="gs-win-btn-main">B</button></div>`,
        ),
        "Enter",
      ),
    ).toBeNull();
  });
});

describe("F-0176-E · Cancel says what comes back, what was paid first", () => {
  const shock = (over: Partial<DecisionAbout> = {}): DecisionAbout => ({
    name: "Shock",
    kind: "spell",
    from: "hand",
    copy: null,
    copies: null,
    ...over,
  });
  it("nothing paid: nothing is spent", () => {
    expect(cancelWords(shock()).sub).toBe("It goes back to your hand. Nothing is spent.");
  });
  it("lands tapped: they untap, said first", () => {
    expect(spentWords(shock({ untap: true }))).toBe("What you tapped untaps.");
    expect(cancelWords(shock({ untap: true })).sub).toBe(
      "What you tapped untaps. It goes back to your hand.",
    );
  });
  it("a Treasure sacrificed: its mana stays in the pool", () => {
    expect(cancelWords(shock({ kept: ["Treasure"] })).sub).toBe(
      "Treasure's mana stays in your pool. It goes back to your hand.",
    );
    expect(spentWords(shock({ untap: true, kept: ["Treasure", "Sulfurous Springs"] }))).toBe(
      "What you tapped untaps; mana from Treasure and Sulfurous Springs stays in your pool.",
    );
    expect(spentWords(shock({ untap: true, kept: ["Treasure"] }))).toBe(
      "What you tapped untaps; Treasure's mana stays in your pool.",
    );
  });
  it("new targets for a spell on the stack: Stop choosing, the spell keeps its targets", () => {
    expect(cancelWords(shock({ cancel: "stop" }))).toEqual({
      word: "Stop choosing",
      sub: "Shock keeps the targets it had.",
      act: { word: "Stop choosing", sub: "Targets stay (Esc)" },
    });
  });
});
