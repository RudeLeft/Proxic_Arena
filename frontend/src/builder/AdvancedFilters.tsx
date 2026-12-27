// The filters behind the Deck Builder's Advanced Filters button.

import { toggled, withContent } from "../search/picks";
import type { Context, Criteria, Vocabulary } from "../search/types";
import { capital } from "../base/words";
import {
  ANY_ALL_NONE,
  CONTENT,
  GAMES,
  MANA_FEATURES,
  SPECIAL,
  STATUS,
  WITHIN,
  words,
} from "./filterChoices";
import { Block, Chip, Chips, Mode, Picker, Pips } from "./FilterControls";
import { noted } from "./FilterNote";
import { FILTER_NOTES, MATCH_NOTES, PRODUCES_NOTES } from "./filterNotes";
import { NumberBox, NumberPair, Range } from "./FilterNumbers";
import { RulesText } from "./RulesTextFilter";

/** The four groups (Q6 A), in the Windows app's order; Format stands at the top (spec 0287). */
export function Advanced({
  q,
  context,
  widest,
  vocabulary,
  set,
}: {
  q: Criteria;
  context: Context | null;
  widest: Context | null;
  vocabulary: Vocabulary | null;
  set: (patch: Partial<Criteria>) => void;
}) {
  const equivalent = new Set(vocabulary?.equivalentLayouts ?? []);
  const years = vocabulary?.releaseYears ?? [];
  const yearRange: [number, number] | null =
    years.length > 0 ? [Number(years.at(-1)), Number(years[0])] : null;
  return (
    <div className="pa-db-advanced-body">
      <p className="pa-db-group">Search Scope</p>
      <div className="pa-db-block" {...noted("Search Scope", FILTER_NOTES.scope)}>
        <Chips
          values={CONTENT}
          picked={q.contentTypes}
          counts={context?.contentCounts}
          widest={widest?.contentCounts}
          onToggle={(v) => set({ contentTypes: withContent(q.contentTypes, v) })}
        />
      </div>
      <p className="pa-db-group">Mana</p>
      <Block label="Mana Value" note={FILTER_NOTES.manaValue}>
        <Range field="cmc" q={q} context={context} set={set} />
      </Block>
      <Block
        label="Mana Produced"
        note={FILTER_NOTES.produced}
        mode={
          <Mode
            value={q.producesMode}
            choices={WITHIN}
            notes={PRODUCES_NOTES}
            onPick={(producesMode) => set({ producesMode })}
          />
        }
      >
        <Pips
          picked={q.produces}
          counts={context?.producesCounts}
          widest={widest?.producesCounts}
          onToggle={(c) => set({ produces: toggled(q.produces, c) })}
        />
      </Block>
      <Block
        label="Mana Symbols in Cost"
        note={FILTER_NOTES.symbols}
        mode={
          <Mode
            value={q.pipMode}
            choices={ANY_ALL_NONE}
            notes={MATCH_NOTES}
            onPick={(pipMode) => set({ pipMode })}
          />
        }
      >
        <Pips
          picked={q.pips}
          counts={context?.pipCounts}
          widest={widest?.pipCounts}
          onToggle={(c) => set({ pips: toggled(q.pips, c) })}
        />
        <span className="pa-db-nums pa-db-minimum">
          At least
          <NumberBox value={q.pipMin} onChange={(pipMin) => set({ pipMin })} />
          symbols
        </span>
      </Block>
      <Block
        label="Mana Cost Features"
        note={FILTER_NOTES.costFeatures}
        mode={
          <Mode
            value={q.manaFeatureMode}
            choices={ANY_ALL_NONE}
            notes={MATCH_NOTES}
            onPick={(manaFeatureMode) => set({ manaFeatureMode })}
          />
        }
      >
        <Chips
          values={MANA_FEATURES}
          picked={q.manaFeatures}
          counts={context?.manaFeatureCounts}
          widest={widest?.manaFeatureCounts}
          onToggle={(v) => set({ manaFeatures: toggled(q.manaFeatures, v) })}
        />
      </Block>
      <p className="pa-db-group">Card</p>
      <Block label="Loyalty" note={FILTER_NOTES.loyalty}>
        <Range field="loyalty" q={q} context={context} set={set} />
      </Block>
      <Block label="Defense" note={FILTER_NOTES.defense}>
        <Range field="defense" q={q} context={context} set={set} />
      </Block>
      <Block
        label="Mechanics"
        note={FILTER_NOTES.mechanics}
        mode={
          <Mode
            value={q.keywordMode}
            choices={ANY_ALL_NONE}
            notes={MATCH_NOTES}
            onPick={(keywordMode) => set({ keywordMode })}
          />
        }
      >
        <Picker
          noun="Mechanics"
          values={(vocabulary?.keywords ?? []).map(([v]) => [v, v])}
          picked={q.keywords}
          counts={context?.keywordCounts}
          widest={widest?.keywordCounts}
          onChange={(keywords) => set({ keywords })}
        />
      </Block>
      <Block
        label="Rules Text"
        note={FILTER_NOTES.rules}
        mode={
          <Mode
            value={q.textMode}
            choices={ANY_ALL_NONE}
            notes={MATCH_NOTES}
            onPick={(textMode) => set({ textMode })}
          />
        }
      >
        <RulesText q={q} set={set} />
      </Block>
      <Block
        label="Card Form"
        note={FILTER_NOTES.form}
        mode={
          <Mode
            value={q.layoutMode}
            choices={[
              ["any", "Any"],
              ["none", "None"],
            ]}
            notes={MATCH_NOTES}
            onPick={(layoutMode) => set({ layoutMode })}
          />
        }
      >
        <Picker
          noun="Card Forms"
          values={(vocabulary?.layouts ?? [])
            .map(([v]) => v)
            .filter((v) => !equivalent.has(v))
            .map((v) => [v, words(v)])}
          picked={q.layouts}
          counts={context?.layoutCounts}
          widest={widest?.layoutCounts}
          onChange={(layouts) => set({ layouts })}
        />
      </Block>
      <Block
        label="Special Properties"
        note={FILTER_NOTES.special}
        mode={
          <Mode
            value={q.specialPropertyMode}
            choices={ANY_ALL_NONE}
            notes={MATCH_NOTES}
            onPick={(specialPropertyMode) => set({ specialPropertyMode })}
          />
        }
      >
        <Chips
          values={SPECIAL}
          picked={q.specialProperties}
          counts={context?.specialPropertyCounts}
          widest={widest?.specialPropertyCounts}
          onToggle={(v) => set({ specialProperties: toggled(q.specialProperties, v) })}
        />
      </Block>
      <p className="pa-db-group">Printing and Status</p>
      <Block label="Printings" note={FILTER_NOTES.printings}>
        <Chips
          values={GAMES}
          picked={q.games}
          counts={context?.gameCounts}
          widest={widest?.gameCounts}
          onToggle={(v) => set({ games: toggled(q.games, v) })}
        />
        <div className="pa-db-chips pa-db-languages">
          <Chip
            label="English"
            on={q.lang === "en"}
            count={context?.englishCount}
            widest={widest?.englishCount}
            onToggle={() => set({ lang: "en" })}
          />
          <Chip
            label="Every Language"
            on={q.lang === ""}
            count={context?.allLanguageCount}
            widest={widest?.allLanguageCount}
            onToggle={() => set({ lang: "" })}
          />
        </div>
        <Picker
          noun="Set Types"
          values={(vocabulary?.setTypes ?? []).map(([v]) => [v, words(v)])}
          picked={q.setTypes ?? []}
          counts={context?.setTypeCounts}
          widest={widest?.setTypeCounts}
          onChange={(setTypes) => set({ setTypes: setTypes.length > 0 ? setTypes : null })}
        />
        <Picker
          noun="Sets"
          values={(vocabulary?.sets ?? []).map(([code, name]) => [
            code,
            `${name} (${code.toUpperCase()})`,
          ])}
          picked={q.setCodes ?? []}
          counts={context?.setCounts}
          widest={widest?.setCounts}
          onChange={(setCodes) => set({ setCodes: setCodes.length > 0 ? setCodes : null })}
        />
      </Block>
      <Block label="Rarity" note={FILTER_NOTES.rarity}>
        <Chips
          values={(vocabulary?.rarities ?? []).map((v) => [v, capital(v)])}
          picked={q.rarities}
          counts={context?.rarityCounts}
          widest={widest?.rarityCounts}
          onToggle={(v) => set({ rarities: toggled(q.rarities, v) })}
        />
      </Block>
      <Block label="Released" note={FILTER_NOTES.released}>
        <NumberPair
          min={q.releasedFrom}
          max={q.releasedTo}
          range={yearRange}
          onChange={(releasedFrom, releasedTo) => set({ releasedFrom, releasedTo })}
        />
      </Block>
      <Block
        label="Product / Status"
        note={FILTER_NOTES.status}
        mode={
          <Mode
            value={q.statusPropertyMode}
            choices={ANY_ALL_NONE}
            notes={MATCH_NOTES}
            onPick={(statusPropertyMode) => set({ statusPropertyMode })}
          />
        }
      >
        <Chips
          values={STATUS}
          picked={q.statusProperties}
          counts={context?.statusPropertyCounts}
          widest={widest?.statusPropertyCounts}
          onToggle={(v) => set({ statusProperties: toggled(q.statusProperties, v) })}
        />
      </Block>
    </div>
  );
}
