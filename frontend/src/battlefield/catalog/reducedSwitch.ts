// Spec 0198 -- the catalog's "Reduced motion" switch: the game's own setting
// turned on for this page. The game reads the player's setting in two places,
// and the switch answers both:
//   - the code: reducedMotion.ts (and the few files that ask the same media
//     query) call window.matchMedia("(prefers-reduced-motion: reduce)"); a
//     stand-in answers "reduce" while the switch is on (reducedMotion.ts asks
//     a stand-in each time, never keeping it);
//   - the style sheets: their `@media (prefers-reduced-motion: reduce)` rules
//     are made to apply, and their `no-preference` rules not to, by rewriting
//     the rules' media text in place; switching off puts every one back.

const QUERY = /prefers-reduced-motion/;
const kept = new WeakMap<CSSMediaRule, string>();
let realMatch: Window["matchMedia"] | null = null;

function mediaRules(): CSSMediaRule[] {
  const out: CSSMediaRule[] = [];
  const walk = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (typeof CSSMediaRule !== "undefined" && rule instanceof CSSMediaRule) {
        if (QUERY.test(kept.get(rule) ?? rule.media.mediaText)) out.push(rule);
        walk(rule.cssRules);
      }
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      walk(sheet.cssRules);
    } catch {
      // A sheet from another origin cannot be read; the game's are all ours.
    }
  }
  return out;
}

/** Turn the page's reduced motion on or off (idempotent). */
export function setReducedMotion(on: boolean): void {
  if (typeof window === "undefined") return;
  for (const rule of mediaRules()) {
    const was = kept.get(rule) ?? rule.media.mediaText;
    kept.set(rule, was);
    const reduce = /prefers-reduced-motion:\s*reduce/.test(was);
    rule.media.mediaText = on ? (reduce ? "all" : "not all") : was;
  }
  if (typeof window.matchMedia !== "function") return;
  if (on && realMatch === null) {
    const real = window.matchMedia.bind(window);
    realMatch = real;
    window.matchMedia = (query: string) =>
      QUERY.test(query)
        ? ({
            matches: /reduce/.test(query),
            media: query,
            onchange: null,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            dispatchEvent: () => false,
          } as MediaQueryList)
        : real(query);
  } else if (!on && realMatch !== null) {
    window.matchMedia = realMatch;
    realMatch = null;
  }
}
