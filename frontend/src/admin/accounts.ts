// The Admin page's accounts: the list, what can be done to one, and its Last seen words.

import { primedFetch } from "../early/firstReads";
import { agoText } from "../lobby/lobbyView";
import { learnAvatars } from "../ui/knownAvatars";
import { act } from "./adminAction";
import { adminRead } from "./adminCall";

export interface AdminAccount {
  userId: string;
  displayName: string;
  role: "ADMIN" | "PLAYER";
  status: "ACTIVE" | "DISABLED";
  sessions: number;
  lastSignInAt: string | null;
  /** The only active administrator: the page offers no Disable and no Make player. */
  lastAdmin: boolean;
  /**
   * Where a password reset goes; what the account
   * signs in with.
   */
  email: string;
  /** An active account's avatar name; absent for the default (and for a disabled one). */
  avatar?: string | null;
  /** The last time they were on the site (latest session activity or sign-in). */
  lastSeenAt?: string | null;
}

export const fetchAccounts = (fetchFn: typeof fetch = primedFetch) =>
  adminRead(
    "/api/admin/accounts",
    (b) => {
      const accounts = (b["accounts"] as AdminAccount[]) ?? [];
      // Their faces before the lobby's list; only the accounts it lists.
      learnAvatars(
        accounts.filter((a) => a.status === "ACTIVE").map((a) => [a.userId, a.avatar] as const),
      );
      return accounts;
    },
    fetchFn,
  );

export const setStatus = (
  userId: string,
  status: "ACTIVE" | "DISABLED",
  fetchFn: typeof fetch = fetch,
) => act(`/api/admin/accounts/${userId}/status`, "PUT", { status }, fetchFn);

export const setRole = (userId: string, role: "ADMIN" | "PLAYER", fetchFn: typeof fetch = fetch) =>
  act(`/api/admin/accounts/${userId}/role`, "PUT", { role }, fetchFn);

/** Arena emails the player a link; nobody here sees it or a password. */
export const sendPasswordReset = (userId: string, fetchFn: typeof fetch = fetch) =>
  act(`/api/admin/accounts/${userId}/password-reset`, "POST", undefined, fetchFn);

export const setAccountEmail = (userId: string, email: string, fetchFn: typeof fetch = fetch) =>
  act(`/api/admin/accounts/${userId}/email`, "PUT", { email }, fetchFn);

/** A player's display name. */
export const setDisplayName = (
  userId: string,
  displayName: string,
  fetchFn: typeof fetch = fetch,
) => act(`/api/admin/accounts/${userId}/display-name`, "PUT", { displayName }, fetchFn);

export const signOutEverywhere = (userId: string, fetchFn: typeof fetch = fetch) =>
  act(`/api/admin/accounts/${userId}/sign-out`, "POST", undefined, fetchFn);

/**
 * The Accounts list's Last seen column: "Online", "Away for
 * 7 minutes", "Last seen yesterday", "Last seen 18 days ago", or "Never
 * signed in". Offline, it is the last time they were on the site, never
 * just their last password sign-in (that read "Signed in 450h ago").
 */
export function lastSeenText(
  account: Pick<AdminAccount, "lastSeenAt" | "lastSignInAt">,
  presence: { kind: "online" | "away" | "offline"; label: string },
  now: number,
): string {
  if (presence.kind === "online") return "Online";
  if (presence.kind === "away") return presence.label;
  const seen = account.lastSeenAt ?? account.lastSignInAt;
  return seen ? `Last seen ${agoText(seen, now)}` : "Never signed in";
}
