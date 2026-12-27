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
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  COLOR_NOTES,
  FADED,
  FILTER_NOTES,
  MATCH_NOTES,
  PRODUCES_NOTES,
  SCOPE_NOTES,
} from "./filterNotes";
import { FilterNote, noted } from "./FilterNote";
import { CloseMark } from "../battlefield/CloseMark";
import { ManaCost } from "../battlefield/ManaCost";
import type { SearchClient } from "../search/client";
import {
  NUMBER_KEYS,
  numberOf,
  shownNumber,
  toggled,
  withColor,
  withContent,
} from "../search/picks";
import {
  inFormat,
  type ColorMatch,
  type Context,
  type Criteria,
  type FormatStatus,
  type GameChangers,
  type Match,
  type NumberField,
  type Vocabulary,
} from "../search/types";
import { usePutAway } from "./usePutAway";
import { capital, COLOUR_NAMES, counted, thousands, WUBRG } from "../base/words";

/** A Scryfall word ("modal_dfc", "draft_innovation") as the Windows app shows it. */
const words = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const COLOURS = [...WUBRG, "C"];
const CONTENT: [string, string][] = [
  ["card", "Cards"],
  ["token", "Tokens"],
  ["emblem", "Emblems"],
  ["art", "Art Series"],
];
const GAMES: [string, string][] = [
  ["paper", "Paper"],
  ["arena", "MTG Arena"],
  ["mtgo", "MTGO"],
];
const MANA_FEATURES: [string, string][] = [
  ["hybrid_mana", "Hybrid"],
  ["phyrexian_mana", "Phyrexian"],
  ["has_x_cost", "X"],
];
const SPECIAL: [string, string][] = [
  ["top_heavy", "Power Greater Than Toughness"],
  ["variable_stats", "Variable Power or Toughness (*)"],
  ["color_indicator", "Has a Color Indicator"],
  ["multi_faced", "Has Multiple Faces"],
];
const STATUS: [string, string][] = [
  ["not_universes_beyond", "Not Universes Beyond"],
  ["universes_beyond", "Universes Beyond"],
  ["reserved", "Reserved List"],
];
const ANY_ALL_NONE: [Match, string][] = [
  ["any", "Any"],
  ["all", "All"],
  ["none", "None"],
];
const WITHIN: [ColorMatch, string][] = [
  ["within", "Within"],
  ["includes", "Contains"],
  ["exact", "Exactly"],
];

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

/**
 * Spec 0292 (Decision 169 Q5 A) -- nothing fits: which one pick, taken off,
 * gives back the most.
 */
function Loosen({
  client,
  q,
  cards,
  tags,
  onChange,
}: {
  client: SearchClient | null;
  q: Criteria;
  cards: boolean;
  tags: TagItem[];
  onChange: (next: Criteria) => void;
}) {
  const [best, setBest] = useState<{ q: Criteria; label: string; next: Criteria; n: number }>();
  const without = useRef<{ label: string; next: Criteria }[]>([]);
  without.current = tags.map((t) => ({ label: t.label, next: t.clear(q) }));
  useEffect(() => {
    let current = true;
    const tried = without.current;
    void client
      ?.counts(
        tried.map((t) => t.next),
        cards,
      )
      .then((counts) => {
        const n = Math.max(0, ...counts);
        const pick = tried[counts.indexOf(n)];
        if (current) setBest(n > 0 && pick ? { q, ...pick, n } : undefined);
      });
    return () => {
      current = false;
    };
  }, [client, q, cards]);
  return (
    <div className="pa-db-loosen">
      <p>
        No card fits these filters.
        {best?.q === q && (
          <>
            {" "}
            Without <b>{best.label}</b>, {thousands(best.n)} {best.n === 1 ? "does" : "do"}.
          </>
        )}
      </p>
      {best?.q === q && (
        <button type="button" className="pa-btn pa-btn-sm" onClick={() => onChange(best.next)}>
          Take It Off
        </button>
      )}
    </div>
  );
}

const FORMAT_STATUS: [FormatStatus, string][] = [
  ["playable", "Can Be Played"],
  ["banned", "Banned"],
  ["restricted", "Only One Allowed"],
];
const GAME_CHANGERS: [GameChangers, string][] = [
  ["any", "Any"],
  ["none", "None"],
  ["only", "Only"],
];

/**
 * Spec 0287 (Decision 164 Q1 A, Q3 A, Canvas 87) -- Format: Any, or one, with
 * its three choices under it; and Commander's Game Changers. For decks played
 * elsewhere: every Arena game is Open Format (FMT-001).
 */
function FormatFilter({
  q,
  context,
  widest,
  vocabulary,
  formats,
  deckFormat,
  onChange,
}: {
  q: Criteria;
  context: Context | null;
  widest: Context | null;
  vocabulary: Vocabulary | null;
  formats: [string, string][];
  deckFormat: string | null;
  onChange: (next: Criteria) => void;
}) {
  const [open, setOpen] = useState(false);
  usePutAway(
    open,
    ".pa-db-format",
    useCallback(() => setOpen(false), []),
  );
  const pick = (fmt: string | null) => {
    setOpen(false);
    onChange(inFormat(q, fmt));
  };
  const name = q.fmt && (formats.find(([key]) => key === q.fmt)?.[1] ?? q.fmt);
  return (
    <>
      <Block label="Format" note={FILTER_NOTES.format}>
        <div className="pa-db-picker pa-db-format">
          <button type="button" className="pa-db-picker-open" onClick={() => setOpen(!open)}>
            <span className={name ? "pa-db-format-picked" : undefined}>
              {name ? `${name}${q.fmt === deckFormat ? ", as this deck" : ""}` : "Any"}
            </span>
            <span>
              <Sign of="down" />
            </span>
          </button>
          {open && (
            <div className="pa-db-menu pa-db-formats">
              <button
                type="button"
                className={`pa-db-menu-item${q.fmt === null ? " pa-db-on" : ""}`}
                onClick={() => pick(null)}
              >
                Any
              </button>
              {(vocabulary?.formats ?? []).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`pa-db-menu-item${q.fmt === key ? " pa-db-on" : ""}`}
                  disabled={context?.formatCounts[key] === 0}
                  onClick={() => pick(key)}
                >
                  {label}
                  <span>{context && thousands(context.formatCounts[key] ?? 0)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {q.fmt && (
          <div className="pa-db-chips pa-db-format-chips">
            {FORMAT_STATUS.map(([status, label]) => (
              <Chip
                key={status}
                label={label}
                on={q.fmtStatus === status}
                count={context?.formatStatusCounts[status]}
                widest={widest?.formatStatusCounts[status]}
                onToggle={() => onChange({ ...q, fmtStatus: status })}
              />
            ))}
          </div>
        )}
      </Block>
      {q.fmt === "commander" && (
        <Block label="Game Changers" note={FILTER_NOTES.gameChangers}>
          <div className="pa-db-chips">
            {GAME_CHANGERS.map(([key, label]) => (
              <Chip
                key={key}
                label={label}
                on={q.gameChangers === key}
                count={context?.gameChangerCounts[key]}
                widest={widest?.gameChangerCounts[key]}
                onToggle={() => onChange({ ...q, gameChangers: key })}
              />
            ))}
          </div>
        </Block>
      )}
    </>
  );
}

function Block({
  label,
  note,
  mode,
  children,
}: {
  label: string;
  /** Spec 0292 -- what it does, for its note. */
  note: string;
  mode?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="pa-db-block" {...noted(label, note)}>
      <div className="pa-db-block-head">
        <span className="pa-db-label">{label}</span>
        {mode}
      </div>
      {children}
    </div>
  );
}

function Mode<T extends string>({
  value,
  choices,
  notes,
  onPick,
}: {
  value: T;
  choices: readonly (readonly [T, string])[];
  notes: Record<T, string>;
  onPick: (value: T) => void;
}) {
  return (
    <span className="pa-db-mode">
      {choices.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={`pa-db-mode-btn${key === value ? " pa-db-on" : ""}`}
          {...noted(label, notes[key])}
          onClick={() => onPick(key)}
        >
          {label}
        </button>
      ))}
    </span>
  );
}

/** A live count, always as wide as its [widest], so the choices keep their lines while it changes. */
function Count({ n, widest = 0 }: { n: number; widest: number | undefined }) {
  return (
    <i
      className="pa-db-count"
      style={{ minWidth: `calc(${thousands(Math.max(n, widest)).length}ch + 10px)` }}
    >
      {thousands(n)}
    </i>
  );
}

/** A choice and its live count; faded and not pickable when it would leave nothing. */
function Chip({
  label,
  on,
  count,
  widest,
  onToggle,
}: {
  label: string;
  on: boolean;
  count: number | undefined;
  widest: number | undefined;
  onToggle: () => void;
}) {
  const faded = !on && count === 0;
  return (
    <button
      type="button"
      className={`pa-db-chip${on ? " pa-db-on" : ""}`}
      disabled={faded}
      {...(faded ? noted(label, FADED) : {})}
      onClick={onToggle}
    >
      {label}
      {count !== undefined && <Count n={count} widest={widest} />}
    </button>
  );
}

function Chips({
  values,
  picked,
  counts,
  widest,
  onToggle,
}: {
  values: readonly (readonly [string, string])[];
  picked: readonly string[];
  counts: Record<string, number> | undefined;
  widest: Record<string, number> | undefined;
  onToggle: (value: string) => void;
}) {
  return (
    <div className="pa-db-chips">
      {values.map(([key, label]) => (
        <Chip
          key={key}
          label={label}
          on={picked.includes(key)}
          count={counts ? (counts[key] ?? 0) : undefined}
          widest={widest?.[key]}
          onToggle={() => onToggle(key)}
        />
      ))}
    </div>
  );
}

function Pips({
  picked,
  counts,
  widest,
  noColorless = false,
  onToggle,
}: {
  picked: readonly string[];
  counts: Record<string, number> | undefined;
  widest: Record<string, number> | undefined;
  /** A color is picked, so Colorless can't be (spec 0292). */
  noColorless?: boolean;
  onToggle: (colour: string) => void;
}) {
  return (
    <div className="pa-db-pips">
      {COLOURS.map((c) => {
        const on = picked.includes(c);
        const count = counts?.[c] ?? 0;
        const kept = c === "C" && noColorless;
        const faded = kept || (!on && counts !== undefined && count === 0);
        const name = COLOUR_NAMES[c]!;
        return (
          <button
            key={c}
            type="button"
            className={`pa-db-pip pa-db-pip-${c.toLowerCase()}${on ? " pa-db-on" : ""}`}
            disabled={faded}
            title={name}
            {...(kept ? noted(name, FILTER_NOTES.colorless) : faded ? noted(name, FADED) : {})}
            onClick={() => onToggle(c)}
          >
            <ManaCost cost={`{${c}}`} />
            {counts && !kept && <Count n={count} widest={widest?.[c]} />}
          </button>
        );
      })}
    </div>
  );
}

/** A pick's tag: grey, round-ended, with an x that takes it back. */
export function Tag({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="pa-db-tag">
      {label}
      <button type="button" className="pa-db-tag-x" title={`Remove ${label}`} onClick={onRemove}>
        <CloseMark />
      </button>
    </span>
  );
}

interface TagItem {
  label: string;
  clear: (q: Criteria) => Criteria;
}

function Tags({
  tags,
  q,
  onChange,
}: {
  tags: TagItem[];
  q: Criteria;
  onChange: (next: Criteria) => void;
}) {
  if (tags.length === 0) return null;
  return (
    <div className="pa-db-tags">
      {tags.map((t) => (
        <Tag key={t.label} label={t.label} onRemove={() => onChange(t.clear(q))} />
      ))}
    </div>
  );
}

/** A long list (subtypes, mechanics, card forms, sets): a button that opens it, with a box to narrow it. */
function Picker({
  noun,
  values,
  picked,
  counts,
  widest,
  onChange,
}: {
  noun: string;
  values: readonly (readonly [string, string])[];
  picked: readonly string[];
  counts: Record<string, number> | undefined;
  widest: Record<string, number> | undefined;
  onChange: (picked: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const list = useRef<HTMLDivElement | null>(null);
  usePutAway(
    open,
    ".pa-db-picker-here",
    useCallback(() => setOpen(false), []),
  );
  // Low in the column it opens under the Search bar: brought into sight.
  useEffect(() => {
    if (open) list.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  const labelOf = new Map(values.map(([k, l]) => [k, l]));
  const shown = values.filter(([, l]) => l.toLowerCase().includes(typed.trim().toLowerCase()));
  return (
    <div className={`pa-db-picker${open ? " pa-db-picker-here" : ""}`}>
      <button type="button" className="pa-db-picker-open" onClick={() => setOpen(!open)}>
        <span>{picked.length > 0 ? `Choose More ${noun}` : `Choose ${noun}`}</span>
        <span>
          <Sign of="down" />
        </span>
      </button>
      {open && (
        <div className="pa-db-picker-list" ref={list}>
          <input
            className="pa-input pa-db-picker-find"
            value={typed}
            autoFocus
            placeholder={`Find ${noun.toLowerCase()}`}
            onChange={(e) => setTyped(e.target.value)}
          />
          <div className="pa-db-picker-items">
            {shown.map(([key, label]) => (
              <Chip
                key={key}
                label={label}
                on={picked.includes(key)}
                count={counts ? (counts[key] ?? 0) : undefined}
                widest={widest?.[key]}
                onToggle={() => onChange(toggled(picked, key))}
              />
            ))}
          </div>
        </div>
      )}
      {picked.length > 0 && (
        <div className="pa-db-tags">
          {picked.map((key) => (
            <Tag
              key={key}
              label={labelOf.get(key) ?? key}
              onRemove={() => onChange(picked.filter((v) => v !== key))}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** One number box. It keeps what is typed until it is left, so "-1" and "0.5" can be typed (spec 0292). */
function NumberBox({
  value,
  placeholder = "",
  onChange,
}: {
  value: number | null;
  placeholder?: string;
  onChange: (value: number | null) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const kept = value === null ? "" : shownNumber(value);
  return (
    <input
      className="pa-input pa-db-num"
      inputMode="decimal"
      value={typed !== null && numberOf(typed) === value ? typed : kept}
      placeholder={placeholder}
      onChange={(e) => {
        setTyped(e.target.value);
        onChange(numberOf(e.target.value));
      }}
      onBlur={() => setTyped(null)}
    />
  );
}

/** Two number boxes; their empty boxes show the range still possible. */
function Range({
  field,
  q,
  context,
  set,
}: {
  field: NumberField;
  q: Criteria;
  context: Context | null;
  set: (patch: Partial<Criteria>) => void;
}) {
  const [minKey, maxKey] = NUMBER_KEYS[field];
  const range = context?.numericRanges[field] ?? null;
  return (
    <NumberPair
      min={q[minKey] as number | null}
      max={q[maxKey] as number | null}
      range={range}
      onChange={(min, max) => set({ [minKey]: min, [maxKey]: max })}
    />
  );
}

function NumberPair({
  min,
  max,
  range,
  onChange,
}: {
  min: number | null;
  max: number | null;
  range: [number, number] | null;
  onChange: (min: number | null, max: number | null) => void;
}) {
  return (
    <span className="pa-db-nums">
      <NumberBox
        value={min}
        placeholder={range ? shownNumber(range[0]) : ""}
        onChange={(n) => onChange(n, max)}
      />
      to
      <NumberBox
        value={max}
        placeholder={range ? shownNumber(range[1]) : ""}
        onChange={(n) => onChange(min, n)}
      />
      {min !== null && max !== null && min > max && (
        <span className="pa-db-nums-wrong">The first number is above the second.</span>
      )}
    </span>
  );
}

/** Card Name: part of a name, with the Windows app's suggestions; a picked suggestion is an exact name. */
function CardName({
  client,
  q,
  set,
  onSearch,
}: {
  client: SearchClient | null;
  q: Criteria;
  set: (patch: Partial<Criteria>) => void;
  onSearch: () => void;
}) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [focused, setFocused] = useState(false);
  /** The suggestion the arrow keys are on; -1: none, Enter searches for what is typed. */
  const [at, setAt] = useState(-1);
  const open = focused && suggestions.length > 0;
  const take = (name: string) => {
    set({ name: "", names: q.names.includes(name) ? q.names : [...q.names, name] });
    setFocused(false);
  };
  useEffect(() => {
    setAt(-1);
    let current = true;
    if (!client || !q.name.trim()) {
      setSuggestions([]);
      return;
    }
    void client.suggest(q.name).then((names) => {
      if (current) setSuggestions(names.slice(0, 8));
    });
    return () => {
      current = false;
    };
  }, [client, q.name]);
  return (
    <div className="pa-db-name">
      <input
        className="pa-input"
        value={q.name}
        placeholder="Part of a name"
        onChange={(e) => {
          setFocused(true);
          set({ name: e.target.value });
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            const name = open ? suggestions[at] : undefined;
            if (name) take(name);
            else {
              setFocused(false);
              onSearch();
            }
          } else if (open && event.key === "Escape") {
            setFocused(false);
          } else if (open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            // One place before the first name is the box itself.
            const places = suggestions.length + 1;
            const by = event.key === "ArrowDown" ? 1 : -1;
            setAt(((at + 1 + by + places) % places) - 1);
          }
        }}
      />
      {open && (
        <div className="pa-db-suggestions">
          {suggestions.map((name, i) => (
            <button
              key={name}
              type="button"
              className={`pa-db-suggestion${i === at ? " pa-db-on" : ""}`}
              // Before the box loses focus, so the list is still there to click.
              onMouseDown={(event) => {
                event.preventDefault();
                take(name);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      {q.names.length > 0 && (
        <div className="pa-db-tags">
          {q.names.map((name) => (
            <Tag
              key={name}
              label={name}
              onRemove={() => set({ names: q.names.filter((n) => n !== name) })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** Rules text: words or "a phrase", each one a tag. */
function RulesText({ q, set }: { q: Criteria; set: (patch: Partial<Criteria>) => void }) {
  const [typed, setTyped] = useState("");
  const add = () => {
    const text = typed.trim();
    if (text && !q.text.includes(text)) set({ text: [...q.text, text] });
    setTyped("");
  };
  return (
    <>
      <input
        className="pa-input"
        value={typed}
        placeholder='Words or "a phrase"'
        onChange={(e) => setTyped(e.target.value)}
        onBlur={add}
        onKeyDown={(event) => {
          if (event.key === "Enter") add();
        }}
      />
      {q.text.length > 0 && (
        <div className="pa-db-tags">
          {q.text.map((t) => (
            <Tag key={t} label={t} onRemove={() => set({ text: q.text.filter((v) => v !== t) })} />
          ))}
        </div>
      )}
    </>
  );
}

/** The four groups (Q6 A), in the Windows app's order; Format stands at the top (spec 0287). */
function Advanced({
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
