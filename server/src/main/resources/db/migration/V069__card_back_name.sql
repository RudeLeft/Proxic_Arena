-- Spec 0321 (Decision 208): a card in no deck wears its real picture, found by
-- the name the game uses. This finds a two-faced card by its other face's name.
CREATE INDEX card_printing_back_name ON card_printing (slot, lower(split_part(name, ' // ', 2)))
    WHERE name LIKE '% // %';
