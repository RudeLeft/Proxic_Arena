-- Spec 0291 (owner, Decision 168: "Remove it now") -- no computer is linked
-- any more: decks are built in Arena's own Deck Builder. Every link and
-- every waiting code goes with its table (V024, V027). Decks they sent stay.
DROP TABLE device_code;
DROP TABLE device_link;
