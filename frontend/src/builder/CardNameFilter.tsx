// The Card Name filter of the Deck Builder, with its suggestions.

import { useEffect, useState } from "react";
import type { SearchClient } from "../search/client";
import type { Criteria } from "../search/types";
import { Tag } from "./FilterTag";

/** Card Name: part of a name, with the Windows app's suggestions; a picked suggestion is an exact name. */
export function CardName({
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
