// Tests only: a stand-in for the browser's connection to the server.

/** A socket that tells both its listeners and its `on*` handlers, as a browser's does. */
export class FakeSocket extends EventTarget {
  static made: FakeSocket[] = [];
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readyState = 0;
  /** This side closed it. */
  closed = false;
  sent: string[] = [];
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  constructor(readonly url: string) {
    super();
    FakeSocket.made.push(this);
  }
  send(data: string) {
    this.sent.push(data);
  }
  close(code = 1000) {
    this.closed = true;
    this.dropped(code);
  }
  private tell(event: Event) {
    this.dispatchEvent(event);
    const handler = this[`on${event.type}` as "onopen"];
    handler?.(event);
  }
  opened() {
    this.readyState = 1;
    this.tell(new Event("open"));
  }
  says(message: Record<string, unknown>) {
    this.tell(new MessageEvent("message", { data: JSON.stringify(message) }));
  }
  dropped(code = 1006) {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.tell(new CloseEvent("close", { code }));
  }
}

/** Alice's board as the server sends it, at a revision. */
export const boardAt = (stateRevision: number, over: Record<string, unknown> = {}) => ({
  stateRevision,
  gameEpoch: 1,
  turn: 3,
  phase: "MAIN1",
  activeSeat: 2,
  seat: 1,
  players: [
    { seat: 1, name: "Alice", life: 20, handCount: 0, libraryCount: 40, graveyardCount: 0 },
    { seat: 2, name: "Bob", life: 20, handCount: 0, libraryCount: 40, graveyardCount: 0 },
  ],
  battlefield: [],
  hand: [],
  otherHands: [],
  graveyard: [],
  exile: [],
  stack: [],
  casting: [],
  ...over,
});

/** The session's cookie, by which a page knows somebody is signed in here. */
export const hint = (on: boolean) => {
  document.cookie = on
    ? "proxicarena_csrf=token; path=/"
    : "proxicarena_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
};
