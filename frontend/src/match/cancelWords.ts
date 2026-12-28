// What Cancel says, and what backing out does with the mana paid so far.

import type { DecisionAbout } from "./decision";
import { andList } from "../base/words";
import { fitted } from "../battlefield/plate/actFit";

/**
 * What Cancel says (owner 2026-10-22: "cancel all, by name"): backing out
 * undoes the whole thing -- Forge returns the card where it came from and
 * refunds any mana paid. Spec 0113 (W1-046..W1-048): whole sentences, no
 * " · ". Spec 0176 (Standard 4 item 3, Decision 37: "saying what comes
 * back", Gate 6 I-6): what the mana paid so far does, from the game's own
 * facts -- what was tapped for mana untaps, and mana that can't be undone (a
 * Treasure sacrificed, a pain land) stays in the pool -- and, while new
 * targets are chosen for a spell on the stack, backing out only stops the
 * choosing ("Stop choosing").
 *
 * Spec 0255 (Decision 122, Canvas 53 section 5) -- the act button says only
 * `act`: its heading and the cancel's own short result, no card name
 * ("Cancel / Back to your hand (Esc)"); the rest is its hover note.
 */
export function cancelWords(about: DecisionAbout | null): {
  word: string;
  /** Spec 0253 -- the card it is about (the note and the list say it). */
  of?: string;
  sub: string;
  /** Spec 0255 -- the act button's two lines. */
  act: { word: string; sub: string };
} {
  const act = (word: string, sub: string) => ({ word, sub: `${sub} (Esc)` });
  if (!about) {
    return {
      word: "Cancel",
      sub: "Back out. Nothing is spent.",
      act: act("Cancel", "Nothing is spent"),
    };
  }
  if (about.cancel === "stop") {
    return {
      word: "Stop choosing",
      sub: `${about.name} keeps the targets it had.`,
      act: act("Stop choosing", "Targets stay"),
    };
  }
  const spent = spentWords(about);
  // What was paid comes first: the act button shows one line (the whole
  // sentence is its hover note).
  const paid = about.untap || (about.kept ?? []).length > 0;
  // Spec 0203 (Decision 73) -- paying for an "unless": not paying is a
  // choice, and the line says what then happens ("Giant Growth is countered.").
  if (about.cancel === "decline") {
    const happens = about.decline ?? null;
    return {
      word: "Don't pay",
      sub: happens ? (paid ? `${happens} ${spent}` : happens) : spent,
      act: act("Don't pay", "Decline it"),
    };
  }
  switch (about.kind) {
    // Spec 0203 (Decision 72) -- an attack or block tax: passing keeps the
    // creature out ("Don't attack with Grizzly Bears / Nothing is spent.").
    case "tax":
      return {
        word: `Don't ${about.tax === "block" ? "block" : "attack"} with`,
        of: about.creature ?? "it",
        sub: spent,
        act: act(
          `Don't ${about.tax === "block" ? "block" : "attack"}`,
          paid ? "Back out" : "Nothing is spent",
        ),
      };
    case "spell":
      return {
        word: "Cancel",
        of: about.name,
        sub: paid
          ? `${spent} It goes back to your ${about.from ?? "hand"}.`
          : `It goes back to your ${about.from ?? "hand"}. ${spent}`,
        act: {
          word: "Cancel",
          sub: fitted(
            "line",
            `Back to your ${about.from ?? "hand"} (Esc)`,
            "Back where it was (Esc)",
          ),
        },
      };
    case "ability":
      // Spec 0258 item 19 -- foretelling is no ability: it is not foretold.
      if (about.keyword === "Foretell")
        return {
          word: "Cancel",
          of: about.name,
          sub: paid ? `${spent} It is not foretold.` : `It is not foretold. ${spent}`,
          act: act("Cancel", "Not foretold"),
        };
      return {
        word: "Cancel",
        of: about.name,
        sub: paid ? `${spent} The ability is not used.` : `The ability is not used. ${spent}`,
        act: act("Cancel", "Ability not used"),
      };
    case "trigger":
      return {
        word: "Cancel",
        of: about.name,
        sub: "The trigger does nothing.",
        act: act("Cancel", "Trigger not used"),
      };
    default:
      return {
        word: "Cancel",
        sub: `Nothing is done with ${about.name}.`,
        act: act("Cancel", "Nothing is done"),
      };
  }
}

/** The same said in one line: "Cancel Lightning Bolt". */
export function cancelLine(words: { word: string; of?: string }): string {
  return words.of ? `${words.word} ${words.of}` : words.word;
}

/**
 * Spec 0176 -- what happens to the mana paid so far when backing out, short
 * (canvas 10: "your lands untap"): what you tapped untaps; mana from a
 * source that can't be undone (a Treasure, a pain land's damage) stays.
 */
export function spentWords(about: DecisionAbout): string {
  const kept = about.kept ?? [];
  if (kept.length === 0) return about.untap ? "What you tapped untaps." : "Nothing is spent.";
  // A card's name keeps its capitals.
  const stays =
    kept.length === 1
      ? `${kept[0]}'s mana stays in your pool.`
      : `${about.untap ? "mana" : "Mana"} from ${andList(kept)} stays in your pool.`;
  return about.untap ? `What you tapped untaps; ${stays}` : stays;
}
