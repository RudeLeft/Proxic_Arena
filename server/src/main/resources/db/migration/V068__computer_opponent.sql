-- Spec 0311 (Decision 195): a seat the computer plays. Its level says so, in a
-- room, in a prepared game and in a game: NULL is a player.
ALTER TABLE room_member ADD COLUMN computer TEXT CHECK (computer IN ('EASY', 'HARD'));
ALTER TABLE match_setup_player ADD COLUMN computer TEXT CHECK (computer IN ('EASY', 'HARD'));
ALTER TABLE match_participant ADD COLUMN computer TEXT CHECK (computer IN ('EASY', 'HARD'));

-- A player is in one room at a time; the computer sits in as many as ask for it.
DROP INDEX room_member_one_room;
CREATE UNIQUE INDEX room_member_one_room ON room_member (user_id) WHERE computer IS NULL;

-- The computer's own account, made when it first sits down. Its status is
-- neither of a player's, so nobody signs in as it and no list of players has it.
ALTER TABLE app_user DROP CONSTRAINT app_user_status_known;
ALTER TABLE app_user ADD CONSTRAINT app_user_status_known CHECK (status IN ('ACTIVE', 'DISABLED', 'COMPUTER'));
