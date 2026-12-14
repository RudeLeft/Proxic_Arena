// Spec 0186 (Phase 12 Standard 6 step e) -- a card's states as the game sends
// them (the worker's `states`, States.java), and the parser that keeps them to
// their shapes. The sigils they become are battlefield/states.ts's.

/** What the game sends (States.java), as the page keeps it. */
export interface CardStates {
  cantAttack?: true;
  cantBlock?: true;
  mustAttack?: true;
  /** all / able / one / two / by: how it must be blocked. */
  lure?: string;
  /** The seats that goaded it. */
  goadedBy?: number[];
  detained?: true;
  exerted?: true;
  /** "next": not during its controller's next untap step; "always": not during its untap steps. */
  noUntap?: "next" | "always";
  /** Owned by someone else: Forge's LoseControl words, and the face-up card that did it. */
  borrowed?: { until?: string[]; from?: string };
  monstrous?: true;
  renowned?: true;
  suspected?: true;
  saddled?: true;
  classLevel?: number;
  chosenColors?: string[];
  chosenType?: string;
  /** Spec 0196: the card names it named (Pithing Needle, Meddling Mage). */
  chosenNames?: string[];
  /** Spec 0197 (Decision 69): a Case solved. */
  solved?: true;
  /** Spec 0197: harnessed (its ∞ ability works). */
  harnessed?: true;
  /** Spec 0197: the seat that protects this battle. */
  protector?: number;
  /** Spec 0197: its exhaust and power-up abilities, sent once one is used. */
  onceOnly?: OnceOnly[];
  /** When it leaves and where to. */
  leaves?: { at: string; to: string };
}

/** Spec 0197 -- one exhaust or power-up ability: its words, and whether it is spent. */
export interface OnceOnly {
  kind: "exhaust" | "powerUp";
  text: string;
  used: boolean;
}

/** Who is who, for the notes: the viewer, the card's owner and controller, and each seat's name. */
export interface StatePeople {
  viewer: number;
  owner: number;
  controller: number;
  names: Readonly<Record<number, string>>;
}

/** The wire's `states`, kept to the shapes above (anything else dropped). */
export function asStates(value: unknown): CardStates | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const v = value as Record<string, unknown>;
  const out: CardStates = {};
  const flag = (key: keyof CardStates) => {
    if (v[key] === true) (out as Record<string, unknown>)[key] = true;
  };
  for (const key of [
    "cantAttack",
    "cantBlock",
    "mustAttack",
    "detained",
    "exerted",
    "monstrous",
    "renowned",
    "suspected",
    "saddled",
    "solved",
    "harnessed",
  ] as const)
    flag(key);
  if (typeof v["lure"] === "string") out.lure = v["lure"];
  if (Array.isArray(v["goadedBy"]))
    out.goadedBy = (v["goadedBy"] as unknown[]).filter((n): n is number => typeof n === "number");
  if (v["noUntap"] === "next" || v["noUntap"] === "always") out.noUntap = v["noUntap"];
  const b = v["borrowed"];
  if (b && typeof b === "object" && !Array.isArray(b)) {
    const bb = b as Record<string, unknown>;
    out.borrowed = {
      ...(Array.isArray(bb["until"])
        ? {
            until: (bb["until"] as unknown[]).filter((s): s is string => typeof s === "string"),
          }
        : {}),
      ...(typeof bb["from"] === "string" ? { from: bb["from"] } : {}),
    };
  }
  if (typeof v["classLevel"] === "number") out.classLevel = v["classLevel"];
  if (Array.isArray(v["chosenColors"]))
    out.chosenColors = (v["chosenColors"] as unknown[]).filter(
      (s): s is string => typeof s === "string",
    );
  if (typeof v["chosenType"] === "string") out.chosenType = v["chosenType"];
  if (Array.isArray(v["chosenNames"])) {
    const names = (v["chosenNames"] as unknown[]).filter(
      (s): s is string => typeof s === "string" && s.length > 0,
    );
    if (names.length > 0) out.chosenNames = names;
  }
  if (typeof v["protector"] === "number") out.protector = v["protector"];
  if (Array.isArray(v["onceOnly"])) {
    const once = (v["onceOnly"] as unknown[]).flatMap((o): OnceOnly[] => {
      if (!o || typeof o !== "object") return [];
      const r = o as Record<string, unknown>;
      return (r["kind"] === "exhaust" || r["kind"] === "powerUp") &&
        typeof r["text"] === "string" &&
        typeof r["used"] === "boolean"
        ? [{ kind: r["kind"], text: r["text"], used: r["used"] }]
        : [];
    });
    if (once.length > 0) out.onceOnly = once;
  }
  const l = v["leaves"];
  if (l && typeof l === "object" && !Array.isArray(l)) {
    const ll = l as Record<string, unknown>;
    if (typeof ll["at"] === "string" && typeof ll["to"] === "string")
      out.leaves = { at: ll["at"], to: ll["to"] };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
