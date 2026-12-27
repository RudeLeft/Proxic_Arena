// What the Deck Builder's filters say when no card fits them.

import { useEffect, useRef, useState } from "react";
import type { SearchClient } from "../search/client";
import type { Criteria } from "../search/types";
import { thousands } from "../base/words";
import type { TagItem } from "./filterTags";

/**
 * Spec 0292 (Decision 169 Q5 A) -- nothing fits: which one pick, taken off,
 * gives back the most.
 */
export function Loosen({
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
