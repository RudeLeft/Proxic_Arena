// Owner, 2026-12-06 ("App first, then browser"): the Discord buttons (JOIN
// LOBBY VOICE CHAT, JOIN ROOM VOICE CHAT, the game menu's Join voice) open
// the Discord desktop app when it is installed, and the same channel in the
// browser when it is not.
//
// Discord's app answers its own discord:// links. A page cannot ask whether
// the app is installed, so the click tries the app and watches the page: if
// the window loses focus or is hidden within FALLBACK_MS, the app took it;
// if not, the channel opens in a new browser tab, as before this change. The
// link's href stays the https address, so a middle click, "Copy link" or a
// browser with no app all still work.

import type { MouseEvent } from "react";

/** How long the app has to take the click before the browser tab opens. */
export const FALLBACK_MS = 2000;

const CHANNEL = /^https:\/\/discord\.com\/channels\/(\d+)\/(\d+)$/;

/** discord.com/channels/{server}/{channel} as the app's own link; null for anything else. */
export function discordAppUrl(webUrl: string): string | null {
  const match = CHANNEL.exec(webUrl);
  return match ? `discord://-/channels/${match[1]}/${match[2]}` : null;
}

/** What the click needs from the page (the real window, or a stand-in in a test). */
export interface DiscordWindow {
  goTo(url: string): void;
  openTab(url: string): void;
  /** Calls back once if the page loses focus or is hidden; returns a stop. */
  onLeave(callback: () => void): () => void;
  later(callback: () => void, ms: number): void;
}

/** Try the app; open the browser tab only if the app did not take the click. */
export function openInDiscord(webUrl: string, page: DiscordWindow): void {
  const app = discordAppUrl(webUrl);
  if (!app) {
    page.openTab(webUrl);
    return;
  }
  let taken = false;
  const stop = page.onLeave(() => {
    taken = true;
  });
  page.goTo(app);
  page.later(() => {
    stop();
    if (!taken) page.openTab(webUrl);
  }, FALLBACK_MS);
}

function realWindow(): DiscordWindow {
  return {
    goTo: (url) => {
      window.location.href = url;
    },
    openTab: (url) => {
      window.open(url, "_blank", "noopener,noreferrer");
    },
    onLeave: (callback) => {
      const blur = () => callback();
      const hidden = () => {
        if (document.visibilityState === "hidden") callback();
      };
      window.addEventListener("blur", blur);
      document.addEventListener("visibilitychange", hidden);
      return () => {
        window.removeEventListener("blur", blur);
        document.removeEventListener("visibilitychange", hidden);
      };
    },
    later: (callback, ms) => {
      window.setTimeout(callback, ms);
    },
  };
}

/** A link's onClick: a plain left click tries the app; any other click keeps the link's own way. */
export function discordClick(webUrl: string, then?: () => void) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    openInDiscord(webUrl, realWindow());
    then?.();
  };
}
