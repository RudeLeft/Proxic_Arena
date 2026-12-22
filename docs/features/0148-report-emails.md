# 0148 — Email the administrators when a report comes in

**Status:** **Approved by the owner 2026-12-04 (by prompt)**: canvas `local/canvases/report-emails.html`.
Decisions: content **"B: the full report"**, timing **"Each straight away"**. Bound by spec 0132's
**Phase 11 limits** (nothing added to any player page's loading; the send happens on the server,
after the report is saved, and never slows or fails the player's Report). *(2026-12-22, a documentation check: released in 1.84.0.)*

**Owner request** (2026-12-04): "Can we setup an email to me if an issue or idea is submitted." The
same day the owner dropped the idea of posting reports to GitHub ("lets abandon this idea. i will do
all of it manually"): nothing in this spec talks to GitHub.

## What the owner sees

Pat presses **Report** in a game and sends a Problem, "Cards overlap in my hand when I hold nine".
About a minute later the owner gets an email:

- **Subject:** "New problem report: Cards overlap in my hand when I hold nine" ("New idea: …" for an
  Idea).
- **Body:** who sent it (Pat), Problem or Idea, when and from where (in a game / the page), the Arena
  version and browser, everything Pat wrote (each field of the report form with its label), Pat's
  screenshot shown in the email when the report has one, and a button **Open report #6 in Admin**
  (the Arena's own address + the Reports tab for that report).
- **Not in the email:** the zip (page log, game record); the email says they are in Admin → Reports.

## Rules

1. **Who:** every active administrator with an email address on their account; sent through the
   Email account already set up in Admin (spec 0026's mailer). No Email account, or nobody with an
   address: nothing is sent, nothing fails.
2. **When:** each report straight away, after it is saved (in the background; a send failure is
   logged, never shown to the player, and the report is kept as always).
3. **Flood limit:** at most 10 report emails an hour. Past that, reports are not emailed one by one;
   when the hour is up, one email says how many more came in ("4 more reports came in. Open Admin →
   Reports.").
4. **Switch:** Admin → Reports gets **Email new reports** (on by default), kept on the server so it
   survives a restart.
5. Player words are put in the email as text (escaped), never as HTML; the screenshot is attached
   inline as the stored image.

## Checks

Server tests: a Problem and an Idea each email every administrator with an address (subject, body
fields, the screenshot inline when present, the link), nobody else; no Email account → nothing and
no error; a mailer failure leaves the report saved and the player's answer unchanged; 11 reports in
an hour → 10 emails then one "more came in"; the switch off → nothing. Frontend: the switch on the
Reports tab. Real check: a report sent on stack B with a test mailbox or the fake mailer, and a
screenshot of the switch.

## As built (2026-12-04) -- what was built, not a change to the spec

- **The send.** `report/ReportRoutes.kt` `reportRoutes` answers the player (201 and the
  number) first, then hands the number to `ReportMail.reported` (`report/ReportEmails.kt`),
  inside `runCatching`. `ReportMail` sends on its own single background thread
  (`Later.background`); every failure there (a thrown mailer, a refused address, a missing
  report) is a log line under `ReportMail`. Wired once in `Application.kt` through
  `AdminWiring.kt` `reportMail`, with the Email tab's account (else the settings file's), as
  invitations and the update email are.
- **Who.** `EmailAddresses.administrators` (the same lookup spec 0146's update email uses):
  active administrators with an address. Checked at send time, in this order: the switch,
  an email account set up, at least one address. Any "no" is a log line, nothing sent, and
  nothing counted toward the hour.
- **The email** (`ReportEmail.of`, the canvas's B): subject "New problem report: ..." or
  "New idea: ..." (the summary on one line, at most 120 characters); who, Problem or Idea,
  when (UTC, as the other emails say it), from where, Arena version and browser; the game
  line (opponent, turn, whose turn, step) when it came from a game; every answer under the
  form's own question, in the form's order (the heading is What happened? or the idea's few
  words, so that answer is not said twice unless the heading cut it short); the stored
  screenshot (`Reports.picture`: `screen.jpg` or `screen.png`) inline as `cid:report-screen`,
  left out when missing or over 6,000,000 bytes (the largest a report takes; *2026-12-06,
  owner, by prompt: 10,000,000 bytes, `ReportMail.MAX_PICTURE` = `Reports.MAX_PICTURE`; base64
  makes such an email about 13.7 MB, inside Gmail's 25 MB*); the button
  **Open report #N in Admin** to `<PUBLIC_BASE_URL>/admin?tab=reports&report=N`
  (`ServerConfig.publicOrigin`, the base invitation and reset links use); a line saying
  what stays in the zip; and a footer saying how to switch it off. Every player word goes
  through `EmailFrame.escape`, line breaks kept as `<br>`. A plain-text part carries the
  same. `AccountEmail` gained an `images` field (default: the logo) and `SmtpMailer` names a
  JPEG inline part `.jpg`.
- **Flood limit.** In memory on the send thread: the first emailed report opens an hour;
  the first 10 are emailed; later ones in that hour are counted. A task scheduled one hour
  (and a second) after the hour opened ends it, and if any were counted, one email "N more
  reports came in" (`ReportEmail.more`, with a button to Admin → Reports) goes to the same
  people, with the same checks. A report arriving after the hour ends it first. A restart
  forgets the count (at most 10 more that hour).
- **The switch.** New table `report_email_switch` (migration `V043__report_email_switch.sql`,
  one row at most; no row means on), read by `ReportEmailSwitch.on` at every send. Admin:
  `GET /api/admin/reports` carries `emailNew`; `PUT /api/admin/report-emails {on}` switches
  it (administrators only, CSRF-checked) and records `REPORT_EMAILS_ON` / `_OFF`. The
  Reports tab's head shows **Email new reports** (`AdminReports.tsx`), drawn only once the
  list is in (so it never flips while loading), with what it does as its tip (spec 0140: the
  title stands alone). Nothing new is read: the value comes with the Reports list.
- **Checks.** `ReportMailTest` (10 tests, fake mailer, clock and timer): a Problem and an
  Idea to every administrator with an address and nobody else (subject, lead, labels, the
  screenshot inline, the link), the heading not said twice unless cut short, player words
  escaped and kept off the subject line, a missing or oversized screenshot left out, no
  account or no address sends nothing, a throwing or refusing mailer never reaches the
  caller, the switch off sends and counts nothing, 11 in an hour = 10 then one "1 more"
  only once the hour is up, a quiet hour ends with no summary, 14 = 10 + "4 more".
  `ReportEmailApiTest` (database, real routes): default on, a bad body refused, a report
  sent while the email server cannot be reached is answered 201 and kept (the log shows the
  failed send), off survives a restart and is recorded. `AdminApiTest` covers the new
  route for players and anonymous callers; `DatabaseTest` lists the new table. Mutations, each caught then restored: the
  switch, the account check, the limit, the hour's end, the empty summary, escaping, the
  mailer catch, the picture size, the subject line, the default on; on the page, the
  server's value ignored and the PUT not sent. `reportEmails0148.test.tsx` (5 tests).
- **Real check (stack B, no real mailbox).** The switch on, a report (log: "report #9 not
  emailed: no email account is set up"); switched off on the page, reloaded (still off), a
  report (log: "not emailed: Email new reports is off"); switched back on. The email itself
  was drawn from a sample report and looked at; no email was sent from stack B.
- **Not verified here:** an email reaching a real mailbox (no SMTP account was set up), and
  how a given mail program draws it.
