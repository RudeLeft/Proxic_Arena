// What left the stack: resolved, countered or fizzled.

import {
  asMarks,
  type Effect,
  type FightMark,
  type Fizzle,
  type Ghost,
  type Strike,
} from "./ghosts";
import type { Item } from "../board/tableCard";
import type { Drawn } from "./drawn";
import type { Box } from "../board/layoutTypes";
import { type AnchorId, boxAt, inCommandBox, type Point, TETHER_MS } from "./motion";
import type { Place, Side } from "../board/sizes";
import { COUNTER_MS, counterFrames, type Pose, poseOf, type TileChange } from "./graves";
import { LEVEL } from "../look/layers";
import { stackBeam, studAtOf } from "../casting/stackBeam";
import { centreOf, pathOf, routeAt, TIP_GAP } from "./arcs";
import { effectSizes, playerPoint } from "./effects";
import { drawnWhole, seenBox } from "./stackPlaces";
import { STACK_KIND } from "../card/CardFace";
import { closeUpOf } from "../../cards/closeUp";
import {
  copyEndFrames,
  FIZZLE_GREY_AT,
  FIZZLE_HOLD_MS,
  FIZZLE_MS,
  fizzleFrames,
  heldBreakFrames,
  heldId,
} from "../board/copies";
import { WHY_PULSE_MS, whyPulseFrames } from "./markMotion";
import { FIZZLE_WARD_MS, RESOLVE_MS } from "./boardTimes";
import { wardMarks } from "./survive";
import type { TableUpdate } from "./tableUpdate";

/** Each spell or ability that left the stack. */
export function playResolved(
  update: TableUpdate,
  {
    stillThere,
    merged,
    gone,
    handOver,
    hold,
    struck,
    ghostAt,
    tileAt,
    tick,
    fizzleWards,
    fizzles,
    sparks,
  }: {
    stillThere: Set<string>;
    merged: Set<string>;
    gone: Ghost[];
    handOver: Map<string, Item>;
    hold: number;
    struck: Strike[];
    ghostAt: (
      look: Drawn,
      id: string,
      at: { box: Box; origin: Point },
      frames: Keyframe[],
      duration: number,
      delay: number,
      extra?: Partial<Ghost>,
    ) => Ghost;
    tileAt: (side: Place, zone: string) => Pose;
    tick: (tile: string, at: number, by: number) => Map<string, TileChange[]>;
    fizzleWards: FightMark[];
    fizzles: Fizzle[];
    sparks: Effect[];
  },
) {
  const {
    before,
    tabs,
    chains,
    centre,
    arriving,
    now,
    viewerSeat,
    returns,
    where,
    g,
    markReturn,
    departures,
    countered,
    leftBy,
    artUrl,
    fizzled,
    heldMemory,
    positions,
    elements,
    breaking,
    releaseHeld,
  } = update;

  for (const { s, box } of before.stack) {
    if (stillThere.has(s.id) || (s.card && merged.has(s.card))) continue;
    // An Aura resolving onto its creature is chained into its tab.
    const ontoTab = s.card ? tabs.get(s.card) : undefined;
    if (s.card && ontoTab && !before.tabs.has(s.card)) {
      chains.push({
        key: `chain:${s.card}:${performance.now()}`,
        from: centre(box),
        to: centre(ontoTab.box),
      });
      arriving.push(s.card);
      gone.push({
        ...ontoTab.drawn,
        id: s.id,
        box,
        origin: { x: 0, y: 0 },
        to: ontoTab.box,
        toOrigin: { x: 0, y: 0 },
        fade: false,
        delay: TETHER_MS,
        chained: true,
        zIndex: LEVEL.leaveResolving,
      });
      continue;
    }
    if (s.card && now.has(s.card)) continue;
    const side = s.seat === undefined || s.seat === viewerSeat ? "viewer" : "opponent";
    const outline = seenBox(box);
    const centreBox = { x: outline.x + outline.w / 2, y: outline.y + outline.h / 2 };
    // A spell sent back -- onto a library (Memory Lapse), into the
    // other player's hidden hand -- did not resolve: no spark, no glow
    // first; it lifts off the stack and glides there, turning face down.
    const ret = s.card ? returns?.get(s.card) : undefined;
    const handBack = s.card ? handOver.get(s.card) : undefined;
    const retTo = ret
      ? handBack
        ? handBack.box
        : boxAt(where[`${ret.side}:${ret.zone}`], g)
      : null;
    const retOrigin = handBack ? handBack.origin : { x: 0, y: 0 };
    if (ret && retTo) markReturn(s.card!, ret, hold);
    // The pile the game sent the spell card to
    // (exile for flashback, an Adventure, rebound), its graveyard if not said.
    const sentTo = s.card ? departures?.get(s.card) : undefined;
    const pile: AnchorId =
      sentTo && (sentTo.endsWith(":graveyard") || sentTo.endsWith(":exile") || inCommandBox(sentTo))
        ? sentTo
        : `${side}:graveyard`;
    const [pileSide, pileZone] = pile.split(":") as [Side, string];
    // (F · Struck by the beam) a countered spell never shows a
    // resolve glow or spark; the countering spell's beam strikes it, and
    // it crumbles to grey ash where it is, then goes to its graveyard.
    // And so does any entry the game says left
    // without resolving (`left`, by its stack id): a countered ability
    // (Stifle), a spell Time Stop exiled, one ward countered.
    const struckDown = !ret && ((!!s.card && !!countered?.has(s.card)) || !!countered?.has(s.id));
    if (struckDown) {
      const spots = before.stack.map((e) => e.box);
      // What struck it: the entry that left aiming at it, or the ward
      // trigger of the creature that countered it (ward aims at nothing).
      const wardBy = leftBy?.get(s.id);
      const by = before.stack.findIndex(
        (e) =>
          !stillThere.has(e.s.id) &&
          (e.s.targets.some((t) => "object" in t && t.object === s.id) ||
            (!!wardBy && e.s.ward === wardBy)),
      );
      const from = by >= 0 ? studAtOf(spots, by, g.cardH) : null;
      const to = before.stack.findIndex((e) => e.s.id === s.id);
      if (from && to >= 0) {
        const beam = stackBeam(spots, from, to, g.cardH, TIP_GAP * g.cardH);
        struck.push({
          key: `strike:${s.id}:${performance.now()}`,
          of: s.card ?? s.id,
          d: pathOf(beam.route),
          points: Array.from({ length: 13 }, (_, i) => routeAt(beam.route, i / 12)),
          ring: beam.aim,
          w: effectSizes(g).line,
          delay: hold,
          tone:
            before.stack[by]!.s.seat !== undefined && before.stack[by]!.s.seat !== viewerSeat
              ? "theirs"
              : "mine",
        });
      }
      const at = { box, origin: { x: 0, y: 0 } };
      const whole = drawnWhole(s, box.scale);
      gone.push(
        ghostAt(
          {
            name: s.name,
            look: "artifact",
            type: STACK_KIND[s.kind ?? "spell"] ?? "Spell",
            fit: true,
            pt: "",
            art: s.art ? artUrl(s.art) : null,
            crop: s.crop ? artUrl(s.crop) : null,
            faceDown: s.name === "Face-down",
            known: false,
            cost: s.manaCost ?? null,
            side,
          },
          s.id,
          at,
          counterFrames(
            poseOf(box, at.origin),
            tileAt(pileSide, pileZone),
            g.cardW,
            g.cardH,
            at.origin,
          ),
          COUNTER_MS,
          hold,
          {
            waits: false,
            ash: true,
            // Under the stack cards above it, as on the stack (the countering
            // spell, resolving, in front of it).
            zIndex: LEVEL.leaveCountered - Math.max(0, to),
            stack: whole
              ? {
                  low: artUrl(s.art),
                  high: closeUpOf(artUrl(s.art)),
                  whose: side === "viewer" ? " bf-stack-mine" : " bf-stack-theirs",
                }
              : undefined,
          },
        ),
      );
      // An ability goes nowhere (Forge moves nothing for it).
      if (s.card) tick(pile, hold + COUNTER_MS, 1);
      continue;
    }
    const stackLook = (): Ghost["stack"] =>
      drawnWhole(s, box.scale)
        ? {
            low: artUrl(s.art),
            high: closeUpOf(artUrl(s.art)),
            whose: side === "viewer" ? " bf-stack-mine" : " bf-stack-theirs",
          }
        : undefined;
    const lookOfSpell: Drawn = {
      name: s.name,
      look: "artifact",
      type: STACK_KIND[s.kind ?? "spell"] ?? "Spell",
      fit: true,
      pt: "",
      art: s.art ? artUrl(s.art) : null,
      crop: s.crop ? artUrl(s.crop) : null,
      faceDown: s.name === "Face-down",
      known: false,
      cost: s.manaCost ?? null,
      side,
    };
    const spotOf = before.stack.findIndex((e) => e.s.id === s.id);
    // A spell that did nothing: its beam reaches the
    // place of what it aimed at (held, an outline) and finds nothing; the
    // ring and the outline break up; it goes grey and see-through as
    // smoke rises, then drifts to its graveyard (a copy just fades away).
    if (!ret && !!s.card && !!fizzled?.has(s.card)) {
      const entries = [s.id, ...(s.members ?? [])];
      const spots = [...heldMemory.current.held]
        .filter(([, spot]) => entries.some((e) => spot.by.has(e)))
        .map(([card]) => card);
      const aims = (
        spots.length > 0
          ? spots.map((card) => now.get(heldId(card)))
          : s.targets.map((t) => ("object" in t ? now.get(t.object) : undefined))
      ).filter((at): at is { box: Box; origin: Point } => at !== undefined);
      const from = studAtOf(
        before.stack.map((e) => e.box),
        Math.max(0, spotOf),
        g.cardH,
      );
      // Its target is still on the table, no longer
      // allowed (protection from red): the pale shield flares in front of
      // it as the beam reaches it (no number: nothing was dealt).
      // And its protection marks pulse once: that is why.
      if (spots.length === 0)
        for (const t of s.targets) {
          if (!("object" in t)) continue;
          const item = positions.get(t.object)?.item;
          const el = item ? elements.current.get(item) : undefined;
          for (const square of el?.querySelectorAll<HTMLElement>(".bf-mark-kw:not([data-folds])") ??
            [])
            if (typeof square.animate === "function")
              square.animate(whyPulseFrames(), {
                duration: WHY_PULSE_MS,
                delay: hold + FIZZLE_WARD_MS,
                easing: "ease-in-out",
              });
        }
      if (spots.length === 0)
        for (const at of aims)
          fizzleWards.push(
            ...asMarks(
              wardMarks(
                `fizzle-ward:${s.id}:${fizzleWards.length}`,
                centreOf(at.box, at.origin),
                at.box.h * 0.5,
                hold + FIZZLE_WARD_MS,
                s.card,
                false,
                g.cardH * 0.3,
              ),
            ),
          );
      for (const at of aims) {
        if (!from) break;
        const c = centreOf(at.box, at.origin);
        const end = { x: c.x, y: c.y - (g.cardH * at.box.scale) / 2 - 3 };
        const lift = Math.min(from.y, end.y) - g.cardH * 0.4;
        fizzles.push({
          key: `fizzle:${s.id}:${fizzles.length}:${performance.now()}`,
          of: s.card,
          d: `M${from.x} ${from.y} Q ${(from.x + end.x) / 2} ${lift} ${end.x} ${end.y}`,
          ring: {
            x: c.x,
            y: c.y - g.cardH * at.box.scale * 0.08,
            r: g.cardH * at.box.scale * 0.22,
          },
          w: effectSizes(g).line,
          delay: hold,
        });
      }
      for (const card of spots) {
        const outline = elements.current.get(heldId(card))?.querySelector<HTMLElement>(".bf-held");
        if (outline && typeof outline.animate === "function") {
          const breaks = outline.animate(heldBreakFrames(), {
            duration: FIZZLE_HOLD_MS,
            delay: hold,
            easing: "linear",
            fill: "forwards",
          });
          breaking.current.add(card);
          const letGo = () => {
            breaking.current.delete(card);
            releaseHeld(card);
          };
          breaks.onfinish = letGo;
          breaks.oncancel = letGo;
        }
      }
      const copy = s.copy === true;
      const at = { box, origin: { x: 0, y: 0 } };
      gone.push(
        ghostAt(
          lookOfSpell,
          s.id,
          at,
          fizzleFrames(
            poseOf(box, at.origin),
            copy ? null : tileAt(pileSide, pileZone),
            g.cardW,
            g.cardH,
            at.origin,
          ),
          FIZZLE_MS,
          hold,
          {
            waits: false,
            smoke: true,
            fxAt: FIZZLE_GREY_AT,
            mark: copy,
            zIndex: LEVEL.leaveCountered - Math.max(0, spotOf),
            stack: stackLook(),
          },
        ),
      );
      if (!copy) tick(pile, hold + FIZZLE_MS, 1);
      continue;
    }
    // A copy of a spell resolved: it glows, its spark
    // runs to what it aimed at, and it breaks into gold motes where it is
    // -- off the "xN" card it was part of, a little up and left -- never
    // to a graveyard.
    if (!ret && s.copy) {
      for (const t of s.targets) {
        const at =
          "player" in t
            ? playerPoint(t.player, viewerSeat, where, g.around)
            : (() => {
                const p = before.at.get(t.object);
                return p ? centreOf(p.box, p.origin) : null;
              })();
        if (at)
          sparks.push({
            key: `spark:${s.id}:${sparks.length}`,
            kind: "spark",
            target: "player" in t ? `player:${t.player}` : t.object,
            at: centreBox,
            to: at,
            amount: 0,
            delay: hold,
          });
      }
      const k = box.h / 134;
      const apart = (s.count ?? 1) > 1 ? { x: -8 * k, y: -6 * k } : { x: 0, y: 0 };
      const end = copyEndFrames(box, g.cardW, g.cardH, RESOLVE_MS, apart);
      gone.push(
        // An ability copy's ghost is the copy it was on its
        // card (its host is the original's too), for the jump check.
        ghostAt(
          lookOfSpell,
          s.kind && s.kind !== "spell" && s.things?.[0] ? s.things[0] : s.id,
          { box, origin: { x: 0, y: 0 } },
          end.frames,
          end.ms,
          hold,
          {
            waits: false,
            gold: true,
            fxAt: RESOLVE_MS,
            mark: true,
            zIndex: LEVEL.leaveResolving,
            stack: stackLook(),
          },
        ),
      );
      continue;
    }
    for (const t of ret ? [] : s.targets) {
      const at =
        "player" in t
          ? playerPoint(t.player, viewerSeat, where, g.around)
          : (() => {
              const p = before.at.get(t.object);
              return p ? centreOf(p.box, p.origin) : null;
            })();
      if (at) {
        sparks.push({
          key: `spark:${s.id}:${sparks.length}`,
          kind: "spark",
          target: "player" in t ? `player:${t.player}` : t.object,
          at: centreBox,
          to: at,
          amount: 0,
          delay: hold,
        });
      }
    }
    // The owner's choice: an ability's card goes back to the creature it came from.
    const into = s.source ? now.get(s.source) : undefined;
    const whole = drawnWhole(s, box.scale);
    gone.push({
      name: s.name,
      look: "artifact",
      type: STACK_KIND[s.kind ?? "spell"] ?? "Spell",
      fit: true,
      pt: "",
      art: s.art ? artUrl(s.art) : null,
      crop: s.crop ? artUrl(s.crop) : null,
      faceDown: s.name === "Face-down",
      known: false,
      cost: s.manaCost ?? null,
      side,
      id: s.id,
      box,
      origin: { x: 0, y: 0 },
      to: retTo ?? (into ? into.box : boxAt(where[pile], g)),
      card: s.card ?? undefined,
      toOrigin: ret ? retOrigin : into ? into.origin : { x: 0, y: 0 },
      fade: !ret,
      home: !ret && !!into,
      delay: ret ? hold : RESOLVE_MS + hold,
      // The owner's choice: the same card leaves: it lifts a
      // little while its spark runs (RESOLVE_MS), then glides solid all
      // the way into its pile (no fading out on the way).
      ...(ret ? {} : { lift: RESOLVE_MS }),
      ...(ret
        ? {
            returning: {
              zone: ret.zone,
              seen: handBack ? ("out" as const) : ("sink" as const),
              back: !handBack && ret.hidden,
            },
          }
        : {}),
      stack: whole
        ? {
            low: artUrl(s.art),
            high: closeUpOf(artUrl(s.art)),
            // No owner's edge on the way home.
            whose: into && !ret ? "" : side === "viewer" ? " bf-stack-mine" : " bf-stack-theirs",
          }
        : undefined,
      zIndex: LEVEL.leaveResolving,
    });
  }
}
