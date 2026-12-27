// Asking the server for a change to a room or a game, and reading its answer or
// its refusal.

import { apiFetch, NETWORK_FAILURE } from "../account/auth";
import { asFilled } from "../base/read";

export interface RoomFailure {
  errorCode: string;
  detail: string;
  /** §5.101 — present on SETUP_NOT_READY. Who, never why. */
  seats?: { userId: string; needsAttention: boolean }[];
}

/** Ask, and read the answer: its body, or why not ([fallback] when the server gave no words). */
export async function call(
  path: string,
  init: RequestInit,
  fetchFn: typeof fetch,
  fallback = "That did not work.",
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; failure: RoomFailure }> {
  const response = await apiFetch(path, init, fetchFn).catch(() => null);
  if (!response) return { ok: false, failure: NETWORK_FAILURE };
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (response.ok) return { ok: true, body };
  return {
    ok: false,
    failure: {
      errorCode: asFilled(body["errorCode"]) ?? "REQUEST_FAILED",
      detail: asFilled(body["detail"]) ?? fallback,
      ...(Array.isArray(body["seats"])
        ? { seats: body["seats"] as { userId: string; needsAttention: boolean }[] }
        : {}),
    },
  };
}

export const MALFORMED: RoomFailure = {
  errorCode: "MALFORMED_RESPONSE",
  detail: "The server's answer made no sense.",
};

export const JSON_HEADERS = { "Content-Type": "application/json" };
