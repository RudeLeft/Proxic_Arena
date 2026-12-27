-- Spec 0299 -- the deck each seat played, kept with the game for good.
--
-- deck_id is emptied when the deck is deleted, and the deck's colors change
-- when it is updated, so a badge earned with a deck could be lost with it.
-- These two are copied as the game starts and never change: no reference, on
-- purpose. They go only with the game itself. Games already played
-- get the id of the deck they still point at; their colors were never saved,
-- so those stay NULL and are read from the deck as it is now.
ALTER TABLE match_participant
    ADD COLUMN played_deck_id UUID,
    ADD COLUMN played_colors  TEXT;

UPDATE match_participant SET played_deck_id = deck_id WHERE deck_id IS NOT NULL;
