-- Spec 0273 (Phase 13 P13-04) -- the exact look-ups (a card by its name,
-- every printing of a card, a pasted list's lines) find a name without
-- reading the whole list: by its lower-case form, and by a front face's
-- "Name //" prefix.
CREATE INDEX card_printing_name ON card_printing (slot, lower(name) text_pattern_ops);
