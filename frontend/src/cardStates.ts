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
  /**
   * Spec 0213 (Decision 87): the attackers ("card:N") it must block this turn
   * if able, and the card that did it (Hunt Down); `each`: it blocks each
   * combat if able.
   */
  mustBlock?: { attackers?: string[]; from?: string; each?: true };
  /** Spec 0213: its perpetual changes, oldest first, each with the card that made it when known. */
  perpetual?: PerpetualChange[];
  /** Spec 0213: the words a text change replaced (Mind Bend), with its card and how long when known. */
  changed?: {
    words: { was: string; now: string }[];
    from?: string;
    how?: "while" | "eot" | "nextTurn" | "game";
  };
  /**
   * Spec 0218 (Decision 92, Q5 A): its stickers, oldest first, each with its
   * sheet. Known cards only (a face-down card says nothing).
   */
  stickers?: StickerFacts[];
}

/**
 * Spec 0218 (Phase 12 Decision 92) -- one sticker on a card, or on a sheet:
 * its kind ("pt" is a size sticker), the name word, the ability's words, or
 * the size; its ticket cost; the sheet it came from (on a card); on a sheet,
 * its slot and whether it is used.
 */
export interface StickerFacts {
  kind: "name" | "art" | "ability" | "pt";
  word?: string;
  text?: string;
  power?: number;
  toughness?: number;
  tickets?: number;
  sheet?: string;
  slot?: string;
  used?: true;
}

const STICKER_KINDS = ["name", "art", "ability", "pt"] as const;

/** Spec 0218 -- one sticker off the wire, kept to StickerFacts; null when it is not one. */
export function asSticker(value: unknown): StickerFacts | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const kind = STICKER_KINDS.find((k) => k === r["kind"]);
  if (!kind) return null;
  const str = (key: string) => (typeof r[key] === "string" && r[key] ? { [key]: r[key] } : {});
  const num = (key: string) => (typeof r[key] === "number" ? { [key]: r[key] } : {});
  return {
    kind,
    ...str("word"),
    ...str("text"),
    ...num("power"),
    ...num("toughness"),
    ...num("tickets"),
    ...str("sheet"),
    ...str("slot"),
    ...(r["used"] === true ? { used: true as const } : {}),
  };
}

/** Spec 0213 -- one perpetual change, as the worker describes it (Lasting.perpetualOne). */
export interface PerpetualChange {
  kind:
    | "pt"
    | "basePt"
    | "keywords"
    | "colors"
    | "types"
    | "cost"
    | "incorporate"
    | "abilities"
    | "other";
  power?: number;
  toughness?: number;
  add?: string[];
  remove?: string[];
  removeAll?: true;
  colors?: string[];
  also?: true;
  cost?: string;
  from?: string;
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
  /** Spec 0213: the names of the cards its states point at (the attackers it must block), as this viewer sees them. */
  cards?: Readonly<Record<string, string>> | undefined;
}

const PERPETUAL_KINDS = [
  "pt",
  "basePt",
  "keywords",
  "colors",
  "types",
  "cost",
  "incorporate",
  "abilities",
  "other",
] as const;
const HOWS = ["while", "eot", "nextTurn", "game"] as const;
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === "string" && s.length > 0) : [];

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
  // Spec 0213 (Decision 87): must block, perpetual changes, a changed text.
  const mb = v["mustBlock"];
  if (mb && typeof mb === "object" && !Array.isArray(mb)) {
    const m = mb as Record<string, unknown>;
    const attackers = strings(m["attackers"]);
    const keep = {
      ...(attackers.length > 0 ? { attackers } : {}),
      ...(attackers.length > 0 && typeof m["from"] === "string" ? { from: m["from"] } : {}),
      ...(m["each"] === true ? { each: true as const } : {}),
    };
    if (keep.attackers || keep.each) out.mustBlock = keep;
  }
  if (Array.isArray(v["perpetual"])) {
    const list = (v["perpetual"] as unknown[]).flatMap((p): PerpetualChange[] => {
      if (!p || typeof p !== "object") return [];
      const r = p as Record<string, unknown>;
      const kind = PERPETUAL_KINDS.find((k) => k === r["kind"]);
      if (!kind) return [];
      const num = (key: string) => (typeof r[key] === "number" ? { [key]: r[key] } : {});
      const add = strings(r["add"]);
      const remove = strings(r["remove"]);
      const colors = strings(r["colors"]);
      return [
        {
          kind,
          ...num("power"),
          ...num("toughness"),
          ...(add.length > 0 ? { add } : {}),
          ...(remove.length > 0 ? { remove } : {}),
          ...(r["removeAll"] === true ? { removeAll: true as const } : {}),
          ...(colors.length > 0 ? { colors } : {}),
          ...(r["also"] === true ? { also: true as const } : {}),
          ...(typeof r["cost"] === "string" ? { cost: r["cost"] } : {}),
          ...(typeof r["from"] === "string" && r["from"] ? { from: r["from"] } : {}),
        },
      ];
    });
    if (list.length > 0) out.perpetual = list;
  }
  const ch = v["changed"];
  if (ch && typeof ch === "object" && !Array.isArray(ch)) {
    const c = ch as Record<string, unknown>;
    const words = (Array.isArray(c["words"]) ? (c["words"] as unknown[]) : []).flatMap((w) => {
      const r = (w && typeof w === "object" ? w : {}) as Record<string, unknown>;
      return typeof r["was"] === "string" && typeof r["now"] === "string" && r["was"] && r["now"]
        ? [{ was: r["was"], now: r["now"] }]
        : [];
    });
    if (words.length > 0) {
      const from = typeof c["from"] === "string" && c["from"] ? c["from"] : undefined;
      // No "how long" without the card that did it (never guessed).
      const how = from ? HOWS.find((h) => h === c["how"]) : undefined;
      out.changed = { words, ...(from ? { from } : {}), ...(how ? { how } : {}) };
    }
  }
  // Spec 0218 (Decision 92): its stickers.
  if (Array.isArray(v["stickers"])) {
    const list = (v["stickers"] as unknown[]).flatMap((x) => {
      const one = asSticker(x);
      return one ? [one] : [];
    });
    if (list.length > 0) out.stickers = list;
  }
  const l = v["leaves"];
  if (l && typeof l === "object" && !Array.isArray(l)) {
    const ll = l as Record<string, unknown>;
    if (typeof ll["at"] === "string" && typeof ll["to"] === "string")
      out.leaves = { at: ll["at"], to: ll["to"] };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
