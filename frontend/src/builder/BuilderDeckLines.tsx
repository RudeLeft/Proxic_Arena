// The deck column's list (the owner's choice). The main deck in Deck Depot's own groups (Creatures, Spells, Lands,
// each by mana value then name), scrolling under the column's fixed top
// with the heading of the group in view staying at the top. A line is
// a text row, 32 high: number, name and mana cost; pointing at it puts six
// 28-pixel buttons where the cost was, each named when pointed at, and shows
// the card's picture beside the column. A line a warning is about
// carries its mark beside the cost. The sideboard, any side deck and
// "Brought with the deck" are folded bars pinned at the bottom; a click opens
// one over the lower part of the list.

import { Sign } from "../ui/Sign";
import type { ReactNode } from "react";
import { ManaCost } from "../battlefield/card/ManaCost";
import { CloseMark } from "../battlefield/windows/CloseMark";
import { CompareMark } from "./CompareMark";
import { Crown } from "./CommanderBox";
import { CardPicture } from "../cards/cardPicture";
import { bandsOf, type DeckEntryView } from "../depot/decks";
import { pictureOf } from "./printingPick";
import { counted } from "../base/words";
import type { BroughtCard, FormatCheck, LineCard, WorkingLine } from "./workingDecks";

/** One line as the column shows it. */
export interface Shown {
  /** The card, its printing and its part of the deck: the line's own name. */
  key: string;
  line: WorkingLine;
  card: LineCard | null;
  /** A warning is about it: "stop" stops the deck, "warn" only warns. */
  mark: "stop" | "warn" | null;
}

export interface LineActions {
  step: (line: WorkingLine, by: number) => void;
  move: (line: WorkingLine) => void;
  /** It leads the deck: beside the commander there is, or in its place. */
  lead: (line: WorkingLine, beside: boolean) => void;
  change: (shown: Shown) => void;
  remove: (line: WorkingLine) => void;
  /** Pick the line's printing for comparing, or take it out; [compared] are the picked ones. */
  compare: (shown: Shown) => void;
  compared: ReadonlySet<string>;
}

/** Arena's words for the sideboard nobody uses (SideboardUse.kt), and the Windows app's for the tokens. */
export const SIDEBOARD_LEFT_OUT = "Sideboard left out: nothing in this deck uses it.";
export const BROUGHT_NOTE =
  "Token cards go along for their pictures only. They don't count toward the deck's size.";

const ORDER = ["CREATURE", "SPELL", "LAND"] as const;
const count = (shown: Shown[]) => shown.reduce((n, s) => n + s.line.quantity, 0);
const noCase = (a: string, b: string) => a.localeCompare(b, "en", { sensitivity: "base" });

/** A red ✕ before a reason that stops the deck, a gold ! before one that only warns. */
export function Mark({ stops, small = false }: { stops: boolean; small?: boolean }) {
  return (
    <span
      className={`pa-builder-mark ${stops ? "pa-builder-mark-stop" : "pa-builder-mark-warn"}${small ? " pa-builder-mark-sm" : ""}`}
    >
      {stops ? <CloseMark /> : "!"}
    </span>
  );
}

/** Something that went wrong, with the red mark. */
export function Problem({ children }: { children: ReactNode }) {
  return (
    <p className="pa-builder-reason">
      <Mark stops small />
      <span>{children}</span>
    </p>
  );
}

/** Pointing at a line: the line's key and where it sits on the screen. */
export interface Pointed {
  key: string;
  top: number;
}

/** The lines as band entries, each band by mana value then name. */
function entriesOf(shown: Shown[]): DeckEntryView[] {
  return shown
    .map((s, i) => ({ s, i }))
    .sort(
      (a, b) =>
        (a.s.card?.cmc ?? 0) - (b.s.card?.cmc ?? 0) || noCase(a.s.line.cardName, b.s.line.cardName),
    )
    .map(({ s, i }) => ({
      lineNumber: i,
      quantity: s.line.quantity,
      cardName: s.line.cardName,
      resolutionStatus: "RESOLVED",
      ...(s.card ? { category: s.card.category } : {}),
    }));
}

/** The main deck's lines in the column's own order (groups, then mana value, then name). */
export const mainOrder = (shown: Shown[]): Shown[] =>
  bandsOf(entriesOf(shown), ORDER).flatMap((band) => band.entries.map((e) => shown[e.lineNumber]!));

/** The main deck in its groups, the group in view staying at the top. */
export function MainList({
  shown,
  cards,
  short,
  pointed,
  onPoint,
  actions,
}: {
  shown: Shown[];
  cards: number;
  /** "58 of 60" in red while the size stops the deck. */
  short: string | null;
  pointed: string | null;
  onPoint: (p: Pointed | null) => void;
  actions: LineActions;
}) {
  const bands = bandsOf(entriesOf(shown), ORDER);
  return (
    <>
      <h3 className="pa-builder-head">
        <span>Main Deck</span>
        <b className={short ? "pa-builder-bad" : undefined}>{short ?? cards}</b>
      </h3>
      {bands.map((band) => (
        <div key={band.label} className="pa-builder-group">
          <h4 className="pa-builder-group-head">
            <span>{band.label}</span>
            <i>{band.count}</i>
          </h4>
          {band.entries.map((e) => (
            <LineRow
              key={shown[e.lineNumber]!.key}
              shown={shown[e.lineNumber]!}
              pointed={pointed === shown[e.lineNumber]!.key}
              onPoint={onPoint}
              actions={actions}
            />
          ))}
        </div>
      ))}
    </>
  );
}

/** A deck line: number, name and cost; pointing shows its buttons in the cost's place. */
export function LineRow({
  shown,
  pointed,
  onPoint,
  actions,
}: {
  shown: Shown;
  pointed: boolean;
  onPoint: (p: Pointed | null) => void;
  actions: LineActions;
}) {
  const { line, card, mark } = shown;
  const leads = line.sideboard ? undefined : card?.commander;
  const crowned = leads?.leads || leads?.beside;
  // A card with the companion ability may lead the deck or wait in its sideboard.
  const moves = !crowned || card?.foldedRules?.startsWith("companion");
  return (
    <div
      className={`pa-builder-line${pointed ? " pa-builder-pointed" : ""}${mark === "stop" ? " pa-builder-line-bad" : ""}`}
      onMouseEnter={(e) =>
        onPoint({ key: shown.key, top: e.currentTarget.getBoundingClientRect().top })
      }
      onMouseLeave={() => onPoint(null)}
    >
      <span className="pa-builder-qty">{line.quantity}</span>
      <span className="pa-builder-card">{line.cardName}</span>
      {pointed ? (
        <span className="pa-builder-buttons">
          <LineButton name="One fewer" onClick={() => actions.step(line, -1)}>
            −
          </LineButton>
          <LineButton name="One more" onClick={() => actions.step(line, 1)}>
            +
          </LineButton>
          {crowned && (
            <LineButton
              name={leads.beside ? "Make it the second commander" : "Make it the commander"}
              onClick={() => actions.lead(line, leads.beside)}
            >
              <Crown size={20} />
            </LineButton>
          )}
          {moves && (
            <LineButton
              name={line.sideboard ? "Move to main deck" : "Move to sideboard"}
              onClick={() => actions.move(line)}
            >
              <Sign of="swap" />
            </LineButton>
          )}
          <LineButton name="Change printing" onClick={() => actions.change(shown)}>
            <span className="pa-builder-printings-icon" />
          </LineButton>
          {card && (
            <LineButton
              name="Compare"
              on={actions.compared.has(card.printingId)}
              onClick={() => actions.compare(shown)}
            >
              <CompareMark />
            </LineButton>
          )}
          <LineButton name="Remove" remove onClick={() => actions.remove(line)}>
            <Sign of="bin" />
          </LineButton>
        </span>
      ) : (
        <span className="pa-builder-cost">
          {mark && <Mark stops={mark === "stop"} small />}
          {card?.manaCost && <ManaCost cost={card.manaCost} />}
        </span>
      )}
    </div>
  );
}

function LineButton({
  name,
  remove = false,
  on = false,
  onClick,
  children,
}: {
  name: string;
  remove?: boolean;
  on?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`pa-builder-line-btn${remove ? " pa-builder-line-remove" : ""}${on ? " pa-builder-line-on" : ""}`}
      onClick={onClick}
    >
      {children}
      <span className="pa-builder-tip">{name}</span>
    </button>
  );
}

/** The line's card picture (its printing) left of the column, top level with the line, kept inside the page. */
export function LinePicture({ shown, top: at, left }: { shown: Shown; top: number; left: number }) {
  const { line, card } = shown;
  if (!card) return null;
  const top = Math.max(8, Math.min(at, window.innerHeight - PICTURE_H - 36));
  const where = [line.setCode, line.collectorNumber].filter(Boolean).join(" ");
  return (
    <div className="pa-builder-picture" style={{ left: left - PICTURE_W - 20, top }}>
      <span className="pa-builder-picture-art">
        <CardPicture
          src={pictureOf(card.printingId, false)}
          name={line.cardName}
          typeLine={card.typeLine}
        />
      </span>
      <span className="pa-builder-picture-cap">
        {where ? `${where} · ` : ""}
        {line.cardName}
      </span>
    </div>
  );
}

const PICTURE_W = 250;
const PICTURE_H = 349;

/** A folded bar's contents: which one is open. */
export type Fold = "sideboard" | "ATTRACTIONS" | "CONTRAPTIONS" | "brought" | "format";

export interface FoldParts {
  sideboard: Shown[];
  sections: Record<"ATTRACTIONS" | "CONTRAPTIONS", Shown[]>;
  brought: BroughtCard[];
  sideboardLeftOut: boolean;
  /** The deck's own format's check; null for any format. */
  format: FormatCheck | null;
}

/** A folded bar's height (42). */
const FOLD_H = 42;

const FOLD_NAMES: Record<Exclude<Fold, "format">, string> = {
  sideboard: "Sideboard",
  ATTRACTIONS: "Attraction Deck",
  CONTRAPTIONS: "Contraption Deck",
  brought: "Brought with the Deck",
};

/** What the format's bar says: how much to fix, "!" for what could not be checked, or a tick. */
function FormatResult({ check }: { check: FormatCheck }) {
  if (check.problems.length > 0) return <b>{check.problems.length} to fix</b>;
  if (check.notes.length > 0) return <Mark stops={false} />;
  return <b className="pa-builder-fold-ok">✓</b>;
}

/** The owner's choice: what is wrong for the deck's format, and Commander's Game Changers in it. */
function FormatReasons({ check }: { check: FormatCheck }) {
  const { problems, notes, gameChangers: changers } = check;
  const reason = (text: string, stops: boolean) => (
    <li key={text}>
      <Mark stops={stops} />
      <span>{text}</span>
    </li>
  );
  return (
    <>
      {problems.length === 0 && notes.length === 0 && (
        <p className="pa-builder-fold-note">Nothing to fix.</p>
      )}
      <ul className="pa-builder-reasons">
        {problems.map((p) => reason(p, true))}
        {notes.map((n) => reason(n, false))}
      </ul>
      {changers.length > 0 && (
        <ul className="pa-builder-reasons pa-builder-changers">
          {reason(`${counted(changers.length, "Game Changer")}: ${changers.join(", ")}.`, false)}
        </ul>
      )}
    </>
  );
}

/** The folded bars pinned at the bottom, and the one opened over the lower part of the list. */
export function Folds({
  parts,
  open,
  onOpen,
  pointed,
  onPoint,
  actions,
  onToken,
}: {
  parts: FoldParts;
  open: Fold | null;
  onOpen: (fold: Fold | null) => void;
  pointed: string | null;
  onPoint: (p: Pointed | null) => void;
  actions: LineActions;
  /** Change Picture beside a token. */
  onToken: (token: BroughtCard) => void;
}) {
  const folds: [Fold, ReactNode][] = [["sideboard", <b>{count(parts.sideboard)}</b>]];
  for (const section of ["ATTRACTIONS", "CONTRAPTIONS"] as const)
    if (parts.sections[section].length > 0)
      folds.push([section, <b>{count(parts.sections[section])}</b>]);
  if (parts.brought.length > 0) folds.push(["brought", <b>{parts.brought.length}</b>]);
  if (parts.format) folds.push(["format", <FormatResult check={parts.format} />]);
  const shownOpen = folds.some(([f]) => f === open) ? open : null;
  const bar = (fold: Fold, says: ReactNode) => (
    <button
      key={fold}
      type="button"
      className="pa-builder-fold"
      onClick={() => onOpen(shownOpen === fold ? null : fold)}
    >
      <span>
        <Sign of={shownOpen === fold ? "down" : "right"} />
        {"  "}
        {fold === "format" ? `${parts.format?.name} Check` : FOLD_NAMES[fold]}
      </span>
      {says}
    </button>
  );
  const lines = (of: Shown[]) =>
    of.map((s) => (
      <LineRow
        key={s.key}
        shown={s}
        pointed={pointed === s.key}
        onPoint={onPoint}
        actions={actions}
      />
    ));
  return (
    <>
      {shownOpen && (
        <div className="pa-builder-drawer" style={{ bottom: (folds.length - 1) * FOLD_H }}>
          {bar(shownOpen, folds.find(([f]) => f === shownOpen)![1])}
          <div className="pa-builder-drawer-body">
            {shownOpen === "sideboard" && (
              <>
                {parts.sideboardLeftOut && (
                  <p className="pa-builder-fold-note">{SIDEBOARD_LEFT_OUT}</p>
                )}
                {parts.sideboard.length === 0 && (
                  <p className="pa-builder-fold-note">The sideboard is empty.</p>
                )}
                {lines(parts.sideboard)}
              </>
            )}
            {(shownOpen === "ATTRACTIONS" || shownOpen === "CONTRAPTIONS") &&
              lines(parts.sections[shownOpen])}
            {shownOpen === "format" && parts.format && <FormatReasons check={parts.format} />}
            {shownOpen === "brought" && (
              <>
                {parts.brought.map((b) => (
                  <div key={`${b.name}|${b.why}`} className="pa-builder-brought">
                    <span className="pa-builder-brought-art">
                      {b.printingId && (
                        <CardPicture src={pictureOf(b.printingId, false)} name={b.name} lazy />
                      )}
                    </span>
                    <span className="pa-builder-brought-words">
                      <b>{b.name}</b>
                      <span>{b.why}</span>
                    </span>
                    {b.token && (
                      <button type="button" className="pa-btn pa-btn-sm" onClick={() => onToken(b)}>
                        Change Picture
                      </button>
                    )}
                  </div>
                ))}
                <p className="pa-builder-fold-note">{BROUGHT_NOTE}</p>
              </>
            )}
          </div>
        </div>
      )}
      <div className="pa-builder-folds">
        {folds.filter(([f]) => f !== shownOpen).map(([f, n]) => bar(f, n))}
      </div>
    </>
  );
}
