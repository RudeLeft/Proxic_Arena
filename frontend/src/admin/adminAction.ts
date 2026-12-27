// One press on the Admin page that answers with a sentence and nothing else.

import { adminAct, str, type Answer } from "./adminCall";

/** A press of the Accounts and Rooms lists: "Done.", or why not. */
export type AdminOutcome = Answer<string>;

export const act = (
  path: string,
  method: "POST" | "PUT",
  body: unknown,
  fetchFn: typeof fetch,
): Promise<AdminOutcome> =>
  adminAct(path, method, body, (b) => str(b["detail"]) ?? "Done.", fetchFn, "Done.");
