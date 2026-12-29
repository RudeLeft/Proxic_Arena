// "Where You're Signed In" on the Account page: one line for each
// device, its Sign Out, and Sign Out Everywhere.

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "./AuthContext";
import { DeviceLogo, deviceName, type DeviceKind } from "./DeviceLogo";
import { apiFetch } from "./auth";
import { useSignOutSoon } from "./signOutSoon";
import { countWords } from "../base/words";
import { agoText } from "../lobby/lobbyView";
import { Ask } from "../ui/Ask";
import { LoadFailed } from "../ui/LoadState";
import { Notice } from "../ui/Notice";
import { useMinute } from "../ui/useMinute";

interface SignedIn {
  sessionId: string;
  device: DeviceKind | null;
  browser: string | null;
  lastUsedAt: string;
  here: boolean;
}

/** A player's own sign-ins; null when they could not be read. */
async function readSignedIn(): Promise<SignedIn[] | null> {
  try {
    const response = await apiFetch("/api/auth/sessions");
    if (!response.ok) return null;
    return ((await response.json()) as { signedIn: SignedIn[] }).signedIn;
  } catch {
    return null;
  }
}

export function SignedInPanel() {
  const { signOutEverywhere } = useAuth();
  const signOutSoon = useSignOutSoon();
  const now = useMinute();
  const [list, setList] = useState<SignedIn[] | null | "failed">(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [ending, setEnding] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement | null>(null);

  const read = useCallback(async () => setList((await readSignedIn()) ?? "failed"), []);
  useEffect(() => void read(), [read]);

  const end = async (one: SignedIn) => {
    setEnding(one.sessionId);
    setMessage(null);
    const response = await apiFetch(`/api/auth/sessions/${one.sessionId}`, {
      method: "DELETE",
    }).catch(() => null);
    setEnding(null);
    // A 404: it ended by itself meanwhile, so it leaves the list all the same.
    if (response?.ok || response?.status === 404) {
      setList((now) => (Array.isArray(now) ? now.filter((s) => s !== one) : now));
    } else {
      setMessage({ ok: false, text: "That device could not be signed out. Try again." });
    }
  };

  const everywhere = async () => {
    const revoked = await signOutEverywhere();
    if (revoked === null) {
      // Saying "signed out everywhere" when the call failed would be
      // a lie about security, and the sessions elsewhere really are
      // still live.
      setMessage({ ok: false, text: "Those sessions could not be ended. Try again." });
      return;
    }
    setMessage({
      ok: true,
      text: `Signed out of ${countWords(revoked, "session")}. You'll be taken to sign in.`,
    });
    signOutSoon();
  };

  return (
    <section className="pa-panel">
      <div className="pa-panel-head pa-signed-in-head">
        <h2 className="pa-panel-title">Where You&rsquo;re Signed In</h2>
        {!asking && (
          <button
            ref={button}
            type="button"
            className="pa-btn pa-btn-danger pa-btn-sm"
            onClick={() => setAsking(true)}
          >
            Sign Out Everywhere
          </button>
        )}
      </div>
      <div className="pa-account-body pa-signed-in-body">
        {asking && (
          <Ask
            ask="Sign Out Everywhere?"
            why="Every device is signed out, this one too."
            no="Stay Signed In"
            yes="Sign Out Everywhere"
            back={button}
            onNo={() => setAsking(false)}
            onYes={() => {
              setAsking(false);
              void everywhere();
            }}
          />
        )}
        {list === "failed" && <LoadFailed text="Your devices could not be shown." onRetry={read} />}
        {Array.isArray(list) && (
          <ul className={`pa-signed-in${list.length > 4 ? " pa-signed-in-long" : ""}`}>
            {list.map((one) => (
              <li key={one.sessionId} className="pa-account-line">
                <DeviceLogo kind={one.device} />
                <div className="pa-account-line-text">
                  <div className="pa-account-strong">{deviceName(one.device, one.browser)}</div>
                  {one.here ? (
                    <div className="pa-account-sub pa-signed-in-here">This device</div>
                  ) : (
                    <div className="pa-account-sub">Last used {agoText(one.lastUsedAt, now)}</div>
                  )}
                </div>
                {!one.here && (
                  <button
                    type="button"
                    className="pa-btn pa-btn-sm"
                    disabled={ending !== null}
                    onClick={() => void end(one)}
                  >
                    Sign Out
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {message && <Notice className="pa-account-message" {...message} />}
      </div>
    </section>
  );
}
