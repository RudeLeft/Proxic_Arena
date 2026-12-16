-- Spec 0215 (owner, by prompt, 2026-12-16; Phase 12 Decision 90) -- the
-- optional sideboard. A deck line is the deck's own (MAIN) or one of its
-- sideboard's (SIDEBOARD, the decklist's "// Sideboard" section): up to 15
-- cards outside the game a wish or a companion can use. Every line stored
-- before this is the deck's: until now a "// Sideboard" line was a comment.
-- The section travels to the worker with each line, so the engine deals the
-- sideboard to its own zone (never the library).
ALTER TABLE deck_entry ADD COLUMN section TEXT NOT NULL DEFAULT 'MAIN';
ALTER TABLE deck_entry ADD CONSTRAINT deck_entry_section_known CHECK (section IN ('MAIN', 'SIDEBOARD'));
