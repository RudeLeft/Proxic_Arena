import { useEffect, useRef } from "react";
import { useAuth } from "./AuthContext";

/** How long a "Signing you out" message shows before the sign-out. */
const SIGN_OUT_AFTER_MS = 1200;

/**
 * Sign out once the message has shown; not once the page is left.
 * The server has ended the session already.
 */
export function useSignOutSoon(): () => void {
  const { signOut } = useAuth();
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return () => {
    timer.current = window.setTimeout(() => void signOut("ended"), SIGN_OUT_AFTER_MS);
  };
}
