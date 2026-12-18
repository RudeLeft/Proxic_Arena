// Linked computers — spec 0021.
//
// The Account page makes a one-time code; the Deck Builder, on the
// player's computer, trades it for a device token that can download the
// deck rules and nothing else. This page only ever sees the code and the
// list: the token goes straight to the Deck Builder and never here.

import { gameDate, gameTime } from "./dates";
import { apiFetch } from "./auth";

export interface DeviceCode {
  code: string;
  expiresAt: string;
}

export interface LinkedDevice {
  deviceId: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

/** The reply, or null when the server did not answer (spec 0240: no reply is said, not thrown). */
async function ask(
  path: string,
  method: "GET" | "POST" | "DELETE",
  fetchFn: typeof fetch,
): Promise<Response | null> {
  try {
    const response = await apiFetch(path, { method }, fetchFn);
    return response.ok ? response : null;
  } catch {
    return null;
  }
}

/** A fresh code, or null when the server would not make one. */
export async function makeDeviceCode(fetchFn: typeof fetch = fetch): Promise<DeviceCode | null> {
  const response = await ask("/api/auth/device-codes", "POST", fetchFn);
  if (!response) return null;
  return (await response.json()) as DeviceCode;
}

/** Your linked computers, newest first; null when the list could not be read. */
export async function listDevices(fetchFn: typeof fetch = fetch): Promise<LinkedDevice[] | null> {
  const response = await ask("/api/auth/devices", "GET", fetchFn);
  if (!response) return null;
  const body = (await response.json()) as { devices: LinkedDevice[] };
  return body.devices;
}

/** Remove one computer; it stops working at once. */
export async function removeDevice(
  deviceId: string,
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  return (
    (await ask(`/api/auth/devices/${encodeURIComponent(deviceId)}`, "DELETE", fetchFn)) !== null
  );
}

/** "Oct 27" this year, "Oct 27, 2025" otherwise. */
export function shortDate(iso: string, now: Date = new Date()): string {
  return gameDate(iso, { now });
}

/** The time a code stops working, as a clock reads it ("7:42 PM"). */
export function clockTime(iso: string): string {
  return gameTime(iso);
}
