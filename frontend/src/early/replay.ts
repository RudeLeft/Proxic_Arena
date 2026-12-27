// What the two early connections share: how long each waits to be taken, and
// the copy of an event that is replayed to whoever took it.

/** How long an early connection may wait to be taken. */
export const TAKE_WITHIN_MS = 30_000;

/** The same event, fresh, for a second target. */
export function copy(event: Event): Event {
  if (event.type === "message")
    return new MessageEvent("message", { data: (event as MessageEvent).data as unknown });
  if (event.type === "close") {
    const closed = event as CloseEvent;
    return new CloseEvent("close", {
      code: closed.code,
      reason: closed.reason,
      wasClean: closed.wasClean,
    });
  }
  return new Event(event.type);
}
