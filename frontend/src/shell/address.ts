// A page's address as every part of the frame compares it: the header, the
// notices and the tab title.

/** [pathname] without the slash at its end: "/play/" is the Lobby, as "/play" is. */
export function pageAddress(pathname: string): string {
  return pathname.replace(/\/+$/, "");
}
