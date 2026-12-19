// An emailed link the page could not check -- spec 0240. The server did not
// answer (or answered that it could not say), so the link may be perfectly
// good: say that, and offer to try again, never "no longer valid".

/** What went wrong: no answer at all, or the server's own sentence. */
export interface NotChecked {
  reached: boolean;
  detail?: string | undefined;
}

/** A reply to a link's check: null for "the link is dead", else why it was not checked. */
export async function notChecked(response: Response | null): Promise<NotChecked | null> {
  if (response === null) return { reached: false };
  if (response.status < 500 && response.status !== 429) return null;
  const body = (await response.json().catch(() => null)) as { detail?: string } | null;
  return { reached: true, detail: body?.detail };
}

export function LinkNotChecked({ why, onRetry }: { why: NotChecked; onRetry: () => void }) {
  return (
    <section className="pa-signin-form" aria-labelledby="link-not-checked">
      <h2 id="link-not-checked" className="pa-page-title pa-signin-title">
        {why.reached ? "That did not work" : "The server could not be reached"}
      </h2>
      <p className="pa-join-sub" role="alert">
        {why.reached
          ? (why.detail ?? "Try again in a moment.")
          : "Check your connection and try again."}
      </p>
      <button type="button" className="pa-btn pa-btn-main pa-btn-wide" onClick={onRetry}>
        Try again
      </button>
    </section>
  );
}
