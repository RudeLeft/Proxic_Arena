-- The easy install (Decision 189): the address this server goes by when it
-- was started by one of the files in install/. One row, made when it is
-- first known; a server with its address in its settings has none.
--
-- origin: the https address an administrator saved, NULL until then. Once
-- there is one, sign-in works only at it.
-- home_origin: the address on the home network an administrator last used,
-- for the links in invitations until then.
CREATE TABLE web_address (
    id           INTEGER     PRIMARY KEY CHECK (id = 1),
    origin       TEXT        CHECK (origin IS NULL OR origin LIKE 'https://%'),
    home_origin  TEXT,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
