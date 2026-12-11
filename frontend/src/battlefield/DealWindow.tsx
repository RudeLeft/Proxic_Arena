// Spec 0177 (Phase 12 Standard 4 item 4, Decision 38) -- the window for
// damage dealt by clicking (dealing.ts): it points at the attacker (or the
// spell), says "Assign 3 damage" and what is left; the points themselves
// are the orange damage gems on the table. Start over clears (Esc), Done
// lights only when everything is assigned (Enter).

import type { Geometry } from "./layout";
import { Bubble, type Anchor } from "./GameWindow";
import { dealLine, dealReady, dealTitle, dealWhy, type Dealing } from "./dealing";

export function DealWindow({
  dealing,
  clicks,
  from,
  anchor,
  geometry,
  busy,
  onStartOver,
  onDone,
}: {
  dealing: Dealing;
  clicks: readonly string[];
  /** The small gold line: the attacker or the spell. */
  from: string;
  anchor: Anchor;
  geometry: Geometry;
  busy: boolean;
  onStartOver: () => void;
  onDone: () => void;
}) {
  const title = dealTitle(dealing);
  const why = dealWhy(dealing, clicks);
  return (
    <Bubble
      anchor={anchor}
      geometry={geometry}
      label={title}
      from={from}
      title={title}
      kind={dealing.decisionKind}
      actions={
        <>
          <button
            type="button"
            className="gs-win-btn gs-win-btn-quiet"
            data-key="esc"
            disabled={busy || clicks.length === 0}
            onClick={onStartOver}
          >
            Start over
          </button>
          <button
            type="button"
            className="gs-win-btn gs-win-btn-main"
            data-deal-done=""
            disabled={busy || !dealReady(dealing, clicks)}
            onClick={onDone}
          >
            Done
          </button>
        </>
      }
    >
      <p
        className="gs-win-prompt gs-deal-left"
        data-left={dealing.total - clicks.length}
        data-total={dealing.total}
        // What a click can give a point to, and what each needs (tests read it).
        data-targets={dealing.targets.map((t) => `${t.id}=${t.needs ?? 0}`).join(",")}
        data-player={dealing.player ?? undefined}
      >
        {dealLine(dealing, clicks)}
      </p>
      {why && <p className="gs-win-prompt gs-deal-why">{why}</p>}
    </Bubble>
  );
}
