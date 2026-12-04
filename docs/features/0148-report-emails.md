# 0148 — Email the administrators when a report comes in

**Status:** **Approved by the owner 2026-12-04 (by prompt)**: canvas `local/canvases/report-emails.html`.
Decisions: content **"B: the full report"**, timing **"Each straight away"**. Bound by spec 0132's
**Phase 11 limits** (nothing added to any player page's loading; the send happens on the server,
after the report is saved, and never slows or fails the player's Report).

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
