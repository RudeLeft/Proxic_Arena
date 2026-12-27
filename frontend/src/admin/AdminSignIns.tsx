// The Admin page's Sign-Ins section: who tried to sign in, and each one's attempts.

import { useState } from "react";
import { gameTime } from "../base/dates";
import { counted } from "../base/words";
import { NotLoaded } from "../ui/LoadState";
import type { Loading } from "./adminPanel";
import { signInsByPerson, type SignInEvent } from "./signIns";
import { toneClass } from "./tone";

const KIND_WORDS: Record<SignInEvent["kind"], string> = {
  SIGNED_IN: "Signed in",
  FAILED: "Failed",
  THROTTLED: "Made to wait",
};

/** Spec 0232 -- "7:47 PM". */
const clock = (at: string) => gameTime(at);

/**
 * Grouped by the name tried (spec 0010); a click shows that name's attempts.
 * Spec 0139 (review #19): the account's own name; what was typed, in grey,
 * only when no account matches.
 */
export function SignInsPanel({
  events,
  failed,
  refresh,
}: Loading & { events: SignInEvent[] | null }) {
  const [open, setOpen] = useState<string | null>(null);
  const people = signInsByPerson(events ?? []);
  return (
    <section className="pa-admin-panel">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Sign-Ins</h2>
      </div>
      {events === null && (
        <NotLoaded
          loading="Loading the sign-ins…"
          failed={failed}
          failure="The sign-ins could not be loaded."
          onRetry={refresh}
        />
      )}
      {events !== null && people.length === 0 && (
        <p className="pa-group-empty">Nobody has tried to sign in today.</p>
      )}
      <ul className="pa-admin-signins">
        {people.length > 0 && (
          // Spec 0019 (12) — named columns, as Accounts has.
          <li className="pa-admin-list-head pa-admin-signin-line">
            <span>Name</span>
            <span>Result</span>
            <span>Details</span>
            <span>Last attempt</span>
            <span>Address</span>
          </li>
        )}
        {people.map((person) => {
          // Red only for a name that never got in; a typo now and then on a
          // real account is said in the line, in red, not as its result.
          const trouble = person.signedIn === 0;
          const good = person.signedIn ? counted(person.signedIn, "sign-in") : "";
          const bad = [
            person.failed ? `${person.failed} failed` : null,
            person.throttled ? `${person.throttled} made to wait (too many tries)` : null,
          ].filter(Boolean);
          const expanded = open === person.email;
          const result = trouble
            ? KIND_WORDS[person.failed ? "FAILED" : "THROTTLED"]
            : KIND_WORDS.SIGNED_IN;
          return (
            <li
              key={person.email}
              className={`pa-admin-signin${trouble ? " pa-admin-signin-trouble" : ""}`}
            >
              <button
                type="button"
                className="pa-admin-signin-line"
                onClick={() => setOpen(expanded ? null : person.email)}
              >
                <span className="pa-admin-signin-who">
                  {person.known && person.displayName ? (
                    person.displayName
                  ) : person.known ? (
                    person.email
                  ) : (
                    <span className="pa-admin-signin-typed">
                      typed “{person.email}” · no such account
                    </span>
                  )}
                </span>
                <span>
                  <span className={toneClass(trouble ? "bad" : "ok")}>{result}</span>
                </span>
                <span className="pa-admin-signin-detail">
                  {good}
                  {good && bad.length > 0 && " · "}
                  {bad.length > 0 && <span className="pa-admin-signin-bad">{bad.join(" · ")}</span>}
                </span>
                <span className="pa-admin-account-meta">{clock(person.last)}</span>
                <span className="pa-admin-account-meta">
                  {person.addresses.length === 1
                    ? person.addresses[0]
                    : person.addresses.length === 0
                      ? "address unknown"
                      : `${person.addresses.length} addresses`}
                </span>
              </button>
              {expanded && (
                <ul className="pa-admin-signin-attempts">
                  {person.lines.map((line) => (
                    <li key={`${line.at}-${line.kind}-${line.address ?? ""}`}>
                      <span>{clock(line.at)}</span>
                      <span>{KIND_WORDS[line.kind]}</span>
                      <span>{line.count > 1 ? `${line.count} attempts` : ""}</span>
                      <span>{line.address ?? "address unknown"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
