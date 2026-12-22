// The Deck Depot — PHASE_07 §7.65 and Amendment 10, over Phase 4; spec 0008;
// laid out again by spec 0137 (canvas 3 of the 2026-12-03 redesign).
//
// The library on the left, the open deck on the right. Still not a deck
// builder (§2.87): decks are made in Proxic Deck Builder, and since spec 0022
// a linked Deck Builder sends them here. Spec 0008 added a card's close-up
// (click it), a card size and the phone fixes. Spec 0137: the whole library
// row opens its deck (no View or Delete in the list), Delete moved into the
// open deck's header, set apart, and the header carries the deck's colors,
// numbers and record. The Depot still never opens a deck by itself: card
// pictures load only after a click (Phase 11, spec 0132's limits).
//
// Everything a player may do here the server decides again: hiding
// Rename, Delete and Share on a deck lent to you is the courtesy, the
// refusal is the protection (§4.71, §4.80).

import { LoadFailed } from "./LoadState";
import { gameDate } from "./dates";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Ask } from "./Ask";
import { Link, useSearchParams } from "react-router";
import {
  bandsOf,
  SIDEBOARD_BAND,
  deleteDeck,
  getDeck,
  listDecks,
  listShares,
  renameDeck,
  revokeShare,
  setDeckIcon,
  shareDeck,
  type CardBand,
  type DeckDetail,
  type DeckEntryView,
  type DeckLibrary,
  type DeckSummary,
  type ShareList,
} from "./decks";
import { CardZoom } from "./CardZoom";
import { realName, realWords } from "./cardNames";
import { CardPicture } from "./cardPicture";
import { DeckIcon, iconOf, suggestedIcon } from "./deckIcons";
import deckDefault from "./assets/deck-default.webp";
import { DeckIconPicker } from "./DeckIconPicker";
import { Avatar } from "./avatars";
import { ICON, PICTURE_M, PICTURE_XL, avatarOf } from "./lobbyView";
import { useLobbyConnection } from "./shell/LobbyConnection";
import { useAuth } from "./AuthContext";
import { DECKS_KEY, useKept } from "./kept";
import { andList, capital, capitalNumber, countWords } from "./words";
// The board's own mana symbol files (P11-E6: one built file each). A row
// asks only for its deck's colors, when it is drawn.
import { symbolUrl } from "./battlefield/manaPictures";

/** Spec 0008 — the narrow layout, where the open deck sits below the library. */
const PHONE = "(max-width: 720px)";
const narrow = () => typeof window !== "undefined" && window.matchMedia?.(PHONE).matches === true;

/** Spec 0137 — the "Find a deck" box shows once there are more than this many decks. */
export const FIND_FROM = 8;

// --- colors (spec 0012's `colors`, WUBRG order) --------------------------------

const COLOR_NAMES: Record<string, string> = {
  W: "white",
  U: "blue",
  B: "black",
  R: "red",
  G: "green",
};

/** "Mono-green", "White and blue", "Three colors", "Colorless"; null when not known yet. */
export function colorWords(colors: string | null | undefined): string | null {
  if (colors === null || colors === undefined) return null;
  const names = [...colors].map((c) => COLOR_NAMES[c]).filter((n): n is string => !!n);
  if (names.length === 0) return "Colorless";
  if (names.length === 1) return `Mono-${names[0]}`;
  if (names.length === 2) return capital(`${names[0]} and ${names[1]}`);
  return `${capitalNumber(names.length)} colors`;
}

/** The deck's colors as the board's mana symbols. Nothing until its colors are known. */
function ColorPips({ colors, size }: { colors: string | null | undefined; size: number }) {
  if (colors === null || colors === undefined) return null;
  const symbols = colors === "" ? ["C"] : [...colors].filter((c) => c in COLOR_NAMES);
  return (
    <span className="pa-pips" role="img" aria-label={colorWords(colors) ?? ""}>
      {symbols.map((symbol) => (
        <img
          key={symbol}
          src={symbolUrl(symbol)}
          width={size}
          height={size}
          alt=""
          draggable={false}
        />
      ))}
    </span>
  );
}

// --- the library -----------------------------------------------------------------

/**
 * A row's one line. Spec 0145 (4, 5): the card count first; one of yours says
 * only that ("60 cards": who it is shared with is on the deck's own page), one
 * shared with you adds whose it is ("60 cards · shared by Ash").
 */
export function rowLine(
  deck: Pick<DeckSummary, "totalCards" | "ownerDisplayName">,
  owned: boolean,
): string {
  const cards = `${deck.totalCards} cards`;
  return owned ? cards : `${cards} · shared by ${deck.ownerDisplayName}`;
}

/**
 * One group of the library — My decks or Shared with me, never merged
 * (§4.59, §4.60). Spec 0137: the whole row is the button that opens the
 * deck; nothing else is in the list.
 */
function DeckGroup({
  title,
  decks,
  count,
  empty,
  owned,
  openId,
  onOpen,
}: {
  title: string;
  decks: DeckSummary[];
  /** The group's whole count, however many "Find a deck" leaves. */
  count: number | null;
  empty: string;
  owned: boolean;
  openId: string | null;
  onOpen: (deckId: string) => void;
}) {
  const headingId = useId();
  return (
    // A named region each, so "My Decks" is a landmark a screen
    // reader can jump to (found by reading the page's own
    // accessibility tree, AGENTS TEST-011).
    <section className="pa-deck-group" aria-labelledby={headingId}>
      <h3 id={headingId} className="pa-group">
        {title}
        {count !== null && (
          <span className="pa-group-n" aria-hidden="true">
            {count}
          </span>
        )}
      </h3>
      {decks.length === 0 && <p className="pa-deck-group-empty">{empty}</p>}
      <ul className="pa-decks">
        {decks.map((deck) => {
          const open = deck.deckId === openId;
          return (
            <li key={deck.deckId}>
              <button
                type="button"
                className={`pa-deck-row${open ? " pa-deck-row-open" : ""}`}
                aria-label={`Open ${deck.displayName}`}
                aria-pressed={open}
                onClick={() => onOpen(deck.deckId)}
              >
                {/* Spec 0012 — the deck's icon, its owner's choice or the suggestion. */}
                <DeckIcon name={iconOf(deck)} size={PICTURE_M} />
                <span className="pa-deck-text">
                  <span className="pa-name pa-deck-name">{deck.displayName}</span>
                  <span className="pa-deck-meta">{rowLine(deck, owned)}</span>
                </span>
                <ColorPips colors={deck.colors} size={18} />
                <span className="pa-deck-chev" aria-hidden="true">
                  ›
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Spec 0022's explanation of where decks come from, and the way to link a computer. */
function WhereDecksComeFrom({ linkClass }: { linkClass: string }) {
  return (
    <>
      <p className="pa-depot-explain">
        Link your computer once on your Account page. After that, the Deck Builder's Proxic Arena
        Export button sends a deck here with its card pictures and tokens.
      </p>
      <Link className={linkClass} to="/account">
        Link a computer
      </Link>
    </>
  );
}

/** Spec 0140 (6) — the Deck Builder's own releases page: always its newest version. */
export const DECK_BUILDER_RELEASES =
  "https://github.com/RudeLeft/Proxic_Deck_Builder/releases/latest";

/** Spec 0140 (6) — "Get the newest Deck Builder", in a new tab; the page stays (UI-004). */
function GetDeckBuilder() {
  return (
    <a
      className="pa-btn pa-btn-sm pa-btn-second"
      href={DECK_BUILDER_RELEASES}
      target="_blank"
      rel="noopener noreferrer"
    >
      Get the newest Deck Builder
      <span className="pa-depot-out" aria-hidden="true">
        ↗
      </span>
    </a>
  );
}

/**
 * Spec 0137 — where decks come from. Spec 0140 (6): first in the library,
 * under its title, as a framed box. Spec 0145 (6): the sentence, then two
 * numbered, full-width buttons one under the other: 1 Get the newest Deck
 * Builder, 2 How to upload decks, which opens three numbered steps and Link a
 * computer.
 */
function AddLine() {
  const [how, setHow] = useState(false);
  const howId = useId();
  return (
    <div className="pa-depot-add" data-testid="deck-builder-box">
      <div className="pa-depot-add-line">
        <span className="pa-depot-add-mark" aria-hidden="true">
          i
        </span>
        <span className="pa-depot-add-text">
          New decks come from the Proxic Deck Builder on a linked computer.
        </span>
      </div>
      <ol className="pa-depot-add-buttons">
        <li className="pa-depot-add-step">
          <span className="pa-depot-step-n" aria-hidden="true">
            1
          </span>
          <GetDeckBuilder />
        </li>
        <li className="pa-depot-add-step">
          <span className="pa-depot-step-n" aria-hidden="true">
            2
          </span>
          <button
            type="button"
            className="pa-btn pa-btn-sm"
            aria-expanded={how}
            aria-controls={howId}
            onClick={() => setHow(!how)}
          >
            How to upload decks
            <span className="pa-depot-out" aria-hidden="true">
              {how ? "▴" : "▾"}
            </span>
          </button>
        </li>
      </ol>
      <div id={howId} className="pa-depot-how" hidden={!how}>
        {how && <HowToUpload />}
      </div>
    </div>
  );
}

/** Spec 0145 (6) — How to upload decks, opened: three numbered steps, then Link a computer. */
function HowToUpload() {
  return (
    <>
      <ol className="pa-depot-steps">
        <li>
          <strong>Install the Deck Builder</strong> on your computer with button 1.
        </li>
        <li>
          <strong>Link your computer, once.</strong> On your Account page press{" "}
          <em>Link a computer</em>, then type the code it shows into the Deck Builder's{" "}
          <em>Proxic Arena Export</em> window.
        </li>
        <li>
          <strong>Send a deck.</strong> In the Deck Builder press <em>Proxic Arena Export</em>. The
          deck lands here, card pictures and tokens included.
        </li>
      </ol>
      <Link className="pa-btn pa-btn-sm pa-btn-second" to="/account">
        Link a computer
      </Link>
    </>
  );
}

/** Spec 0137 — no decks at all: the whole explanation, with Link a computer. */
function EmptyLibrary() {
  return (
    <section className="pa-section pa-panel pa-depot-empty" aria-labelledby="empty-heading">
      <span className="pa-depot-empty-mark" aria-hidden="true">
        ⇣
      </span>
      <h2 id="empty-heading" className="pa-name pa-name-lg">
        Your library is empty
      </h2>
      <p className="pa-depot-empty-lead">Decks come from the Proxic Deck Builder.</p>
      <WhereDecksComeFrom linkClass="pa-btn pa-btn-main" />
      <GetDeckBuilder />
    </section>
  );
}

/**
 * Spec 0137 — before any deck is clicked. Spec 0140 (4, 5): the owner's deck
 * picture (a 320 px WebP drawn at 160 px, requested only here, never
 * preloaded), not the first deck's icon; no line under the title. A failed
 * open still says why.
 */
function PickADeck({ failed }: { failed: boolean }) {
  return (
    <section className="pa-section pa-panel pa-depot-empty" aria-labelledby="open-heading">
      {!failed && (
        <img
          className="pa-depot-pick-picture"
          src={deckDefault}
          width={160}
          height={160}
          alt=""
          decoding="async"
          data-testid="deck-default-picture"
        />
      )}
      <h2 id="open-heading" className="pa-name pa-name-lg">
        {failed ? "That deck could not be opened" : "Choose a deck from your library"}
      </h2>
      {failed && (
        <p className="pa-depot-empty-lead pa-open-failed" role="alert">
          It may have been deleted, or the server did not answer. Pick it again to try once more.
        </p>
      )}
    </section>
  );
}

// --- the open deck ---------------------------------------------------------------

/** "Nov 28" (spec 0232: the game's one date style), or nothing for a date that cannot be read. */
function sentOn(importedAt: string): string | null {
  if (!importedAt) return null;
  return gameDate(importedAt) || null;
}

const STRIP: { label: string; className: string }[] = [
  { label: "Lands", className: "pa-mix-land" },
  { label: "Creatures", className: "pa-mix-creature" },
  { label: "Spells", className: "pa-mix-spell" },
];

/** The stats bar: Cards, Different, the type strip from the sections drawn, Record. */
function DeckStats({
  detail,
  bands,
  summary,
}: {
  detail: DeckDetail;
  bands: CardBand[];
  summary: DeckSummary | undefined;
}) {
  const parts = STRIP.map((part) => ({
    ...part,
    count: bands.find((band) => band.label === part.label)?.count ?? 0,
  })).filter((part) => part.count > 0);
  const counted = parts.reduce((sum, part) => sum + part.count, 0);
  const wins = summary?.wins ?? 0;
  const losses = summary?.losses ?? 0;
  return (
    <dl className="pa-deck-stats">
      <div className="pa-deck-stat">
        <dt>Cards</dt>
        <dd className="pa-number">{detail.totalCards}</dd>
      </div>
      <div className="pa-deck-stat">
        <dt>Different</dt>
        <dd className="pa-number">{detail.distinctCards}</dd>
      </div>
      <div className="pa-deck-stat pa-deck-stat-mix">
        <dt>{parts.map((part) => `${part.label} ${part.count}`).join(" · ") || "Cards by type"}</dt>
        <dd className="pa-mix" aria-hidden="true">
          {parts.map((part) => (
            <i
              key={part.label}
              className={part.className}
              style={{ width: `${(100 * part.count) / counted}%` }}
            />
          ))}
        </dd>
      </div>
      <div className="pa-deck-stat">
        <dt>Record</dt>
        {/* A score, not a sentence: the line between is drawn, so no dash
            is written (PLAYER_WORDS). */}
        <dd
          className="pa-number pa-deck-record"
          aria-label={`${capital(countWords(wins, "win"))}, ${countWords(losses, "loss", "losses")}`}
        >
          <span>{wins}</span>
          <span className="pa-deck-record-line" />
          <span>{losses}</span>
        </dd>
      </div>
    </dl>
  );
}

/**
 * The open deck's header (spec 0137): its icon, name, colors and buttons,
 * then Delete deck set apart at the end, the stats bar, and who holds it.
 */
function OpenDeck({
  detail,
  summary,
  bands,
  onRenamed,
  onIcon,
  onDelete,
  onShared,
}: {
  detail: DeckDetail;
  /** Spec 0012 — the library's line for this deck: its colors, icon and record. */
  summary: DeckSummary | undefined;
  bands: CardBand[];
  onRenamed: (displayName: string) => Promise<void>;
  onIcon: () => Promise<void>;
  /** True when the deck went. */
  onDelete: (deckId: string) => Promise<boolean>;
  onShared: () => Promise<void>;
}) {
  const [renaming, setRenaming] = useState(false);
  // Spec 0022 — a deck now arrives from the Deck Builder, not from this
  // page, so the icon is chosen from Change icon; the suggestion shows
  // until then.
  const [choosingIcon, setChoosingIcon] = useState(false);
  const [iconBusy, setIconBusy] = useState(false);
  const [iconProblem, setIconProblem] = useState<string | null>(null);
  const changeIconButton = useRef<HTMLButtonElement | null>(null);
  const [name, setName] = useState(detail.displayName);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Amendment 10 — Delete asks first; spec 0137 moved it here from the row.
  const [confirming, setConfirming] = useState(false);
  // Spec 0008 — a delete that did not happen says so.
  const [deleteFailed, setDeleteFailed] = useState(false);
  const deleteButton = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const renameButton = useRef<HTMLButtonElement | null>(null);
  const nameId = useId();
  const owned = detail.access !== "SHARED";

  useEffect(() => {
    if (renaming) inputRef.current?.select();
  }, [renaming]);

  const stop = () => {
    setRenaming(false);
    setProblem(null);
    // Focus goes back where it came from, not to the top of the page.
    requestAnimationFrame(() => renameButton.current?.focus());
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const outcome = await renameDeck(detail.deckId, name);
    setBusy(false);
    if (!outcome.ok) {
      // The server's words: it knows whether the name was taken or
      // could not be a name at all.
      setProblem(outcome.message);
      return;
    }
    await onRenamed(outcome.displayName);
    stop();
  };

  const icon = summary ? iconOf(summary) : "diamond";
  const suggested = suggestedIcon(summary?.colors);
  const closeIcons = () => {
    setChoosingIcon(false);
    setIconProblem(null);
    requestAnimationFrame(() => changeIconButton.current?.focus());
  };
  const saveIcon = async (name: string) => {
    setIconBusy(true);
    const saved = await setDeckIcon(detail.deckId, name);
    setIconBusy(false);
    if (!saved) {
      setIconProblem("The icon could not be saved. Try again.");
      return;
    }
    await onIcon();
    closeIcons();
  };

  const sent = sentOn(detail.importedAt);
  const notPlayable = [
    ...new Set(detail.entries.filter((e) => e.notPlayable).map((e) => realName(e.cardName))),
  ];

  return (
    <section className="pa-section pa-panel pa-deck-hero" aria-labelledby="open-heading">
      <div className="pa-deck-head">
        <span className="pa-deck-head-icon">
          <DeckIcon name={icon} size={PICTURE_XL} />
        </span>
        <div className="pa-deck-head-text">
          {renaming ? (
            <form onSubmit={(event) => void save(event)} className="pa-rename">
              <label className="pa-visually-hidden" htmlFor={nameId}>
                Deck name
              </label>
              <input
                id={nameId}
                ref={inputRef}
                className="pa-input pa-rename-input"
                value={name}
                maxLength={80}
                required
                aria-invalid={problem !== null}
                aria-describedby={problem ? `${nameId}-problem` : undefined}
                onChange={(event) => {
                  setName(event.target.value);
                  setProblem(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") stop();
                }}
              />
              {problem && (
                <p id={`${nameId}-problem`} className="pa-field-problem" role="alert">
                  {problem}
                </p>
              )}
              <div className="pa-btn-row">
                <button type="submit" className="pa-btn pa-btn-main" disabled={busy}>
                  {busy ? "Saving…" : "Save"}
                </button>
                <button type="button" className="pa-btn" onClick={stop}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Spec 0140 (1): the "Your deck" / "From Ash" words are gone
                  (the library row still says whose it is); the date stays. */}
              {sent && <div className="pa-deck-head-label">Sent {sent}</div>}
              <h2 id="open-heading" className="pa-deck-head-name">
                {detail.displayName}
              </h2>
              {/* Spec 0145 (3): the mana symbols only; their words are the
                  symbols' own label for a screen reader. */}
              <div className="pa-deck-head-colors">
                <ColorPips colors={summary?.colors} size={22} />
                {/* Spec 0259 item 9 (Canvas 57 S17 A): every card the Lobby's
                    deck check could not build, named, never "and N more". */}
                {notPlayable.length > 0 && (
                  <span className="pa-deck-not-playable">
                    Can&apos;t be played yet: {andList(notPlayable)}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
        {/* Only for a deck you own: renaming one lent to you would rename
            it for its owner (§7.65), and deleting it is not yours to do. */}
        {owned && !renaming && (
          <div className="pa-deck-head-actions">
            {confirming ? (
              <Ask
                role="alert"
                ask={`Delete ${detail.displayName}?`}
                why="This can't be undone, and everyone it is shared with loses it."
                no="Keep deck"
                yes="Delete deck"
                back={deleteButton}
                onNo={() => setConfirming(false)}
                onYes={() => {
                  setConfirming(false);
                  setDeleteFailed(false);
                  void onDelete(detail.deckId).then((gone) => {
                    if (gone) return;
                    setDeleteFailed(true);
                    requestAnimationFrame(() => deleteButton.current?.focus());
                  });
                }}
              />
            ) : (
              <>
                <button
                  ref={renameButton}
                  type="button"
                  className="pa-btn"
                  onClick={() => {
                    setName(detail.displayName);
                    setRenaming(true);
                  }}
                >
                  Rename
                </button>
                {!choosingIcon && (
                  <button
                    ref={changeIconButton}
                    type="button"
                    className="pa-btn"
                    onClick={() => setChoosingIcon(true)}
                  >
                    Change icon
                  </button>
                )}
                <button
                  ref={deleteButton}
                  type="button"
                  className="pa-btn pa-btn-danger pa-deck-delete"
                  onClick={() => setConfirming(true)}
                >
                  Delete deck
                </button>
              </>
            )}
            {deleteFailed && !confirming && (
              <p className="pa-deck-delete-failed" role="alert">
                That deck could not be deleted. Try again.
              </p>
            )}
          </div>
        )}
      </div>
      {owned && choosingIcon && (
        <DeckIconPicker
          title="Change icon"
          current={icon}
          suggested={suggested}
          busy={iconBusy}
          problem={iconProblem}
          onUse={(name) => void saveIcon(name)}
          onCancel={closeIcons}
          cancelLabel="Cancel"
        />
      )}
      <DeckStats detail={detail} bands={bands} summary={summary} />
      <ShareLine key={`share-${detail.deckId}`} detail={detail} onChanged={onShared} />
    </section>
  );
}

/**
 * Who holds this deck, and lending it — PHASE_04 §4.70-§4.72 and
 * Amendment 10's list of players; spec 0137 puts it on one line under the
 * deck's header.
 *
 * Shown only for a deck you own. The list is fetched, not inferred:
 * `null` from the server means "not yours to see", which is different
 * from nobody holding it, and the line then does not exist at all.
 * Keyed by deck in the page, so it never shows the last deck's list.
 */
function ShareLine({ detail, onChanged }: { detail: DeckDetail; onChanged: () => Promise<void> }) {
  const { lobby } = useLobbyConnection();
  const [list, setList] = useState<ShareList | null>(null);
  const [chosen, setChosen] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const selectId = useId();
  const helpId = useId();

  // A read again that fails keeps the list shown: emptying it would take the
  // whole line away, and with it the message saying what went wrong (React
  // 19 renders the message and the empty list together; React 18 showed the
  // message for a moment first).
  const refresh = useCallback(async () => {
    const next = await listShares(detail.deckId);
    setList((shown) => next ?? shown);
  }, [detail.deckId]);

  useEffect(() => {
    if (detail.access !== "SHARED") void refresh();
  }, [refresh, detail.access]);

  if (detail.access === "SHARED" || list === null) return null;

  const share = async (event: FormEvent) => {
    event.preventDefault();
    if (!chosen) return;
    setBusy(true);
    const outcome = await shareDeck(detail.deckId, chosen);
    setBusy(false);
    if (!outcome.ok) {
      // §4.72 — the server's wording, because it knows which case.
      setMessage({ ok: false, text: outcome.message });
      return;
    }
    setMessage({
      ok: true,
      text: outcome.created
        ? `Shared with ${outcome.recipient.displayName}.`
        : `${outcome.recipient.displayName} already had this deck.`,
    });
    setChosen("");
    await refresh();
    await onChanged();
  };

  const revoke = async (userId: string, displayName: string) => {
    const done = await revokeShare(detail.deckId, userId);
    setMessage(
      done
        ? { ok: true, text: `${displayName} can no longer see this deck.` }
        : { ok: false, text: "Sharing could not be stopped. Try again." },
    );
    await refresh();
    await onChanged();
  };

  return (
    <div className="pa-deck-share" role="group" aria-labelledby="shared-heading">
      <h3 id="shared-heading" className="pa-deck-share-label">
        Shared with
      </h3>
      <div className="pa-chips">
        {list.shares.length === 0 && <span className="pa-deck-share-none">Nobody yet.</span>}
        {list.shares.map((recipient) => (
          <span key={recipient.userId} className="pa-chip">
            {/* Their picture, as the lobby shows it (owner 2026-10-24). */}
            <Avatar avatar={avatarOf(lobby, recipient.userId)} size={ICON} />
            {recipient.displayName}
            <button
              type="button"
              className="pa-chip-button"
              aria-label={`Stop sharing with ${recipient.displayName}`}
              onClick={() => void revoke(recipient.userId, recipient.displayName)}
            >
              Stop sharing
            </button>
          </span>
        ))}
      </div>
      <form className="pa-share-form" onSubmit={(event) => void share(event)}>
        <label className="pa-visually-hidden" htmlFor={selectId}>
          Share this deck with a player
        </label>
        <span className="pa-select-wrap">
          <select
            id={selectId}
            className="pa-select"
            value={chosen}
            aria-describedby={helpId}
            onChange={(event) => setChosen(event.target.value)}
          >
            <option value="">
              {list.candidates.length === 0 ? "Nobody else to share with" : "Share with a player…"}
            </option>
            {/* Spec 0154: picked by display name (unique since then), sent by id. */}
            {list.candidates.map((candidate) => (
              <option key={candidate.userId} value={candidate.userId}>
                {candidate.displayName}
              </option>
            ))}
          </select>
          <svg aria-hidden="true" width="11" height="7" viewBox="0 0 11 7">
            <path d="M1 1 L5.5 5.5 L10 1" />
          </svg>
        </span>
        <button type="submit" className="pa-btn pa-btn-second" disabled={busy || !chosen}>
          {busy ? "Sharing…" : "Share"}
        </button>
      </form>
      <p id={helpId} className="pa-visually-hidden">
        Players this deck is already shared with are not listed, and neither are you.
      </p>
      {message && (
        <p className={`pa-share-message${message.ok ? "" : " pa-share-message-bad"}`} role="status">
          {message.text}
        </p>
      )}
    </div>
  );
}

// --- the cards: size and close-up (spec 0008) ---------------------------------

type CardSize = "small" | "medium" | "large";
const SIZES: { value: CardSize; label: string }[] = [
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
];
const SIZE_KEY = "proxic.depot.cardSize";

/**
 * The size this computer chose; Large when none, or when storage cannot be
 * read (spec 0145 (2); Medium before it).
 */
export function savedSize(): CardSize {
  try {
    const saved = window.localStorage.getItem(SIZE_KEY);
    return saved === "small" || saved === "medium" ? saved : "large";
  } catch {
    return "large";
  }
}

/** Spec 0137 (canvas 3) — creatures first, then spells, then lands. */
const SHOWN_ORDER = ["Creatures", "Spells", "Lands"];

/** The sections in the order the page shows them; any other band (not sorted yet) last. */
export function shownBands(entries: DeckEntryView[]): CardBand[] {
  const rank = (band: CardBand) => {
    // Spec 0215 -- the sideboard last, after anything not sorted yet.
    if (band.label === SIDEBOARD_BAND) return SHOWN_ORDER.length + 1;
    const at = SHOWN_ORDER.indexOf(band.label);
    return at === -1 ? SHOWN_ORDER.length : at;
  };
  return [...bandsOf(entries)].sort((a, b) => rank(a) - rank(b));
}

/** §2.87 and Amendment 10 — the cards, in sections as Forge sorted them; click one to zoom. */
function CardsPanel({ detail, bands }: { detail: DeckDetail; bands: CardBand[] }) {
  const [size, setSize] = useState<CardSize>(savedSize);
  const [zoomed, setZoomed] = useState<number | null>(null);
  // The close-up steps through the deck in the order the sections show it.
  const order: DeckEntryView[] = bands.flatMap((band) => band.entries);

  const choose = (next: CardSize) => {
    setSize(next);
    try {
      window.localStorage.setItem(SIZE_KEY, next);
    } catch {
      // A private window: the choice lasts until the page closes.
    }
  };

  const close = () => {
    const at = zoomed;
    setZoomed(null);
    // Back to the card it was opened from, not the top of the page.
    if (at !== null) {
      requestAnimationFrame(() =>
        document.querySelector<HTMLButtonElement>(`[data-zoom-index="${at}"]`)?.focus(),
      );
    }
  };

  return (
    <section className="pa-section pa-panel" aria-labelledby="cards-heading">
      <div className="pa-panel-head">
        <h2 id="cards-heading" className="pa-panel-title">
          Cards
        </h2>
        <div className="pa-panel-actions">
          <div className="pa-size-switch" role="group">
            {SIZES.map((option) => (
              <button
                key={option.value}
                type="button"
                className="pa-choice"
                aria-pressed={size === option.value}
                onClick={() => choose(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {bands.map((band) => (
        <div
          key={band.label}
          role="group"
          aria-label={`${band.label}, ${countWords(band.count, "card")}`}
        >
          <div className="pa-band-head" aria-hidden="true">
            <span className="pa-band-title">{band.label}</span>
            <span className="pa-band-count">{band.count}</span>
          </div>
          {band.label === SIDEBOARD_BAND && (
            <p className="pa-band-note">
              Cards outside the game, for the cards in this deck that use them. Not part of the
              deck&apos;s count.
            </p>
          )}
          <div className="pa-card-grid" data-size={size}>
            {band.entries.map((entry) => {
              const index = order.indexOf(entry);
              return (
                <figure key={entry.lineNumber} className="pa-card">
                  <button
                    type="button"
                    className="pa-card-art"
                    data-zoom-index={index}
                    aria-label={`Zoom ${realName(entry.cardName)}`}
                    onClick={() => setZoomed(index)}
                  >
                    {entry.artUrl ? (
                      // Spec 0233 -- its words when the picture fails to load.
                      <CardPicture
                        src={entry.artUrl}
                        alt={realName(entry.cardName)}
                        lazy
                        name={realName(entry.cardName)}
                        typeLine={entry.typeLine}
                        rulesText={entry.rulesText && realWords(entry.rulesText)}
                      />
                    ) : (
                      <span className="pa-card-noart">No art</span>
                    )}
                  </button>
                  {entry.notPlayable && (
                    <span className="pa-card-not-playable">Not playable yet</span>
                  )}
                  {/* The copy count on a gold-ringed coin over the corner
                      (spec 0137); outside the picture's clipped box. */}
                  <span
                    className="pa-card-qty"
                    aria-label={capital(countWords(entry.quantity, "copy"))}
                  >
                    {entry.quantity}
                  </span>
                  <figcaption>{realName(entry.cardName)}</figcaption>
                </figure>
              );
            })}
          </div>
        </div>
      ))}
      <TokensBand detail={detail} size={size} />
      {zoomed !== null && order[zoomed] && (
        <CardZoom cards={order} index={zoomed} onIndex={setZoomed} onClose={close} />
      )}
    </section>
  );
}

/**
 * Spec 0022 — the token pictures the deck brought: shown in play when a
 * token of that name arrives, never counted with the cards.
 */
function TokensBand({ detail, size }: { detail: DeckDetail; size: CardSize }) {
  const tokens = detail.tokens ?? [];
  if (tokens.length === 0) return null;
  return (
    <div role="group" aria-label={`Tokens, ${countWords(tokens.length, "picture")}`}>
      <div className="pa-band-head" aria-hidden="true">
        <span className="pa-band-title">Tokens</span>
        <span className="pa-band-count">{tokens.length}</span>
      </div>
      <p className="pa-band-note">
        Pictures for tokens in play, not part of the deck. A token without one still plays.
      </p>
      <div className="pa-card-grid" data-size={size}>
        {tokens.map((token, index) => (
          <figure key={`${token.name}-${index}`} className="pa-card">
            <div className="pa-card-art pa-token-art">
              {token.artUrl ? (
                // Spec 0233 -- a token's name (Arena keeps no words for one) when its picture fails.
                <CardPicture
                  src={token.artUrl}
                  alt={`${token.name} token`}
                  lazy
                  name={token.name}
                  typeLine="Token"
                />
              ) : (
                <span className="pa-card-noart">No art</span>
              )}
            </div>
            <figcaption>{token.name}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

export default function DecksPage() {
  // P11-E8 — the library is kept for the tab (with the lobby's deck list,
  // the same answer): a revisit draws it at once and reads it again behind;
  // every change made here reads it again (as it always did).
  const { state: auth } = useAuth();
  const kept = useKept(
    auth.status === "authenticated" ? auth.user.userId : null,
    DECKS_KEY,
    listDecks,
  );
  /** Null until the first answer; "failed" when the server did not give one. */
  const library: DeckLibrary | "failed" | null = kept.value ?? (kept.failed ? "failed" : null);
  const [open, setOpen] = useState<DeckDetail | null>(null);
  const [openFailed, setOpenFailed] = useState(false);
  const [find, setFind] = useState("");
  /** Spec 0008 — on a phone the library folds while a deck is open. */
  const [libraryFolded, setLibraryFolded] = useState(false);
  // The deck asked for last: a slower answer for an earlier click is
  // dropped, so two quick clicks always show the second (spec 0008).
  const asked = useRef<string | null>(null);
  const mainRef = useRef<HTMLDivElement | null>(null);
  const libraryHeading = useRef<HTMLHeadingElement | null>(null);
  const findId = useId();

  const refresh = kept.refresh;
  // Spec 0259 item 9: the Lobby's OPEN DECK DEPOT opens this page on the deck.
  const [params] = useSearchParams();
  const askedFor = params.get("deck");

  const view = useCallback((deckId: string) => {
    asked.current = deckId;
    setOpenFailed(false);
    void getDeck(deckId).then((detail) => {
      if (asked.current !== deckId) return;
      setOpen(detail);
      setOpenFailed(detail === null);
      if (narrow()) {
        // On a phone the deck is below the library: go to it.
        setLibraryFolded(true);
        requestAnimationFrame(() => mainRef.current?.scrollIntoView({ block: "start" }));
      }
    });
  }, []);

  useEffect(() => {
    if (askedFor) view(askedFor);
  }, [askedFor, view]);

  const shown = library === null || library === "failed" ? null : library;
  const mine = shown?.mine ?? [];
  const sharedWithMe = shown?.sharedWithMe ?? [];
  const total = mine.length + sharedWithMe.length;
  const folded = libraryFolded && open !== null;
  // Spec 0137 — "Find a deck" once there are more than eight.
  const finding = total > FIND_FROM ? find.trim().toLowerCase() : "";
  const found = (decks: DeckSummary[]) =>
    finding ? decks.filter((deck) => deck.displayName.toLowerCase().includes(finding)) : decks;
  const summary = open
    ? [...mine, ...sharedWithMe].find((d) => d.deckId === open.deckId)
    : undefined;
  const bands = open ? shownBands(open.entries) : [];

  return (
    <main className="pa-main pa-frame pa-depot">
      <header className="pa-page-head">
        <div>
          <h1 className="pa-page-title">Deck Depot</h1>
        </div>
      </header>
      <div className="pa-depot-layout">
        <div className="pa-depot-side">
          <section
            className={`pa-section pa-panel pa-depot-library${folded ? " pa-library-folded" : ""}`}
            aria-labelledby="library-heading"
          >
            <div className="pa-panel-head">
              <h2
                id="library-heading"
                className="pa-panel-title"
                ref={libraryHeading}
                tabIndex={-1}
              >
                Library
              </h2>
              <button
                type="button"
                className="pa-library-fold"
                aria-expanded={!folded}
                aria-label={folded ? "Show the deck library" : "Fold the deck library"}
                onClick={() => setLibraryFolded(!folded)}
              >
                <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
                  <path d={folded ? "M4 2 L8 6 L4 10" : "M2 4 L6 8 L10 4"} />
                </svg>
              </button>
            </div>
            {/* Spec 0140 (6) -- first in the library, where people see it. */}
            {total > 0 && <AddLine />}
            {library === "failed" ? (
              <LoadFailed text="Your decks could not be loaded." onRetry={refresh} />
            ) : (
              <div className="pa-library-groups">
                {total > FIND_FROM && (
                  <div className="pa-depot-find">
                    <label className="pa-visually-hidden" htmlFor={findId}>
                      Find a deck
                    </label>
                    <input
                      id={findId}
                      type="search"
                      className="pa-input"
                      placeholder="Find a deck…"
                      value={find}
                      onChange={(event) => setFind(event.target.value)}
                    />
                  </div>
                )}
                <DeckGroup
                  title="My Decks"
                  decks={found(mine)}
                  count={shown ? mine.length : null}
                  empty={
                    !shown
                      ? "Loading…"
                      : finding && mine.length > 0
                        ? "None of yours by that name."
                        : "Nothing imported yet."
                  }
                  owned
                  openId={open?.deckId ?? null}
                  onOpen={view}
                />
                <DeckGroup
                  title="Shared with Me"
                  decks={found(sharedWithMe)}
                  count={shown ? sharedWithMe.length : null}
                  empty={
                    !shown
                      ? "Loading…"
                      : finding && sharedWithMe.length > 0
                        ? "None shared with you by that name."
                        : "Nobody has shared a deck with you."
                  }
                  owned={false}
                  openId={open?.deckId ?? null}
                  onOpen={view}
                />
              </div>
            )}
          </section>
        </div>

        <div className="pa-depot-main" ref={mainRef}>
          {open ? (
            <>
              <OpenDeck
                key={open.deckId}
                detail={open}
                summary={summary}
                bands={bands}
                onIcon={refresh}
                onShared={refresh}
                onRenamed={async (displayName) => {
                  setOpen((current) => (current ? { ...current, displayName } : current));
                  await refresh();
                }}
                onDelete={async (deckId) => {
                  const gone = await deleteDeck(deckId);
                  if (gone) {
                    setOpen((current) => (current?.deckId === deckId ? null : current));
                    // Spec 0240: the deck's buttons have gone; the focus goes to the library.
                    libraryHeading.current?.focus();
                    await refresh();
                  }
                  return gone;
                }}
              />
              <CardsPanel key={`cards-${open.deckId}`} detail={open} bands={bands} />
            </>
          ) : shown && total === 0 && !openFailed ? (
            <EmptyLibrary />
          ) : (
            <PickADeck failed={openFailed} />
          )}
        </div>
      </div>
    </main>
  );
}
