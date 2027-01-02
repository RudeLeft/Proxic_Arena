// The commander's box (the owner's choice): a red banner beside its player's
// plate, always there, so everyone knows who leads each deck and where that
// card is now. It has the cost to cast it, the 2 extra mana of each cast before
// ringed in gold, and the combat damage it dealt each player: at 21 that
// player loses. Partners share one wider box.

import { useContext } from "react";
import crown from "../../assets/deck-icons/crown.webp";
import type { CommanderPlace, SnapshotCommander } from "../../match/board";
import { counted } from "../../base/words";
import { FitName } from "../../ui/FitName";
import { PICTURE_XS, inRail } from "../../ui/pictureSizes";
import { Face, usePeople } from "../board/people";
import { ManaCost } from "../card/ManaCost";
import { useDealt } from "../motion/lifeTicks";
import type { Side } from "../board/sizes";
import { noteAttrs } from "../sigils/ControlNote";
import { CompanionContext } from "./plateIcons";
import type { Who } from "./plateMarks";

const LETHAL = 21;
/** From here one more hit may do it: the bar turns red. */
const DANGER = 16;

export const AWAY: Record<Exclude<CommanderPlace, "command">, string> = {
  stack: "On the stack",
  battlefield: "On the battlefield",
  graveyard: "In the graveyard",
  exile: "In exile",
  hand: "In your hand",
  library: "In your library",
  hidden: "Out of sight",
};

/** The combat damage it dealt each player, each blow counted as it lands. */
function Damage({ of, who }: { of: SnapshotCommander; who: Pick<Who, "names" | "viewer"> }) {
  const landed = useDealt(of.card.id, of.damage).filter((d) => d.dealt > 0);
  const people = usePeople();
  if (landed.length === 0) return <span className="gs-command-none">No damage</span>;
  if (people)
    return (
      <span className={`gs-command-hits${landed.length > 2 ? " gs-command-hits-many" : ""}`}>
        {landed.map(({ seat, dealt }) => {
          const hit = people[seat];
          const of = `${dealt} of ${LETHAL}`;
          return (
            <span
              key={seat}
              className={`gs-command-hit ${hit?.look ?? ""}${dealt >= DANGER ? " gs-command-danger" : ""}`}
              {...noteAttrs(seat === who.viewer ? "You" : (hit?.name ?? ""), of)}
            >
              {seat === who.viewer ? (
                <b className="gs-command-you">You</b>
              ) : (
                <Face
                  avatar={hit?.avatar ?? null}
                  art={hit?.art ?? null}
                  size={inRail(PICTURE_XS)}
                />
              )}
              <span>{landed.length > 2 ? dealt : of}</span>
              <span className="gs-command-bar">
                <i style={{ width: `${Math.min(100, (100 * dealt) / LETHAL)}%` }} />
              </span>
            </span>
          );
        })}
      </span>
    );
  return landed.map(({ seat, dealt }) => (
    <span key={seat} className={`gs-command-hit${dealt >= DANGER ? " gs-command-danger" : ""}`}>
      <FitName
        className="gs-command-who"
        name={seat === who.viewer ? "You" : (who.names[seat] ?? "")}
        note={noteAttrs(who.names[seat] ?? "")}
      />
      <span>
        {dealt} of {LETHAL}
      </span>
      <span className="gs-command-bar">
        <i style={{ width: `${Math.min(100, (100 * dealt) / LETHAL)}%` }} />
      </span>
    </span>
  ));
}

export function CommanderBox({
  commanders,
  who,
  side,
  castable,
  busy,
  onPick,
}: {
  commanders: readonly SnapshotCommander[];
  who: Pick<Who, "names" | "viewer">;
  /** Whose plate it stands beside: a spectator has a bottom player too. */
  side: Side;
  /** The ids of those that can be cast now. */
  castable: string;
  busy: boolean;
  onPick: (id: string) => void;
}) {
  const { artUrl, onInspect } = useContext(CompanionContext);
  const partners = commanders.length > 1;
  const ready = castable.split(" ");
  return (
    <section
      className={`pa-command-box gs-command${partners ? " gs-command-two" : ""}${castable && !partners ? " gs-command-lit" : ""}`}
    >
      <h3 className="gs-command-head">
        <img className="pa-crown" src={crown} alt="" draggable={false} />
        {partners ? "Commanders" : "Commander"}
      </h3>
      {commanders.map((c, at) => {
        const { id, name, art } = c.card;
        const spot = at === 0 ? "command" : "partner";
        const cast = ready.includes(id);
        const away = c.place === "command" ? null : AWAY[c.place];
        return (
          <div key={spot} className="gs-command-one">
            <button
              type="button"
              className={`gs-companion-card gs-command-card${cast ? " gs-castable" : ""}${away ? " gs-command-away" : ""}`}
              data-box-spot={`${side}:${spot}`}
              // Away, the card itself is drawn where it is; that one has the id.
              data-object-id={away ? undefined : id}
              data-choosable={cast ? "true" : undefined}
              disabled={busy && cast}
              onClick={() => (cast ? onPick(id) : onInspect(id))}
            >
              {art ? (
                <img src={artUrl(art)} alt="" draggable={false} />
              ) : (
                <span className="gs-ztray-plain">
                  {/* Away with no picture (a player who is out): where it is says enough. */}
                  {!away && <b>{name}</b>}
                </span>
              )}
              {away && <span className="gs-command-where">{away}</span>}
            </button>
            <span className="gs-command-cost">
              {away ? (
                c.casts > 0 && `Cast ${counted(c.casts, "time")}`
              ) : (
                <>
                  {c.casts > 0 && (
                    <span className="gs-command-extra">
                      <ManaCost cost={`{${2 * c.casts}}`} />
                    </span>
                  )}
                  <ManaCost cost={c.manaCost} />
                </>
              )}
            </span>
            <Damage of={c} who={who} />
          </div>
        );
      })}
    </section>
  );
}
