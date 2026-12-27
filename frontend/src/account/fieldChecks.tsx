// Every box says whether it's right — spec 0041 (owner 2026-10-30).
//
// A new player could not make an account: Create account stayed grey and
// nothing said why. Now each box on the account, reset and Account pages
// shows its rule under it, a green check inside it once the rule is met,
// and the button's own list says what is still missing. The rules are
// the server's (PasswordHasher, DisplayNames); the server still
// decides.

import type { InputHTMLAttributes, ReactNode } from "react";
import { countWords, numberWord } from "../base/words";

/** The server's password rule: at least 12 characters, not only spaces. */
const MIN_PASSWORD = 12;
/** The server's display-name rule: required, at most 12 characters. */
export const MAX_DISPLAY_NAME = 12;

export const passwordOk = (password: string) =>
  password.length >= MIN_PASSWORD && password.trim().length > 0;
export const againOk = (password: string, again: string) => again.length > 0 && again === password;
export const displayNameOk = (name: string) =>
  name.trim().length > 0 && name.trim().length <= MAX_DISPLAY_NAME;

/** The password's rule line: "At least 12 characters: 5 more to go" (spec 0114 W2-003). */
export function passwordRule(password: string): string {
  const rule = `At least ${MIN_PASSWORD} characters`;
  if (password.length > 0 && password.length < MIN_PASSWORD) {
    return `${rule}: ${numberWord(MIN_PASSWORD - password.length)} more to go`;
  }
  if (password.length >= MIN_PASSWORD && !passwordOk(password)) return "It can't be only spaces";
  return rule;
}

/** What a new password still needs, in words, for the list under the button. */
export function passwordMissing(password: string, again: string): string[] {
  const missing: string[] = [];
  if (password.length === 0) missing.push(`a password of at least ${MIN_PASSWORD} characters`);
  else if (password.length < MIN_PASSWORD)
    missing.push(
      countWords(
        MIN_PASSWORD - password.length,
        "more password character",
        "more password characters",
      ),
    );
  else if (!passwordOk(password)) missing.push("a password that isn't only spaces");
  // Spec 0154: the second box is "Confirm password", and so is its reminder.
  if (again.length === 0) missing.push("confirm password");
  else if (!againOk(password, again)) missing.push("the second password to match the first");
  return missing;
}

/** What a display name still needs, in words. */
export function displayNameMissing(name: string): string[] {
  const length = name.trim().length;
  if (length === 0) return ["a display name"];
  if (length > MAX_DISPLAY_NAME)
    return [
      `a shorter display name (${countWords(length - MAX_DISPLAY_NAME, "character")} too many)`,
    ];
  return [];
}

/** A box with a green check inside it once it's right. */
export function CheckedInput({
  ok,
  ...input
}: { ok: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <span className={`pa-check-field${ok ? " pa-check-field-ok" : ""}`}>
      <input className="pa-input" {...input} />
      <span className="pa-check-mark">✓</span>
    </span>
  );
}

/** The rule under a box: grey, green with a check once met, red when wrong. */
export function CheckRule({
  ok,
  wrong = false,
  children,
}: {
  ok: boolean;
  wrong?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={`pa-check-rule${ok ? " pa-check-rule-ok" : wrong ? " pa-check-rule-wrong" : ""}`}
    >
      <span className="pa-check-dot">{ok ? "✓" : ""}</span>
      <span>{children}</span>
    </span>
  );
}

/** A new password, typed twice so a slip can't lock anyone out: the two boxes and their rules. */
export function NewPassword({
  id,
  label,
  password,
  again,
  onPassword,
  onAgain,
}: {
  /** The page's own prefix for the boxes' ids: "join" makes "join-password" and "join-again". */
  id: string;
  label: string;
  password: string;
  again: string;
  onPassword: (password: string) => void;
  onAgain: (again: string) => void;
}) {
  return (
    <>
      <label className="pa-label" htmlFor={`${id}-password`}>
        {label}
      </label>
      <CheckedInput
        ok={passwordOk(password)}
        id={`${id}-password`}
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(event) => onPassword(event.target.value)}
        required
      />
      <CheckRule ok={passwordOk(password)}>{passwordRule(password)}</CheckRule>

      <label className="pa-label" htmlFor={`${id}-again`}>
        Confirm Password
      </label>
      <CheckedInput
        ok={againOk(password, again)}
        id={`${id}-again`}
        type="password"
        autoComplete="new-password"
        value={again}
        onChange={(event) => onAgain(event.target.value)}
        required
      />
      <CheckRule ok={againOk(password, again)} wrong={again.length > 0}>
        {again.length === 0
          ? "The same password again"
          : againOk(password, again)
            ? "Matches"
            : "Doesn't match yet"}
      </CheckRule>
    </>
  );
}

/** Under a button that is off: exactly what's still missing. Gone once nothing is. */
export function StillMissing({ lead, items }: { lead: string; items: readonly string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="pa-still-missing">
      {lead}
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
