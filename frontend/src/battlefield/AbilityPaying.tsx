// Spec 0184 (Phase 12 Standard 5 item 9, Decision 47 E7 b) -- an activated
// ability paid like a spell. While its cost is paid, the ability's own card
// stands at the stack's next spot at ABILITY_PAY_SCALE (1.5 times the old
// small paying card; still smaller than a spell's big card). It sways with
// sparks, its cost pips sit under it and light as each mana ball lands (spec
// 0062's pips and balls; spec 0254: a casting spell's small cost circles, the
// paying mana's symbol landing in each), and it has one face
// throughout: the face its stack card will have (the source's picture with
// the words plate). Once paid, the stack card rises from here (Board's
// `payRise`): a glide with only a slight grow, never a new card popping in.
// Spec 0254: also over a stack that is not empty, beside it where a spell
// being cast waits (stepAside `abilityPayBox`), never on another stack card.
// Triggers are already on the stack: their pips sit under their own card.

import type { ReactNode } from "react";
import { SharpCard, closeUpOf } from "../closeUp";
import { Embers, emberColour } from "./CastingCard";
import { noteAttrs } from "./ControlNote";
import { ManaText } from "./ManaCost";

/** The ability being paid for: its card (the source) and what it does, as the payer is told. */
export interface PayingAbility {
  /** The source card, "card:N". */
  id: string;
  name: string;
  /** Its picture, when this viewer may see it. */
  art: string | null;
  /** The source's mana cost, for the sparks' colour. */
  manaCost: string | null;
  /** What the ability does ("Attach to target creature you control."), when told. */
  does: string | null;
  /** Spec 0258 item 19 -- what it is called when not "Ability" ("Foretell"). */
  keyword?: string | undefined;
}

export function AbilityPaying({
  ability,
  artUrl,
  face,
  pips,
  theirs = false,
}: {
  ability: PayingAbility;
  artUrl: (art: string) => string;
  /** Its face when no picture may be shown (Board's CardFace, as on the stack). */
  face: ReactNode;
  /** Its cost pips (Board's PayPips), under the card. */
  pips: ReactNode;
  /** Spec 0254 -- the other player's ability, as they pay: their edge, as on the stack. */
  theirs?: boolean;
}) {
  return (
    <div className="bf-pay-ability" data-paying-ability={ability.id}>
      <Embers colour={emberColour(ability.manaCost)} />
      <div className="gs-cast-sway bf-pay-ability-card">
        <div
          className={`bf-card bf-stack-card bf-look-artifact ${theirs ? "bf-stack-theirs" : "bf-stack-mine"}`}
          // Decision 127 -- its picture, its words: the card's name is its hover note.
          {...(ability.art && ability.does ? noteAttrs(ability.name) : {})}
        >
          {ability.art ? (
            <>
              <SharpCard
                low={artUrl(ability.art)}
                high={closeUpOf(artUrl(ability.art))}
                className="bf-stack-whole"
              />
              <span className="bf-stack-words">
                <b>{ability.keyword ?? "Ability"}</b>
                <span className="bf-stack-said">
                  {/* What it does when told; else whose ability it is. */}
                  <ManaText text={ability.does ?? ability.name} />
                </span>
              </span>
            </>
          ) : (
            face
          )}
        </div>
      </div>
      {pips}
    </div>
  );
}
