// You are out of a game the others play on (3 or 4 players): said once, beside your plate's
// column, with the two things you can do. The gear's menu keeps the second.

import { useState } from "react";
import { WindowActions, WindowButton, WindowHead, WindowShell } from "./GameWindow";

export function OutWindow({
  why,
  onStay,
  onLeave,
}: {
  /** Why you lost, as a sentence; "" when you conceded. */
  why: string;
  onStay: () => void;
  /** Why it did not go through, or null. */
  onLeave: () => Promise<string | null>;
}) {
  const [note, setNote] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const leave = async () => {
    setSent(true);
    setNote(await onLeave());
    setSent(false);
  };
  return (
    <WindowShell frame="away">
      <WindowHead from="You · Out" title="You're out of the game" />
      <p className="gs-win-prompt">
        {why} The others play on. You can watch, or leave and join another room.
      </p>
      {note && <p className="gs-win-prompt gs-win-notice">{note}</p>}
      <WindowActions>
        <WindowButton look="second" disabled={sent} onClick={() => void leave()}>
          Leave the game
        </WindowButton>
        <WindowButton look="main" disabled={sent} onClick={onStay}>
          Keep watching
        </WindowButton>
      </WindowActions>
    </WindowShell>
  );
}
