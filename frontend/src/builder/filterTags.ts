// The words of each pick's tag in the Deck Builder's filters, and what taking
// the tag off changes. FilterTag draws them.

import { inFormat, type Criteria, type Vocabulary } from "../search/types";
import { shownNumber, withContent } from "../search/picks";
import { capital, COLOUR_NAMES } from "../base/words";
import { CONTENT, GAMES, MANA_FEATURES, SPECIAL, STATUS, words } from "./filterChoices";

export interface TagItem {
  label: string;
  clear: (q: Criteria) => Criteria;
}

const rangeWords = (from: number | null, to: number | null) =>
  from !== null && to !== null
    ? `${shownNumber(from)} to ${shownNumber(to)}`
    : from !== null
      ? `${shownNumber(from)} or more`
      : `${shownNumber(to!)} or less`;

/** Spec 0292 -- the picks above Advanced Filters, each by what the page calls it. */
export function basicTags(q: Criteria, formats: [string, string][]): TagItem[] {
  const tags: TagItem[] = [];
  const tag = (label: string, patch: (c: Criteria) => Partial<Criteria>) =>
    tags.push({ label, clear: (c) => ({ ...c, ...patch(c) }) });
  const many = (key: "names" | "supertypes" | "cardTypes" | "subtypes" | "colors") => {
    for (const v of q[key])
      tag(key === "colors" ? COLOUR_NAMES[v]! : v, (c) => ({
        [key]: c[key].filter((x) => x !== v),
      }));
  };
  if (q.onlyPlayable) tag("Only Cards Arena Can Play", () => ({ onlyPlayable: false }));
  if (q.name.trim()) tag(`"${q.name.trim()}"`, () => ({ name: "" }));
  many("names");
  if (q.fmt !== null) {
    const name = formats.find(([key]) => key === q.fmt)?.[1] ?? q.fmt;
    tag(name, (c) => inFormat(c, null));
  }
  if (q.gameChangers !== "any") tag("Game Changers", () => ({ gameChangers: "any" }));
  many("supertypes");
  many("cardTypes");
  many("subtypes");
  many("colors");
  if (q.powerMin !== null || q.powerMax !== null)
    tag(`Power: ${rangeWords(q.powerMin, q.powerMax)}`, () => ({ powerMin: null, powerMax: null }));
  if (q.toughnessMin !== null || q.toughnessMax !== null)
    tag(`Toughness: ${rangeWords(q.toughnessMin, q.toughnessMax)}`, () => ({
      toughnessMin: null,
      toughnessMax: null,
    }));
  return tags;
}

/**
 * With Advanced closed, the picks made inside still show as tags under the
 * button, each one named. The least number of mana symbols has no tag.
 */
export function advancedTags(q: Criteria, vocabulary: Vocabulary | null): TagItem[] {
  const tags: TagItem[] = [];
  const many = (
    title: string,
    key: keyof Criteria,
    values: readonly string[],
    label: (v: string) => string,
  ) => {
    for (const v of values)
      tags.push({
        label: `${title}: ${label(v)}`,
        clear: (c) => ({ ...c, [key]: (c[key] as string[]).filter((x) => x !== v) }),
      });
  };
  const range = (title: string, from: keyof Criteria, to: keyof Criteria) => {
    const a = q[from] as number | null;
    const b = q[to] as number | null;
    if (a !== null || b !== null)
      tags.push({
        label: `${title}: ${rangeWords(a, b)}`,
        clear: (c) => ({ ...c, [from]: null, [to]: null }),
      });
  };
  const named = (list: [string, string][]) => (v: string) => list.find(([k]) => k === v)?.[1] ?? v;
  const setNames = new Map(vocabulary?.sets ?? []);
  if (q.contentTypes.join() !== "card")
    for (const v of q.contentTypes)
      tags.push({
        label: `Search Scope: ${named(CONTENT)(v)}`,
        clear: (c) => ({ ...c, contentTypes: withContent(c.contentTypes, v) }),
      });
  range("Mana Value", "cmcMin", "cmcMax");
  many("Mana Produced", "produces", q.produces, (v) => COLOUR_NAMES[v] ?? v);
  many("Mana Symbols", "pips", q.pips, (v) => COLOUR_NAMES[v] ?? v);
  many("Mana Cost", "manaFeatures", q.manaFeatures, named(MANA_FEATURES));
  range("Loyalty", "loyaltyMin", "loyaltyMax");
  range("Defense", "defenseMin", "defenseMax");
  many("Mechanics", "keywords", q.keywords, (v) => v);
  many("Rules Text", "text", q.text, (v) => v);
  many("Card Form", "layouts", q.layouts, words);
  many("Special", "specialProperties", q.specialProperties, named(SPECIAL));
  for (const [key, label] of GAMES)
    if (!q.games.includes(key))
      tags.push({
        label: `Printings: no ${label}`,
        clear: (c) => ({ ...c, games: [...c.games, key] }),
      });
  if (q.lang === "")
    tags.push({ label: "Printings: Every Language", clear: (c) => ({ ...c, lang: "en" }) });
  for (const v of q.setTypes ?? [])
    tags.push({
      label: `Set Type: ${words(v)}`,
      clear: (c) => {
        const left = (c.setTypes ?? []).filter((x) => x !== v);
        return { ...c, setTypes: left.length > 0 ? left : null };
      },
    });
  for (const v of q.setCodes ?? [])
    tags.push({
      label: `Set: ${setNames.get(v) ?? v.toUpperCase()}`,
      clear: (c) => {
        const left = (c.setCodes ?? []).filter((x) => x !== v);
        return { ...c, setCodes: left.length > 0 ? left : null };
      },
    });
  many("Rarity", "rarities", q.rarities, capital);
  range("Released", "releasedFrom", "releasedTo");
  many("Product", "statusProperties", q.statusProperties, named(STATUS));
  return tags;
}
