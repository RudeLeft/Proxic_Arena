// The lobby connection opened beside "who am I" (early.ts), kept until the
// shell takes it.

import { copy, TAKE_WITHIN_MS } from "./replay";

/** The address the lobby connection uses (shell/LobbyConnection.tsx). */
export function lobbyUrl(): string {
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  return `${scheme}://${location.host}/ws/user`;
}

interface Early {
  real: WebSocket;
  /** What it said before the shell took it, in order. */
  past: Event[];
  /** Once taken: where each new event goes. */
  forward: ((event: Event) => void) | null;
  timer: ReturnType<typeof setTimeout>;
}

let early: Early | null = null;

/** [untaken] runs when nobody has taken it in time: it ends every early start. */
export function openEarlySocket(untaken: () => void): void {
  if (early) return;
  let real: WebSocket;
  try {
    real = new WebSocket(lobbyUrl());
  } catch {
    return; // the shell opens its own, as before
  }
  const started: Early = {
    real,
    past: [],
    forward: null,
    // Nobody took it (the page never reached the shell): let it go.
    timer: setTimeout(() => {
      if (early === started) untaken();
    }, TAKE_WITHIN_MS),
  };
  for (const type of ["open", "message", "close", "error"])
    real.addEventListener(type, (event) => {
      if (started.forward) started.forward(event);
      else started.past.push(event);
    });
  early = started;
}

/** The early lobby connection closed, if nobody has taken it. */
export function endEarlySocket(): void {
  const socket = early;
  early = null;
  if (socket) {
    clearTimeout(socket.timer);
    try {
      socket.real.close();
    } catch {
      /* already closed */
    }
  }
}

/** The early connection as the shell sees it: its past replayed, then live. */
class Taken extends EventTarget {
  constructor(private readonly real: WebSocket) {
    super();
  }
  get readyState(): number {
    return this.real.readyState;
  }
  get url(): string {
    return this.real.url;
  }
  send(data: string): void {
    this.real.send(data);
  }
  close(code?: number, reason?: string): void {
    this.real.close(code, reason);
  }
}

/**
 * The lobby connection opened beside "who am I", for the shell to use as its
 * first (lobby/connection.ts `connectLobby`): null when there is none for [url]. What it
 * said already is replayed once the caller's listeners are on (a microtask
 * later), then everything is passed on as it comes.
 */
export function takeEarlySocket(url: string): WebSocket | null {
  const taken = early;
  if (!taken) return null;
  early = null;
  clearTimeout(taken.timer);
  if (taken.real.url !== url) {
    taken.real.close();
    return null;
  }
  const target = new Taken(taken.real);
  let live = false;
  taken.forward = (event) => {
    if (live) target.dispatchEvent(copy(event));
    else taken.past.push(event);
  };
  queueMicrotask(() => {
    for (const event of taken.past) target.dispatchEvent(copy(event));
    taken.past.length = 0;
    live = true;
  });
  return target as unknown as WebSocket;
}
