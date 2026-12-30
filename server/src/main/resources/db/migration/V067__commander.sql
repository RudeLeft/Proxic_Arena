-- Spec 0310 (Decision 193): Commander. A deck line is also one of the deck's
-- commanders (COMMANDER, the decklist's "// Commander" section): 1 or 2 cards
-- that start the game in the command zone and count in the deck's 100. The
-- section travels to the worker with each line, as the sideboard's does.
-- Every deck stored before this keeps its lines as they are.
ALTER TABLE deck_entry DROP CONSTRAINT deck_entry_section_known;
ALTER TABLE deck_entry ADD CONSTRAINT deck_entry_section_known CHECK (section IN ('MAIN', 'SIDEBOARD', 'COMMANDER'));

-- The same in the Deck Builder. A line is never both.
ALTER TABLE working_deck_line ADD COLUMN commander BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE working_deck_line ADD CONSTRAINT working_deck_line_one_section CHECK (NOT (sideboard AND commander));
