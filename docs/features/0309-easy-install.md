# 0309 — Installing Arena in a few clicks

**Status:** Approved by the owner 2026-12-29 (by prompt), Canvas 106 v2. Built in 1.154.0 and 1.154.1; the owner skipped F-0309-E, 2026-12-29
**Owner decisions:** Decision 189

## What the player sees

Someone new opens the project's page on GitHub and finds only how to install Arena on Windows, Linux or Unraid. On Windows
they double-click one file; elsewhere they paste one file into Docker's own page. Their browser opens **Set Up Proxic
Arena**, they enter the code from the server's log, and their account runs that Arena. Friends at home can play at once.
For friends elsewhere they set up a tunnel and enter its address in Admin, **Web Address**.

## Scope

In: `README.md`; the files in `install/`; the setup page; the Web Address box; copying a link over plain http; the install
files attached to each release.

Out: installing or configuring a tunnel (owner); anything on a server that was not started from `install/`.

## Rules and boundaries

- Only `PROXIC_HOME_INSTALL=true`, which only the files in `install/` set, switches any of it on. The rest is in
  `docs/architecture/AUTHENTICATION.md`, "A new install".
- No default password ever exists: each install makes its own, in folders only the program that needs them can read.
- Nobody can make the first account without the code, and nobody can make a second first account.

## Acceptance tests

| ID | Test | Evidence it needs |
|---|---|---|
| F-0309-A | The install file starts from nothing, shows a code, and makes the first account; a second start keeps everything | CI, on the image being released (`ci/run/check-install.sh`) |
| F-0309-B | A wrong code, a second first account, another site's page and a server without the setting are all refused | unit (`SetupTest`) |
| F-0309-C | An address is saved only when it reaches this very server; then sign-in works only there and every older sign-in ends | unit (`SetupTest`, `WebAddressTest`) |
| F-0309-D | The Windows file on a real PC | by hand, before the release |
| F-0309-E | The Unraid steps | the owner, as a second stack |
