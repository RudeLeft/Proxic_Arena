// Sharing the open deck in Deck Depot.

import { DropArrow } from "../ui/DropArrow";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { listShares, revokeShare, shareDeck, type DeckDetail, type ShareList } from "./decks";
import { Avatar } from "../ui/avatars";
import { avatarOf } from "../lobby/lobbyView";
import { PICTURE_S } from "../ui/pictureSizes";
import { useLobbyConnection } from "../shell/LobbyConnection";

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
export function ShareLine({
  detail,
  onChanged,
}: {
  detail: DeckDetail;
  onChanged: () => Promise<void>;
}) {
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
