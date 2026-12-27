// The browser half of the Phase 1 infrastructure protocol.
//
// PHASE_01 1.31-1.33. This file and the Kotlin `Protocol.kt` agree on the
// version, and `protocol.test.ts` reads the SAME fixtures the Kotlin suite
// parses. Spec 0260 item 9: the connections check the version of every
// frame here; the envelope parser only tests called is gone.

/** PHASE_01 1.32. A mismatch fails loudly; it is never interpreted. */
export const PROTOCOL_VERSION = 1;

/**
 * Spec 0260 item 9 (deep dive 5, D1): a frame from a server that speaks
 * another protocol version -- the page was opened before an update. The
 * game and Lobby connections act on no such frame; the page asks for a
 * reload instead (updateReload.ts `serverIsNewer`).
 */
export function otherProtocol(message: Record<string, unknown>): boolean {
  const version = message["protocolVersion"];
  return typeof version === "number" && version !== PROTOCOL_VERSION;
}
