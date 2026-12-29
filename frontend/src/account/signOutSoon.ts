import { useEffect, useRef } from "react";
import { useAuth } from "./AuthContext";

/** How long a "Signing you out" message shows before the sign-out. */
const SIGN_OUT_AFTER_MS = 1200;

/**
 * Sign out once the message has shown, or at once when the page is left before that.
 * The server has ended the session already.
 */
export function useSignOutSoon(): () => void {
  const { signOut } = useAuth();
  const timer = useRef<number | undefined>(undefined);
  const now = useRef<() => void>(() => {});
  now.current = () => {
    timer.current = undefined;
    void signOut("ended");
  };
  useEffect(
    () => () => {
      if (timer.current === undefined) return;
      window.clearTimeout(timer.current);
      now.current();
    },
    [],
  );
  return () => {
    timer.current = window.setTimeout(() => now.current(), SIGN_OUT_AFTER_MS);
  };
}
