# Security: what is held, with which keys, and who is spoken to

For whoever runs the server. How sign-in works is `docs/architecture/AUTHENTICATION.md`; who may do what is `AUTHORIZATION.md` beside it.

## What the server knows about people

| What | How it is kept | How long | Who can read it |
| --- | --- | --- | --- |
| Email address | In lower case, in the database. Hidden in the log ("p***@example.com") | As long as the account | The player; administrators |
| Password | Only its Argon2id hash | As long as the account | Nobody |
| Sign-ins | Only the SHA-256 of each one's token; the kind of device, the browser's name, when it was last used | Ends after 7 days unused or 30 days; its row goes 60 days after the sign-in | The player, on the Account page; administrators see how many |
| Attempts to sign in | Time, the email typed (anything that is not an email is not kept), the network address, whether it worked. Never a password | 30 days | Administrators |
| Links (reset, invitation, new email) | Only the SHA-256 of the code; the email it went to | 30 days after it ended | Administrators see who was invited |
| Discord account, when linked | Its number, name and picture. No access to it is kept | Until it is unlinked | The player |
| Lobby chat | As written, with who wrote it | The newest 100 lines | Every signed-in player |
| Game chat | With the game | Until 30 minutes after the game ends; an hourly job deletes it | Its players |
| Results | With the game | Until an administrator purges the game | Every signed-in player, in the Hall |
| A game's full record, hands included | A file on the server | 30 days (`PROXIC_MATCH_RECORD_DAYS`) | Administrators, once the game is over |
| Problem reports | What the player wrote, the picture (saved afresh, nothing hidden in it), the page's log, the server's lines about that game | Until an administrator deletes it | Administrators, and by email when switched on |
| What administrators did | Who, what and when | For good | Administrators |
| Decks | In the database, pictures as files named by their own hash | Until their owner deletes them | The owner and whoever they share with |

A lost copy of the database or `/data` therefore gives away email addresses, chat, decks and reports, and no password and no sign-in. A backup holds the
same: keep it as you keep the server (`BACKUP_AND_RESTORE.md`).

## Keys and secrets

| Secret | What it does | How to change it |
| --- | --- | --- |
| `PROXIC_SESSION_SECRET` | Seals the secrets an administrator types in: the mail password, the Discord bot's key and its client secret (AES-256-GCM, a key of its own for each, derived with HMAC-SHA-256) | Change it in the settings file and press Compose Down, then Compose Up (Restart on the Docker tab keeps the old value), then type those three in again on the Admin page: the old ones can't be opened any more. Nobody is signed out |
| `POSTGRES_PASSWORD` | The owner of the database: used to update the tables at startup, and by `arena-admin`. After that the server works with an account of its own that can only read and write rows; its password is worked out from `PROXIC_SESSION_SECRET` and stored nowhere | In the database first, then the settings file; then Compose Down and Compose Up, as above |
| Mail password, Discord key and client secret | Sending email; Discord | At the provider, then on the Admin page |
| Each sign-in's token, each link's code | 256 random bits, made for one person | Never reused: signing out or a new link ends the old one |

Passwords have no key: each hash has its own random salt, and its cost can be raised later (a password is hashed again at the next sign-in).

On a server started from `install/` the first two are made by the install itself and kept in files only the program that needs each can read
(`docs/architecture/AUTHENTICATION.md`, "A new install"): `/secrets/arena/session-secret` and `/secrets/postgres/database-password`, which the setup
container copies to Arena's side at each start. That is where they are changed; it has no settings file. Otherwise the secrets stand in `.env` on the server's disk. Nobody but the administrator of the machine should be able to read it (`UNRAID_INSTALL.md` has the
check). The programs the server starts (the rules engine, the picture tools) are not given them.

**Accepted risk (owner's choice, December 2026):** the link between the server and the database is not encrypted, and the secrets are in a file and not a
key vault. Both run on one machine, on a network of their own that nothing outside reaches. This must be looked at again if the database ever moves to
another machine.

## Who the server speaks to

| Service | When | What is sent |
| --- | --- | --- |
| Scryfall (`api.scryfall.com`, and the hosts its answers name under `scryfall.io` and `scryfall.com`, such as `cards.scryfall.io` for pictures) | The daily card list, and pictures | Arena's name and version |
| Wizards (`magic.wizards.com`, `media.wizards.com`) | With the card list | The same |
| GitHub (`api.github.com`) | Every 10 minutes: is there a newer release | A fixed name |
| Discord, when set up | Voice, and linking an account a player asks to link | The bot's key, and the open rooms' names (they name the voice channels); for linking, the code Discord gave and the app's Client Secret. Nothing about the Arena account |
| The web address an administrator enters (only on a server started from `install/`) | When it is saved: does it reach this very server | A random question, over https. No redirect is followed |
| The mail server in the settings | Invitations, resets and notices | The person's address and the message. Always encrypted |

Nothing else is called, and a player's browser calls only the Arena. Apart from the mail server and that web address, addresses are fixed in the code; the three found in an answer are taken only
over https: a card list file and a picture from Scryfall's own hosts, the rules text from `media.wizards.com`. Discord's answers are never followed to another address.

## The logs

- **The server's log** goes to the container's output. Each line has its date and time (UTC), and the request, game and player it is about. No password,
  token or whole email address is in it, and a line break inside a message is taken out. How long it is kept is Docker's setting, not Arena's.
- **The same lines in memory**, the newest 20,000, so that a report can carry the ones about its own game.
- **Sign-ins, and what administrators did**, are in the database too, for the Admin page (above).

What to look for: `err=FORBIDDEN` (somebody tried an Admin address, or a deck that isn't theirs), `LOGIN_FAILURE` and `LOGIN_THROTTLED`.

## When a part has a known security fault

How new versions are found is `SOFTWARE_INDEX.md` ("How to check each layer for updates").

1. Can it be reached in Arena at all? If not, that is written in the index, with the reason, and it waits for the next ordinary update.
2. If it can, and it is critical or high: a release within 7 days of the fixed version.
3. If it can, and it is less: the next release, within 30 days.
