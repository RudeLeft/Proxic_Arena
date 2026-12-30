// The commander's box above a Commander deck's list (the owner's choice): the
// red banner the game's table has, with who leads the deck, the deck's colors
// and its count to 100. Empty, it says what to do; a card that may not be in
// the deck is not added, and the box says why.

import crown from "../assets/deck-icons/crown.webp";
import { ManaCost } from "../battlefield/card/ManaCost";
import { CardPicture } from "../cards/cardPicture";
import type { Shown } from "./BuilderDeckLines";
import { pictureOf } from "./printingPick";

export const Crown = ({ size }: { size: number }) => (
  <img className="pa-crown" src={crown} width={size} height={size} alt="" />
);

/** A card kept out of the deck, and why. */
export interface Refused {
  name: string;
  why: string;
}

/** The server's reason about [name], as the box says it under "... was not added". */
export function refusalOf(name: string, text: string): Refused {
  const said = text.replace(/^Line \d+, /, "");
  const why = said.startsWith(`${name}: `)
    ? said.slice(name.length + 2)
    : said.startsWith(`${name} `)
      ? `It${said.slice(name.length)}`
      : said;
  return { name, why };
}

export function CommanderBox({
  leaders,
  cards,
  refused,
  onPrinting,
  onChange,
}: {
  leaders: Shown[];
  /** The deck's cards, its commanders among them. */
  cards: number;
  refused: Refused | null;
  onPrinting: (leader: Shown) => void;
  /** The commanders go back to the list, to choose again. */
  onChange: () => void;
}) {
  const colors = "WUBRG"
    .split("")
    .filter((c) => leaders.some((l) => l.card?.commander?.colors.includes(c)));
  return (
    <section className={`pa-command-box pa-builder-command${refused ? " pa-command-no" : ""}`}>
      {leaders.length === 0 && (
        <span className="pa-builder-command-none">
          <Crown size={40} />
        </span>
      )}
      {leaders.map((leader) => (
        <button
          key={leader.key}
          type="button"
          className="pa-builder-command-card"
          title="Change printing"
          onClick={() => onPrinting(leader)}
        >
          {leader.card && (
            <CardPicture
              src={pictureOf(leader.card.printingId, false)}
              name={leader.line.cardName}
            />
          )}
        </button>
      ))}
      <div className="pa-builder-command-words">
        {refused ? (
          <>
            <p className="pa-command-title">{refused.name} was not added</p>
            <p>{refused.why}</p>
          </>
        ) : leaders.length === 0 ? (
          <>
            <h3 className="pa-command-title">Choose Your Commander</h3>
            <p>
              Add a legendary creature, or a card that says it can be your commander. For one in the
              deck, click its crown.
            </p>
          </>
        ) : (
          <>
            <h3 className="pa-command-title">
              {leaders.map((l) => (
                <span key={l.key}>{l.line.cardName}</span>
              ))}
            </h3>
            <p className="pa-builder-command-colors">
              Colors <ManaCost cost={colors.map((c) => `{${c}}`).join("") || "{C}"} />
            </p>
            {leaders.length === 1 && leaders[0]!.card?.commander?.pairs && (
              <p>A second commander can lead with it.</p>
            )}
            <div className="pa-builder-command-foot">
              <p>{cards} of 100 cards</p>
              <button type="button" className="pa-btn pa-btn-sm" onClick={onChange}>
                Change
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
