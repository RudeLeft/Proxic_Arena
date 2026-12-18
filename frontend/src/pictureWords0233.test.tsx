// @vitest-environment jsdom

// Spec 0233 (owner 2026-12-18) -- words when a picture fails, outside the game.
//
// F-0233-A: the shared piece (cardPicture.tsx): the picture while it loads,
//           never the words; after its `error`, the card's name, rules text
//           (mana as symbols) and type line on every card wearing that
//           picture; another picture, a non-card picture and a sharp copy
//           (?size=full) failing change nothing; the game's record is used.
// F-0233-B: the Deck Depot: a failed card in the grid shows its words, the
//           others keep their pictures; a token says its name; a deck line
//           with no words yet says its name only.
// F-0233-C: the Deck Depot's close-up: a failed picture is every word, a
//           turned card with a failed back says its name.

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { failedPictures, forgetFailures } from "./battlefield/artFailures";
import { CardPicture, CardWords } from "./cardPicture";
import { CardZoom } from "./CardZoom";
import DecksPage from "./DecksPage";
import type { DeckDetail, DeckEntryView } from "./decks";
import { EMPTY_LOBBY } from "./lobby";
import { forgetKept } from "./kept";

vi.mock("./shell/LobbyConnection", () => ({ useLobbyConnection: () => ({ lobby: EMPTY_LOBBY }) }));
vi.mock("./AuthContext", () => ({
  useAuth: () => ({
    state: { status: "authenticated", user: { userId: "u-pat", displayName: "Pat" } },
  }),
}));

const sha = (n: number) => `${"b".repeat(63)}${n}`;
const picture = (n: number) => `/api/pictures/${sha(n)}`;

const GIANT = {
  name: "Bonecrusher Giant",
  typeLine: "Creature - Giant",
  rulesText:
    "Whenever Bonecrusher Giant becomes the target of a spell, Bonecrusher Giant deals 2 damage to that spell's controller.\nDamage can't be prevented this turn. Stomp deals 2 damage to any target.",
};

const fail = (img: Element) => act(() => void fireEvent.error(img));
const words = (root: ParentNode = document) => [...root.querySelectorAll("[data-card-words]")];

beforeEach(() => {
  forgetFailures();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});

afterEach(() => {
  forgetFailures();
  forgetKept();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("F-0233-A the shared piece", () => {
  it("draws the picture while it loads, never the words", () => {
    render(<CardPicture src={picture(1)} alt="Bonecrusher Giant" {...GIANT} />);
    const img = screen.getByRole("img", { name: "Bonecrusher Giant" });
    expect(img.getAttribute("src")).toBe(picture(1));
    expect(words()).toHaveLength(0);
  });

  it("after the picture's error: name, rules text line by line and type line, on every card wearing it", () => {
    render(
      <>
        <CardPicture src={picture(1)} alt="one" {...GIANT} />
        <CardPicture src={picture(1)} alt="two" {...GIANT} />
        <CardPicture
          src={picture(2)}
          alt="Hill Giant"
          name="Hill Giant"
          typeLine="Creature - Giant"
        />
      </>,
    );
    fail(screen.getByRole("img", { name: "one" }));
    expect(failedPictures().has(sha(1))).toBe(true);
    const shown = words();
    expect(shown).toHaveLength(2);
    for (const card of shown) {
      expect(card.querySelector(".pa-card-words-name")?.textContent).toBe("Bonecrusher Giant");
      expect(card.querySelector(".pa-card-words-type")?.textContent).toBe("Creature - Giant");
      const lines = [...card.querySelectorAll(".bf-rules-line")].map((l) => l.textContent);
      expect(lines).toEqual(GIANT.rulesText.split("\n"));
    }
    // Another picture keeps its picture.
    expect(screen.getByRole("img", { name: "Hill Giant" })).toBeTruthy();
  });

  it("draws mana in the words as the game's symbols", () => {
    render(
      <CardPicture
        src={picture(3)}
        alt="Mountain"
        name="Mountain"
        rulesText="{T}: Add {R}."
        typeLine="Basic Land - Mountain"
      />,
    );
    fail(screen.getByRole("img", { name: "Mountain" }));
    const card = words()[0]!;
    expect(card.querySelectorAll("img.bf-pip").length).toBe(2);
    expect(within(card as HTMLElement).getByRole("img", { name: /Tap/ })).toBeTruthy();
  });

  it("a sharp copy, or a picture that is not a card's, failing changes nothing", () => {
    render(
      <>
        <CardPicture src={picture(4)} alt="card" {...GIANT} />
        <img src={`${picture(4)}?size=full`} alt="sharp" />
        <img src="/assets/avatars/avatar-07.webp" alt="avatar" />
      </>,
    );
    fail(screen.getByRole("img", { name: "sharp" }));
    fail(screen.getByRole("img", { name: "avatar" }));
    expect(words()).toHaveLength(0);
    expect(screen.getByRole("img", { name: "card" })).toBeTruthy();
  });

  it("a picture the game already found failing is words at once (one record for the game and the pages)", () => {
    render(<CardPicture src={picture(5)} alt="in game" {...GIANT} />);
    const img = screen.getByRole("img", { name: "in game" });
    // The game screen's own listener on the document saw it first.
    const elsewhere = document.createElement("img");
    elsewhere.setAttribute("src", picture(5));
    document.body.append(elsewhere);
    act(() => void elsewhere.dispatchEvent(new Event("error")));
    expect(img.isConnected).toBe(false);
    expect(words()).toHaveLength(1);
  });

  it("with no words known, the name alone", () => {
    render(<CardWords name="Goblin" />);
    const card = words()[0]!;
    expect(card.textContent).toBe("Goblin");
    expect(card.querySelector(".pa-card-words-type")).toBeNull();
    expect(card.querySelector("[data-rules-text]")).toBeNull();
  });
});

const entry = (
  lineNumber: number,
  cardName: string,
  more: Partial<DeckEntryView> = {},
): DeckEntryView => ({
  lineNumber,
  quantity: 4,
  cardName,
  resolutionStatus: "RESOLVED",
  artUrl: picture(lineNumber),
  category: "CREATURE",
  ...more,
});

const detail: DeckDetail = {
  access: "OWNER",
  ownerDisplayName: "Pat",
  deckId: "giants",
  displayName: "Giants",
  totalCards: 60,
  distinctCards: 3,
  importedAt: "2026-12-18T12:00:00Z",
  entries: [
    entry(1, "Bonecrusher Giant", { typeLine: GIANT.typeLine, rulesText: GIANT.rulesText }),
    entry(2, "Hill Giant", { typeLine: "Creature - Giant", rulesText: null }),
    entry(3, "Raging Goblin"),
  ],
  tokens: [{ quantity: 1, name: "Goblin", artUrl: picture(9) }],
};

const json = (body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );

async function openGiants() {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      url === "/api/decks"
        ? json({
            mine: [
              {
                deckId: "giants",
                displayName: "Giants",
                totalCards: 60,
                distinctCards: 3,
                importedAt: "2026-12-18T12:00:00Z",
                ownerDisplayName: "Pat",
              },
            ],
            sharedWithMe: [],
          })
        : url === "/api/decks/giants"
          ? json(detail)
          : json({ shares: [], candidates: [] }),
    ),
  );
  render(
    <MemoryRouter>
      <DecksPage />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole("button", { name: "Open Giants" }));
  await screen.findByRole("button", { name: "Zoom Bonecrusher Giant" });
}

const cardButton = (name: string) => screen.getByRole("button", { name: `Zoom ${name}` });

describe("F-0233-B the Deck Depot's cards and tokens", () => {
  it("pictures while they load; a failed one shows its words, the others keep theirs", async () => {
    await openGiants();
    expect(words()).toHaveLength(0);
    fail(cardButton("Bonecrusher Giant").querySelector("img")!);
    const giant = cardButton("Bonecrusher Giant");
    expect(giant.querySelector("img")).toBeNull();
    expect(giant.querySelector(".pa-card-words-name")?.textContent).toBe("Bonecrusher Giant");
    expect(giant.querySelector(".pa-card-words-type")?.textContent).toBe("Creature - Giant");
    expect(giant.querySelector("[data-rules-text]")?.textContent).toContain("Stomp deals 2 damage");
    expect(cardButton("Hill Giant").querySelector("img")).toBeTruthy();
    expect(cardButton("Raging Goblin").querySelector("img")).toBeTruthy();
  });

  it("a vanilla card says its name and type; a line with no words yet its name; a token its name", async () => {
    await openGiants();
    fail(cardButton("Hill Giant").querySelector("img")!);
    fail(cardButton("Raging Goblin").querySelector("img")!);
    fail(screen.getByRole("img", { name: "Goblin token" }));
    expect(cardButton("Hill Giant").querySelector("[data-card-words]")?.textContent).toBe(
      "Hill GiantCreature - Giant",
    );
    expect(cardButton("Raging Goblin").querySelector("[data-card-words]")?.textContent).toBe(
      "Raging Goblin",
    );
    const tokens = screen.getByRole("group", { name: /^Tokens/ });
    expect(tokens.querySelector("[data-card-words]")?.textContent).toBe("GoblinToken");
  });
});

/** A words box ten words tall (as spec 0227's tests measure): each word drawn is a tenth of it. */
function tenWordsTall() {
  const said = (el: Element) =>
    [...el.querySelectorAll(".bf-rules-line")].map((l) => l.textContent).join(" ");
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    const n = said(this)
      .split(/\s+/)
      .filter((w) => w && w !== "…").length;
    return Math.max(100, Math.round((n / 10) * 100));
  });
}

describe("F-0233-D spec 0227's cut", () => {
  afterEach(() => vi.restoreAllMocks());

  it("a card in the grid keeps the words that fit and ends in …; the close-up keeps every word", () => {
    tenWordsTall();
    render(<CardPicture src={picture(8)} alt="grid" {...GIANT} />);
    fail(screen.getByRole("img", { name: "grid" }));
    const grid = words()[0]!.querySelector<HTMLElement>("[data-rules-text]")!;
    expect(grid.dataset["cut"]).toBe("true");
    expect(grid.textContent.endsWith("…")).toBe(true);
    document.body.innerHTML = "";
    render(
      <CardZoom
        cards={[entry(8, "Bonecrusher Giant", GIANT)]}
        index={0}
        onIndex={() => {}}
        onClose={() => {}}
      />,
    );
    const zoom = words(screen.getByRole("dialog"))[0]!.querySelector<HTMLElement>(
      "[data-rules-text]",
    )!;
    expect(zoom.dataset["cut"]).toBeUndefined();
    expect(zoom.textContent).toContain("Stomp deals 2 damage to any target.");
  });
});

describe("F-0233-C the Deck Depot's close-up", () => {
  const cards = [
    entry(1, "Bonecrusher Giant", { typeLine: GIANT.typeLine, rulesText: GIANT.rulesText }),
    entry(6, "Delver of Secrets", {
      typeLine: "Creature - Human Wizard",
      rulesText: "At the beginning of your upkeep, look at the top card of your library.",
      backFaceName: "Insectile Aberration",
      backArtUrl: picture(7),
    }),
  ];

  it("its picture while it loads; once it fails, every word of the card", () => {
    render(<CardZoom cards={cards} index={0} onIndex={() => {}} onClose={() => {}} />);
    const dialog = screen.getByRole("dialog");
    const img = within(dialog).getByRole("img", { name: "Bonecrusher Giant" });
    expect(words(dialog)).toHaveLength(0);
    fail(img);
    const card = words(dialog)[0]!;
    expect(card.closest(".pa-zoom-words")).toBeTruthy();
    expect([...card.querySelectorAll(".bf-rules-line")].map((l) => l.textContent)).toEqual(
      GIANT.rulesText.split("\n"),
    );
    // Every word: the close-up is never cut.
    expect(card.querySelector("[data-cut]")).toBeNull();
  });

  it("a turned card whose back picture fails says the back's name, never the front's words", () => {
    render(<CardZoom cards={cards} index={1} onIndex={() => {}} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Turn over" }));
    fail(within(screen.getByRole("dialog")).getByRole("img", { name: "Insectile Aberration" }));
    const card = words(screen.getByRole("dialog"))[0]!;
    expect(card.textContent).toBe("Insectile Aberration");
  });
});
