// The Format filter of the Deck Builder, and Commander's Game Changers.

import { useCallback, useState } from "react";
import {
  inFormat,
  type Context,
  type Criteria,
  type FormatStatus,
  type GameChangers,
  type Vocabulary,
} from "../search/types";
import { Sign } from "../ui/Sign";
import { thousands } from "../base/words";
import { Block, Chip } from "./FilterControls";
import { FILTER_NOTES } from "./filterNotes";
import { usePutAway } from "../ui/usePutAway";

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
 * The owner's choice: Format: Any, or one, with
 * its three choices under it; and Commander's Game Changers. Arena plays only
 * Commander and Open Format; the others are for decks played elsewhere (FMT-001).
 */
export function FormatFilter({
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
