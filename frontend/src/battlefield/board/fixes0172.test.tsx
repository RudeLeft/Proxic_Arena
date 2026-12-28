// @vitest-environment jsdom

// Spec 0172 (Phase 12 Standard 3, Decisions 29-34) -- the battlefield's
// words: the report column (F-0172-A), the copies window with no tick box
// (F-0172-C), the failed game's words (F-0172-E). The target windows'
// words are targetWords.test.ts (F-0172-B), the yes/no roles
// triggers.test.ts and cardPlans.test.ts (F-0172-F), the word list's gate
// ci/look/check-words.mjs --self-test (F-0172-G).
import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { geometry } from "./geometry";
import { openReports, saidWithoutWho } from "./reports";
import { RevealTray } from "../windows/RevealTray";
import { FAILED_WORDS, resultText } from "../../match/resultWords";
import type { SnapshotReveal } from "../../match/board";
import { gameText } from "../../testing/gameFiles";

const g = geometry({ width: 1920, height: 1080 });

const card = (id: string, name: string, over: Record<string, unknown> = {}) =>
  ({
    id,
    seat: 2,
    name,
    art: null,
    tapped: false,
    faceDown: false,
    known: true,
    kind: "other",
    types: "",
    power: null,
    toughness: null,
    ...over,
  }) as never;

const report = (n: number, said: string, source: string, cards: never[] = []): SnapshotReveal => ({
  key: `action:${n}`,
  title: said,
  said,
  stamp: n,
  by: 2,
  source,
  cards,
});

const who = (seat: number | null) => ({ name: seat === 2 ? "RudeLeft" : "You", face: <b /> });

function column(r: SnapshotReveal, onEarlier = () => {}) {
  return render(
    <RevealTray
      reveal={r}
      who={who(r.by ?? null)}
      whoOf={who}
      geometry={g}
      artUrl={(a) => a}
      onClose={() => {}}
      onEarlier={onEarlier}
    />,
  ).container;
}

describe("F-0172-A · the report column", () => {
  it("WHO · CARD once; the sentence does not say them again", () => {
    expect(saidWithoutWho("RudeLeft scried 1: on top.", "RudeLeft", "Opt")).toBe(
      "Scried 1: on top.",
    );
    expect(saidWithoutWho("You drew a card.", "You", "Opt")).toBe("Drew a card.");
    expect(
      saidWithoutWho("RudeLeft's Shock did nothing: its target was gone.", "RudeLeft", "Shock"),
    ).toBe("Shock did nothing: its target was gone.");
    expect(saidWithoutWho("Your copy of Shock did nothing.", "You", "Shock")).toBe(
      "The copy of Shock did nothing.",
    );
    // Another subject stays.
    expect(saidWithoutWho("Bob discarded Hill Giant.", "You", "Duress")).toBe(
      "Bob discarded Hill Giant.",
    );
    const c = column(report(1, "RudeLeft scried 1: on top.", "Opt"));
    expect(c.querySelector(".gs-reveal-by")!.textContent).toBe("RudeLeft · Opt");
    expect(c.querySelector(".gs-reveal-said")!.textContent).toBe("Scried 1: on top.");
  });

  it("the last 10, newest open at the top; the older ones named in the footer, which opens the log (spec 0258 item 23)", () => {
    // Twelve reports: Ponder and Opt are the oldest two.
    const older = ["Ponder", "Opt", ...Array.from({ length: 10 }, (_, i) => `Card ${i + 1}`)];
    const twelve = {
      ...report(12, "RudeLeft scried 1.", "Scry Card"),
      gathered: older.slice(0, 11).map((name, i) => report(i + 1, `RudeLeft cast ${name}.`, name)),
    } as SnapshotReveal;
    let asked = 0;
    const c = column(openReports(twelve, 0)!, () => (asked += 1));
    expect(c.querySelectorAll(".gs-report-full")).toHaveLength(1);
    expect(c.querySelectorAll(".gs-report-row")).toHaveLength(9);
    const link = c.querySelector<HTMLButtonElement>(".gs-report-earlier")!;
    expect(link.textContent).toBe("Earlier: Ponder and Opt, in the play log");
    fireEvent.click(link);
    expect(asked).toBe(1);
  });

  it("pointing at a picture shows the big reading card; leaving takes it away; a face-down card stays face-down", () => {
    const c = column(
      report(1, "RudeLeft exiled a card.", "Bane of the Living", [
        card("action:1:0", "Grizzly Bears"),
        card("action:1:1", "", { faceDown: true, known: false }),
      ]),
    );
    const pics = c.querySelectorAll<HTMLElement>(".gs-reveal-card");
    fireEvent.pointerEnter(pics[0]!);
    expect(c.querySelector<HTMLElement>(".gs-report-read")!.dataset["reading"]).toBe("action:1:0");
    fireEvent.pointerLeave(pics[0]!);
    expect(c.querySelector(".gs-report-read")).toBeNull();
    fireEvent.pointerEnter(pics[1]!);
    const read = c.querySelector<HTMLElement>(".gs-report-read")!;
    expect(read.textContent ?? "").not.toContain("Grizzly Bears");
    expect(pics[1]!.querySelector(".gs-reveal-name")!.textContent).toBe("Face-down card");
  });
});

describe("F-0172-C · no tick boxes in the battlefield's playing windows", () => {
  it("no checkbox in any game window's source (Decision 32)", () => {
    for (const f of [
      "TriggerWindows.tsx",
      "questionParts.tsx",
      "ChoiceWindow.tsx",
      "NumberWindow.tsx",
      "NameWindow.tsx",
      "TableQuestionWindow.tsx",
      "LookingWindow.tsx",
      "CardTrays.tsx",
      "DiceWindows.tsx",
    ]) {
      expect(gameText(f), f).not.toMatch(/type="checkbox"/);
    }
  });
});

describe("F-0172-E · a failed game", () => {
  it("says so in the owner's words, exactly", () => {
    expect(FAILED_WORDS).toBe(
      "Something went wrong, so this game has no winner. The admins have the details.",
    );
    expect(resultText({ status: "FAILED_RUNTIME" } as never, 1)).toBe(FAILED_WORDS);
  });
});
