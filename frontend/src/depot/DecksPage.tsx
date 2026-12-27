// The Deck Depot — PHASE_07 §7.65 and Amendment 10, over Phase 4; spec 0008;
// laid out again by spec 0137 (canvas 3 of the 2026-12-03 redesign).
//
// The library on the left, the open deck on the right. Still not a deck
// builder (§2.87): decks are made on the Deck Builder page, which puts them
// here; "Build a New Deck" opens it (spec 0291). Spec 0008 added a card's close-up
// (click it), a card size and the phone fixes. Spec 0137: the whole library
// row opens its deck (no View or Delete in the list), Delete moved into the
// open deck's header, set apart, and the header carries the deck's colors,
// numbers and record. The Depot still never opens a deck by itself: card
// pictures load only after a click (Phase 11, spec 0132's limits).
//
// Everything a player may do here the server decides again: hiding
// Rename, Delete and Share on a deck lent to you is the courtesy, the
// refusal is the protection (§4.71, §4.80).

import { LoadFailed } from "../ui/LoadState";
import { DropArrow } from "../ui/DropArrow";
import { gameDate } from "../base/dates";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Ask } from "../ui/Ask";
import { useNavigate, useSearchParams } from "react-router";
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
import { CardZoom } from "../cards/CardZoom";
import { realName, realWords } from "../cards/cardNames";
import { CardPicture } from "../cards/cardPicture";
import { DeckIcon, iconOf, suggestedIcon } from "./deckIcons";
import deckDefault from "../assets/deck-default.webp";
import { DeckIconPicker } from "./DeckIconPicker";
import { Avatar } from "../ui/avatars";
import { avatarOf } from "../lobby/lobbyView";
import { PICTURE_M, PICTURE_S, PICTURE_XL } from "../ui/pictureSizes";
import { useLobbyConnection } from "../shell/LobbyConnection";
import { useAuth } from "../account/AuthContext";
import { PrintProxies } from "../builder/PrintProxies";
import { editDepotDeck, newWorkingDeck } from "../builder/workingDecks";
import { DECKS_KEY, useKept } from "../early/kept";
import { andList, colourWord, counted } from "../base/words";
// The board's own mana symbol files (P11-E6: one built file each). A row
// asks only for its deck's colors, when it is drawn.
import { symbolUrl } from "../battlefield/manaPictures";

/** Spec 0008 — the narrow layout, where the open deck sits below the library. */
const PHONE = "(max-width: 720px)";
const narrow = () => typeof window !== "undefined" && window.matchMedia?.(PHONE).matches === true;

/** Spec 0137 — the "Find a deck" box shows once there are more than this many decks. */
export const FIND_FROM = 8;

// --- colors (spec 0012's `colors`, WUBRG order) --------------------------------

/** The deck's colors as the board's mana symbols. Nothing until its colors are known. */
function ColorPips({ colors, size }: { colors: string | null | undefined; size: number }) {
  if (colors === null || colors === undefined) return null;
  const symbols = colors === "" ? ["C"] : [...colors].filter((c) => colourWord(c));
  return (
    <span className="pa-pips">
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
  const cards = counted(deck.totalCards, "card");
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
  return (
    <section className="pa-deck-group">
      <h3 className="pa-group">
        {title}
        {count !== null && <span className="pa-group-n">{count}</span>}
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
                onClick={() => onOpen(deck.deckId)}
              >
                {/* Spec 0012 — the deck's icon, its owner's choice or the suggestion. */}
                <DeckIcon name={iconOf(deck)} size={PICTURE_M} />
                <span className="pa-deck-text">
                  <span className="pa-name pa-deck-name">{deck.displayName}</span>
                  <span className="pa-deck-meta">{rowLine(deck, owned)}</span>
                </span>
                <ColorPips colors={deck.colors} size={18} />
                <span className="pa-deck-chev">›</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Spec 0291 (Canvas 91, Decision 168) — decks are made in the Deck Builder:
 * the one gold button opens it with a new, empty deck. First in the library,
 * and all an empty library has to press.
 */
function BuildNewDeck() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const build = async () => {
    setBusy(true);
    setFailed(false);
    const made = await newWorkingDeck();
    if (made) return void navigate(`/deck-builder?deck=${made.workingDeckId}`);
    setBusy(false);
    setFailed(true);
  };
  return (
    <div className="pa-depot-build">
      <button
        type="button"
        className="pa-btn pa-btn-main"
        disabled={busy}
        onClick={() => void build()}
      >
        Build a New Deck
      </button>
      {failed && (
        <p className="pa-deck-delete-failed">A new deck could not be started. Try again.</p>
      )}
    </div>
  );
}

/** Spec 0137 — no decks at all. */
function EmptyLibrary() {
  return (
    <section className="pa-section pa-panel pa-depot-empty">
      <h2 className="pa-name pa-name-lg">Your Library Is Empty</h2>
      <p className="pa-depot-empty-lead">Build your first deck and put it in Deck Depot.</p>
      <BuildNewDeck />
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
    <section className="pa-section pa-panel pa-depot-empty">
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
      <h2 className="pa-name pa-name-lg">
        {failed ? "That Deck Could Not Be Opened" : "Choose a Deck from Your Library"}
      </h2>
      {failed && (
        <p className="pa-depot-empty-lead pa-open-failed">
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
  const inStrip = parts.reduce((sum, part) => sum + part.count, 0);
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
        <dt>{parts.map((part) => `${part.label} ${part.count}`).join(" · ") || "Cards by Type"}</dt>
        <dd className="pa-mix">
          {parts.map((part) => (
            <i
              key={part.label}
              className={part.className}
              style={{ width: `${(100 * part.count) / inStrip}%` }}
            />
          ))}
        </dd>
      </div>
      <div className="pa-deck-stat">
        <dt>Record</dt>
        {/* A score, not a sentence: the line between is drawn, so no dash
            is written (PLAYER_WORDS). */}
        <dd className="pa-number pa-deck-record">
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
  const owned = detail.access !== "SHARED";
  // Spec 0272 (Decision 149 Q1) -- Edit / Edit a copy; every player since Gate A (spec 0282).
  const navigate = useNavigate();
  const [editFailed, setEditFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const edit = async () => {
    setEditFailed(false);
    setEditing(true);
    const working = await editDepotDeck(detail.deckId);
    if (working) return void navigate(`/deck-builder?deck=${working}`);
    setEditing(false);
    setEditFailed(true);
  };
  const editButton = (
    <button
      type="button"
      className="pa-btn pa-btn-main"
      disabled={editing}
      onClick={() => void edit()}
    >
      {owned ? "Edit" : "Edit a Copy"}
    </button>
  );
  // Spec 0279 (Decision 155 Q1 A) -- Print proxies after Edit; every player since Gate A (spec 0282).
  const [printing, setPrinting] = useState(false);
  const printButton = (
    <button type="button" className="pa-btn" onClick={() => setPrinting(true)}>
      Print Proxies
    </button>
  );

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
    <section className="pa-section pa-panel pa-deck-hero">
      <div className="pa-deck-head">
        <span className="pa-deck-head-icon">
          <DeckIcon name={icon} size={PICTURE_XL} />
        </span>
        <div className="pa-deck-head-text">
          {renaming ? (
            <form onSubmit={(event) => void save(event)} className="pa-rename">
              <input
                ref={inputRef}
                className="pa-input pa-rename-input"
                value={name}
                maxLength={80}
                required
                onChange={(event) => {
                  setName(event.target.value);
                  setProblem(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") stop();
                }}
              />
              {problem && <p className="pa-field-problem">{problem}</p>}
              <div className="pa-btn-row">
                <button type="button" className="pa-btn" onClick={stop}>
                  Cancel
                </button>
                <button type="submit" className="pa-btn pa-btn-main" disabled={busy}>
                  {busy ? "Saving…" : "Save"}
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Spec 0140 (1): the "Your deck" / "From Ash" words are gone
                  (the library row still says whose it is); the date stays. */}
              {sent && <div className="pa-deck-head-label">Added {sent}</div>}
              <h2 className="pa-deck-head-name">{detail.displayName}</h2>
              {/* Spec 0145 (3): the mana symbols only. */}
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
        {!owned && !renaming && (
          <div className="pa-deck-head-actions">
            {editButton}
            {printButton}
            {editFailed && (
              <p className="pa-deck-delete-failed">That deck could not be opened. Try again.</p>
            )}
          </div>
        )}
        {owned && !renaming && (
          <div className="pa-deck-head-actions">
            {confirming ? (
              <Ask
                ask={`Delete ${detail.displayName}?`}
                why="This can't be undone, and everyone it is shared with loses it."
                no="Keep Deck"
                yes="Delete Deck"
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
                {editButton}
                {printButton}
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
                    Change Icon
                  </button>
                )}
                <button
                  ref={deleteButton}
                  type="button"
                  className="pa-btn pa-btn-danger pa-deck-delete"
                  onClick={() => setConfirming(true)}
                >
                  Delete Deck
                </button>
              </>
            )}
            {editFailed && (
              <p className="pa-deck-delete-failed">That deck could not be opened. Try again.</p>
            )}
            {deleteFailed && !confirming && (
              <p className="pa-deck-delete-failed">That deck could not be deleted. Try again.</p>
            )}
          </div>
        )}
      </div>
      {owned && choosingIcon && (
        <DeckIconPicker
          title="Change Icon"
          current={icon}
          suggested={suggested}
          busy={iconBusy}
          problem={iconProblem}
          onUse={(name) => void saveIcon(name)}
          onCancel={closeIcons}
          cancelLabel="Cancel"
        />
      )}
      {printing && (
        <PrintProxies
          source={{ deckId: detail.deckId, swaps: [] }}
          deckName={detail.displayName}
          onClose={() => setPrinting(false)}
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
    <div className="pa-deck-share">
      <h3 className="pa-deck-share-label">Shared with</h3>
      <div className="pa-chips">
        {list.shares.length === 0 && <span className="pa-deck-share-none">Nobody yet.</span>}
        {list.shares.map((recipient) => (
          <span key={recipient.userId} className="pa-chip">
            {/* Their picture, as the lobby shows it (owner 2026-10-24). */}
            <Avatar avatar={avatarOf(lobby, recipient.userId)} size={PICTURE_S} />
            {recipient.displayName}
            <button
              type="button"
              className="pa-chip-button"
              onClick={() => void revoke(recipient.userId, recipient.displayName)}
            >
              Stop Sharing
            </button>
          </span>
        ))}
      </div>
      <form className="pa-share-form" onSubmit={(event) => void share(event)}>
        <span className="pa-select-wrap">
          <select
            className="pa-select"
            value={chosen}
            onChange={(event) => setChosen(event.target.value)}
          >
            <option value="">
              {list.candidates.length === 0 ? "Nobody Else to Share With" : "Share with a Player…"}
            </option>
            {/* Spec 0154: picked by display name (unique since then), sent by id. */}
            {list.candidates.map((candidate) => (
              <option key={candidate.userId} value={candidate.userId}>
                {candidate.displayName}
              </option>
            ))}
          </select>
          <DropArrow />
        </span>
        <button type="submit" className="pa-btn pa-btn-second" disabled={busy || !chosen}>
          {busy ? "Sharing…" : "Share"}
        </button>
      </form>
      {message && (
        <p className={`pa-share-message${message.ok ? "" : " pa-share-message-bad"}`}>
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
    <section className="pa-section pa-panel">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Cards</h2>
        <div className="pa-panel-actions">
          <div className="pa-size-switch">
            {SIZES.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`pa-choice${size === option.value ? " pa-choice-on" : ""}`}
                onClick={() => choose(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {bands.map((band) => (
        <div key={band.label}>
          <div className="pa-band-head">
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
                    className={`pa-card-art${entry.notPlayable ? " pa-card-art-not-playable" : ""}`}
                    data-zoom-index={index}
                    onClick={() => setZoomed(index)}
                  >
                    {entry.artUrl ? (
                      // Spec 0233 -- its words when the picture fails to load.
                      <CardPicture
                        src={entry.artUrl}
                        lazy
                        name={realName(entry.cardName)}
                        typeLine={entry.typeLine}
                        rulesText={entry.rulesText && realWords(entry.rulesText)}
                      />
                    ) : (
                      <span className="pa-card-noart">No Art</span>
                    )}
                  </button>
                  {/* The copy count on a gold-ringed coin over the corner
                      (spec 0137); outside the picture's clipped box. */}
                  <span className="pa-card-qty">{entry.quantity}</span>
                  {/* Spec 0265 (Decision 132 Q3 A) -- not on the picture: the name line's end, in red. */}
                  <figcaption>
                    {realName(entry.cardName)}
                    {entry.notPlayable && (
                      <span className="pa-card-not-playable">Not playable yet</span>
                    )}
                  </figcaption>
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
    <div>
      <div className="pa-band-head">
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
                <CardPicture src={token.artUrl} lazy name={token.name} typeLine="Token" />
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
                onClick={() => setLibraryFolded(!folded)}
                title={folded ? "Open the library" : "Fold the library"}
              >
                <svg width="16" height="16" viewBox="0 0 12 12">
                  <path d={folded ? "M4 2 L8 6 L4 10" : "M2 4 L6 8 L10 4"} />
                </svg>
              </button>
            </div>
            {/* Spec 0140 (6) -- first in the library, where people see it. */}
            {total > 0 && <BuildNewDeck />}
            {library === "failed" ? (
              <LoadFailed text="Your decks could not be loaded." onRetry={refresh} />
            ) : (
              <div className="pa-library-groups">
                {total > FIND_FROM && (
                  <div className="pa-depot-find">
                    <input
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
                        : "No decks yet."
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
