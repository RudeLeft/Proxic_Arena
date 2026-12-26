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
// Clear stay at the bottom of the column.

import { Sign } from "./Sign";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CloseMark } from "./battlefield/CloseMark";
import { ManaCost } from "./battlefield/ManaCost";
import type { SearchClient } from "./search/client";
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
} from "./search/types";
import { usePutAway } from "./usePutAway";

const fmt = (n: number) => n.toLocaleString("en-US");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** A Scryfall word ("modal_dfc", "draft_innovation") as the Windows app shows it. */
const words = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const COLOURS = ["W", "U", "B", "R", "G", "C"] as const;
const COLOUR_NAMES: Record<string, string> = {
  W: "White",
  U: "Blue",
  B: "Black",
  R: "Red",
  G: "Green",
  C: "Colorless",
};
const CONTENT: [string, string][] = [
  ["card", "Cards"],
  ["token", "Tokens"],
  ["emblem", "Emblems"],
  ["art", "Art Series"],
];
const GAMES: [string, string][] = [
  ["paper", "Paper"],
  ["arena", "Arena"],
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

const toggled = (list: readonly string[], value: string) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

/** The session remembers whether Advanced filters is open (the Windows app's). */
const ADVANCED_KEY = "proxic.builder.advanced";

export interface FiltersProps {
  client: SearchClient | null;
  criteria: Criteria;
  context: Context | null;
  vocabulary: Vocabulary | null;
  onChange: (next: Criteria) => void;
  onSearch: () => void;
  onClear: () => void;
  /** While the card list loads: what to say instead of the filters. */
  loading: ReactNode | null;
  /** Spec 0287 -- [key, name] of every format, and the open deck's own (a key). */
  formats: [string, string][];
  deckFormat: string | null;
}

export function BuilderFilters(props: FiltersProps) {
  const { criteria: q, context, vocabulary, onChange } = props;
  const [advanced, setAdvanced] = useState(() => sessionStorage.getItem(ADVANCED_KEY) === "1");
  const set = (patch: Partial<Criteria>) => onChange({ ...q, ...patch });

  return (
    <section className="pa-db-filters">
      <div className="pa-db-filters-scroll">
        {props.loading ?? (
          <>
            <label className="pa-db-switch">
              <input
                type="checkbox"
                checked={q.onlyPlayable}
                onChange={() => set({ onlyPlayable: !q.onlyPlayable })}
              />
              <span className="pa-db-switch-track" />
              Only Cards Arena Can Play
            </label>
            <Block label="Card Name">
              <CardName client={props.client} q={q} set={set} onSearch={props.onSearch} />
            </Block>
            <FormatFilter
              q={q}
              context={context}
              vocabulary={vocabulary}
              formats={props.formats}
              deckFormat={props.deckFormat}
              onChange={onChange}
            />
            <p className="pa-db-group">Type Line</p>
            <Block
              label="Supertype"
              mode={
                <Mode
                  value={q.supertypeMode}
                  choices={ANY_ALL_NONE}
                  onPick={(m) => set({ supertypeMode: m })}
                />
              }
            >
              <Chips
                values={(vocabulary?.supertypes ?? []).map((v) => [v, v])}
                picked={q.supertypes}
                counts={context?.supertypeCounts}
                onToggle={(v) => set({ supertypes: toggled(q.supertypes, v) })}
              />
            </Block>
            <Block
              label="Card Type"
              mode={
                <Mode
                  value={q.cardTypeMode}
                  choices={ANY_ALL_NONE}
                  onPick={(m) => set({ cardTypeMode: m })}
                />
              }
            >
              <Chips
                values={(vocabulary?.cardTypes ?? []).map((v) => [v, v])}
                picked={q.cardTypes}
                counts={context?.cardTypeCounts}
                onToggle={(v) => set({ cardTypes: toggled(q.cardTypes, v) })}
              />
            </Block>
            <Block
              label="Subtype"
              mode={
                <Mode
                  value={q.subtypeMode}
                  choices={ANY_ALL_NONE}
                  onPick={(m) => set({ subtypeMode: m })}
                />
              }
            >
              <Picker
                noun="subtypes"
                values={(vocabulary?.subtypes ?? []).map(([v]) => [v, v])}
                picked={q.subtypes}
                counts={context?.subtypeCounts}
                onChange={(subtypes) => set({ subtypes })}
              />
            </Block>
            <Block label="Mana Color">
              <Pips
                picked={q.colors}
                counts={context?.colorCounts}
                onToggle={(c) => set({ colors: toggled(q.colors, c) })}
              />
              <div className="pa-db-modes">
                <Mode
                  value={q.colorScope}
                  choices={[
                    ["identity", "Color Identity"],
                    ["colors", "Card Colors"],
                  ]}
                  onPick={(colorScope) => set({ colorScope })}
                />
                <Mode
                  value={q.colorMode}
                  choices={WITHIN}
                  onPick={(colorMode) => set({ colorMode })}
                />
              </div>
            </Block>
            <Block label="Power / Toughness">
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
              <Advanced q={q} context={context} vocabulary={vocabulary} set={set} />
            ) : (
              <Tags tags={advancedTags(q, vocabulary)} onChange={onChange} q={q} />
            )}
          </>
        )}
      </div>
      <div className="pa-db-filters-foot">
        <button
          type="button"
          className="pa-btn pa-btn-main pa-db-search"
          disabled={props.loading !== null}
          onClick={props.onSearch}
        >
          Search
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
  vocabulary,
  formats,
  deckFormat,
  onChange,
}: {
  q: Criteria;
  context: Context | null;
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
      <Block label="Format">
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
                  <span>{context && fmt(context.formatCounts[key] ?? 0)}</span>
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
                onToggle={() => onChange({ ...q, fmtStatus: status })}
              />
            ))}
          </div>
        )}
      </Block>
      {q.fmt === "commander" && (
        <Block label="Game Changers">
          <div className="pa-db-chips">
            {GAME_CHANGERS.map(([key, label]) => (
              <Chip
                key={key}
                label={label}
                on={q.gameChangers === key}
                count={context?.gameChangerCounts[key]}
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
  mode,
  children,
}: {
  label: string;
  mode?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="pa-db-block">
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
  onPick,
}: {
  value: T;
  choices: readonly (readonly [T, string])[];
  onPick: (value: T) => void;
}) {
  return (
    <span className="pa-db-mode">
      {choices.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={`pa-db-mode-btn${key === value ? " pa-db-on" : ""}`}
          onClick={() => onPick(key)}
        >
          {label}
        </button>
      ))}
    </span>
  );
}

/** A choice and its live count; faded and not pickable when it would leave nothing. */
function Chip({
  label,
  on,
  count,
  onToggle,
}: {
  label: string;
  on: boolean;
  count: number | undefined;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`pa-db-chip${on ? " pa-db-on" : ""}`}
      disabled={!on && count === 0}
      onClick={onToggle}
    >
      {label}
      {count !== undefined && <i className="pa-db-count">{fmt(count)}</i>}
    </button>
  );
}

function Chips({
  values,
  picked,
  counts,
  onToggle,
}: {
  values: readonly (readonly [string, string])[];
  picked: readonly string[];
  counts: Record<string, number> | undefined;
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
          onToggle={() => onToggle(key)}
        />
      ))}
    </div>
  );
}

function Pips({
  picked,
  counts,
  onToggle,
}: {
  picked: readonly string[];
  counts: Record<string, number> | undefined;
  onToggle: (colour: string) => void;
}) {
  return (
    <div className="pa-db-pips">
      {COLOURS.map((c) => {
        const on = picked.includes(c);
        const count = counts?.[c] ?? 0;
        return (
          <button
            key={c}
            type="button"
            className={`pa-db-pip pa-db-pip-${c.toLowerCase()}${on ? " pa-db-on" : ""}`}
            disabled={!on && counts !== undefined && count === 0}
            title={COLOUR_NAMES[c]}
            onClick={() => onToggle(c)}
          >
            <ManaCost cost={`{${c}}`} />
            {counts && <i className="pa-db-count">{fmt(count)}</i>}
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
  onChange,
}: {
  noun: string;
  values: readonly (readonly [string, string])[];
  picked: readonly string[];
  counts: Record<string, number> | undefined;
  onChange: (picked: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  const labelOf = new Map(values.map(([k, l]) => [k, l]));
  const shown = values.filter(([, l]) => l.toLowerCase().includes(typed.trim().toLowerCase()));
  return (
    <div className="pa-db-picker" ref={box}>
      <button
        type="button"
        className="pa-db-picker-open"
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
      >
        <span>{picked.length > 0 ? `Choose More ${noun}` : `Choose ${noun}`}</span>
        <span>
          <Sign of="down" />
        </span>
      </button>
      {open && (
        <div
          className="pa-db-picker-list"
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
        >
          <input
            className="pa-input pa-db-picker-find"
            value={typed}
            autoFocus
            placeholder={`Find ${noun}`}
            onChange={(e) => setTyped(e.target.value)}
          />
          <div className="pa-db-picker-items">
            {shown.map(([key, label]) => (
              <Chip
                key={key}
                label={label}
                on={picked.includes(key)}
                count={counts ? (counts[key] ?? 0) : undefined}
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

const RANGE_KEYS: Record<NumberField, [keyof Criteria, keyof Criteria]> = {
  cmc: ["cmcMin", "cmcMax"],
  power: ["powerMin", "powerMax"],
  toughness: ["toughnessMin", "toughnessMax"],
  loyalty: ["loyaltyMin", "loyaltyMax"],
  defense: ["defenseMin", "defenseMax"],
};

/** A number's text as typed; "" when empty or not a number. */
const numberOf = (text: string): number | null => {
  const n = Number(text.replace("−", "-"));
  return text.trim() === "" || Number.isNaN(n) ? null : n;
};
const shownNumber = (n: number) => (n < 0 ? `−${-n}` : String(n));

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
  const [minKey, maxKey] = RANGE_KEYS[field];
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
      <input
        className="pa-input pa-db-num"
        inputMode="decimal"
        value={min === null ? "" : shownNumber(min)}
        placeholder={range ? shownNumber(range[0]) : ""}
        onChange={(e) => onChange(numberOf(e.target.value), max)}
      />
      to
      <input
        className="pa-input pa-db-num"
        inputMode="decimal"
        value={max === null ? "" : shownNumber(max)}
        placeholder={range ? shownNumber(range[1]) : ""}
        onChange={(e) => onChange(min, numberOf(e.target.value))}
      />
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
  useEffect(() => {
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
        onChange={(e) => set({ name: e.target.value })}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            setFocused(false);
            onSearch();
          }
        }}
      />
      {focused && suggestions.length > 0 && (
        <div className="pa-db-suggestions">
          {suggestions.map((name) => (
            <button
              key={name}
              type="button"
              className="pa-db-suggestion"
              // Before the box loses focus, so the list is still there to click.
              onMouseDown={(event) => {
                event.preventDefault();
                set({ name: "", names: q.names.includes(name) ? q.names : [...q.names, name] });
                setFocused(false);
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
  vocabulary,
  set,
}: {
  q: Criteria;
  context: Context | null;
  vocabulary: Vocabulary | null;
  set: (patch: Partial<Criteria>) => void;
}) {
  const equivalent = new Set(vocabulary?.equivalentLayouts ?? []);
  const years = vocabulary?.releaseYears ?? [];
  const yearRange: [number, number] | null =
    years.length > 0 ? [Number(years[0]), Number(years[years.length - 1])] : null;
  return (
    <div className="pa-db-advanced-body">
      <p className="pa-db-group">Search Scope</p>
      <div className="pa-db-block">
        <Chips
          values={CONTENT}
          picked={q.contentTypes}
          counts={context?.contentCounts}
          onToggle={(v) => set({ contentTypes: toggled(q.contentTypes, v) })}
        />
      </div>
      <p className="pa-db-group">Mana</p>
      <Block label="Mana Value">
        <Range field="cmc" q={q} context={context} set={set} />
      </Block>
      <Block
        label="Mana Produced"
        mode={
          <Mode
            value={q.producesMode}
            choices={WITHIN}
            onPick={(producesMode) => set({ producesMode })}
          />
        }
      >
        <Pips
          picked={q.produces}
          counts={context?.producesCounts}
          onToggle={(c) => set({ produces: toggled(q.produces, c) })}
        />
      </Block>
      <Block
        label="Mana Symbols in Cost"
        mode={
          <Mode value={q.pipMode} choices={ANY_ALL_NONE} onPick={(pipMode) => set({ pipMode })} />
        }
      >
        <Pips
          picked={q.pips}
          counts={context?.pipCounts}
          onToggle={(c) => set({ pips: toggled(q.pips, c) })}
        />
        <span className="pa-db-nums pa-db-minimum">
          At least
          <input
            className="pa-input pa-db-num"
            inputMode="numeric"
            value={q.pipMin === null ? "" : String(q.pipMin)}
            onChange={(e) => set({ pipMin: numberOf(e.target.value) })}
          />
          symbols
        </span>
      </Block>
      <Block
        label="Mana Cost Features"
        mode={
          <Mode
            value={q.manaFeatureMode}
            choices={ANY_ALL_NONE}
            onPick={(manaFeatureMode) => set({ manaFeatureMode })}
          />
        }
      >
        <Chips
          values={MANA_FEATURES}
          picked={q.manaFeatures}
          counts={context?.manaFeatureCounts}
          onToggle={(v) => set({ manaFeatures: toggled(q.manaFeatures, v) })}
        />
      </Block>
      <p className="pa-db-group">Card</p>
      <Block label="Loyalty">
        <Range field="loyalty" q={q} context={context} set={set} />
      </Block>
      <Block label="Defense">
        <Range field="defense" q={q} context={context} set={set} />
      </Block>
      <Block
        label="Mechanics"
        mode={
          <Mode
            value={q.keywordMode}
            choices={ANY_ALL_NONE}
            onPick={(keywordMode) => set({ keywordMode })}
          />
        }
      >
        <Picker
          noun="mechanics"
          values={(vocabulary?.keywords ?? []).map(([v]) => [v, v])}
          picked={q.keywords}
          counts={context?.keywordCounts}
          onChange={(keywords) => set({ keywords })}
        />
      </Block>
      <Block
        label="Rules Text"
        mode={
          <Mode
            value={q.textMode}
            choices={ANY_ALL_NONE}
            onPick={(textMode) => set({ textMode })}
          />
        }
      >
        <RulesText q={q} set={set} />
      </Block>
      <Block
        label="Card Form"
        mode={
          <Mode
            value={q.layoutMode}
            choices={[
              ["any", "Any"],
              ["none", "None"],
            ]}
            onPick={(layoutMode) => set({ layoutMode })}
          />
        }
      >
        <Picker
          noun="card forms"
          values={(vocabulary?.layouts ?? [])
            .map(([v]) => v)
            .filter((v) => !equivalent.has(v))
            .map((v) => [v, words(v)])}
          picked={q.layouts}
          counts={context?.layoutCounts}
          onChange={(layouts) => set({ layouts })}
        />
      </Block>
      <Block
        label="Special Properties"
        mode={
          <Mode
            value={q.specialPropertyMode}
            choices={ANY_ALL_NONE}
            onPick={(specialPropertyMode) => set({ specialPropertyMode })}
          />
        }
      >
        <Chips
          values={SPECIAL}
          picked={q.specialProperties}
          counts={context?.specialPropertyCounts}
          onToggle={(v) => set({ specialProperties: toggled(q.specialProperties, v) })}
        />
      </Block>
      <p className="pa-db-group">Printing &amp; Status</p>
      <Block label="Printings">
        <Chips
          values={GAMES}
          picked={q.games}
          counts={context?.gameCounts}
          onToggle={(v) => set({ games: toggled(q.games, v) })}
        />
        <div className="pa-db-chips pa-db-languages">
          <Chip
            label="English"
            on={q.lang === "en"}
            count={context?.englishCount}
            onToggle={() => set({ lang: "en" })}
          />
          <Chip
            label="Every Language"
            on={q.lang === ""}
            count={context?.allLanguageCount}
            onToggle={() => set({ lang: "" })}
          />
        </div>
        <Picker
          noun="set types"
          values={(vocabulary?.setTypes ?? []).map(([v]) => [v, words(v)])}
          picked={q.setTypes ?? []}
          counts={context?.setTypeCounts}
          onChange={(setTypes) => set({ setTypes: setTypes.length > 0 ? setTypes : null })}
        />
        <Picker
          noun="sets"
          values={(vocabulary?.sets ?? []).map(([code, name]) => [
            code,
            `${name} (${code.toUpperCase()})`,
          ])}
          picked={q.setCodes ?? []}
          counts={context?.setCounts}
          onChange={(setCodes) => set({ setCodes: setCodes.length > 0 ? setCodes : null })}
        />
      </Block>
      <Block label="Rarity">
        <Chips
          values={(vocabulary?.rarities ?? []).map((v) => [v, cap(v)])}
          picked={q.rarities}
          counts={context?.rarityCounts}
          onToggle={(v) => set({ rarities: toggled(q.rarities, v) })}
        />
      </Block>
      <Block label="Released">
        <NumberPair
          min={q.releasedFrom}
          max={q.releasedTo}
          range={yearRange}
          onChange={(releasedFrom, releasedTo) => set({ releasedFrom, releasedTo })}
        />
      </Block>
      <Block
        label="Product / Status"
        mode={
          <Mode
            value={q.statusPropertyMode}
            choices={ANY_ALL_NONE}
            onPick={(statusPropertyMode) => set({ statusPropertyMode })}
          />
        }
      >
        <Chips
          values={STATUS}
          picked={q.statusProperties}
          counts={context?.statusPropertyCounts}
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

/**
 * Decision 150 Q6 A -- with Advanced filters closed, every pick made inside
 * still shows as a tag under the button, each one named.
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
    many("Search Scope", "contentTypes", q.contentTypes, named(CONTENT));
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
      label: `Set type: ${words(v)}`,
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
  many("Rarity", "rarities", q.rarities, cap);
  range("Released", "releasedFrom", "releasedTo");
  many("Product", "statusProperties", q.statusProperties, named(STATUS));
  return tags;
}
