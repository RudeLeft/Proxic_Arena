-- Spec 0136 (owner 2026-12-03) -- each game's numbers, and how it ended.
--
-- One row per player of a game that ended with a result, written once, with
-- that result (MatchRecords.recordEnded, one transaction); none for a game
-- with no result (failed, abandoned, ended by a restart). Counted while the
-- game ran from what both players could see (match/GameNumbers.kt): no card,
-- hand or library is kept. Games from before this migration have no rows,
-- so the badges and records that read them start empty (owner decision).
CREATE TABLE match_player_numbers (
    match_id             UUID    NOT NULL,
    user_id              UUID    NOT NULL,
    seat_number          INTEGER NOT NULL,
    damage_dealt         INTEGER NOT NULL,
    most_damage_in_turn  INTEGER NOT NULL,
    highest_life         INTEGER NOT NULL,
    lowest_life          INTEGER NOT NULL,
    life_lost            INTEGER NOT NULL,
    life_gained          INTEGER NOT NULL,
    poison_given         INTEGER NOT NULL,
    spells_cast          INTEGER NOT NULL,
    most_spells_in_turn  INTEGER NOT NULL,
    tokens_created       INTEGER NOT NULL,
    mulligans            INTEGER NOT NULL,
    life_at_end          INTEGER NOT NULL,
    opponent_life_at_end INTEGER NOT NULL,
    PRIMARY KEY (match_id, user_id),
    -- The seat as it was played: gone with the match (an admin purge).
    FOREIGN KEY (match_id, user_id)
        REFERENCES match_participant (match_id, user_id) ON DELETE CASCADE
);

-- Spec 0136 -- why the loser lost, Forge's GameLossReason by name ("Poisoned",
-- "Milled", "LifeReachedZero"...), as GAME_ENDED says it; null for an
-- alternate win, a concession, a draw and a game with no result.
ALTER TABLE match ADD COLUMN loss_reason TEXT;
