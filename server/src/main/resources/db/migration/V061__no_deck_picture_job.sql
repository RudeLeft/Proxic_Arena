-- Spec 0293 (owner, Decision 170) -- every deck wears the picture copy's
-- pictures, so the one-time job of spec 0289 goes with its tables (V059): the
-- job, what it did for each deck, and the old pictures it could put back.
-- Their files go with the weekly clean-up of unused pictures.
DROP TABLE deck_picture_old;
DROP TABLE deck_picture_deck;
DROP TABLE deck_picture_job;
