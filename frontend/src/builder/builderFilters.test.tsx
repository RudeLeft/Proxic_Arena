// @vitest-environment jsdom

// The Deck Builder's results as a player sees them: a heading's number
// boxes, and the rows on show.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { BuilderResults, type Held } from "./BuilderResults";
import { HeadingFilter } from "./HeadingFilter";
import { STARTING } from "./listColumns";
import type { SearchClient } from "../search/client";
import type { PagePrinting } from "../search/types";
import type { HeadingFilter as Filter } from "../search/columns";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("a heading's number filter", () => {
  it("Clear This empties boxes that were the wrong way round, and their warning", () => {
    function Heading() {
      const [filter, setFilter] = useState<Filter | null>(null);
      return (
        <HeadingFilter
          column="cmc"
          filter={filter}
          sort={null}
          values={() => Promise.resolve([])}
          onSort={() => {}}
          onFilter={setFilter}
        />
      );
    }
    render(<Heading />);
    const smallest = screen.getByPlaceholderText<HTMLInputElement>("Smallest");
    const biggest = screen.getByPlaceholderText<HTMLInputElement>("Biggest");
    fireEvent.change(smallest, { target: { value: "5" } });
    fireEvent.change(biggest, { target: { value: "1" } });
    expect(screen.getByText("The smallest is above the biggest.")).toBeTruthy();
    fireEvent.click(screen.getByText("Clear This"));
    expect([smallest.value, biggest.value]).toEqual(["", ""]);
    expect(screen.queryByText("The smallest is above the biggest.")).toBeNull();
  });
});

describe("the results", () => {
  it("never show an earlier search's rows under a later one", async () => {
    const answers = new Map<number, (rows: PagePrinting[]) => void>();
    const client = {
      rows: (id: number) => new Promise((done) => answers.set(id, done)),
    } as unknown as SearchClient;
    const shown = (held: Held) => (
      <BuilderResults
        client={client}
        held={held}
        view="pictures"
        list={{
          columns: STARTING,
          onColumns: () => {},
          sort: null,
          onSort: () => {},
          filters: {},
          onFilter: () => {},
          values: () => Promise.resolve([]),
        }}
        onView={() => {}}
        onOpen={() => {}}
        onAdd={() => {}}
        onZoom={() => {}}
        onStats={null}
        compared={new Set()}
        onCompare={() => {}}
        bar={null}
      />
    );
    const row = (name: string) =>
      ({ id: name, name, set: "m10", number: "1", typeLine: "", playable: true }) as PagePrinting;
    const held = (id: number): Held => ({ id, total: 1, of: 1, view: "pictures" });
    const answer = (id: number, name: string) =>
      act(async () => {
        answers.get(id)!([row(name)]);
        await Promise.resolve();
      });
    const { rerender } = render(shown(held(1)));
    rerender(shown(held(2)));
    await answer(1, "Merfolk");
    expect(document.body.textContent).not.toContain("Merfolk");
    await answer(2, "Goblin Guide");
    expect(document.body.textContent).toContain("Goblin Guide");
  });
});
