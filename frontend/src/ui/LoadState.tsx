// What a page says while something it reads is on its way, and when it could
// not be read -- spec 0240 (the third deep dive: Admin said "No rooms are
// open." and "0" when the server had not answered).
//
// One piece for every list and box: what is loading says so, what failed says
// so and offers "Try again", and "none" is said only of an answer that came.

import { useCallback, useEffect, useRef, useState } from "react";

/** "Your decks could not be loaded." and Try again (spec 0008's line, everywhere). */
export function LoadFailed({
  text,
  onRetry,
}: {
  text: string;
  onRetry: () => Promise<unknown> | void;
}) {
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const again = async () => {
    // Not `disabled`: that would drop the keyboard's focus from the button.
    if (busy) return;
    setBusy(true);
    await onRetry();
    if (alive.current) setBusy(false);
  };
  return (
    <div className="pa-load-failed">
      <span>{text}</span>
      <button type="button" className="pa-btn pa-btn-sm" onClick={() => void again()}>
        Try Again
      </button>
    </div>
  );
}

/** A list or box with no answer yet: on its way, or failed. Draw it only while there is nothing to show. */
export function NotLoaded({
  loading,
  failed,
  failure,
  onRetry,
}: {
  /** "Loading the rooms…" */
  loading: string;
  failed: boolean;
  /** "The rooms could not be loaded." */
  failure: string;
  onRetry: () => Promise<unknown> | void;
}) {
  return failed ? (
    <LoadFailed text={failure} onRetry={onRetry} />
  ) : (
    <p className="pa-group-empty">{loading}</p>
  );
}

/**
 * Read once when the box opens, and again on `again`. [read] answers null
 * when it failed; [take] gets every answer. `failed` is the latest read's.
 * An answer that lands after the box has gone, after a later read began, or
 * after `drop` (an action's own answer is newer) is dropped.
 */
export function useRead<T>(
  read: () => Promise<T | null>,
  take: (value: T) => void,
): { failed: boolean; again: () => Promise<void>; drop: () => void } {
  const [failed, setFailed] = useState(false);
  const latest = useRef({ read, take });
  latest.current = { read, take };
  const number = useRef(0);
  const drop = useCallback(() => {
    number.current += 1;
  }, []);
  const again = useCallback(async () => {
    const mine = (number.current += 1);
    const value = await latest.current.read();
    if (mine !== number.current) return;
    setFailed(value === null);
    if (value !== null) latest.current.take(value);
  }, []);
  useEffect(() => {
    void again();
    return drop;
  }, [again, drop]);
  return { failed, again, drop };
}

/**
 * `useRead`, and again every [everyMs] while the browser tab is seen, and at
 * once on coming back to it. A read still under way is waited for.
 */
export function usePolled<T>(
  read: () => Promise<T | null>,
  take: (value: T) => void,
  everyMs: number,
): ReturnType<typeof useRead> {
  const underWay = useRef(0);
  const reading = useRead(async () => {
    underWay.current += 1;
    const value = await read();
    underWay.current -= 1;
    return value;
  }, take);
  const { again } = reading;
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden && underWay.current === 0) void again();
    }, everyMs);
    const shown = () => {
      if (!document.hidden) void again();
    };
    document.addEventListener("visibilitychange", shown);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", shown);
    };
  }, [again, everyMs]);
  return reading;
}
