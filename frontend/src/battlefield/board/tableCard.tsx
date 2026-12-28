// One card on the table.

import { type CSSProperties, Fragment, memo, type ReactNode, useCallback, useEffect } from "react";
import { COLOUR } from "../look/colours";
import { noteAttrs } from "../sigils/ControlNote";
import { symbolUrl } from "../card/ManaCost";
import { tabAt } from "./sizes";
import type { Box } from "./layoutTypes";
import { placement } from "../motion/motion";
import type { PayMark } from "../casting/payPicks";
import { PaySign } from "../casting/PaySign";
import { PickGem } from "../casting/PickGem";
import { actHandlers } from "./cardClicks";
import { HasteSigil, sigilH, StateStrip, TapMark, tapPlace } from "../sigils/SigilParts";
import { CardBadges, type GoneMark } from "../card/CardBadges";
import { middleSigils } from "../sigils/marks";
import { RoomFace } from "../card/RoomDoors";
import { Breath } from "../motion/Breath";
import { countFrom, playingOf, sizeOf, useSizeClock } from "../motion/sizeTicks";
import type { BoardCard, HeldCard } from "./boardTypes";
import {
  CardFace,
  figure,
  Glyph,
  hueOf,
  lookOf,
  makesWords,
  shortType,
  upperFirst,
} from "../card/CardFace";
import { breathStyle, flies, hasty, motionDelay, sick, zzDelay } from "../motion/idle";
import type { Drawn } from "../motion/drawn";
import { givenPointing } from "../casting/stackBeam";
import { TablePointer } from "../casting/TablePointer";

/** One thing layout() placed, ready to draw. */
export interface Item {
  id: string;
  /** Every object id it stands for: a pile's members, a host's tags. */
  ids: string[];
  box: Box;
  origin: { x: number; y: number };
  drawn: Drawn;
  content: ReactNode;
}

/** Spec 0096 -- an object's drawing as last made: its key, its maker, and the Item it was last in. */
export interface Drawing {
  key: unknown;
  make: unknown;
  drawn: Drawn;
  content: ReactNode;
  item: Item | null;
}

export function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/** Spec 0096 -- an object's marks as act() gives them, without its handlers (made anew each time). */
export function marksOnly<M extends { handlers: unknown }>(marks: M): Omit<M, "handlers"> {
  const { handlers, ...rest } = marks;
  void handlers;
  return rest;
}

/** Spec 0096 -- act()'s marks for one object (no handlers). */
export interface Marks {
  pickId: string;
  className: string;
  marks: number;
  chosen: boolean;
  /** Spec 0175 -- its gold gem number when chosen. */
  gem: number | undefined;
  /** Spec 0190 -- it wears the target pointer. */
  targeted: boolean;
  /** Spec 0100, item 7 -- targeted by the other player's spell or ability. */
  theirs: boolean;
  /** Spec 0100, item 4 -- its share of divided damage, beside the pointer. */
  share: number | undefined;
  pay: PayMark | undefined;
  breathing: boolean;
  still: boolean;
  data: Record<string, string | undefined>;
}

/**
 * Spec 0096 -- everything a permanent's drawing on the table is made from.
 * Its drawing is made from this alone (tableCard is outside the Board, so it
 * cannot read anything else), and a key the same as last update's keeps last
 * update's drawing: React skips a card nothing happened to.
 */
export interface TableCardKey {
  lead: BoardCard;
  attached: readonly BoardCard[];
  row: string;
  /** Who it blocks: the attacker it stands facing, else Forge's. */
  blocks: string | undefined;
  count: number;
  shownCount: number;
  side: "viewer" | "opponent";
  /** The pile's members (a click picks with them all). */
  ids: readonly string[];
  act: Marks;
  tags: readonly Marks[];
  crowded: boolean;
  aims: string | undefined;
  aimedHere: boolean;
  attacked: "hot" | "true" | undefined;
  pointedBlocker: boolean;
  /** Spec 0256 -- how much of an attacker or blocker shows, from its left (its sign stands there). */
  shown: number;
  zzStep: boolean;
  gone: readonly GoneMark[] | undefined;
  onGone: (key: string) => void;
  /** Spec 0178 -- how tall it is drawn, in pixels (its sigils never go under 20 px). */
  drawnH: number;
  artUrl: (art: string) => string;
  onPick: ((objectId: string, members?: readonly string[]) => void) | undefined;
  onInspect: ((objectId: string) => void) | undefined;
  setAimed: (next: string | null | ((now: string | null) => string | null)) => void;
  /** Spec 0111 -- the one of a soulbond pair pointed at. */
  setPaired: (next: string | null | ((now: string | null) => string | null)) => void;
  viewerSeat: number;
}

/**
 * What pointing at a permanent shows. Spec 0059 item 9, spec 0063: an
 * attacker's line -- pointing, keyboard focus, or a tap on a touch screen
 * (which has no pointing) -- every attacker, blocked ones and piles too.
 * Spec 0111: one of a soulbond pair lights its partner (pointing or keyboard
 * focus). Only focus the keyboard gave counts (spec 0063: a click focuses the
 * card too, and must not leave it pointed at).
 */
function pointing(k: Pick<TableCardKey, "aims" | "lead" | "setAimed" | "setPaired">, id: string) {
  const aims = k.aims !== undefined;
  const pairs = Boolean(k.lead.pairedWith);
  if (!aims && !pairs) return {};
  const away = (now: string | null) => (now === id ? null : now);
  return {
    onPointerEnter: (event: { pointerType: string }) => {
      if (event.pointerType === "touch") return;
      if (aims) k.setAimed(id);
      if (pairs) k.setPaired(id);
    },
    onPointerLeave: (event: { pointerType: string }) => {
      if (event.pointerType === "touch") return;
      if (aims) k.setAimed(away);
      if (pairs) k.setPaired(away);
    },
    // A card paired while the pointer already rests on it lights its partner
    // at the pointer's next move (no new pointerenter comes).
    ...(pairs
      ? {
          onPointerMove: (event: { pointerType: string }) => {
            if (event.pointerType !== "touch") k.setPaired(id);
          },
        }
      : {}),
    ...(aims
      ? {
          onPointerDown: (event: { pointerType: string }) => {
            if (event.pointerType === "touch") k.setAimed((now) => (now === id ? null : id));
          },
        }
      : {}),
    onFocus: (event: { currentTarget: Element }) => {
      if (!keyboardFocus(event.currentTarget)) return;
      if (aims) k.setAimed(id);
      if (pairs) k.setPaired(id);
    },
    onBlur: () => {
      if (aims) k.setAimed(away);
      if (pairs) k.setPaired(away);
    },
  };
}

/** Draws nothing: says when no change of [card]'s size is still to show (at once when there is none). */
export function UntilSizeShows({ card, onShown }: { card: string; onShown: () => void }) {
  useSizeClock(card);
  useEffect(() => {
    if (!playingOf(card).some((p) => p.wait + countFrom(p.change) > 0)) onShown();
  });
  return null;
}

/** Spec 0096 -- a permanent's drawing on the table, from its key alone. */
export function tableCard(k: TableCardKey): { drawn: Drawn; content: ReactNode } {
  const { lead, attached, count, shownCount, side } = k;
  const look = lookOf(lead.kind, lead.types);
  const pt = figure(lead);
  // Spec 0085 (4 A) -- the cards it holds in exile, each a picture tab.
  const holding = lead.holding ?? [];
  // Spec 0178 -- the middle strip: attacking or blocking. Spec 0211
  // (Decision 85): tapped is the tap mark on the top-left corner instead.
  const strip = middleSigils(lead);
  const handlers = actHandlers(k.act.pickId, [...k.ids], k.onPick, k.onInspect);
  // Spec 0211 -- the tap mark, and the name starting after it.
  const tapH = sigilH(k.drawnH);
  // A card picked to tap but not tapped yet (spec 0070 item 2: Convoke, a
  // "tap an untapped creature" cost) leans as a tapped card does; it wears
  // the same tap mark, the TAP badge it wore before being gone.
  const tapMarked = lead.tapped || Boolean(k.act.pay?.lean);
  // Spec 0090 (2): its glow, and (3) a flyer's hover classes. Spec 0108,
  // items 8/9: the classes and the clock are its wrapper's (`.bf-flight`),
  // which carries the card, its glow, tabs and marks as one piece; the
  // card keeps `bf-fly` only as the mark that it flies (it does not bob).
  const breathes = k.act.breathing && !k.act.pay && (flies(lead) || !k.act.still);
  const flyClass = flies(lead) ? (k.crowded ? " bf-fly bf-fly-bob" : " bf-fly") : "";
  // Spec 0218 (Q5 A): the words its name stickers put in its name.
  const nameStickers = (lead.states?.stickers ?? [])
    .filter((st) => st.kind === "name" && st.word)
    .map((st) => st.word!);
  const drawn: Drawn = {
    name: lead.name,
    ...(nameStickers.length ? { nameStickers } : {}),
    look,
    type: shortType(lead.types),
    pt,
    art: lead.art ? k.artUrl(lead.art) : null,
    crop: lead.crop ? k.artUrl(lead.crop) : null,
    // Spec 0266 item 9 (Decision 134 Q9, replacing Decision 95 S4 A on the table) --
    // no picture: its name on its colour, never its small words (the close-up has them).
    ...(!lead.art && !lead.crop ? { hue: hueOf(lead.manaCost) } : {}),
    ...(lead.flipped ? { flipped: true } : {}),
    faceDown: lead.faceDown,
    known: lead.known,
    side,
    table: true,
    ...(lead.doors ? { room: true } : {}),
    figure: {
      card: lead.id,
      size: sizeOf(lead),
      basePower: lead.basePower,
      baseToughness: lead.baseToughness,
      damage: lead.damage,
      dies: lead.dies,
      // Spec 0182 -- what adds to its size, lit when its tab is pointed at.
      givenBy:
        lead.givenBy
          ?.filter((g) => g.power || g.toughness)
          .map((g) => g.id)
          .join(" ") || undefined,
    },
  };
  return {
    drawn,
    content: (
      <>
        {/* The table's shadow of a flyer: on the table, outside its wrapper. */}
        {flies(lead) && (
          <span
            className={`bf-fly-shadow${k.crowded ? " bf-fly-bob" : ""}`}
            style={motionDelay(lead.id)}
          />
        )}
        <Flight flies={flies(lead)} className={flyClass} style={motionDelay(lead.id)}>
          {/* Spec 0190 (Decision 62) -- targeted: the pointer, an outline round it.
              Spec 0212 (Decision 86 F-B): inside it, under its name bar. */}
          <TablePointer
            card={lead.id}
            targeted={k.act.targeted}
            look={{ theirs: k.act.theirs, share: k.act.share, drawnH: k.drawnH }}
          />
          <button
            type="button"
            className={`bf-card bf-look-${look}${lead.tapped ? " bf-dim" : ""}${lead.attacking ? " bf-attacking" : ""}${lead.blocking ? " bf-blocking" : ""}${k.act.className}${breathes ? " bf-breathes" : ""}${flyClass}`}
            {...k.act.data}
            {...handlers}
            data-object-id={lead.id}
            data-zone={k.row}
            data-controller={side}
            data-tapped={String(lead.tapped)}
            data-tap-mark={tapMarked ? "true" : undefined}
            // Spec 0211 -- the name starts after the tap mark (never under it).
            style={
              tapMarked
                ? {
                    ["--tap-clear" as string]: tapPlace(tapH).nameClear.toFixed(4),
                  }
                : undefined
            }
            data-attacking={lead.attacking ? "true" : undefined}
            // Spec 0080 (Q2 A): a ghost in its place -- see-through and
            // grey, shimmering; never clicked or aimed at (battlefield.css).
            data-phased={lead.phasedOut ? "true" : undefined}
            {...(lead.phasedOut ? { tabIndex: -1 } : {})}
            data-pt={pt || undefined}
            data-face={lead.faceDown ? "down" : "up"}
            data-pile={count > 1 ? count : undefined}
            // Spec 0103, items 1-2 -- every member's id: a report row lights the pile its card is in.
            data-members-ids={count > 1 ? k.ids.join(" ") : undefined}
            data-blocking={lead.blocking ? "true" : undefined}
            data-blocks={k.blocks}
            data-aims={k.aims}
            data-aimed={k.aimedHere ? "true" : undefined}
            data-attacked={k.attacked}
            data-pointed-blocker={k.pointedBlocker ? "true" : undefined}
            {...pointing(k, lead.id)}
          >
            {/* Spec 0083 (15 A) -- a Room: its two doors, the locked ones
              closed with the gold keyhole square; one swings open as it
              unlocks, and the other half does not move. */}
            {lead.doors && !lead.faceDown ? (
              <RoomFace
                id={lead.id}
                doors={lead.doors}
                locked={lead.lockedHalves ?? []}
                art={drawn.art}
                crop={drawn.crop ?? null}
                look={look}
              />
            ) : (
              <CardFace {...drawn} />
            )}
            {/* Spec 0076, spec 0178 -- its counters and sigils in the left
              column, low on the left; pointing at one says what it is. They
              keep clear of everything else on the card (item 5): the middle
              strip, the x N, a land's mana symbols, the zZz or haste. */}
            <CardBadges
              card={lead}
              artUrl={k.artUrl}
              gone={k.gone}
              onGone={k.onGone}
              pile={count > 1}
              drawnH={k.drawnH}
              room={{
                pile: count > 1,
                mana: Boolean(lead.makes && lead.makes.length > 0 && !lead.faceDown),
                state: strip.length > 0,
                stripN: strip.length,
                shown: k.shown,
                zzz: sick(lead) || hasty(lead),
                tapped: tapMarked,
                // Spec 0212 -- the target pointer inside it: the column stays below.
                pointer: k.act.targeted ? { share: k.act.share !== undefined } : undefined,
              }}
            />
            {/* Spec 0178 (Decision 51 D8a) -- attacking or blocking as a state
              sigil in the middle strip: no word is written across the card.
              Tapped is the corner's tap mark since spec 0211. */}
            {/* Spec 0225 (fix 1): drawn only with a sigil to show; the
              update that brings the first one mounts it. */}
            {strip.length > 0 && <StateStrip marks={strip} h={sigilH(k.drawnH)} shown={k.shown} />}
            {shownCount > 1 && <span className="bf-pile">×{shownCount}</span>}
            {/* Spec 0046 -- what a land makes, as mana symbols. */}
            {lead.makes && lead.makes.length > 0 && !lead.faceDown && (
              <span
                className="bf-makes"
                {...noteAttrs("Makes", `${upperFirst(makesWords(lead.makes))}.`)}
              >
                {lead.makes.map((m) => {
                  const url = symbolUrl(m);
                  return url ? (
                    <img key={m} className="bf-makes-pip" src={url} alt="" />
                  ) : (
                    <span key={m} className="bf-makes-pip">
                      {m}
                    </span>
                  );
                })}
              </span>
            )}
            {/* Owner 2026-11-01 (item 3) -- came in this turn: drifting zZz. */}
            {sick(lead) && (
              // Spec 0092 (3) -- a third of a loop apart, so they never stack.
              <span className="bf-zz" data-in-step={k.zzStep ? "true" : undefined}>
                <i style={zzDelay(lead.id, 0, k.zzStep)}>z</i>
                <i style={zzDelay(lead.id, 1, k.zzStep)}>z</i>
                <i style={zzDelay(lead.id, 2, k.zzStep)}>z</i>
              </span>
            )}
            {/* Spec 0178 (Decision 49 D1) -- haste on the turn it matters, where the zZz would be. */}
            {hasty(lead) && <HasteSigil h={sigilH(k.drawnH)} />}
          </button>
          {/* Spec 0090 (2): its glow, over its edge, as its shadow was. */}
          {breathes && <Breath style={breathStyle(lead.id, flies(lead))} />}
          {k.act.pay && k.act.pay.tone !== "tap" && (
            // Spec 0070, Amendment 1: picked to pay -- the cost's sign on the
            // card's corner (beside the card, which clips its edge); no words.
            // Spec 0211 (Decision 85): no TAP sign -- the gold edge says it is
            // in the payment and the tap mark that it is tapped.
            <PaySign tone={k.act.pay.tone} />
          )}
          {/* Spec 0211 (Decision 85, Canvas 34 A) -- the one tap mark: the grey
            tapped sigil on the top-left corner, however the card was tapped;
            beside the card (which clips its edge), its clicks the card's. */}
          {tapMarked && (
            // Spec 0225 (fix 4): what its clicks are made of, not new
            // handlers, so a card drawn again keeps its tap mark as it was.
            <TapMark
              h={tapH}
              pick={{ id: k.act.pickId, ids: k.ids, onPick: k.onPick, onInspect: k.onInspect }}
            />
          )}
          {/* Spec 0175 (Decision 36) -- chosen: the gold gem with its number,
            beside the card on its top left, as the pay sign is. Spec 0176: a
            pile with several selected to attack keeps its "✓ 2" seal instead. */}
          {k.act.gem !== undefined && !(k.act.marks > 0 && count > 1) && <PickGem n={k.act.gem} />}
          {/* Spec 0178 (Standard 6 item 8) -- chosen with no number (Phase 9
            Amendment 17's "Target"): the gold gem with a tick, never a word. */}
          {k.act.chosen && k.act.gem === undefined && <PickGem />}
          {/* Amendment 13 (item 10): the seal hangs over the card's corner, so
            it sits beside the card, which clips what crosses its edge. */}
          {k.act.marks > 0 && (k.act.gem === undefined || count > 1) && (
            <span className="bf-marked-n">
              <svg viewBox="0 0 20 20">
                <path
                  d="M4 10.5 L8.5 15 L16 6"
                  stroke={COLOUR.gold6}
                  strokeWidth="3"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {count > 1 && <b>{k.act.marks}</b>}
            </span>
          )}
          {(attached.length > 0 || holding.length > 0) && (
            // Auras and Equipment as tabs on the host's right edge (Phase
            // 10 A-17, owner 2026-11-06; name tags across its picture
            // before, AMENDMENT 4), fanning past TAB_FAN. Each is its own
            // button, with its own id, so it can be targeted and inspected
            // like any permanent.
            <div className="bf-tags" data-tabs={attached.length + holding.length}>
              {attached.map((card, index) => {
                const tagLook = lookOf(card.kind, card.types);
                const tagAct = k.tags[index]!;
                // Spec 0090 (2): a tab's glow is its own soft layer, beside it.
                const tagPlace = {
                  left: `calc(var(--card-h) * ${tabAt(index, attached.length + holding.length)})`,
                  zIndex: attached.length + holding.length - index,
                };
                const tagBreathes = tagAct.breathing;
                return (
                  <Fragment key={card.id}>
                    <button
                      type="button"
                      style={tagPlace}
                      className={`bf-tag bf-look-${tagLook}${tagAct.className}${tagBreathes ? " bf-breathes" : ""}`}
                      {...tagAct.data}
                      {...actHandlers(tagAct.pickId, [card.id], k.onPick, k.onInspect)}
                      // Spec 0182 (Decision 50 D3) -- pointing at a tab lights everything it gives.
                      {...givenPointing(card.id)}
                      data-object-id={card.id}
                      data-zone={k.row}
                      data-controller={card.seat === k.viewerSeat ? "viewer" : "opponent"}
                      data-attached-to={lead.id}
                      data-tapped={String(card.tapped)}
                      data-face="up"
                    >
                      <Glyph look={tagLook} className="bf-tag-glyph" />
                      <span className="bf-tag-name">{card.name}</span>
                    </button>
                    {tagBreathes && <Breath className=" bf-breath-tag" style={tagPlace} />}
                  </Fragment>
                );
              })}
              {/* Spec 0085 (4 A) -- each card it holds in exile: a picture
                tab after its Aura and Equipment tabs, the held card's
                picture and name (a face-down one the viewer may not see:
                a back, no name). */}
              {holding.map((held, j) => (
                <span
                  key={held.id}
                  className="bf-tag bf-tag-held"
                  style={{
                    left: `calc(var(--card-h) * ${tabAt(attached.length + j, attached.length + holding.length)})`,
                    zIndex: holding.length - j,
                  }}
                  {...noteAttrs(
                    held.known ? held.name : "A face-down card",
                    `${lead.name} holds it in exile.`,
                  )}
                  data-held-card={held.id}
                  data-held-by={lead.id}
                  data-face={held.known ? "up" : "down"}
                >
                  <HeldPicture held={held} artUrl={k.artUrl} />
                  {held.known && <span className="bf-tag-name">{held.name}</span>}
                </span>
              ))}
            </div>
          )}
        </Flight>
      </>
    ),
  };
}

/**
 * Spec 0108, items 8/9 -- a flyer's one floating piece: the card, its glow,
 * its tabs (and their glows), its pay sign, its picked seal and its gold
 * corners bob and tilt together in this wrapper (`.bf-flight`, the slot's
 * box), on one clock. Anything that does not fly is drawn as before, in
 * its slot directly.
 */
function Flight({
  flies: flying,
  className,
  style,
  children,
}: {
  flies: boolean;
  className: string;
  style: CSSProperties;
  children: ReactNode;
}) {
  if (!flying) return <>{children}</>;
  return (
    <div className={`bf-flight${className}`} style={style}>
      {children}
    </div>
  );
}

/**
 * Spec 0096 -- one placed object's slot. Memoised: an object whose box,
 * size, z and drawing are the same as last time is skipped whole (its
 * drawing is the same element, kept by the Board's `drawings`).
 */
export const SlotView = memo(function SlotView({
  id,
  box,
  origin,
  z,
  cardW,
  cardH,
  landing,
  register,
  children,
}: {
  id: string;
  box: Box;
  origin: { x: number; y: number };
  z: number;
  cardW: number;
  cardH: number;
  /** A card landing on its pile: not drawn, but still there to click. */
  landing: boolean;
  register: (id: string, element: HTMLDivElement | null) => void;
  children: ReactNode;
}) {
  const ref = useCallback(
    (element: HTMLDivElement | null) => register(id, element),
    [register, id],
  );
  return (
    <div
      ref={ref}
      className="bf-slot"
      data-z={z}
      style={{
        width: cardW,
        height: cardH,
        ...placement(box, cardW, cardH, origin),
        zIndex: z,
        ...(landing
          ? // Not drawn, but still there to click (a target chosen while
            // it lands); it goes straight to its place (no glide), so
            // it is there when the card lands on it.
            { opacity: 0, transition: "none" }
          : {}),
      }}
    >
      {children}
    </div>
  );
});

/** Spec 0063 -- focus the keyboard gave (`:focus-visible`), not a click's. */
function keyboardFocus(element: Element): boolean {
  try {
    return element.matches(":focus-visible");
  } catch {
    return true;
  }
}

/**
 * Phase 10 A-13 -- one mark of a fight: the dimming, sparks, a
 * slash mark, a number, the hurt. Its animation is on the board's clock
 * (a click hurries it); it is gone when its animation ends.
 */
/**
 * Spec 0085 (4 A) -- a held card's picture on its tab: its art crop (else the
 * card), in a small gold-rimmed square; a back for a card the viewer may not
 * see; a plain square with no picture (a token, a deck without art).
 */
function HeldPicture({ held, artUrl }: { held: HeldCard; artUrl: (art: string) => string }) {
  const art = held.known ? (held.crop ?? held.art) : null;
  return (
    <span className={`bf-tag-pic${held.known ? "" : " bf-tag-pic-back"}`}>
      {art && <img src={artUrl(art)} alt="" />}
    </span>
  );
}
