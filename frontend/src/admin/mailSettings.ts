// The Admin page's email account (spec 0014 amendment 1): its settings, and a test email.

import { adminAct, adminRead, str } from "./adminCall";

/** Everything but the password, which is only "saved" or not. */
export interface MailSettingsView {
  host: string;
  port: number;
  security: "starttls" | "ssl";
  username: string;
  from: string;
  passwordSaved: boolean;
  /** ADMIN (this tab), SERVER (the settings file on Unraid) or NONE. */
  source: "ADMIN" | "SERVER" | "NONE";
  updatedAt?: string | null;
}

/** A null password keeps the saved one; "" removes it. */
interface MailSettingsInput {
  host: string;
  port: number;
  security: "starttls" | "ssl";
  username: string;
  from: string;
  password: string | null;
}

export const fetchMailSettings = (fetchFn: typeof fetch = fetch) =>
  adminRead("/api/admin/email", (b) => b as unknown as MailSettingsView, fetchFn);

const asMail = (b: object) => b as MailSettingsView;

export const saveMailSettings = (input: MailSettingsInput, fetchFn: typeof fetch = fetch) =>
  adminAct("/api/admin/email", "PUT", input, asMail, fetchFn);

export const removeMailSettings = (fetchFn: typeof fetch = fetch) =>
  adminAct("/api/admin/email", "DELETE", undefined, asMail, fetchFn);

/** Sends a test email; says whether it went and, if not, why. */
export async function testMail(
  to: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ sent: boolean; detail: string }> {
  const answer = await adminAct(
    "/api/admin/email/test",
    "POST",
    { to },
    (b) => ({ sent: b["sent"] === true, detail: str(b["detail"]) ?? "That did not work." }),
    fetchFn,
  );
  return answer.ok ? answer.value : { sent: false, detail: answer.message };
}
