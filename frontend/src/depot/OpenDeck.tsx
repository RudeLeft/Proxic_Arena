// The open deck's header in Deck Depot: Edit, Print Proxies, Rename, Change
// Icon and Delete Deck.

import { gameDate } from "../base/dates";
import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { Ask } from "../ui/Ask";
import { usePutAway } from "../ui/usePutAway";
import { useNavigate } from "react-router";
import { renameDeck, setDeckIcon, type CardBand, type DeckDetail, type DeckSummary } from "./decks";
import { realName } from "../cards/cardNames";
import { DeckIcon, iconOf, suggestedIcon } from "./deckIcons";
import { DeckIconPicker } from "./DeckIconPicker";
import { ColorPips } from "./ColorPips";
import { DeckStats } from "./DeckStats";
import { ShareLine } from "./ShareLine";
import { PICTURE_XL } from "../ui/pictureSizes";
import { PrintProxies } from "../builder/PrintProxies";
import { editDepotDeck } from "../builder/workingDecks";
import { useTestDeck } from "../lobby/computer";
import { andList } from "../base/words";

/** "Nov 28" (the game's one date style), or nothing for a date that cannot be read. */
function sentOn(importedAt: string): string | null {
  if (!importedAt) return null;
  return gameDate(importedAt) || null;
}

function focusBack(button: RefObject<HTMLButtonElement | null>) {
  requestAnimationFrame(() => {
    if (document.activeElement === document.body) button.current?.focus();
  });
}

/**
 * The open deck's header: its icon, name, colors and buttons,
 * then Delete deck set apart at the end, the stats bar, and who holds it.
 */
export function OpenDeck({
  detail,
  summary,
  bands,
  onRenamed,
  onIcon,
  onDelete,
  onShared,
}: {
  detail: DeckDetail;
  /** The library's line for this deck: its colors, icon and record. */
  summary: DeckSummary | undefined;
  bands: CardBand[];
  onRenamed: (displayName: string) => Promise<void>;
  onIcon: () => Promise<void>;
  /** True when the deck went. */
  onDelete: (deckId: string) => Promise<boolean>;
  onShared: () => Promise<void>;
}) {
  const [renaming, setRenaming] = useState(false);
  // A deck now arrives from the Deck Builder, not from this
  // page, so the icon is chosen from Change icon; the suggestion shows
  // until then.
  const [choosingIcon, setChoosingIcon] = useState(false);
  const [iconBusy, setIconBusy] = useState(false);
  const [iconProblem, setIconProblem] = useState<string | null>(null);
  const changeIconButton = useRef<HTMLButtonElement | null>(null);
  const [name, setName] = useState(detail.displayName);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Delete asks first.
  const [confirming, setConfirming] = useState(false);
  // A delete that did not happen says so.
  const [deleteFailed, setDeleteFailed] = useState(false);
  const deleteButton = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const renameButton = useRef<HTMLButtonElement | null>(null);
  const owned = detail.access !== "SHARED";
  // The owner's choice: Edit / Edit a copy; every player since Gate A.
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
  // The owner's choice: Print proxies after Edit; every player since Gate A.
  const [printing, setPrinting] = useState(false);
  const printButton = (
    <button type="button" className="pa-btn" onClick={() => setPrinting(true)}>
      Print Proxies
    </button>
  );

  const { opening, problem: notTested, test } = useTestDeck();
  const testButton = (
    <button
      type="button"
      className="pa-btn pa-btn-second"
      disabled={opening}
      onClick={() => void test(detail.deckId, !!summary?.commanders?.length)}
    >
      Test This Deck
    </button>
  );

  useEffect(() => {
    if (renaming) inputRef.current?.select();
  }, [renaming]);

  const stop = () => {
    setRenaming(false);
    setProblem(null);
    // The focus goes back where it came from, not to the top of the page, unless a click took it elsewhere.
    focusBack(renameButton);
  };

  usePutAway(renaming, ".pa-rename", stop);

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
    focusBack(changeIconButton);
  };
  usePutAway(choosingIcon, ".pa-icon-picker", closeIcons);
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
              {/* The "Your deck" / "From Ash" words are gone
                  (the library row still says whose it is); the date stays. */}
              {sent && <div className="pa-deck-head-label">Added {sent}</div>}
              <h2 className="pa-deck-head-name">{detail.displayName}</h2>
              {/* The mana symbols only. */}
              <div className="pa-deck-head-colors">
                <ColorPips colors={summary?.colors} size={22} />
                {/* Every card the Lobby's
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
            it for its owner, and deleting it is not yours to do. */}
        {!owned && !renaming && (
          <div className="pa-deck-head-actions">
            {editButton}
            {testButton}
            {printButton}
            {notTested && <p className="pa-deck-delete-failed">{notTested}</p>}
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
                {testButton}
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
            {notTested && <p className="pa-deck-delete-failed">{notTested}</p>}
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
