// What a target window says, read from the card's own words: the action, what
// to choose, and how to decline.

import { article, orList, lowerFirst, capital } from "../base/words";

/**
 * The owner's choice: a target window
 * says what the card will do, from the card's own words the game sends:
 * the title is the action ("Deal 1 damage"), then the sentence made plain
 * ("Boggart Shenanigans may deal 1 damage to a player or planeswalker."),
 * then what to click; a "may" can be declined in words ("Don't deal 1
 * damage"). Null without words to go on (the window keeps "Choose a
 * target").
 */
interface TargetWords {
  title: string | null;
  said: string;
  /** What to do ("Choose a creature that isn't a Vampire, Werewolf or Zombie."). */
  hint: string;
  decline: string | null;
  /** What one target is ("creature card"), when the words say; else null. */
  noun: string | null;
}

const TITLE_MOST = 40;
/**
 * Where a target's noun phrase ends. Not at a comma --
 * "target non-Vampire, non-Werewolf, non-Zombie creature" and "target
 * artifact, enchantment, or land" run on (`readNoun` decides).
 */
const NOUN_END =
  /(?:\s(?:gets?|gains?|deals?|reveals?|loses?|until|during|into|by replacing|or that|shuffles|puts|doesn't|is put|as though|to|and(?!\/or (?!up ))|each|can't|becomes?|has|have|with|that|this|from|on|in|for|unless|if|fights?)|'s owner(?= (?:puts|shuffles)))\b|\s?\(|[.;]|$/;
const WORD = String.raw`[\w'-]+`;
/** "target player draw a card" ("may have target player draw ..."): the player, not what they do. */
const PLAYER_ACTS =
  /^((?:player|opponent)(?:,? or \w+)*) (?:activates?|adds?|chooses?|creates?|discards?|draws?|exiles?|gets?|looks?|may|mills?|pays?|puts?|returns?|sacrifices?|scry|scries|searches|search|shuffles?|skips?|surveils?|takes?|untaps?)\b.*$/i;
/** "non-Vampire, non-Werewolf, non-Zombie creature" (or "non-A, non-B or non-C creature"). */
const NON_RUN = new RegExp(
  String.raw`^((?:non-${WORD}(?:,\s*(?:or\s+)?|\s+or\s+))*non-${WORD})\s+(?!or\b)(?!non-)(${WORD}(?:\s+${WORD})*)$`,
  "i",
);
/** "artifact, enchantment, or land": single words, the last after "or". */
const OR_LIST = new RegExp(
  String.raw`^(?:non-)?${WORD}(?:,\s*(?:non-)?${WORD})*,?\s+or\s+(?:non-)?${WORD}(?:\s+${WORD})?$`,
  "i",
);

/**
 * The kind of thing a target names, whole: the words
 * after "target" up to where the phrase ends, a comma list kept when it is
 * one ("artifact, enchantment, or land"). A run of "non-" words before the
 * noun, for one target, reads "creature that isn't a Vampire, Werewolf or
 * Zombie". Null when the words can't be read as a kind (only "non-" words,
 * no noun). Presentation only: it shapes the worker's words and decides
 * nothing (Forge highlights what may be chosen).
 */
export function readNoun(after: string, one: boolean): string | null {
  const run = after.slice(0, after.search(NOUN_END)).trim().replace(PLAYER_ACTS, "$1");
  const non = NON_RUN.exec(run);
  if (non) {
    if (!one) return run;
    const kinds = [...non[1]!.matchAll(new RegExp(String.raw`non-(${WORD})`, "gi"))].map(
      (m) => m[1]!,
    );
    return `${non[2]!} that isn't ${article(kinds[0] ?? "")} ${orList(kinds)}`;
  }
  const phrase = run.includes(",") && !OR_LIST.test(run) ? run.slice(0, run.indexOf(",")) : run;
  if (phrase.split(/[\s,]+/).every((w) => /^non-/i.test(w) || /^or$/i.test(w))) return null;
  return phrase;
}

const COUNTS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** Each "target" of a sentence, with the count and the "other" said right before it. */
const TARGET =
  /(?:\b(any number of|one or more|one,? two,? or three|(?:one|two) or (?:two|three)|up to (?:twice |that )?\w+|X|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+)?(?:\b(an)?(other)\s+)?\btarget\b/gi;

/** The fewest and the most a said count allows; null when only the game knows ("X", "any number of"). */
function countRange(count: string | undefined): [number | null, number | null] {
  if (!count) return [1, 1];
  const said = count.toLowerCase();
  const numbers = said.split(/[^a-z\d]+/).flatMap((word) => {
    if (/^\d+$/.test(word)) return [Number(word)];
    const at = COUNTS.indexOf(word);
    return at < 0 ? [] : [at + 1];
  });
  if (/^(up to|any number)/.test(said)) return [0, numbers[0] ?? null];
  return [numbers[0] ?? null, / more$/.test(said) ? null : (numbers.at(-1) ?? null)];
}

/** How many of this question's targets the game asks for. */
interface TargetCounts {
  least?: number;
  most?: number;
  /** It must be another target than the ones before it. */
  other?: boolean;
  /** How many targets of the same sentence were asked for before this one. */
  earlier?: number;
}

/**
 * The words of the target this question asks for: the first whose count is the
 * game's own ("Target creature you control fights up to one target creature
 * you don't control." has two), else the sentence's first; "another target"
 * is the one that must be another.
 */
function askedTarget(sentence: string, { least, most, other, earlier }: TargetCounts) {
  const every = [...sentence.matchAll(TARGET)];
  // "Change the target of target spell": the first is a thing the spell has, not what is asked for.
  const asked = every.filter((m) => !/^\s+of\b/i.test(sentence.slice(m.index + m[0].length)));
  const all = asked.length > 0 ? asked : every;
  if (earlier && all[earlier]) return all[earlier];
  const said = other && all.length > 1 ? all.filter((m) => m[3]).concat(all) : all;
  const fits = said.find((m) => {
    const [low, high] = countRange(m[1]);
    return (low === null || low === least) && (high === null || high === most);
  });
  return (most !== undefined && fits) || said[0]!;
}

/** A target count: the card's own words, a figure in digits ("up to 2"). */
function countWord(count: string): string {
  return lowerFirst(count).replace(/^x$/, "X");
}

/**
 * The verbs a target sentence turns into an instruction ("deals" "deal",
 * "copies" "copy").
 */
const VERBS =
  /^(deal|destroy|return|exile|gain|get|lose|tap|untap|sacrifice|counter|draw|put|create|fight|attach|copy|choose|reveal|discard|mill|shuffle|regenerate|prevent|transform|goad|double|cast|block|attack)$/i;

/**
 * The owner's choice: the words keep
 * what the rules say exactly: "target", "may", "up to" and each count; the
 * instruction is "Choose ..." (never "Click" or "pick"); "any target" is any
 * creature, player, planeswalker or battle, so it is said as the card says
 * it. [part] is this target's own facts from the game (Arc Trail's 2 damage
 * to any target, then 1 to any other target).
 */
export function targetWords(
  prompt: string | null,
  name: string | null,
  part: ({ damage?: number } & TargetCounts) | null = null,
): TargetWords | null {
  if (!prompt) return null;
  let sentence = prompt.trim();
  // The cost that follows is its own line (`costLine`), not the sentence's.
  sentence = sentence.replace(/\s*Next, you'll pay its cost:.*$/s, "").trim();
  // The worker's "Mogg Fanatic: It deals ..." form: the name, then the effect.
  if (name && sentence.startsWith(`${name}: `)) sentence = sentence.slice(name.length + 2);
  if (name) sentence = sentence.replace(/^(It|it) /, `${name} `);
  if (!/\btarget\b/i.test(sentence)) return null;

  // A copy's, or a turned-aside spell's: whose it is, then what it targets now.
  const fresh =
    /^New target for (the copy|.+?)(?: of .+?)?(?: \(now targeting (.+)\))?\.(.*)$/s.exec(sentence);
  if (fresh) {
    const now = fresh[2] ? `It targets ${fresh[2]} now.` : "";
    const keep = fresh[3] ? "Pass to keep it." : "";
    return {
      title: `New target for ${fresh[1]}`,
      said: `${now} ${keep}`.trim(),
      hint: "",
      decline: null,
      noun: null,
    };
  }

  // What to choose: the words after this question's "target" (or "any target").
  let hint: string;
  let one: string | null = null;
  if (part?.other && /\bany (?:other )?target\b/i.test(sentence)) {
    hint = "Choose any other target.";
  } else if (/\bany target\b/i.test(sentence)) {
    hint = "Choose any target.";
  } else {
    const asked = askedTarget(sentence, part ?? {});
    const after = sentence.slice(asked.index + asked[0].length).trimStart();
    const count = asked[1];
    const other = !!asked[2];
    const noun = readNoun(after, !count || /^(up to )?one$/i.test(count));
    const lead = count
      ? `${countWord(count)} ${asked[3] ? "other " : ""}target`
      : other
        ? "another target"
        : "a target";
    if (!count && !other && noun) one = noun;
    hint =
      noun === null
        ? "Choose a highlighted card."
        : noun
          ? `Choose ${lead} ${noun}.`
          : "Choose a highlighted card or player.";
  }

  const said = capital(sentence);

  // "for each creature target opponent controls" (Sting): the player is what is chosen.
  if (/\btarget (?:opponent|player) controls\b/i.test(sentence)) {
    const who = /\btarget opponent\b/i.test(sentence) ? "an opponent" : "a player";
    return { title: `Choose ${who}`, said, hint: `Choose ${who}.`, decline: null, noun: null };
  }
  // Commit: where it goes is said whole, or the title breaks off in the middle.
  const second = /^Put target (.+?) into its owner's library second from the top\.?$/i.exec(
    sentence,
  );
  if (second) {
    const title = `Put ${article(second[1]!)} ${second[1]} 2nd from the top`;
    return { title, said, hint, decline: null, noun: one };
  }

  // The action: the sentence after the card's name ("may" set aside), its
  // verb made an instruction, cut before "to ..." or "until ...".
  let action = said;
  let optional = false;
  if (name && action.startsWith(`${name} `)) {
    action = action.slice(name.length + 1);
    if (action.startsWith("may ")) {
      optional = true;
      action = action.slice(4);
    }
    action = action.replace(/^(\w+?)(ies|e?s)\b/, (whole, stem: string, end: string) => {
      const verbs = end === "ies" ? [`${stem}y`] : end === "es" ? [`${stem}e`, stem] : [stem];
      return verbs.find((verb) => VERBS.test(verb)) ?? whole;
    });
  }
  optional ||= /\bmay\b/i.test(said);
  action = action.replace(/\.$/, "");
  // "up to one" is a count ("Put a -1/-1 counter on up" was Yawgmoth's
  // title): the act ends before "on up to", and "Tap up to two" runs on.
  for (const cut of [/ until /, / on up to /, /(?<!\bup) to /]) {
    const at = action.search(cut);
    if (at > 0 && action.slice(0, at).trim().includes(" ")) action = action.slice(0, at);
  }
  // This part's own amount, when the game says it (Arc Trail's 2, then 1).
  if (part?.damage) action = `Deal ${part.damage} damage`;
  const title = action.length > 0 && action.length <= TITLE_MOST ? capital(action) : null;
  return {
    title,
    said,
    hint,
    // The owner's choice: "Don't deal damage" -- the decline names the act, not its amount.
    decline:
      optional && title ? `Don't ${lowerFirst(title.replace(/\b\d+ (?=damage\b)/, ""))}` : null,
    noun: one,
  };
}

/**
 * The owner's choice: a target question's title: an equip by its
 * keyword and card ("Equip Bonesplitter", never the sentence twice), else
 * the action its words say ("Deal 2 damage"), else null.
 */
export function targetTitle(decision: {
  kind: string;
  prompt: string | null;
  about?: { name: string; keyword?: string | null } | null;
  arrange?: {
    targets?: {
      damage?: number;
      other?: boolean;
      least?: number;
      most?: number;
      mode?: boolean;
      earlier?: number;
    } | null;
  } | null;
}): string | null {
  if (decision.kind !== "chooseTargetsFor") return null;
  const about = decision.about ?? null;
  if (about?.keyword) return `${about.keyword} ${about.name}`;
  const t = decision.arrange?.targets ?? null;
  const words = targetWords(decision.prompt, about?.name ?? null, t);
  // The second of "Target creature you control deals damage equal to its power to target creature …".
  if (
    t?.earlier &&
    words?.noun &&
    /\bdeals? damage equal to its power to\b/i.test(decision.prompt!)
  )
    return `Choose the ${words.noun.split(" ")[0]} it damages`;
  // The owner's choice: a modal spell's every target window
  // is headed by its mode's words, whole (a long one wraps).
  if (t?.mode && words) return words.said.replace(/\.$/, "");
  if (words?.title) return words.title;
  // The owner's choice: else what is chosen and how many,
  // from the game's counts and the card's words; never a plain "Choose a target".
  if (t?.most !== undefined && t.most > 1)
    return (t.least ?? t.most) < t.most
      ? `Choose up to ${t.most} targets`
      : `Choose ${t.most} targets`;
  if (words?.noun) return `Choose ${article(words.noun)} ${words.noun}`;
  // An Aura being cast: its "Enchant creature" (the worker's words for it).
  const aura = /(?:^|: )Enchant (.+?)\.?$/.exec(decision.prompt ?? "");
  return aura ? `Choose ${article(aura[1]!)} ${aura[1]!} to enchant` : null;
}

/**
 * The owner's choice: "Next, you'll pay its cost: ..." on its own
 * line, after the target words; null when the prompt has none.
 */
export function costLine(prompt: string | null): string | null {
  const m = /Next, you'll pay its cost:.*$/s.exec(prompt ?? "");
  return m ? m[0].trim() : null;
}
