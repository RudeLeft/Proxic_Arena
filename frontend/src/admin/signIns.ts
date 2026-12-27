// The Admin page's sign-ins: the attempts read, and grouped by person.

import { primedFetch } from "../early/firstReads";
import { adminRead } from "./adminCall";

export interface SignInEvent {
  at: string;
  kind: "SIGNED_IN" | "FAILED" | "THROTTLED";
  /** Spec 0154 — the email used or tried. */
  email: string;
  known: boolean;
  address: string | null;
  /** Spec 0139 (review #19) — the account's own name when the name matched one. */
  displayName?: string | null;
}

/** Several attempts in a row, read as one line ("3 attempts"). */
interface SignInLine extends SignInEvent {
  count: number;
}

export const fetchSignIns = (fetchFn: typeof fetch = primedFetch) =>
  adminRead("/api/admin/sign-ins", (b) => (b["events"] as SignInEvent[]) ?? [], fetchFn);

/**
 * Consecutive attempts of the same kind, on the same name, from the
 * same address read as one line with a count — a brute-force run is
 * one fact, not forty rows. Newest first, as the server sends them.
 */
export function groupSignIns(events: SignInEvent[]): SignInLine[] {
  const lines: SignInLine[] = [];
  for (const event of events) {
    const last = lines[lines.length - 1];
    if (
      last &&
      last.kind === event.kind &&
      last.email === event.email &&
      last.address === event.address
    ) {
      last.count += 1;
    } else {
      lines.push({ ...event, count: 1 });
    }
  }
  return lines;
}

/** One person's sign-ins in the last day, newest first. */
interface SignInPerson {
  /** Spec 0154 — the email tried (where the username was). */
  email: string;
  /** Spec 0139 — the account's own name, when the name tried matched one. */
  displayName: string | null;
  known: boolean;
  signedIn: number;
  failed: number;
  throttled: number;
  last: string;
  addresses: string[];
  lines: SignInLine[];
}

/** Sign-ins grouped by the name tried (spec 0010): a person, not forty rows. */
export function signInsByPerson(events: SignInEvent[]): SignInPerson[] {
  const people = new Map<string, SignInPerson>();
  for (const event of events) {
    const key = event.email.toLowerCase();
    let person = people.get(key);
    if (!person) {
      person = {
        email: event.email,
        displayName: event.displayName ?? null,
        known: event.known,
        signedIn: 0,
        failed: 0,
        throttled: 0,
        last: event.at,
        addresses: [],
        lines: [],
      };
      people.set(key, person);
    }
    if (event.kind === "SIGNED_IN") person.signedIn += 1;
    else if (event.kind === "FAILED") person.failed += 1;
    else person.throttled += 1;
    if (Date.parse(event.at) > Date.parse(person.last)) person.last = event.at;
    if (event.address && !person.addresses.includes(event.address))
      person.addresses.push(event.address);
  }
  for (const person of people.values()) {
    person.lines = groupSignIns(
      events.filter((e) => e.email.toLowerCase() === person.email.toLowerCase()),
    );
  }
  // Names that never got in first (someone guessing), then the most recent.
  return [...people.values()].sort(
    (a, b) =>
      Number(b.signedIn === 0) - Number(a.signedIn === 0) ||
      Date.parse(b.last) - Date.parse(a.last),
  );
}
