// A pick of the Deck Builder's filters as a tag, and a row of them.

import { CloseMark } from "../battlefield/windows/CloseMark";
import type { Criteria } from "../search/types";
import type { TagItem } from "./filterTags";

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

export function Tags({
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
