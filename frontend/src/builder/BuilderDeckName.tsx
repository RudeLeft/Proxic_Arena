// The open working deck's name, and renaming it.

import { useCallback, useState, type FormEvent } from "react";
import { usePutAway } from "../ui/usePutAway";
import { Problem } from "./BuilderDeckLines";
import { renameWorkingDeck, type WorkingDeck } from "./workingDecks";

export function DeckName({
  deck,
  onNamed,
}: {
  deck: WorkingDeck;
  onNamed: (name: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(deck.displayName);
  const [problem, setProblem] = useState<{ message: string; suggestion: string | null } | null>(
    null,
  );

  const putAway = useCallback(() => setEditing(false), []);
  usePutAway(editing, ".pa-builder-rename", putAway);

  const submit = async (wanted: string) => {
    const outcome = await renameWorkingDeck(deck.workingDeckId, wanted);
    if (outcome.kind === "named") {
      setEditing(false);
      setProblem(null);
      onNamed(outcome.displayName);
    } else if (outcome.kind === "taken") {
      setProblem({ message: outcome.message, suggestion: outcome.suggestion });
    } else {
      setProblem({ message: outcome.message, suggestion: null });
    }
  };

  if (!editing)
    return (
      <div className="pa-builder-named">
        <h2 className="pa-builder-name">{deck.displayName}</h2>
        <button
          type="button"
          className="pa-btn pa-btn-sm"
          onClick={() => {
            setName(deck.displayName);
            setProblem(null);
            setEditing(true);
          }}
        >
          Rename
        </button>
      </div>
    );
  return (
    <form
      className="pa-builder-rename"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void submit(name);
      }}
    >
      <input
        className="pa-input"
        value={name}
        autoFocus
        onChange={(e) => setName(e.target.value)}
      />
      <button type="button" className="pa-btn" onClick={() => setEditing(false)}>
        Cancel
      </button>
      <button type="submit" className="pa-btn pa-btn-main">
        Save
      </button>
      {problem && (
        <Problem>
          {problem.message}
          {problem.suggestion && (
            <>
              {" "}
              <button
                type="button"
                className="pa-btn"
                onClick={() => void submit(problem.suggestion ?? "")}
              >
                Use &quot;{problem.suggestion}&quot;
              </button>
            </>
          )}
        </Problem>
      )}
    </form>
  );
}
