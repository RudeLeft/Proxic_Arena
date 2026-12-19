// The Admin page's Computers tab — spec 0027 (owner 2026-10-28).
//
// Every computer linked to the Deck Builder, for every player: whose, its
// name, when it was linked, when and where it was last used. Remove asks
// first, in the row (no popups, owner 2026-10-24), and ends the link as the
// player's own Remove on the Account page does.

import { useRef, useState } from "react";
import { Ask } from "./Ask";
import { lastUsedText, removeComputer, type AdminComputer, type AdminOutcome } from "./admin";
import { NotLoaded } from "./LoadState";
import { Avatar } from "./avatars";
import { shortDate } from "./devices";
import { ICON, avatarOf, presenceOf } from "./lobbyView";
import { useLobbyConnection } from "./shell/LobbyConnection";

type Run = (
  what: () => Promise<AdminOutcome>,
  done: (detail: string) => string,
) => Promise<boolean>;

export function ComputersPanel({
  computers,
  failed,
  refresh,
  only,
  showAll,
  now,
  run,
}: {
  /** Null until they are read. */
  computers: AdminComputer[] | null;
  failed: boolean;
  refresh: () => Promise<void>;
  /** One player's computers, from their Manage menu; null for everyone's. */
  only: string | null;
  showAll: () => void;
  now: number;
  run: Run;
}) {
  const { lobby } = useLobbyConnection();
  const [confirming, setConfirming] = useState<string | null>(null);
  const asked = useRef<HTMLButtonElement | null>(null);
  const all = computers ?? [];
  const shown = only ? all.filter((c) => c.userId === only) : all;

  return (
    <section className="pa-admin-panel" aria-labelledby="computers-heading">
      <div className="pa-panel-head">
        <h2 id="computers-heading" className="pa-panel-title">
          Linked Computers
        </h2>
        {only && (
          <div className="pa-panel-actions">
            <button type="button" className="pa-btn pa-btn-sm" onClick={showAll}>
              Show every player
            </button>
          </div>
        )}
      </div>
      {computers === null && (
        <NotLoaded
          loading="Loading the computers…"
          failed={failed}
          failure="The computers could not be loaded."
          onRetry={refresh}
        />
      )}
      {computers !== null && shown.length === 0 && (
        <p className="pa-group-empty">
          {only ? "No computers are linked to this account." : "No computers are linked yet."}
        </p>
      )}
      {shown.length > 0 && (
        <ul className="pa-admin-computers">
          <li className="pa-admin-list-head pa-admin-computer-line" aria-hidden="true">
            <span>Player</span>
            <span>Computer</span>
            <span>Linked</span>
            <span>Last used</span>
            <span>Actions</span>
          </li>
          {shown.map((computer) => {
            const used = lastUsedText(computer.lastUsedAt, now, (iso) => shortDate(iso));
            const avatar = avatarOf(lobby, computer.userId);
            const asking = confirming === computer.deviceId;
            return (
              <li key={computer.deviceId} className="pa-admin-computer">
                <div className="pa-admin-computer-line">
                  <span className="pa-admin-account-who">
                    <Avatar
                      avatar={avatar}
                      size={ICON}
                      {...presenceOf(lobby, computer.userId, computer.displayName, now)}
                    />
                    <span className="pa-admin-account-name">{computer.displayName}</span>
                  </span>
                  <span className="pa-admin-computer-name">{computer.name}</span>
                  <span className="pa-admin-account-meta pa-admin-computer-linked">
                    <span className="pa-admin-computer-label">Linked: </span>
                    {shortDate(computer.linkedAt)}
                  </span>
                  <span
                    className={`pa-admin-account-meta pa-admin-computer-used${used.stale ? " pa-admin-computer-stale" : ""}`}
                  >
                    {used.text}
                    {computer.lastUsedFrom && (
                      <span className="pa-admin-computer-from">from {computer.lastUsedFrom}</span>
                    )}
                  </span>
                  <span>
                    <button
                      type="button"
                      className="pa-btn pa-btn-sm"
                      aria-label={`Remove ${computer.name} from ${computer.displayName}`}
                      aria-expanded={asking}
                      onClick={(event) => {
                        asked.current = event.currentTarget;
                        setConfirming(asking ? null : computer.deviceId);
                      }}
                    >
                      Remove
                    </button>
                  </span>
                </div>
                {asking && (
                  <div role="group" aria-label="Remove computer">
                    <Ask
                      ask={`Remove ${computer.name}?`}
                      why={
                        <>
                          The Deck Builder on that computer stops sending decks to{" "}
                          {computer.displayName}&apos;s Deck Depot until {computer.displayName}{" "}
                          links it again. Their decks already on Arena stay.
                        </>
                      }
                      no="Keep it linked"
                      yes="Remove computer"
                      back={asked}
                      onNo={() => setConfirming(null)}
                      onYes={() => {
                        setConfirming(null);
                        void run(
                          () => removeComputer(computer.deviceId),
                          () => `${computer.name} is no longer linked to ${computer.displayName}.`,
                        );
                      }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
