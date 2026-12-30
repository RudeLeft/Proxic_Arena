// Set up a new Proxic Arena: its first account, an administrator.
//
// A server started by one of the files in install/ sends every page here
// until there is an account, and never again after (SetupRoutes.kt). The
// setup code is in the log of its "setup" container; the Windows file brings
// it after the "#", so it is filled in and never reaches a server's log.

import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "./AuthContext";
import { postJson, type AuthUser } from "./auth";
import {
  CheckRule,
  CheckedInput,
  MAX_DISPLAY_NAME,
  NewPassword,
  StillMissing,
  displayNameMissing,
  displayNameOk,
  passwordMissing,
} from "./fieldChecks";
import { Notice } from "../ui/Notice";
import logo from "../assets/logo-840.webp";
import "../shell/base.css";

export function SetupPage() {
  const { signedIn } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState(() => window.location.hash.replace(/^#/, ""));
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const codeOk = code.trim().length > 0;
  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  const missing = [
    ...(codeOk ? [] : ["the setup code"]),
    ...(emailOk ? [] : ["an email address"]),
    ...displayNameMissing(displayName),
    ...passwordMissing(password, again),
  ];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (missing.length > 0) return;
    setBusy(true);
    setProblem(null);
    const response = await postJson("/api/setup", { code, email, displayName, password });
    setBusy(false);
    if (response?.status === 201) {
      const body = (await response.json()) as { user: AuthUser };
      signedIn(body.user);
      void navigate("/play", { replace: true });
      return;
    }
    const answer = (await response?.json().catch(() => null)) as { detail?: string } | null;
    setProblem(answer?.detail ?? "Your account could not be created. Try again.");
  };

  return (
    <main className="pa-signin pa-signin-steady">
      <div className="pa-signin-column">
        <h1 className="pa-signin-logo">
          <img src={logo} alt="" width={420} height={140} />
        </h1>

        <form className="pa-signin-form pa-signin-checked" onSubmit={(event) => void submit(event)}>
          <h2 className="pa-page-title pa-signin-title">Set Up Proxic Arena</h2>
          <p className="pa-join-sub pa-signin-under">
            Make the first account. It runs this Arena and invites everyone else.
          </p>
          {problem && <Notice text={problem} />}

          <label className="pa-label" htmlFor="setup-code">
            Setup Code
          </label>
          <CheckedInput
            ok={codeOk}
            id="setup-code"
            autoComplete="off"
            spellCheck={false}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            required
          />
          <CheckRule ok={codeOk}>It is in the log of the setup container</CheckRule>

          <label className="pa-label" htmlFor="setup-email">
            Email
          </label>
          <CheckedInput
            ok={emailOk}
            id="setup-email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <CheckRule ok={emailOk}>What you sign in with</CheckRule>

          <label className="pa-label" htmlFor="setup-name">
            Display Name
          </label>
          <CheckedInput
            ok={displayNameOk(displayName)}
            id="setup-name"
            autoComplete="nickname"
            value={displayName}
            maxLength={MAX_DISPLAY_NAME}
            placeholder="What other players see"
            onChange={(event) => setDisplayName(event.target.value)}
            required
          />
          <CheckRule ok={displayNameOk(displayName)}>
            {`What other players see, up to ${MAX_DISPLAY_NAME} characters. You can change it later.`}
          </CheckRule>

          <NewPassword
            id="setup"
            label="Password"
            password={password}
            again={again}
            onPassword={setPassword}
            onAgain={setAgain}
          />

          <button
            type="submit"
            className="pa-btn pa-btn-main pa-btn-wide"
            disabled={busy || missing.length > 0}
          >
            {busy ? "Creating…" : "Create Account"}
          </button>
          <StillMissing lead="To create your account, add:" items={missing} />
        </form>
      </div>
    </main>
  );
}
