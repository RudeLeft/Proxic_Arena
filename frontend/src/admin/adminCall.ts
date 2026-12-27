// Asking the server for the Admin page (PHASE_07 §7.67, Amendment 9): one
// read, and one action. The server decides who may do any of this, every time
// (§3.19). Its own small file because the header's red dot (cardList.ts,
// pictureCopy.ts) reads on every page, where the Admin page's other files are
// not loaded.

import { NETWORK_FAILURE, apiFetch, heard } from "../account/auth";

type Body = Record<string, unknown>;

/** What an action answered, or why not, in words to show. */
export type Answer<T> = { ok: true; value: T } | { ok: false; message: string };

export const str = (v: unknown) => (typeof v === "string" ? v : null);
export const num = (v: unknown) => (typeof v === "number" ? v : null);

/** Read [path]; null when it could not be read. */
export async function adminRead<T>(
  path: string,
  pick: (body: Body) => T,
  fetchFn: typeof fetch,
): Promise<T | null> {
  try {
    const response = heard(await fetchFn(path, { credentials: "same-origin" }));
    return response.ok ? pick((await response.json()) as Body) : null;
  } catch {
    return null;
  }
}

/**
 * Do one thing. A refusal is said in the server's own words: it knows whether
 * this was the last administrator, a taken email or name, or a weak password.
 */
export async function adminAct<T>(
  path: string,
  method: "POST" | "PUT" | "DELETE",
  body: unknown,
  pick: (answer: Body) => T | null,
  fetchFn: typeof fetch,
  /** What an answer with no body stands for; without it, one is a failure. */
  empty: T | null = null,
): Promise<Answer<T>> {
  let response: Response;
  try {
    response = await apiFetch(
      path,
      {
        method,
        ...(body === undefined
          ? {}
          : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      },
      fetchFn,
    );
  } catch {
    return { ok: false, message: NETWORK_FAILURE.detail };
  }
  const answer = (await response.json().catch(() => null)) as Body | null;
  const value = response.ok ? (answer ? pick(answer) : empty) : null;
  return value === null
    ? { ok: false, message: str(answer?.["detail"]) ?? "That did not work." }
    : { ok: true, value };
}
