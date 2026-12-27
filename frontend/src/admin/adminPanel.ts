// What the Admin page hands its sections: how to run an action, and what a list that is loading needs.

import type { AdminOutcome } from "./adminAction";

export type Run = (
  what: () => Promise<AdminOutcome>,
  done: (detail: string) => string,
) => Promise<boolean>;

/** Spec 0240 — what a section needs to say its list is loading, or could not be loaded. */
export interface Loading {
  failed: boolean;
  refresh: () => Promise<void>;
}
