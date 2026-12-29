// Authentication state for the app.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Navigate, useLocation } from "react-router";
import {
  fetchAuthState,
  login as loginRequest,
  logout as logoutRequest,
  logoutEverywhere,
  onRefused,
  type AuthState,
  type AuthUser,
  type LoginFailure,
} from "./auth";
import { forgetAvatars } from "../ui/knownAvatars";
import { forgetKept } from "../early/kept";
import { clearLog } from "../report/reportLog";
import { searchIsOf } from "../base/keptSearchKey";
import { endEarly, startEarly, whoAnswered } from "../early/early";
import { primedFetch } from "../early/firstReads";

interface AuthContextValue {
  state: AuthState;
  /** null on success; the server's refusal otherwise (code AND its sentence). */
  signIn: (email: string, password: string) => Promise<LoginFailure | null>;
  /**
   * Whoever the server has just signed in, by a password, an invitation or a
   * reset link: nothing kept for the last person stays, and the lobby starts.
   */
  signedIn: (user: AuthUser) => void;
  /**
   * False when it did not work: still signed in, and it can be tried again.
   * With a reason the session has ended already, so it always finishes:
   * "expired" and Sign in says so, "ended" and it says nothing.
   */
  signOut: (reason?: "expired" | "ended") => Promise<boolean>;
  /** Sign out everywhere. Returns the count, or null if it failed. */
  signOutEverywhere: () => Promise<number | null>;
  /** Called when any API answers 401 while the page is open. */
  sessionExpired: () => void;
  /** The signed-in player's own details changed (a new display name or email). */
  setUser: (user: AuthUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // "loading" is a real state. Starting as anonymous would
  // flash the login page at someone who is already signed in.
  const [state, setState] = useState<AuthState>({ status: "loading" });
  // Whose clicks the bug-report log holds: somebody else
  // signing in here never sends them.
  const logOf = useRef<string | null>(null);
  useEffect(() => {
    if (state.status !== "authenticated") return;
    logOf.current = state.user.userId;
    searchIsOf(state.user.userId);
  }, [state]);

  useEffect(() => {
    let cancelled = false;
    void fetchAuthState(primedFetch).then((next) => {
      // An administrator's lists now; a stranger drops what the hint started.
      whoAnswered(
        next.status === "authenticated" ? next.user : null,
        location.pathname,
        location.search,
      );
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const signedIn = useCallback((user: AuthUser) => {
    // Whoever signs in starts with nothing kept.
    forgetKept();
    if (logOf.current !== null && logOf.current !== user.userId) clearLog();
    // Signed in, everybody lands in the lobby: its code, data
    // and connection start now, beside the shell's.
    startEarly("/play", { certain: true });
    setState({ status: "authenticated", user });
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const result = await loginRequest(email, password);
      if (result.ok) {
        signedIn(result.user);
        return null;
      }
      setState({ status: "anonymous" });
      return result.failure;
    },
    [signedIn],
  );

  const signOut = useCallback(async (reason?: "expired" | "ended") => {
    const worked = await logoutRequest();
    if (!worked && !reason) return false;
    forgetAvatars();
    // The pages' kept data goes with the person.
    forgetKept();
    clearLog(); // the report log is about the person who left
    endEarly();
    setState({ status: "anonymous", ...(reason === "expired" ? { reason } : {}) });
    return true;
  }, []);

  const signOutEverywhere = useCallback(async () => {
    // Deliberately does NOT flip state here, matching the password
    // change: this session is already dead server-side, and flipping
    // immediately unmounts the page before it can tell the user what
    // happened. The caller says its piece, then calls signOut.
    return await logoutEverywhere();
  }, []);

  /** Signed out by the server: elsewhere in this browser, or because the session ended. */
  const gone = useCallback((reason?: "expired") => {
    forgetAvatars();
    // The pages' kept data goes with the person.
    forgetKept();
    clearLog();
    endEarly();
    setState({ status: "anonymous", ...(reason ? { reason } : {}) });
  }, []);
  const sessionExpired = useCallback(() => gone("expired"), [gone]);

  // An API said 401. Asked once more before
  // anybody is sent away -- "who am I" is the one answer that settles it (a
  // wrong current password is a 401 too, and the session lives).
  //
  // A 403 may mean an administrator's role was taken away while a
  // page was open: the role is read again, and Admin goes from the header and
  // the page at once (AdminOnly.tsx). Nobody else's 403 asks anything.
  const role = state.status === "authenticated" ? state.user.role : null;
  const userId = state.status === "authenticated" ? state.user.userId : null;
  useEffect(() => {
    if (role === null) return undefined;
    let asking = false;
    let left = false;
    const stop = onRefused((status) => {
      if (asking || (status === 403 && role !== "ADMIN")) return;
      asking = true;
      void fetchAuthState().then((now) => {
        asking = false;
        if (left) return;
        if (now.status === "anonymous" && !now.unanswered) gone(now.reason);
        if (now.status !== "authenticated") return;
        // Another tab signed somebody else in: nothing of the first player's stays.
        if (now.user.userId !== userId) {
          gone();
          signedIn(now.user);
        } else if (now.user.role !== role) {
          forgetKept((key) => key.startsWith("admin/"));
          setState(now);
        }
      });
    });
    return () => {
      left = true;
      stop();
    };
  }, [role, userId, gone, signedIn]);

  const setUser = useCallback((user: AuthUser) => {
    setState({ status: "authenticated", user });
  }, []);

  const value = useMemo(
    () => ({ state, signIn, signedIn, signOut, signOutEverywhere, sessionExpired, setUser }),
    [state, signIn, signedIn, signOut, signOutEverywhere, sessionExpired, setUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth used outside AuthProvider");
  return context;
}

/**
 * A protected route.
 *
 * While loading it renders nothing rather than redirecting: sending
 * someone to /login before the session check has answered would
 * sign out every refresh.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  const { pathname, search } = useLocation();

  // A blank page for the moment the session check takes: the page then
  // appears as it is, not after a line of text (the owner's choice).
  if (state.status === "loading") return null;
  // Straight to Sign in: after signing in everybody lands in the lobby
  // (the owner's choice) -- except someone signed out while on a page,
  // who goes back to it. Kept in the history entry, never in
  // the address, so no link can bounce a fresh sign-in anywhere.
  if (state.status === "anonymous") {
    const back = state.reason === "expired" ? { back: pathname + search } : undefined;
    return <Navigate to="/login" replace state={back} />;
  }
  return <>{children}</>;
}
