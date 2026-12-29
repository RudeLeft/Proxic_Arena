// Authentication client.
//
// UI-free on purpose, like status.ts and decks.ts: the rules worth
// testing, such as "what happens when a session expires", should be
// checkable without a browser.
//
// Nothing here stores a token. The session lives in an
// HttpOnly cookie the page cannot read, and the only authentication
// state the app holds is "who the server says I am", refetched from
// the server rather than remembered.

import { learnAvatars } from "../ui/knownAvatars";

export interface AuthUser {
  userId: string;
  /** Your own email, what you sign in with (only ever your own). */
  email?: string | null;
  displayName: string;
  role: string;
  /** Your avatar's name ("avatar-07"); absent for the default picture. */
  avatar?: string | null;
}

/** Loading is a real state, not "unauthenticated yet". */
export type AuthState =
  | { status: "loading" }
  | { status: "authenticated"; user: AuthUser }
  /** `unanswered`: the server did not say so; it could not be asked. */
  | { status: "anonymous"; reason?: "expired"; unanswered?: true };

export interface LoginFailure {
  errorCode: string;
  detail: string;
}

/** A request that never reached the server, as every page says it. */
export const NETWORK_FAILURE: LoginFailure = {
  errorCode: "NETWORK",
  detail: "The server could not be reached.",
};

/**
 * The CSRF token, from the cookie the server left readable: `__Host-` on the
 * live site, the plain name on a local stack (plain HTTP).
 */
export function csrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)(?:__Host-)?proxicarena_csrf=([^;]+)/);
  return match?.[1] ?? null;
}

/**
 * Fetch, with the CSRF header attached to mutating requests.
 *
 * Every call in the app should go through this: a request that
 * forgets the header gets a 403 that looks like a permissions bug
 * and is really a missing header.
 */
export async function apiFetch(
  input: string,
  init: RequestInit = {},
  fetchFn: typeof fetch = fetch,
): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const token = csrfToken();
    if (token) headers.set("X-CSRF-Token", token);
  }
  return heard(await fetchFn(input, { ...init, headers, credentials: "same-origin" }));
}

/** POST [body] as JSON; null when the server did not answer. */
export async function postJson(path: string, body: unknown): Promise<Response | null> {
  try {
    return await apiFetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return null;
  }
}

/**
 * Told when any API answers 401 (the session ended) or 403 (the role may
 * have been taken away).
 */
const refusedTo = new Set<(status: number) => void>();

/** Hear every 401 and 403; returns how to stop. */
export function onRefused(listener: (status: number) => void): () => void {
  refusedTo.add(listener);
  return () => refusedTo.delete(listener);
}

/** [response], having told the page when it says nobody is signed in, or that this is not yours. */
export function heard(response: Response): Response {
  if (isSessionExpired(response) || response.status === 403)
    for (const tell of [...refusedTo]) tell(response.status);
  return response;
}

/** Authoritative state, asked of the server. */
export async function fetchAuthState(fetchFn: typeof fetch = fetch): Promise<AuthState> {
  try {
    const response = await fetchFn("/api/auth/me", { credentials: "same-origin" });
    // 204: not signed in -- the server tells a stranger nothing more
    // (the owner's choice).
    //
    // With the CSRF cookie still here, somebody WAS signed in and
    // the session has ended since: signing out takes both cookies away
    // (AUTHENTICATION.md "Cookies"). Sign in then says why.
    if (response.status === 204 && csrfToken() !== null)
      return { status: "anonymous", reason: "expired" };
    if (response.status === 204) return { status: "anonymous" };
    if (!response.ok) return { status: "anonymous", unanswered: true };
    const body = (await response.json()) as { authenticated: boolean; user?: AuthUser };
    if (!body.authenticated || !body.user) return { status: "anonymous" };
    learnAvatars([[body.user.userId, body.user.avatar]]);
    return { status: "authenticated", user: body.user };
  } catch {
    // The server being unreachable is not the same as being signed
    // out, but the page can do nothing either way, and claiming to
    // be signed in without a server would be worse.
    return { status: "anonymous", unanswered: true };
  }
}

export async function login(
  email: string,
  password: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ ok: true; user: AuthUser } | { ok: false; failure: LoginFailure }> {
  let response: Response;
  try {
    response = await fetchFn("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ email, password }),
    });
  } catch {
    return {
      ok: false,
      failure: NETWORK_FAILURE,
    };
  }

  if (response.ok) {
    const body = (await response.json()) as { user: AuthUser };
    learnAvatars([[body.user.userId, body.user.avatar]]);
    return { ok: true, user: body.user };
  }

  const payload = (await response.json().catch(() => null)) as {
    errorCode?: string;
    detail?: string;
  } | null;

  // The wrong-password words only for a 401. Any other
  // reply without a sentence (a 500, a proxy's error page) is a fault on
  // our side, never the player's password.
  const refused = response.status === 401;
  const failure: LoginFailure = {
    errorCode: payload?.errorCode ?? (refused ? "INVALID_CREDENTIALS" : "SIGN_IN_FAILED"),
    // The server's own sentence. Never "no such user" — the server
    // does not say that, and the page must not invent it.
    detail:
      payload?.detail ??
      (refused
        ? "The email or password you entered is incorrect."
        : "Signing in didn't work just now. Try again in a moment."),
  };
  return { ok: false, failure };
}

/**
 * Sign out of this browser. True when nobody is signed in here any more (a
 * 401 is that too); false when it did not work, and they still are.
 */
export async function logout(fetchFn: typeof fetch = fetch): Promise<boolean> {
  try {
    const response = await apiFetch("/api/auth/logout", { method: "POST" }, fetchFn);
    return response.ok || isSessionExpired(response);
  } catch {
    return false;
  }
}

/**
 * End every session, on every device, including this one.
 *
 * Null when it failed: the sessions elsewhere are still live, and the
 * caller says so.
 */
export async function logoutEverywhere(fetchFn: typeof fetch = fetch): Promise<number | null> {
  try {
    const response = await apiFetch("/api/auth/logout-all", { method: "POST" }, fetchFn);
    if (!response.ok) return null;
    const body = (await response.json()) as { revokedSessions?: number };
    return body.revokedSessions ?? 0;
  } catch {
    return null;
  }
}

/**
 * Did this response mean the session ended?
 *
 * A 401 from any API call means the session expired or was revoked
 * while the page was open. The page clears its state and sends the
 * person to login with a message, rather than showing an error that
 * looks like the feature is broken.
 */
export function isSessionExpired(response: Response): boolean {
  return response.status === 401;
}
