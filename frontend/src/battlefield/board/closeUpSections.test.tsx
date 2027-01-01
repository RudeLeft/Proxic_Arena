// @vitest-environment jsdom
// The owner's choice: the close-up is one page of fixed sections, one item
// per line, every word read from what the game sent.
//
// - Power and toughness: printed, one line per source, a total; damage on
//   its own orange line and the toughness left. An unnamed part is "Other
//   effects" (the table adds up); a value set by an effect replaces Printed;
//   switched says so.
// - Given abilities: source and how long, as recorded; else "an effect".
// - Counters: the source sentence rewritten.
// - Each attached card and the pair on its own line, with what it gives.
// - The sigils on the card (the mark key) and the owner.
// - Protection from a card type in the plural.
// - The rendered close-up: its sections in order, Turn over only with
//   the other face's picture, nothing for a hidden card.
// - `pt` parsed as sent, anything misshapen left out.

import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Snapshot, SnapshotCard } from "../../match/board";
import { asPtParts } from "../../match/readCards";
import { CloseUpSections } from "../card/CloseUpSections";
import { counterSource } from "../card/counterWords";
import {
  abilityWords,
  cardSigils,
  givenAbilities,
  linkLines,
  ownerLine,
  printedAbilities,
  ptRows,
} from "../card/closeUpLines";
import { signed } from "../../base/words";
import { Inspect } from "../windows/Inspect";

function card(over: Partial<SnapshotCard>): SnapshotCard {
  return {
    id: "card:1",
    art: null,
    seat: 1,
    name: "Grizzly Bears",
    tapped: false,
    faceDown: false,
    known: true,
    kind: "creature",
    types: "Creature — Bear",
    power: 2,
    toughness: 2,
    basePower: 2,
    baseToughness: 2,
    manaCost: "{1}{G}",
    damage: 0,
    sick: false,
    attacking: false,
    blocking: false,
    counters: [],
    keywords: [],
    attachedTo: null,
    ringBearer: false,
    sector: null,
    sprocket: null,
    enteredAt: null,
    token: false,
    ...over,
  };
}

function board(battlefield: SnapshotCard[], exile: SnapshotCard[] = []): Snapshot {
  return {
    seat: 1,
    battlefield,
    hand: [],
    graveyard: [],
    exile,
    otherHands: [],
    stack: [],
    casting: [],
    players: [
      { seat: 1, name: "Alice" },
      { seat: 2, name: "Pat" },
    ],
  } as unknown as Snapshot;
}

const rows = (c: SnapshotCard, b: Snapshot) =>
  (ptRows(c, b) ?? []).map((r) => `${r.label} ${r.value}`.trim());

// Grizzly Bears with Bonesplitter and Rancor, paired with Wolfir Silverheart.
const rancor = card({
  id: "card:7",
  name: "Rancor",
  kind: "enchantment",
  power: null,
  toughness: null,
  attachedTo: "card:1",
  art: "r".repeat(64),
});
const splitter = card({
  id: "card:8",
  name: "Bonesplitter",
  kind: "artifact",
  power: null,
  toughness: null,
  attachedTo: "card:1",
  art: "s".repeat(64),
});
const wolfir = card({
  id: "card:9",
  name: "Wolfir Silverheart",
  power: 8,
  toughness: 8,
  pairedWith: "card:1",
  art: "w".repeat(64),
});
const bears = card({
  power: 10,
  toughness: 6,
  keywords: ["Trample"],
  gained: ["Trample"],
  pairedWith: "card:9",
  givenBy: [
    { id: "card:8", name: "Bonesplitter", attached: true, power: 2 },
    { id: "card:7", name: "Rancor", attached: true, keywords: ["Trample"], power: 2 },
    { id: "card:9", name: "Wolfir Silverheart", power: 4, toughness: 4 },
  ],
});
const table = board([bears, rancor, splitter, wolfir]);

describe("power and toughness, one line per source", () => {
  it("the canvas's Bears: printed, each giver, the pair, the total", () => {
    expect(rows(bears, table)).toEqual([
      "Printed 2/2",
      "Bonesplitter +2/+0",
      "Rancor +2/+0",
      "Paired with Wolfir Silverheart +4/+4",
      "Total 10/6",
    ]);
  });

  it("Ajani's Pridemate at moment 3: counters, Giant Growth until end of turn, Shock's damage in orange", () => {
    const pridemate = card({
      name: "Ajani's Pridemate",
      power: 7,
      toughness: 7,
      damage: 2,
      counters: [{ name: "P1P1", count: 2 }],
      pt: {
        counters: [2, 2],
        pumps: [{ power: 3, toughness: 3, from: "Giant Growth", until: "until end of turn" }],
      },
    });
    expect(rows(pridemate, board([pridemate]))).toEqual([
      "Printed 2/2",
      "2 +1/+1 counters +2/+2",
      "Giant Growth, until end of turn +3/+3",
      "Total 7/7",
      "Damage (removed at cleanup) −2",
      "Toughness left 5",
    ]);
    const kinds = (ptRows(pridemate, board([pridemate])) ?? []).map((r) => r.kind ?? "part");
    expect(kinds.slice(-3)).toEqual(["total", "damage", "left"]);
  });

  it("a change the game recorded no maker for says 'An effect', with its duration if known", () => {
    const c = card({ power: 3, toughness: 3, pt: { pumps: [{ power: 1, toughness: 1 }] } });
    expect(rows(c, board([c]))).toContain("An effect +1/+1");
  });

  it("a card with no power and toughness has no table", () => {
    expect(ptRows(rancor, table)).toBeNull();
  });

  it("signs with a true minus", () => {
    // One signed() for the game's words (words.ts).
    expect(`${signed(2)}/${signed(0)}`).toBe("+2/+0");
    expect(`${signed(-1)}/${signed(-1)}`).toBe("−1/−1");
  });
});

describe("a cost in the close-up is its mana symbols", () => {
  it("printed, and given by another card", () => {
    const past = card({
      keywords: ["Flashback {5}{B}{B}", "Ward {2}"],
      gained: ["Ward {2}"],
      givenBy: [{ id: "card:8", name: "Bonesplitter", attached: true, keywords: ["Ward {2}"] }],
    });
    const c = render(
      <CloseUpSections card={past} board={board([past, splitter])} mySeat={1} artUrl={(a) => a} />,
    ).container;
    expect(c.querySelectorAll(".bf-pip").length).toBeGreaterThanOrEqual(4);
    expect(c.textContent).not.toMatch(/[{}]/);
  });
});

describe("what the table cannot name still adds up; set and switched", () => {
  it("a part the game named no source for is 'Other effects', never guessed", () => {
    // A lord in a hand is not named (givenBy leaves it out): +1/+1 unaccounted for.
    const c = card({ power: 3, toughness: 3 });
    expect(rows(c, board([c]))).toEqual(["Printed 2/2", "Other effects +1/+1", "Total 3/3"]);
  });

  it("Humility's 1/1: 'Set by Humility' replaces Printed", () => {
    const c = card({
      name: "Serra Angel",
      basePower: 4,
      baseToughness: 4,
      power: 1,
      toughness: 1,
      pt: { set: { power: 1, toughness: 1, from: "Humility" } },
    });
    expect(rows(c, board([c]))).toEqual(["Set by Humility 1/1", "Total 1/1"]);
  });

  it("a characteristic-defining power: 'Set by its own ability'; an unknown setter 'an effect'", () => {
    const goyf = card({
      name: "Tarmogoyf",
      basePower: 0,
      baseToughness: 1,
      power: 4,
      toughness: 5,
      pt: { set: { power: 4, toughness: 5, own: true } },
    });
    expect(rows(goyf, board([goyf]))[0]).toBe("Set by its own ability 4/5");
    const frog = card({ power: 1, toughness: 1, pt: { set: { power: 1, toughness: 1 } } });
    expect(rows(frog, board([frog]))[0]).toBe("Set by an effect 1/1");
  });

  it("its own ability's boost is its own line (Wolfir Silverheart while paired)", () => {
    const w = card({ ...wolfir, basePower: 4, baseToughness: 4, pt: { own: [4, 4] } });
    expect(rows(w, board([w]))).toEqual(["Printed 4/4", "Its own ability +4/+4", "Total 8/8"]);
  });

  it("switched: said, and no 'Other effects' made up from the swap", () => {
    const c = card({
      power: 1,
      toughness: 4,
      basePower: 1,
      baseToughness: 1,
      pt: { switched: true, pumps: [{ toughness: 3 }] },
    });
    const r = rows(c, board([c]));
    expect(r).toContain("Power and toughness switched");
    expect(r.join("|")).not.toContain("Other effects");
  });
});

describe("given abilities, with source and how long", () => {
  it("from Rancor, while attached; from the pair, while paired", () => {
    expect(givenAbilities(bears, table)).toEqual([
      { words: "Trample", from: "from Rancor, while attached" },
    ]);
    const paired = card({
      gained: ["Flying"],
      pairedWith: "card:9",
      givenBy: [{ id: "card:9", name: "Wolfir Silverheart", keywords: ["Flying"] }],
    });
    expect(givenAbilities(paired, board([paired, wolfir]))[0]!.from).toBe(
      "from Wolfir Silverheart, while paired",
    );
  });

  it("a resolved effect: its maker and its duration (protection, plural)", () => {
    const c = card({
      gained: ["Protection from creature"],
      pt: {
        pumps: [
          {
            keywords: ["Protection from creature"],
            from: "Seasoned Dungeoneer's trigger",
            until: "until end of turn",
          },
        ],
      },
    });
    expect(givenAbilities(c, board([c]))).toEqual([
      {
        words: "Protection from creatures",
        from: "from Seasoned Dungeoneer's trigger, until end of turn",
      },
    ]);
  });

  it("a keyword counter's; and nothing recorded is 'from an effect'", () => {
    const c = card({ gained: ["Flying", "Haste"], counters: [{ name: "FLYING", count: 1 }] });
    expect(givenAbilities(c, board([c]))).toEqual([
      { words: "Flying", from: "from a flying counter" },
      { words: "Haste", from: "from an effect" },
    ]);
  });

  it("printed abilities are the ones it has that were not given", () => {
    const c = card({ keywords: ["Flying", "Vigilance", "Trample"], gained: ["Trample"] });
    expect(printedAbilities(c)).toEqual(["Flying", "Vigilance"]);
  });
});

describe("counter-source sentences", () => {
  it("a trigger's why reads as a sentence", () => {
    expect(counterSource("Agitator Ant's trigger: It is Pat's end step")).toBe(
      "Agitator Ant's trigger, at Pat's end step",
    );
    expect(counterSource("Ajani's Pridemate's trigger: Pat gained 1 life (Soul Warden)")).toBe(
      "Ajani's Pridemate's trigger, when Pat gained 1 life (Soul Warden)",
    );
  });

  it("the card's own spell says nothing (a planeswalker's loyalty); its own ability says so", () => {
    expect(counterSource("Chandra, Torch of Defiance", "Chandra, Torch of Defiance")).toBeNull();
    expect(
      counterSource("Chandra, Torch of Defiance's ability", "Chandra, Torch of Defiance"),
    ).toBe("its own ability");
    expect(counterSource("Travel Preparations", "Grizzly Bears")).toBe("Travel Preparations");
  });
});

describe("each attached card and the pair, on its own line", () => {
  it("Rancor and Bonesplitter each with what they give; the pair with its bonus", () => {
    const links = linkLines(bears, table);
    expect(links.attached.map((l) => `${l.name}: ${l.gives}`)).toEqual([
      "Rancor: +2/+0 and trample",
      "Bonesplitter: +2/+0",
    ]);
    expect(links.attached.map((l) => l.art)).toEqual([rancor.art, splitter.art]);
    expect(links.paired).toMatchObject({
      name: "Paired with Wolfir Silverheart",
      gives: "+4/+4 while paired",
    });
  });

  it("the Aura's own close-up says what it is attached to; a face-down card is not named or pictured", () => {
    expect(linkLines(rancor, table).on).toMatchObject({ name: "Attached to Grizzly Bears" });
    const down = card({
      id: "card:3",
      faceDown: true,
      known: false,
      name: "Morph",
      attachedTo: "card:1",
      art: "x".repeat(64),
      kind: "artifact",
    });
    const lines = linkLines(bears, board([bears, down])).attached;
    expect(lines).toEqual([{ key: "card:3", name: "A face-down card", art: null, gives: "" }]);
  });
});

describe("the sigils on the card, and the owner", () => {
  it("the mark key: every sigil the board draws on it, in the column's order, the strip last", () => {
    const c = card({ keywords: ["Flying"], tapped: true, attacking: true, indestructible: true });
    expect(cardSigils(c, board([c])).map((m) => m.words)).toEqual([
      "Indestructible",
      "Flying",
      "Attacking",
      "Tapped",
    ]);
  });

  it("owned by one, controlled by another; or simply whose", () => {
    const b = board([]);
    expect(ownerLine({ seat: 1, owner: 2 }, b, 1)).toBe("Owned by Pat, controlled by you");
    expect(ownerLine({ seat: 2, owner: 1 }, b, 1)).toBe("Owned by you, controlled by Pat");
    expect(ownerLine({ seat: 1, owner: 1 }, b, 1)).toBe("Yours");
    expect(ownerLine({ seat: 2 }, b, 1)).toBe("Pat's");
    expect(ownerLine({ seat: 2, owner: 1 }, b, -1)).toBe("Owned by Alice, controlled by Pat");
  });
});

describe("protection in the plural", () => {
  it("a card type is plural; a colour and everything stay", () => {
    expect(abilityWords("Protection from creature")).toBe("Protection from creatures");
    expect(abilityWords("Protection from sorcery")).toBe("Protection from sorceries");
    expect(abilityWords("Protection from red")).toBe("Protection from red");
    expect(abilityWords("Protection from everything")).toBe("Protection from everything");
  });
});

describe("the close-up, drawn", () => {
  const open = (c: SnapshotCard, b: Snapshot, mySeat = 1) =>
    render(
      <Inspect
        card={c}
        name={c.name}
        costNow={null}
        artUrl={(a) => `/p/${a}`}
        board={b}
        mySeat={mySeat}
        onClose={vi.fn()}
      />,
    ).container;

  it("its sections, in the fixed order", () => {
    const pridemate = card({
      ...bears,
      counters: [{ name: "P1P1", count: 1 }],
      keywords: ["Trample", "Lifelink"],
      damage: 1,
    });
    const c = open(pridemate, board([pridemate, rancor, splitter, wolfir]));
    expect([...c.querySelectorAll(".gs-cu-title")].map((h) => h.textContent)).toEqual([
      "Power and Toughness",
      "Printed Abilities",
      "Given Abilities",
      "Counters",
      "Attached",
      "Paired",
      "Sigils on This Card",
      "Owner",
    ]);
    expect(c.querySelector('tr[data-row="damage"]')?.textContent).toBe(
      "Damage (removed at cleanup)−1",
    );
    // One attached card per line, each with its picture.
    const attached = [...c.querySelectorAll(".gs-cu-section")].find(
      (s) => s.querySelector(".gs-cu-title")?.textContent === "Attached",
    )!;
    expect(attached.querySelectorAll("li img")).toHaveLength(2);
  });

  it("Turn over shows the other face's picture, and only with one", () => {
    const dfc = card({
      name: "Reckless Stormseeker",
      art: "a".repeat(64),
      backArt: "d".repeat(64),
      faces: ["Reckless Stormseeker", "Storm-Charged Slasher"],
    });
    const c = open(dfc, board([dfc]));
    const art = () =>
      c
        .querySelector<HTMLImageElement>(".gs-inspect-art img, img.gs-inspect-art")
        ?.getAttribute("src") ?? "";
    expect(art()).toContain("a".repeat(64));
    const turn = [...c.querySelectorAll("button")].find((b) => b.textContent === "Turn Over")!;
    fireEvent.click(turn);
    expect(c.querySelector(".gs-inspect-name")?.textContent).toContain("Storm-Charged Slasher");
    expect(art()).toContain("d".repeat(64));
    const plain = open(card({ id: "card:2" }), board([card({ id: "card:2" })]));
    expect([...plain.querySelectorAll("button")].some((b) => b.textContent === "Turn Over")).toBe(
      false,
    );
  });

  it("a face-down card the viewer may not see: no sections, no Turn over", () => {
    const down = card({
      faceDown: true,
      known: false,
      name: "Face-down card",
      backArt: "d".repeat(64),
    });
    const c = open(down, board([down]), 2);
    expect(c.querySelector("[data-closeup-sections]")).toBeNull();
    expect([...c.querySelectorAll("button")].some((b) => b.textContent === "Turn Over")).toBe(
      false,
    );
  });
});

describe("pt as sent", () => {
  it("keeps the shapes it knows and drops the rest", () => {
    expect(
      asPtParts({
        counters: [2, 2],
        own: [1, "x"],
        set: { power: 1, toughness: 1, from: "Humility" },
        switched: true,
        pumps: [
          { power: 3, toughness: 3, from: "Giant Growth", until: "until end of turn" },
          { from: "nothing" },
          7,
        ],
      }),
    ).toEqual({
      counters: [2, 2],
      set: { power: 1, toughness: 1, from: "Humility" },
      switched: true,
      pumps: [{ power: 3, toughness: 3, from: "Giant Growth", until: "until end of turn" }],
    });
    expect(asPtParts(null)).toBeUndefined();
    expect(asPtParts({})).toBeUndefined();
  });
});
