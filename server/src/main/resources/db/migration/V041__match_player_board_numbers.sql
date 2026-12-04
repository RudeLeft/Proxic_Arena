-- Spec 0141 (owner 2026-12-03) -- four more public counts per player per game,
-- for the five new badges marked with a star on the canvas (Pacifist, Board
-- Wipe, Mana Screwed, Domain, Mana Flooded).
--
-- Counted while the game ran from what both players could see
-- (match/GameNumbers.kt): attacks, creatures dying, lands on the battlefield
-- and their basic land types. No hand, library or face-down card is read.
-- Written once with the rest of the row (MatchRecords.recordEnded).
--
-- NULL for every row written before this migration: those games did not keep
-- these counts, so the five badges start empty (spec 0141), and a NULL is
-- never read as zero (a zero would hand an old game Pacifist).
ALTER TABLE match_player_numbers
    -- Turns in which this player declared at least one attacker.
    ADD COLUMN attack_turns     INTEGER,
    -- The most creatures that died in one go (one board's moves from the
    -- battlefield to a graveyard), in the whole game: the same for both rows.
    ADD COLUMN most_died_at_once INTEGER,
    -- Lands this player had on the battlefield when the game ended.
    ADD COLUMN lands_at_end     INTEGER,
    -- The most of the five basic land types (Plains, Island, Swamp,
    -- Mountain, Forest) among this player's lands at one time: 0-5.
    ADD COLUMN most_basic_types INTEGER;
