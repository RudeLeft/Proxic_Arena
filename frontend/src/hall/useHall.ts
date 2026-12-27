import { useEffect, useRef } from "react";
import { fetchHall } from "./hall";
import { HALL_KEY, useKept } from "../early/kept";
import type { LobbyState } from "../lobby/state";
import { useLobbyConnection } from "../shell/LobbyConnection";

/** The standings that stood when the kept Hall was read: later ones mean it is out of date. */
let readWith: LobbyState["standings"] = null;

/**
 * The Hall, kept for the tab: drawn at once on a revisit, and read again behind
 * it. An open page reads it again whenever the server sends new standings (a
 * game ended, a season ended, the Belt passed on). The first standings after
 * joining are those the Hall was just read with, so they ask nothing.
 * [onlyIfNew]: a visit reads only when no Hall is kept or newer standings came.
 */
export function useHall(me: string | null, { onlyIfNew = false }: { onlyIfNew?: boolean } = {}) {
  const { standings } = useLobbyConnection().lobby;
  const latest = useRef(standings);
  latest.current = standings;
  const read = async () => {
    const at = latest.current;
    const hall = await fetchHall();
    if (hall) readWith = at ?? latest.current;
    return hall;
  };
  const kept = useKept(me, HALL_KEY, read, {
    onlyIfMissing: onlyIfNew && (readWith === null || readWith === standings),
  });
  const { refresh } = kept;
  const seen = useRef(standings);
  useEffect(() => {
    const before = seen.current;
    if (before === standings) return;
    seen.current = standings;
    if (before === null) readWith ??= standings;
    else void refresh();
  }, [standings, refresh]);
  return kept;
}
