// The browser half of the message envelope's version.
//
// This file and the Kotlin `Protocol.kt` agree on the
// version, and `protocol.test.ts` reads the SAME fixtures the Kotlin suite
// parses. The connections check the version of every frame here.

/** A mismatch fails loudly; it is never interpreted. */
export const PROTOCOL_VERSION = 1;

/**
 * A frame from a server that speaks
 * another protocol version -- the page was opened before an update. The
 * game and Lobby connections act on no such frame; the page asks for a
 * reload instead (updateReload.ts `serverIsNewer`).
 */
export function otherProtocol(message: Record<string, unknown>): boolean {
  const version = message["protocolVersion"];
  return typeof version === "number" && version !== PROTOCOL_VERSION;
}
