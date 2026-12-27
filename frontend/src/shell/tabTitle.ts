// The browser tab's title: the open page first, then the app (spec 0244,
// Phase 12 Decision 107 S3: "Deck Depot - Proxic Arena"), with a count of what
// is waiting in front: unread lobby chat (spec 0013) and questions (spec
// 0050). Each source sets its own count; the title shows the sum.

import { pageAddress } from "./address";

const APP = "Proxic Arena";
const counts = new Map<string, number>();
let page: string | null = null;

/** Each page's name, as its header link or its title says it. */
const PAGES: Record<string, string> = {
  "/login": "Sign In",
  "/join": "Create Your Account",
  "/reset": "Choose a New Password",
  "/confirm-email": "Confirm Your Email",
  "/play": "Lobby",
  "/hall": "Hall of Champions",
  "/decks": "Deck Depot",
  "/deck-builder": "Deck Builder",
  "/account": "Account",
  "/admin": "Admin",
  "/game": "Your Game",
};

/** The name of the page at [pathname]; null for one that has none. */
export function pageTitleOf(pathname: string): string | null {
  const at = pageAddress(pathname);
  return PAGES[at] ?? (at.startsWith("/watch/") ? "Watching a Game" : null);
}

function draw(): void {
  const total = [...counts.values()].reduce((sum, n) => sum + n, 0);
  const name = page ? [page, APP].join(" - ") : APP;
  document.title = total > 0 ? `(${total}) ${name}` : name;
}

export function setTitlePage(name: string | null): void {
  page = name;
  draw();
}

export function setTitleCount(source: string, count: number): void {
  counts.set(source, count);
  draw();
}
