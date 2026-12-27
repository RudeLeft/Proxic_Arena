// The Belt and records tab — spec 0048 (owner 2026-11-01).
//
// The Champion's Belt as it stands, and Reset the Belt (from then nobody
// holds it; the next game's winner takes it). Then the purge: one player's
// games, games before a date, or a fresh start for production. Each says
// exactly what it will delete before anything happens, and works only once
// the admin has typed the word (RESET for the Belt, PURGE for a purge).

import { useEffect, useId, useState, type FormEvent } from "react";
import { DropArrow } from "../ui/DropArrow";
import { arrowKeys } from "../ui/arrowKeys";
import { LoadFailed, NotLoaded, useRead } from "../ui/LoadState";
import { Notice } from "../ui/Notice";
import type { AdminAccount } from "./accounts";
import {
  fetchAdminBelt,
  previewPurge,
  purge,
  purgeText,
  resetBelt,
  type AdminBelt,
  type PurgeCounts,
  type PurgeScope,
} from "./beltRecords";
import { timesWord } from "../base/words";
import { defendText, heldFor } from "../hall/beltWords";

type Kind = PurgeScope["scope"];

const KINDS: { kind: Kind; label: string }[] = [
  { kind: "player", label: "One Player's Games" },
  { kind: "before", label: "Games Before a Date" },
  { kind: "everything", label: "Fresh Start" },
];

type Said = { ok: boolean; text: string } | null;

interface AccountsRead {
  /** Null until they are read. */
  accounts: AdminAccount[] | null;
  failed: boolean;
  refresh: () => Promise<void>;
}

export function BeltRecordsPanel({
  accounts,
  failed,
  refresh,
  onChanged,
}: AccountsRead & {
  /** After a reset or purge: the page's other lists are out of date. */
  onChanged: () => void;
}) {
  const [belt, setBelt] = useState<AdminBelt | null>(null);
  const { failed: beltFailed, again: readBelt, drop } = useRead(fetchAdminBelt, setBelt);
  return (
    <section className="pa-admin-panel pa-admin-records">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Belt and Records</h2>
      </div>
      <div className="pa-admin-records-body">
        <BeltBox
          belt={belt}
          failed={beltFailed}
          again={readBelt}
          onReset={(next) => {
            drop();
            setBelt(next);
            onChanged();
          }}
        />
        <PurgeBox
          accounts={accounts}
          failed={failed}
          refresh={refresh}
          onChanged={() => {
            // Who holds the Belt is worked out from the games left.
            void readBelt();
            onChanged();
          }}
        />
      </div>
    </section>
  );
}

function BeltBox({
  belt,
  failed,
  again,
  onReset,
}: {
  belt: AdminBelt | null;
  failed: boolean;
  again: () => Promise<void>;
  onReset: (belt: AdminBelt) => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Said>(null);
  const now = Date.now();

  const reset = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const outcome = await resetBelt(typed);
    setBusy(false);
    if (outcome.ok) {
      onReset(outcome.value);
      setTyped("");
      setNotice({ ok: true, text: "The Belt is reset: the next game's winner takes it." });
    } else {
      setNotice({ ok: false, text: outcome.message });
    }
  };

  return (
    <div className="pa-admin-records-box">
      <h3>The Champion&apos;s Belt</h3>
      {!belt ? (
        <NotLoaded
          loading="Loading the Belt…"
          failed={failed}
          failure="The Belt could not be loaded."
          onRetry={again}
        />
      ) : belt.holder ? (
        <p className="pa-admin-records-line" data-testid="admin-belt">
          <b>{belt.holder}</b> holds it · {heldFor(belt.since, now)}
          {belt.defences > 0 && ` · defended ${timesWord(belt.defences)}`}
          {belt.defendBy && ` · ${defendText(belt.defendBy, now)}`}
        </p>
      ) : (
        <p className="pa-admin-records-line" data-testid="admin-belt">
          Nobody holds it: the next game&apos;s winner takes it.
        </p>
      )}
      {notice && <Notice {...notice} />}
      <form className="pa-admin-records-confirm" onSubmit={(event) => void reset(event)}>
        <label className="pa-label" htmlFor={`${id}-reset`}>
          Type RESET to Reset the Belt
        </label>
        <div className="pa-admin-email-inline">
          <input
            id={`${id}-reset`}
            className="pa-input"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <button
            type="submit"
            className="pa-btn pa-btn-danger"
            disabled={busy || typed !== "RESET" || !belt?.holder}
          >
            {busy ? "Resetting…" : "Reset the Belt"}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Today, yyyy-mm-dd, in this browser's time. */
function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function PurgeBox({
  accounts: list,
  failed,
  refresh,
  onChanged,
}: AccountsRead & { onChanged: () => void }) {
  const accounts = list ?? [];
  const id = useId();
  const [kind, setKind] = useState<Kind>("player");
  const [userId, setUserId] = useState("");
  const [before, setBefore] = useState(today);
  // The counts, with the choice they were read for: never shown under another.
  const [read, setRead] = useState<{ key: string; round: number; counts: PurgeCounts } | null>(
    null,
  );
  /** Spec 0240 — why it could not be counted, for the choice it was asked for. */
  const [uncounted, setUncounted] = useState<{ key: string; round: number; why: string } | null>(
    null,
  );
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Said>(null);
  // Bumped after a purge, so the counts are read again.
  const [round, setRound] = useState(0);

  const scope: PurgeScope | null =
    kind === "player"
      ? userId
        ? { scope: "player", userId }
        : null
      : kind === "before"
        ? before
          ? { scope: "before", before }
          : null
        : { scope: "everything" };
  const key = JSON.stringify(scope);
  const who = accounts.find((a) => a.userId === userId)?.displayName ?? "This player";
  const why =
    uncounted && uncounted.key === key && uncounted.round === round ? uncounted.why : null;
  const counts = read && read.key === key && read.round === round ? read.counts : null;

  // What it would delete, read again whenever the choice changes.
  useEffect(() => {
    if (!scope) return;
    let current = true;
    void previewPurge(scope).then((outcome) => {
      if (!current) return;
      if (outcome.ok) setRead({ key, round, counts: outcome.value });
      else setUncounted({ key, round, why: outcome.message });
    });
    return () => {
      current = false;
    };
    // The scope is fully described by its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, round]);

  /** Another choice: the word typed was for the one before. */
  const chosen = () => {
    setTyped("");
    setNotice(null);
  };

  const run = async (event: FormEvent) => {
    event.preventDefault();
    if (!scope) return;
    setBusy(true);
    const outcome = await purge(scope, typed);
    setBusy(false);
    if (outcome.ok) {
      setNotice({
        ok: true,
        text: `Done. ${purgeText(scope, outcome.value, who).replace(/^Delete/, "Deleted")}`,
      });
      setTyped("");
      setRound((n) => n + 1);
      onChanged();
    } else {
      setNotice({ ok: false, text: outcome.message });
    }
  };

  const nothing =
    !counts ||
    (kind === "everything"
      ? counts.games + counts.decks + counts.rooms + counts.reports + counts.signIns === 0
      : counts.games === 0);
  const refused = counts?.refused ?? null;

  return (
    <div className="pa-admin-records-box">
      <h3>Delete Records</h3>
      <div className="pa-admin-invite-role" onKeyDown={arrowKeys("both")}>
        {KINDS.map((k) => (
          <button
            key={k.kind}
            type="button"
            className={`pa-choice${kind === k.kind ? " pa-choice-on" : ""}`}
            onClick={() => {
              setKind(k.kind);
              chosen();
            }}
          >
            {k.label}
          </button>
        ))}
      </div>

      {kind === "player" && (
        <div className="pa-admin-email-row">
          <label className="pa-label" htmlFor={`${id}-player`}>
            Player
          </label>
          <span className="pa-select-wrap">
            <select
              id={`${id}-player`}
              className="pa-select"
              value={userId}
              onChange={(event) => {
                setUserId(event.target.value);
                chosen();
              }}
            >
              <option value="">Choose a Player</option>
              {accounts.map((a) => (
                <option key={a.userId} value={a.userId}>
                  {a.email ? `${a.displayName} (${a.email})` : a.displayName}
                </option>
              ))}
            </select>
            <DropArrow />
          </span>
        </div>
      )}
      {kind === "before" && (
        <div className="pa-admin-email-row">
          <label className="pa-label" htmlFor={`${id}-before`}>
            Games That Ended Before
          </label>
          <input
            id={`${id}-before`}
            className="pa-input pa-admin-records-date"
            type="date"
            value={before}
            onChange={(event) => {
              setBefore(event.target.value);
              chosen();
            }}
          />
        </div>
      )}

      {kind === "player" && list === null && failed && (
        <LoadFailed text="The accounts could not be loaded." onRetry={refresh} />
      )}
      {scope && why && <LoadFailed text={why} onRetry={() => setRound((n) => n + 1)} />}
      {scope && !why && (
        <p className="pa-admin-records-what" data-testid="purge-preview">
          {counts ? purgeText(scope, counts, who) : "Counting…"}
        </p>
      )}
      {kind === "everything" && (
        <p className="pa-admin-email-hint">
          For going live: accounts, passwords, avatars, invitations and the mail settings stay. Open
          rooms are closed first and their players told.
        </p>
      )}
      {refused && <Notice text={refused} />}
      {notice && <Notice {...notice} />}

      <form className="pa-admin-records-confirm" onSubmit={(event) => void run(event)}>
        <label className="pa-label" htmlFor={`${id}-confirm`}>
          Type PURGE to Delete
        </label>
        <div className="pa-admin-email-inline">
          <input
            id={`${id}-confirm`}
            className="pa-input"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <button
            type="submit"
            className="pa-btn pa-btn-danger"
            disabled={busy || typed !== "PURGE" || nothing || !!refused}
          >
            {busy ? "Deleting…" : "Delete"}
          </button>
        </div>
      </form>
    </div>
  );
}
