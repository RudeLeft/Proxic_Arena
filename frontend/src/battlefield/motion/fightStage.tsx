// Two others' combat in the middle of the table, drawn: each card as it stood on the table,
// in its player's colour, who attacks and who blocks, and the face of who is hit.

import type { Geometry } from "../board/layoutTypes";
import type { BoardCard, DamageWave } from "../board/boardTypes";
import { Face, type People } from "../board/people";
import { CardFace } from "../card/CardFace";
import { PICTURE_S } from "../../ui/pictureSizes";
import type { Drawn } from "./drawn";
import type { FightPlan } from "./fights";
import { MIDDLE_FACE, planMiddle, type Staged } from "./fightsMiddle";
import type { FightMark } from "./ghosts";
import { STACK_READ_SCALE, stackSpotBoxes } from "./stackPlaces";
import { UI_BASE_HEIGHT } from "../board/uiScale";

/** The combat of two others (nobody fighting or attacked is the viewer); null: any other. */
export function othersFight({
  wave,
  g,
  me,
  beside,
  cardOf,
  alive,
  item,
}: {
  wave: DamageWave;
  g: Geometry;
  /** The viewer's seat; null for a spectator, who is nobody. */
  me: number | null;
  /** Something waits on the stack, or may while it plays: the fight stands at its left. */
  beside: boolean;
  /** As it stood before this damage. */
  cardOf: (id: string) => BoardCard | undefined;
  alive: (id: string) => boolean;
  item: (id: string) => string;
}): FightPlan | null {
  if (!g.around || !wave.combat) return null;
  const mine = (id: string) => cardOf(id)?.seat === me;
  const inIt = (wave.fights ?? []).some(
    (f) =>
      mine(f.attacker) ||
      f.blockers.some(mine) ||
      ("player" in f.defender ? f.defender.player === me : mine(f.defender.object)),
  );
  if (me !== null && inIt) return null;
  return planMiddle({
    wave,
    play: g.play,
    height: g.height,
    between: beside ? besideStack(g) : undefined,
    item,
    card: (id) => {
      const c = cardOf(id);
      return c
        ? {
            seat: c.seat,
            same: c.token ? `${c.name}|${c.power}/${c.toughness}|${c.art}` : id,
            dies: !alive(id),
          }
        : null;
    },
  });
}

/** From whoever sits at the left to the stack's card and its number. */
function besideStack(g: Geometry): { left: number; right: number } {
  const room = (48 * g.height) / UI_BASE_HEIGHT;
  return {
    left: (g.wings?.left ? g.halves.opponent.x : g.play.x) + g.edge,
    right: stackSpotBoxes(g, 1, STACK_READ_SCALE)[0]!.x - room,
  };
}

const key = ({ what }: Staged) =>
  "card" in what ? what.card : "face" in what ? `player:${what.face}` : undefined;

/** What stands on the stage, as the board draws a fight's marks. */
export function stageMarks(
  plan: FightPlan,
  hold: number,
  people: People | null,
  look: (id: string) => { drawn: Drawn; seat: number } | null,
): FightMark[] {
  return (plan.stage ?? []).map((s): FightMark => {
    const { what, box } = s;
    const card = "card" in what ? look(what.card) : null;
    const seat = card?.seat ?? ("face" in what ? what.face : "tag" in what ? what.tag : -1);
    const who = people?.[seat];
    // Its number stands still here, at the right of its own bar.
    const face = { ...card?.drawn, covered: false, figure: undefined } as Drawn;
    return {
      key: s.key,
      kind: "stage",
      style: {
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        ["--card-h" as string]: `${box.h}px`,
      },
      frames: s.frames,
      duration: plan.total,
      delay: hold,
      ...(key(s) ? { of: key(s)! } : {}),
      drawn:
        "tag" in what ? (
          <span className={`bf-stage-tag ${who?.look ?? ""}`}>
            <Face avatar={who?.avatar ?? null} art={who?.art ?? null} size={PICTURE_S} />
            <b>{who?.name}</b>
            <span>{what.says}</span>
          </span>
        ) : "face" in what ? (
          <span className={`bf-stage-face ${who?.look ?? ""}`}>
            <Face avatar={who?.avatar ?? null} art={who?.art ?? null} size={MIDDLE_FACE} />
            <b>{who?.name}</b>
          </span>
        ) : card ? (
          <span className={`bf-card bf-look-${face.look} bf-stage-card ${who?.look ?? ""}`}>
            <CardFace {...face} fit />
            {what.count > 1 && <span className="bf-pile">×{what.count}</span>}
          </span>
        ) : null,
    };
  });
}
