// The link an email opened (an invitation, a password reset), checked with the
// server as its page opens. The code stays after the "#", so it never reaches
// the server's or Cloudflare's logs; the page hands it over itself.

import { useCallback, useEffect, useState } from "react";
import { postJson } from "./auth";
import { notChecked, type NotChecked } from "./LinkNotChecked";

type LinkStage<T> =
  | { kind: "checking" }
  | { kind: "dead" }
  | { kind: "unchecked"; why: NotChecked }
  | { kind: "ready"; peek: T };

/** The link's code, how its check at [path] went, and what the page does with it. */
export function useLinkCheck<T>(path: string): {
  token: string;
  stage: LinkStage<T>;
  /** The server has said since that the link no longer works. */
  dead: () => void;
  /** Check it again, after a check the server did not answer. */
  recheck: () => void;
} {
  const token = window.location.hash.replace(/^#/, "");
  const [stage, setStage] = useState<LinkStage<T>>({ kind: "checking" });
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!token) {
      setStage({ kind: "dead" });
      return undefined;
    }
    // A later link or a later try has its own answer.
    let old = false;
    const check = async (): Promise<LinkStage<T>> => {
      const response = await postJson(path, { token });
      if (!response?.ok) {
        // Spec 0240: no answer is not a dead link.
        const why = await notChecked(response);
        return why ? { kind: "unchecked", why } : { kind: "dead" };
      }
      const peek = (await response.json().catch(() => null)) as T | null;
      return peek ? { kind: "ready", peek } : { kind: "unchecked", why: { reached: true } };
    };
    void check().then((next) => {
      if (!old) setStage(next);
    });
    return () => {
      old = true;
    };
  }, [path, token, tries]);

  const dead = useCallback(() => setStage({ kind: "dead" }), []);
  const recheck = useCallback(() => {
    setStage({ kind: "checking" });
    setTries((n) => n + 1);
  }, []);
  return { token, stage, dead, recheck };
}
