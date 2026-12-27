// Spec 0273 (Phase 13 P13-04) -- the Deck Builder's search, in the browser.
//
// A port of the Windows Deck Builder's bitset facet index
// (Proxic_Deck_Builder mtgdb/search/facet_index.py, with the filters of
// mtgdb/database/search_queries.py and the word lists of
// mtgdb/database/taxonomy.py). One bit per printing: every filter is a bitset,
// a search is their AND, and a choice's live count is the size of the set the
// other filters leave, ANDed with the choice -- so a count is always what
// picking the choice returns.
//
// Where it differs from the Windows code, on purpose:
//  - a bitset is a Uint32Array, and a count is one pass over the set's bits
//    (no bitset per word-list value is kept; a value's printings are found
//    from its cards when it is asked for, and kept);
//  - a mana-symbol Minimum above one is answered here too (Windows sent it to
//    SQLite);
//  - number filters report the range and count by the filter's own reading of
//    a stat ("+1" is not a number), so a reported range is exactly what
//    picking it returns (Windows read "+1" as 1 for the range only);
//  - Commander's Game Changers are a filter of their own (spec 0287; Windows
//    had them among the Product / status choices), and there is one more,
//    "Only cards Arena can play".

import { CardIndex } from "./cardIndex";
import { Counting } from "./counting";
import { Counts } from "./counts";
import { Filters } from "./filters";
import { Results } from "./results";
import { WordLists, type Scope } from "./wordLists";
import type { ColumnKey } from "./columns";
import type { CardFacts, Context, Criteria, PagePrinting, SearchFile, Vocabulary } from "./types";

/** The whole search over one search file: the one object the worker asks. */
export class SearchIndex {
  /** Printings. */
  readonly n: number;
  /** Spec 0287 -- [key, name] of every format, the well-known ones first. */
  readonly formats: [string, string][];
  private readonly lists: WordLists;
  private readonly counts: Counts;
  private readonly found: Results;

  constructor(file: SearchFile) {
    const index = new CardIndex(file);
    const filters = new Filters(index);
    const counting = new Counting(index);
    this.n = index.n;
    this.formats = index.formats;
    this.lists = new WordLists(index, counting);
    this.counts = new Counts(index, filters, counting, this.lists);
    this.found = new Results(index, filters);
  }

  /** The choices each list offers in this search's scope. */
  vocabulary(scope: Scope): Vocabulary {
    return this.lists.vocabulary(scope);
  }

  /** The live counts, of cards or of printings. */
  context(q: Criteria, cards = false): Context {
    return this.counts.context(q, cards);
  }

  /** Spec 0292 -- how many cards, or printings, [q] finds. */
  count(q: Criteria, cards: boolean): number {
    return this.counts.count(q, cards);
  }

  /** What [q] finds, in order: one printing per card, or every printing. */
  results(q: Criteria, cards = false): Int32Array {
    return this.found.results(q, cards);
  }

  /** The first printing of each card among [found], in their order. */
  onePerCard(found: Iterable<number>): Int32Array {
    return this.found.onePerCard(found);
  }

  /** [results] sorted by a List heading. */
  sorted(results: Int32Array, column: ColumnKey, descending: boolean): Int32Array {
    return this.found.sorted(results, column, descending);
  }

  /** One printing for a result list. */
  printing(p: number): PagePrinting {
    return this.found.printing(p);
  }

  /** Card Name suggestions for what is typed. */
  suggestions(query: string, limit?: number): string[] {
    return this.found.suggestions(query, limit);
  }

  /** Spec 0277 -- each name's card file facts, for the deck stats (null: not in the file). */
  facts(names: string[]): (CardFacts | null)[] {
    return this.found.facts(names);
  }
}
