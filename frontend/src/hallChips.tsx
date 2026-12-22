// Spec 0141 (3A) — the mini medallions: a player's badges, Legendary first,
// each naming itself (and its tier, in words) on hover or keyboard focus.
// Spec 0145 (7) — its own module so Account's "Your Season" draws the same
// medallions without loading the Hall page. The symbols they draw come from
// `HallSymbols`, which the page that shows them renders once.
import { useState, type KeyboardEvent } from "react";
import type { HallRow, HallRowBadge } from "./hall";
import { badgeInfo, badgeName, badgeTip, rowBadges, tierOf, TIER_WORDS } from "./hallBadges";
import { Glyph } from "./hallSymbols";

/** A badge's words for its tooltip and a screen reader: "Belt Holder, Legendary: Holds the Champion's Belt right now." */
export function badgeWords(badge: HallRowBadge): string {
  return `${badgeName(badge)}, ${TIER_WORDS[tierOf(badge)]}: ${badgeTip(badge)}`;
}

/**
 * Every badge the player has, as a mini medallion, Legendary first; hovering
 * one names it, and so does reaching it by keyboard (spec 0145 (8): a click
 * leaves no tip behind). No "+N".
 */
export function BadgeChips({
  badges,
  className,
}: {
  badges: HallRow["badges"];
  className?: string;
}) {
  // Spec 0259 item 1 (Canvas 57 S2 A): the wall is ONE Tab stop; the arrow
  // keys go badge to badge, each showing its note.
  const [current, setCurrent] = useState(0);
  if (badges.length === 0) return null;
  const shown = rowBadges(badges);
  const at = Math.min(current, shown.length - 1);
  const step = (event: KeyboardEvent<HTMLSpanElement>) => {
    const by = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (by === 0) return;
    event.preventDefault();
    const next = (at + by + shown.length) % shown.length;
    setCurrent(next);
    event.currentTarget.querySelectorAll<HTMLElement>(".pa-hp-chip")[next]?.focus();
  };
  return (
    <span
      className={`pa-hp-badges${className ? ` ${className}` : ""}`}
      data-testid="row-badges"
      onKeyDown={step}
    >
      {shown.map((badge, index) => {
        const words = badgeWords(badge);
        return (
          <span
            key={badge.key}
            className={`pa-hp-chip pa-tier-${tierOf(badge)}`}
            role="img"
            tabIndex={index === at ? 0 : -1}
            aria-label={`${badgeName(badge)}, ${TIER_WORDS[tierOf(badge)]}`}
            data-badge={badge.key}
            onFocus={() => setCurrent(index)}
          >
            <Glyph name={badgeInfo(badge.key)?.symbol ?? "star"} />
            <span className="pa-hp-chip-tip" aria-hidden="true">
              {words}
            </span>
          </span>
        );
      })}
    </span>
  );
}
