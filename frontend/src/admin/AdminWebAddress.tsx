// Admin → Server and Checks, the Web Address box: only on a server started
// by one of the files in install/ (any other has its address in its
// settings). Until an address is saved, people play on the home network.

import { useId, useState, type FormEvent } from "react";
import { Notice } from "../ui/Notice";
import { adminAct } from "./adminCall";
import type { WebAddress } from "./serverState";

const goTo = (address: string) => window.location.assign(address);

export function WebAddressPanel({
  address,
  onSaved = goTo,
}: {
  address: WebAddress;
  /** Where the browser goes once it is saved: this sign-in has just ended. */
  onSaved?: (signIn: string) => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState(address.saved ? address.origin : "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const outcome = await adminAct(
      "/api/admin/web-address",
      "PUT",
      { address: typed.trim() },
      (b) => b as unknown as WebAddress,
      fetch,
    );
    setBusy(false);
    if (outcome.ok) onSaved(`${outcome.value.origin}/login`);
    else setProblem(outcome.message);
  };

  return (
    <section className="pa-admin-panel">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Web Address</h2>
      </div>
      <div className="pa-admin-email-body">
        {!address.saved && (
          <p className="pa-admin-email-hint pa-admin-email-source">
            You can play at home now. To play over the internet, set up a tunnel and enter your web
            address here.
          </p>
        )}
        {problem && <Notice text={problem} />}
        <form className="pa-admin-email-form" onSubmit={(event) => void save(event)}>
          <div className="pa-admin-email-row">
            <label className="pa-label" htmlFor={id}>
              Web Address
            </label>
            <input
              id={id}
              className="pa-input"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://arena.example.com"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
            <span className="pa-admin-email-hint">
              Arena checks that the address reaches it before saving. From then on, sign-in works
              only there, and everyone signs in again.
            </span>
          </div>
          <div className="pa-btn-row">
            <button
              type="submit"
              className="pa-btn pa-btn-main"
              disabled={busy || typed.trim() === ""}
            >
              {busy ? "Checking…" : "Check and Save"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
