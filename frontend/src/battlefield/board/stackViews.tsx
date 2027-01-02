// The cards on the stack.

import type { StackView } from "./boardTypes";
import type { Box, Geometry } from "./layoutTypes";
import type { PayMark } from "../casting/payPicks";
import { drawnWhole, type StackPlaces, stackWhoFits } from "../motion/stackPlaces";
import type { People } from "./people";
import { StackWho } from "./StackWho";
import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";
import type { StackRoll } from "./stackRoll";
import { type Named, nextSaid, type Speaker } from "./stackRead";
import type { PayPip } from "../casting/manaBalls";
import { CardFace } from "../card/CardFace";
import { plaqueWords, stackKind } from "../motion/stackFace";
import { StackPlaque } from "../card/StackPlaque";
import { LEVEL } from "../look/layers";
import { RESOLVE_MS } from "../motion/boardTimes";
import { TargetPointer } from "../casting/TargetPointer";
import { PickGem } from "../casting/PickGem";
import { cardNoteAttrs } from "../sigils/ControlNote";
import { modeLines, XMedallion, xmedRight } from "../card/SpellMarks";
import { closeUpOf, SharpCard } from "../../cards/closeUp";
import { CopyMark, SpellMark } from "../motion/marksDrawn";
import { Breath } from "../motion/Breath";
import { PayPips } from "../casting/PayPips";

/** Each spell and ability on the stack, drawn. */
export function stackViews({
  people,
  stack,
  spot,
  copying,
  waitingAt,
  act,
  places,
  keyOf,
  viewerSeat,
  restRing,
  stackEls,
  rolled,
  strip,
  rose,
  g,
  hiddenStack,
  justLanded,
  stackLeftNow,
  quietStack,
  seenStack,
  peeling,
  nameOfTarget,
  speaker,
  pointedOnStack,
  setPointedOnStack,
  artUrl,
  restPause,
  stackPay,
  stackPayAt,
  payCard,
  payLanded,
  payHeld,
}: {
  /** Each player's colour and face, in a game of 3 or 4. */
  people: People | null;
  stack: readonly StackView[] | undefined;
  spot: Box[];
  copying: readonly StackView[];
  waitingAt: Map<string, Box>;
  act: (
    ids: readonly string[],
    inHand?: boolean,
  ) => {
    className: string;
    marks: number;
    chosen: boolean;
    gem: number | undefined;
    targeted: boolean;
    theirs: boolean;
    share: number | undefined;
    pay: PayMark | undefined;
    breathing: boolean;
    still: boolean;
    data: {
      "data-choosable": string | undefined;
      "data-selected": string | undefined;
      "data-marked": string | undefined;
      "data-unpayable": string | undefined;
      "data-chosen-target": string | undefined;
      "data-gem": string | undefined;
      "data-lit": string | undefined;
      "data-picked": string | undefined;
      "data-pay-picked": string | undefined;
      "data-lifted": string | undefined;
      "data-lifted-tone": string | undefined;
      "data-pair-pointed": string | undefined;
    };
    pickId: string;
    handlers: {
      onClick: (() => void) | undefined;
      onContextMenu: ((event: { preventDefault: () => void }) => void) | undefined;
    };
  };
  places: StackPlaces;
  keyOf: (s: StackView) => string;
  viewerSeat: number;
  restRing: (s: StackView, i: number) => number | null;
  stackEls: RefObject<Map<string, HTMLDivElement>>;
  rolled: StackRoll;
  strip: number;
  rose: RefObject<Set<string>>;
  g: Geometry;
  hiddenStack: string | null;
  justLanded: string | null;
  stackLeftNow: boolean;
  quietStack: ReadonlySet<string> | undefined;
  seenStack: Set<string> | null;
  peeling: RefObject<Set<string>>;
  nameOfTarget: (id: string) => Named | null;
  speaker: Speaker;
  pointedOnStack: string | null;
  setPointedOnStack: Dispatch<SetStateAction<string | null>>;
  artUrl: (art: string) => string;
  restPause: { held: boolean; epoch: number };
  stackPay: readonly PayPip[] | null;
  stackPayAt: string | null;
  payCard: { id: string; name: string; theirs?: boolean; keyword?: string } | null;
  payLanded: boolean;
  payHeld: {
    card: { id: string; name: string; theirs?: boolean; keyword?: string };
    pips: readonly PayPip[];
    until: number | null;
    before: ReadonlySet<string>;
  } | null;
}) {
  // The owner's choice: choosing a spell on the stack, only what you can choose
  // glows, the rest go dark, and pointing at a strip brings that card forward.
  const banner = stackWhoFits(g, spot.slice(0, 2));
  const choosing = (stack ?? []).some((s) => act([s.id]).data["data-choosable"]);
  return [
    ...(stack ?? []).map((s, i) => ({ s, i, box: spot[i]! })),
    ...copying.flatMap((s) => {
      const box = waitingAt.get(s.id);
      return box ? [{ s, i: -1, box }] : [];
    }),
  ].map(({ s, i, box }) => {
    const a = act([s.id]);
    // A card of copies on its way: not on the stack yet.
    const waiting = i < 0;
    // Out of sight right behind the card that covers it.
    const covered = !waiting && places.covered[i] === true;
    const rk = keyOf(s);
    const dark = choosing && !a.data["data-choosable"] && !a.targeted && a.gem === undefined;
    const forward = choosing && !dark && pointedOnStack === s.id;
    // Whose (gold yours, red theirs), its place in the
    // order (1 resolves next), its caster's picture; pointing at it
    // shows its line and fades the rest.
    const whose =
      s.seat === undefined ? "" : s.seat === viewerSeat ? " bf-stack-mine" : " bf-stack-theirs";
    const look = people?.[s.seat ?? -1]?.look;
    // Pointing at one no longer fades
    // the others: nothing dims; its source and targets lift instead.
    // The whole card, readable, when it has a picture this
    // viewer may see; a trigger or ability with its own words on it.
    const whole = drawnWhole(s, box.scale);
    // Turned to be read: what stands on the card and beside it stays upright.
    const lies = box.rotation === 90;
    const upright = (on: ReactNode) =>
      lies ? (
        <span
          className="bf-stack-upright"
          style={{
            width: g.cardH,
            height: g.cardW,
            transform: `translateY(${g.cardH}px) rotate(-90deg)`,
          }}
        >
          {on}
        </span>
      ) : (
        on
      );
    const kind = stackKind(s);
    const plaque = plaqueWords(s);
    // Resting, nobody able to answer: how long its ring runs here.
    const ringMs = restRing(s, i);
    return (
      <div
        key={`stack-spot:${rk}`}
        ref={(element) => {
          if (element) {
            stackEls.current.set(s.id, element);
            stackEls.current.set(rk, element);
          } else {
            stackEls.current.delete(s.id);
            stackEls.current.delete(rk);
          }
        }}
        className={`bf-slot bf-stack-slot${waiting ? " bf-stack-waiting" : ""}`}
        data-waiting={waiting ? "true" : undefined}
        data-rolled={covered ? "true" : undefined}
        onPointerDown={
          waiting
            ? undefined
            : (event) => {
                const size =
                  event.currentTarget.getBoundingClientRect().height / (lies ? box.w : box.h);
                rolled.press(event, s.id, places.place[i]!, strip * size);
              }
        }
        data-rising={rose.current.has(s.id) ? "true" : undefined}
        style={{
          width: g.cardW,
          height: g.cardH,
          transformOrigin: "0 0",
          transform: `translate3d(${box.x}px, ${box.y}px, 0)${lies ? " rotate(90deg)" : ""} scale(${box.scale})`,
          // The owner's choice: unless you are choosing one, pointing
          // brings nothing forward: each card keeps its place in the
          // pile (a pointed card lower in the stack used to jump to the
          // front, and back when the pointer moved on).
          // Copies on their way are in front of it all.
          zIndex: waiting
            ? LEVEL.stackWaiting
            : forward
              ? LEVEL.stackPointed
              : LEVEL.stackFront - i,
          ["--stack-scale" as string]: String(box.scale),
          // The share of it that shows: its note,
          // keyboard ring and Tab place go by it.
          ...(waiting ? {} : { ["--stack-band" as string]: places.band[i]!.toFixed(4) }),
          ...(rolled.mine ? { ["--move-ms" as string]: "var(--t-200)" } : {}),
          // Hidden under its own flight,
          // it takes no clicks until it lands.
          ...(hiddenStack === s.id ? { opacity: 0, pointerEvents: "none" as const } : {}),
          // Its flight has landed on it:
          // shown whole at once, under the flight still there (no
          // 160 ms fade-in from nothing after the flight has gone).
          ...(justLanded === s.id ? { transitionProperty: "transform" } : {}),
          // An entry just left: the rest move down
          // once it has lifted off (RESOLVE_MS), not under it.
          ...(stackLeftNow && !waiting
            ? { transitionDelay: `calc(${RESOLVE_MS}ms * var(--pa-catch-up, 1))` }
            : {}),
          ...(quietStack?.has(s.id) ||
          rose.current.has(s.id) ||
          (s.copy && s.copyOf) ||
          (seenStack !== null && (s.members ?? []).some((id) => seenStack.has(id)))
            ? { animation: "none" }
            : {}),
        }}
      >
        {upright(
          <>
            {/* A spell a spell targets (Counterspell's) wears the pointer too, above it,
                  not inside it as a table card does. */}
            {a.targeted && (
              <TargetPointer
                theirs={a.theirs}
                share={a.share}
                scale={box.scale}
                inside={false}
                // Under the card in front: its strip in sight.
                shown={i > 0 && !covered && box.h > 0 ? strip / box.h : undefined}
              />
            )}
            {/* The owner's choice: a spell chosen as a target: its gold gem. */}
            {a.gem !== undefined && <PickGem n={a.gem} />}
          </>,
        )}
        <button
          type="button"
          className={`bf-card bf-stack-card bf-look-artifact${i === 0 ? " bf-stack-top" : ""}${whose}${look ? ` ${look}` : ""}${dark ? " bf-stack-dark" : ""}${a.className}${a.breathing && !a.pay && !a.still ? " bf-breathes" : ""}`}
          data-object-id={s.id}
          data-zone="stack"
          // A spell's own triggers (cascade) lift off it.
          data-rise-from={s.kind === "spell" && s.card ? `spell:${s.card}` : undefined}
          data-order={i + 1}
          data-copy={s.copy ? "true" : undefined}
          data-count={s.count}
          // The copies this card draws, for the jump check
          // (one still peeling onto it is drawn by its own peel).
          data-members={
            s.things
              ? s.things.filter((t) => !peeling.current.has(t)).join(" ") || undefined
              : // An "xN" card of identical triggers draws
                // each of them: the next takes over as the one leading resolves.
                s.members && s.members.length > 1
                ? s.members.join(" ")
                : undefined
          }
          {...a.data}
          {...a.handlers}
          // The owner's choice: pointing at it (or Tab) opens its popup: what it is,
          // whose (the Next label's words), and the game's words for it or its chosen modes.
          {...cardNoteAttrs({
            kicker: kind === "Spell" ? null : kind,
            name: nextSaid(s, nameOfTarget, speaker).name.text,
            seat: s.seat,
            line: kind === "Spell" ? modeLines(s.modes) : (s.does ?? null),
          })}
          onPointerEnter={() => setPointedOnStack(s.id)}
          onPointerLeave={() => setPointedOnStack((now) => (now === s.id ? null : now))}
          onFocus={() => setPointedOnStack(s.id)}
          onBlur={() => setPointedOnStack((now) => (now === s.id ? null : now))}
        >
          {whole ? (
            <>
              <SharpCard
                low={artUrl(s.art)}
                high={closeUpOf(artUrl(s.art))}
                className={`bf-stack-whole${s.flipped ? " bf-scan-flipped" : ""}`}
              />
            </>
          ) : plaque ? (
            <StackPlaque name={s.name} text={plaque} kind={kind} />
          ) : (
            <CardFace
              name={s.name}
              look="artifact"
              type={kind}
              pt=""
              art={s.art ? artUrl(s.art) : null}
              crop={s.crop ? artUrl(s.crop) : null}
              faceDown={s.name === "Face-down"}
              known={false}
              cost={s.manaCost ?? null}
              // The owner's choice: a spell whose picture is missing or failed: its words.
              text={s.art ? null : (s.rulesText ?? s.does ?? null)}
              flipped={s.flipped}
              fit
            />
          )}
          {upright(
            <>
              {s.copy && <CopyMark onPicture={whole} />}
              {/* What the spell is: split second's
                    stopwatch, can't be countered's seal. */}
              {(s.splitSecond || s.cantBeCountered) && (
                <SpellMark splitSecond={!!s.splitSecond} above={!!s.copy} />
              )}
            </>,
          )}
        </button>
        {a.breathing && !a.pay && !a.still && <Breath />}
        {/* Split second: a gold ring closes round
                  the card while it is on the stack (nobody may answer). */}
        {s.splitSecond && !waiting && <span className="bf-split-ring" data-split-ring={s.id} />}
        {upright(
          <>
            {/* The X its caster paid, a gold
                  medallion on the card's top-right corner while it is on the stack. */}
            {s.x !== undefined && <XMedallion x={s.x} right={xmedRight(g, box)} />}
            {/* Paying for this one: what's still due,
                  under it, as on a card being cast (a trigger's own card). */}
            {i === 0 &&
              stackPay &&
              stackPay.length > 0 &&
              // A tax's circles are at its creature's foot only.
              !stackPayAt &&
              // The ability its own card was paid for:
              // its pips stay under it, as they were while it was paid.
              // Never under another card (the ability being paid
              // for has its own card at the stack's next spot).
              (!payCard ||
                (payLanded &&
                  s.kind === "ability" &&
                  (s.source ?? s.leftFrom) === payCard.id &&
                  !payHeld?.before.has(s.id))) && <PayPips pips={stackPay} />}
            {i === 0 && banner && (
              <StackWho
                entry={s}
                slim={banner === "slim"}
                you={speaker.viewerName === null && s.seat === viewerSeat}
              />
            )}
            {/* Beside the card's name bar, so neither covers the name. */}
            <span className="bf-stack-tag">
              {/* The owner's choice: the act button's "Resolves in" coin
                  beside its number, over none of the card, nothing to click: its gold
                  ring empties until the game resolves it. */}
              {ringMs !== null && (
                <span
                  key={`rest-${restPause.epoch}`}
                  className={`bf-stack-rest gs-coin-timer${restPause.held ? " bf-stack-rest-held" : ""}`}
                  data-rest-ring={s.id}
                  data-rest-ms={Math.round(ringMs)}
                >
                  <svg className="gs-coin-dial" viewBox="0 0 46 46">
                    <circle
                      className="gs-coin-ring"
                      cx="23"
                      cy="23"
                      r="20"
                      pathLength={100}
                      style={{ animationDuration: `${Math.round(ringMs)}ms` }}
                    />
                  </svg>
                  <i className="bf-stack-rest-dot" />
                  {restPause.held && <span className="bf-stack-rest-word">Paused</span>}
                </span>
              )}
              {!waiting && <span className="bf-stack-n">{i + 1}</span>}
              {s.caster && !(i === 0 && banner) && (
                <img className="bf-stack-by" src={s.caster} alt="" />
              )}
              {s.count && <span className="bf-stack-many">×{s.count}</span>}
            </span>
          </>,
        )}
      </div>
    );
  });
}
