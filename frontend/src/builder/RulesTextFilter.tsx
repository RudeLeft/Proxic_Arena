// The Rules Text filter of the Deck Builder.

import { useState } from "react";
import type { Criteria } from "../search/types";
import { Tag } from "./FilterTag";

/** Rules text: words or "a phrase", each one a tag. */
export function RulesText({ q, set }: { q: Criteria; set: (patch: Partial<Criteria>) => void }) {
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
