// The Deck Builder's filters -- spec 0274 (Phase 13 step 5, Decision 150,
// Canvas 77): the left-hand column. The Windows Deck Builder's filters in its
// order (mtgdb/ui/search.py, search_filters.py), from spec 0273's engine:
// "Only cards Arena can play" at the top, Card Name with suggestions, Format
// (spec 0287),
// Supertype, Card Type, Subtype, Mana Color, Power and Toughness, then one
// Advanced filters button (Q6 A) with the four groups in order. Each choice
// shows its live count in a small dark box; a choice that would leave nothing
// is faded and can't be picked (one already picked stays removable); each
// pick made in a list is a grey round-ended tag with an x (Q7 B). Search and
// Clear stay at the bottom of the column. Spec 0292: Search says how many fit,
// and at none which pick to take off; a note says what each filter does.

import { Sign } from "../ui/Sign";
import { useRef, useState, type ReactNode } from "react";
import { COLOR_NOTES, FILTER_NOTES, MATCH_NOTES, SCOPE_NOTES } from "./filterNotes";
import { FilterNote, noted } from "./FilterNote";
import type { SearchClient } from "../search/client";
import { toggled, withColor } from "../search/picks";
import type { Context, Criteria, Vocabulary } from "../search/types";
import { counted } from "../base/words";
import { Advanced } from "./AdvancedFilters";
import { CardName } from "./CardNameFilter";
import { ANY_ALL_NONE, WITHIN } from "./filterChoices";
import { Block, Chips, Mode, Picker, Pips } from "./FilterControls";
import { Range } from "./FilterNumbers";
import { Tags } from "./FilterTag";
import { advancedTags, basicTags } from "./filterTags";
import { FormatFilter } from "./FormatFilter";
import { Loosen } from "./LoosenFilters";

/** The session remembers whether Advanced filters is open (the Windows app's). */
const ADVANCED_KEY = "proxic.builder.advanced";

export interface FiltersProps {
  client: SearchClient | null;
  criteria: Criteria;
  context: Context | null;
  /** Spec 0298 -- every filter's count at its widest; null until it is here. */
  widest: Context | null;
  vocabulary: Vocabulary | null;
  onChange: (next: Criteria) => void;
  onSearch: () => void;
  onClear: () => void;
  /** Spec 0292 -- the results come as cards (Pictures), or printings (List). */
  cards: boolean;
  /** While the card list loads: what to say instead of the filters. */
  loading: ReactNode | null;
  /** Spec 0287 -- [key, name] of every format, and the open deck's own (a key). */
  formats: [string, string][];
  deckFormat: string | null;
}

export function BuilderFilters(props: FiltersProps) {
  const { criteria: q, context, widest, vocabulary, onChange } = props;
  const [advanced, setAdvanced] = useState(() => sessionStorage.getItem(ADVANCED_KEY) === "1");
  const set = (patch: Partial<Criteria>) => onChange({ ...q, ...patch });
  const column = useRef<HTMLElement | null>(null);
  const fit = context && (props.cards ? context.cardCount : context.resultCount);

  return (
    <section className="pa-db-filters" ref={column}>
      <FilterNote column={column} />
      <div className="pa-db-filters-scroll">
        {props.loading ?? (
          <>
            <label
              className="pa-db-switch"
              {...noted("Only Cards Arena Can Play", FILTER_NOTES.playable)}
            >
              <input
                type="checkbox"
                checked={q.onlyPlayable}
                onChange={() => set({ onlyPlayable: !q.onlyPlayable })}
              />
              <span className="pa-db-switch-track" />
              Only Cards Arena Can Play
            </label>
            <Block label="Card Name" note={FILTER_NOTES.name}>
              <CardName client={props.client} q={q} set={set} onSearch={props.onSearch} />
            </Block>
            <FormatFilter
              q={q}
              context={context}
              widest={widest}
              vocabulary={vocabulary}
              formats={props.formats}
              deckFormat={props.deckFormat}
              onChange={onChange}
            />
            <p className="pa-db-group">Type Line</p>
            <Block
              label="Supertype"
              note={FILTER_NOTES.supertype}
              mode={
                <Mode
                  value={q.supertypeMode}
                  choices={ANY_ALL_NONE}
                  notes={MATCH_NOTES}
                  onPick={(m) => set({ supertypeMode: m })}
                />
              }
            >
              <Chips
                values={(vocabulary?.supertypes ?? []).map((v) => [v, v])}
                picked={q.supertypes}
                counts={context?.supertypeCounts}
                widest={widest?.supertypeCounts}
                onToggle={(v) => set({ supertypes: toggled(q.supertypes, v) })}
              />
            </Block>
            <Block
              label="Card Type"
              note={FILTER_NOTES.cardType}
              mode={
                <Mode
                  value={q.cardTypeMode}
                  choices={ANY_ALL_NONE}
                  notes={MATCH_NOTES}
                  onPick={(m) => set({ cardTypeMode: m })}
                />
              }
            >
              <Chips
                values={(vocabulary?.cardTypes ?? []).map((v) => [v, v])}
                picked={q.cardTypes}
                counts={context?.cardTypeCounts}
                widest={widest?.cardTypeCounts}
                onToggle={(v) => set({ cardTypes: toggled(q.cardTypes, v) })}
              />
            </Block>
            <Block
              label="Subtype"
              note={FILTER_NOTES.subtype}
              mode={
                <Mode
                  value={q.subtypeMode}
                  choices={ANY_ALL_NONE}
                  notes={MATCH_NOTES}
                  onPick={(m) => set({ subtypeMode: m })}
                />
              }
            >
              <Picker
                noun="Subtypes"
                values={(vocabulary?.subtypes ?? []).map(([v]) => [v, v])}
                picked={q.subtypes}
                counts={context?.subtypeCounts}
                widest={widest?.subtypeCounts}
                onChange={(subtypes) => set({ subtypes })}
              />
            </Block>
            <Block label="Mana Color" note={FILTER_NOTES.color}>
              <Pips
                picked={q.colors}
                counts={context?.colorCounts}
                widest={widest?.colorCounts}
                noColorless={q.colors.some((c) => c !== "C")}
                onToggle={(c) => set({ colors: withColor(q.colors, c) })}
              />
              <div className="pa-db-modes">
                <Mode
                  value={q.colorScope}
                  choices={[
                    ["identity", "Color Identity"],
                    ["colors", "Card Colors"],
                  ]}
                  notes={SCOPE_NOTES}
                  onPick={(colorScope) => set({ colorScope })}
                />
                <Mode
                  value={q.colorMode}
                  choices={WITHIN}
                  notes={COLOR_NOTES}
                  onPick={(colorMode) => set({ colorMode })}
                />
              </div>
            </Block>
            <Block label="Power / Toughness" note={FILTER_NOTES.stats}>
              <div className="pa-db-pair">
                <Range field="power" q={q} context={context} set={set} />
                <Range field="toughness" q={q} context={context} set={set} />
              </div>
            </Block>
            <button
              type="button"
              className="pa-db-advanced"
              onClick={() => {
                sessionStorage.setItem(ADVANCED_KEY, advanced ? "0" : "1");
                setAdvanced(!advanced);
              }}
            >
              <span>
                <Sign of={advanced ? "down" : "right"} />
              </span>{" "}
              Advanced Filters
            </button>
            {advanced ? (
              <Advanced q={q} context={context} widest={widest} vocabulary={vocabulary} set={set} />
            ) : (
              <Tags tags={advancedTags(q, vocabulary)} onChange={onChange} q={q} />
            )}
          </>
        )}
      </div>
      {fit === 0 && props.loading === null && (
        <Loosen
          client={props.client}
          q={q}
          cards={props.cards}
          tags={[...basicTags(q, props.formats), ...advancedTags(q, vocabulary)]}
          onChange={onChange}
        />
      )}
      <div className="pa-db-filters-foot">
        <button
          type="button"
          className="pa-btn pa-btn-main pa-db-search"
          disabled={props.loading !== null}
          onClick={props.onSearch}
        >
          Search
          {fit !== null && ` · ${counted(fit, props.cards ? "Card" : "Printing")}`}
        </button>
        <button
          type="button"
          className="pa-btn"
          disabled={props.loading !== null}
          onClick={props.onClear}
        >
          Clear
        </button>
      </div>
    </section>
  );
}
