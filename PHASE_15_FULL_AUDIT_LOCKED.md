# Proxic Arena · Phase 15 — The Full Audit

**Status: COMPLETE. Accepted by the owner December 29, 2026 (Decision 190), version 1.154.1.** Locked December 26, 2026 (owner, in chat: "i approve Draft 4, start the pilot"; Decision 175). Any change from here is a dated amendment (PHASE-002).

**Amended 2026-12-27 (Decisions 177 and 178):** clear faults are fixed without asking and listed for the owner after each area; standards and how the app works do not change; the private records stay on the owner's PC only, with no backup.

**Amended 2026-12-28 (Decision 185):** the scripts, checks and tests were sorted and compared, not read in full; every other source line is read. The remaining test work is done in this phase's own chat, not a separate one.

Phase 14, sound effects, follows this phase. Approving the plan approves its method and the operating choices at its end. It does not approve downloads, sharing project material, spending money, removals, running the security tools or changes to the project: each of those is asked for when it comes up. The owner sees the pilot's results before the full read begins.

Some security wording of the approved draft is kept in the owner's private copy, because this repository is public. The private copy is complete.

## What success looks like

A developer starting with a clean checkout can build Proxic Arena, find a game rule, follow its implementation through the application and change the right component with confidence. A fresh Claude session can do the same without reading old phase plans or conversations.

The owner receives evidence that every line of project-owned source was reviewed, every project document was accounted for and the security checks apply to the build being released. Players retain the approved appearance, rules, saved data and workflows.

| Epic | Work | Evidence at completion |
|---|---|---|
| 1 | Inventory, pilot and baseline | Approved scope, pilot results, review records and repeatable measurements |
| 2 | Security and game integrity | Private record of requirements, attack test, tool results and decisions |
| 3 | Application architecture | Current and proposed designs, migration order and owner decisions |
| 4 | Game screen | Organized features and matching board behavior |
| 5 | Engine integration | Clear ownership of game state and verified game sequences |
| 6 | Pages, Deck Builder, server and database | Verified workflows and data preservation |
| 7 | Scripts, folders and infrastructure | A working build and release process with clear entry points |
| 8 | Documentation reconstruction | Current guides, old papers removed with approval and a fresh-session test |
| 9 | Permanent development standards | Short rules for keeping future changes consistent |
| 10 | Final verification and acceptance | Evidence tied to the closing release and the owner's decision |

**Outside this phase** — Sound effects, new cards or features, Commander, Two-Headed Giant, support for screens below 1920 × 1080 and new screen-reader support. Existing project code in these areas still belongs in the inventory. If a security requirement calls for a new feature, the owner decides between accepting the risk in writing and approving the feature separately.

## Instructions for Claude

### Work one area at a time

1. **Read and trace.** Read every source line in scope. Follow important behavior across files, including callers, data changes, error paths and what players see. Use earlier reviews as background.
2. **Report before changing anything.** Present a decision canvas for the area. Group routine cleanup. Give separate choices for changes to rules, visuals, player behavior, interfaces, stored data or deployment. Show proposed moves together so the owner can judge the resulting layout.
3. **Wait for the relevant decisions.** The owner selects what to implement. Record approvals, deferrals and decisions to leave something alone. Keep sensitive evidence and decisions private.
4. **Change one responsibility at a time.** Separate moves and renames from behavior changes. Keep each step reversible. Capture the existing behavior before a risky extraction, then compare the same scenarios afterward.
5. **Verify and revisit.** Run the relevant checks. Review the changed code, affected callers, tests and guides. Resolve unexplained differences before continuing. Reopen earlier areas when their assumptions change. Each round must cover new ground, verify a change or follow up on a finding.

Each canvas entry must state the location, evidence, consequence, proposed change, risk, expected player impact, verification method and decision. Distinguish a reproduced defect from a suspicion. An area is ready to close when a further review finds no new actionable issue and all previous findings have a recorded outcome. Treat a reproducible error, a conflict with an approved rule, an unowned responsibility, a documented maintenance problem or a measured regression as actionable. A preference for a different style alone does not justify another rewrite.

### Preserve owner control

- Test-code changes belong to the Testing Fixes chat, with one exception. When this phase moves, renames or splits code, it updates the matching tests in the same step: their paths, imports and names. It does not change what those tests check. Read all tests here, provide a precise handoff for everything else and record the resulting test change or decision. A handoff alone cannot count as a passing check.
- Obtain approval before any download, including a security tool. Give its name, source, purpose, cost, permissions and data handling. Outside review, sharing project material and spending money also require explicit approval.
- Obtain approval for removals. Confirm recoverability first, especially for files outside Git. Preserve Git history and unrelated work.
- Leave `docs/history/`, approved specs and recorded decisions unchanged until the removal step in Epic 8. The project's rules say the history is never edited. Approving this plan changes that rule for Epic 8 only, and the rule itself is updated in the same step as the removal.
- Keep open security findings in private notes on the owner's PC. Keep sensitive details out of public issues, canvases, repository files, build output and release notes. If private storage is unavailable, report that limitation without exposing details.
- Escalate serious security concerns privately and immediately. Seek an expedited decision, verified correction and release. Do not wait for unrelated cleanup.

### Review every source file for the same problems

| Area | What to examine |
|---|---|
| Correctness | Compare logic with approved rules. Check calculations, conditions, defaults, limits and empty, missing, repeated or late inputs. |
| State and recovery | Look for stale updates, duplicate work, ordering mistakes, partial writes and incomplete cleanup of timers, connections or listeners. |
| Efficiency | Identify unnecessary redraws, repeated calculations, excessive copying, redundant requests, avoidable database work and memory or storage growth. Measure suspected bottlenecks where practical. |
| Accumulated workarounds | Look for parallel versions of a feature, obsolete fallbacks, abandoned flags, unused paths and temporary fixes that survived later changes. Establish their purpose and callers before proposing removal. |
| Design and clarity | Identify mixed responsibilities, inconsistent patterns, duplicated rules, scattered configuration, unnecessary abstractions, vague names and obsolete comments. Preserve the reasoning behind valid constraints. |
| Test quality | Check meaningful outcomes, edge cases and recovery behavior. Identify assertions that can pass while the feature is broken. Record missing coverage before restructuring. |

## Epic 1 — Inventory, pilot and baseline

Start with the accepted Phase 13 commit. Record the revision, local differences and available material outside Git. The earlier estimate of 400,000 lines left out the browser and server tests. A count on December 26, 2026 found the following. Count again at the accepted revision.

| Part | Files | Lines |
|---|---|---|
| Pages and game screen | 295 | 158,000 |
| Server, with its database files | 312 | 54,000 |
| Engine integration | 67 | 41,000 |
| Scripts and GitHub checks | 226 | 90,000 |
| Tests | 782 | 225,000 |
| Current documents, including approved specs | 446 | 68,000 |
| Older documents in `docs/history/` | 81 | 110,000 |
| Protocol files, fixtures, data and other text files | 202 | 82,000 |

There are also 378 binary files, such as pictures and fonts. Reading all of this takes many sessions and a large amount of Claude usage.

**Pilot first.** Before the full read, take one small area through the whole process: read, report, decide, change, verify and update its records. Report the time and Claude usage it took, with an estimate for the rest. The owner then approves the full read, narrows it or changes the method.

**Coverage rules**

- Read every line of project-owned application code, styles, templates, engine integration, local engine changes, server code, schemas, migrations, scripts, configuration, GitHub workflows, tests and authored fixtures. Include the entire Deck Builder, even where Tidy-up 9 reviewed it.
- Read every project document, including phase plans, build notes, specifications, checklists, contributor instructions and loose working notes. Account for separate subjects within mixed documents.
- Inventory generated output, external libraries, base images and binary assets separately. Identify their purpose, source, version where applicable and references. Review project-owned inputs and modifications in full. Explain different treatment and obtain agreement on exclusions.
- Track inaccessible files and truncated reads as outstanding. A search, automated scan, previous audit or passing test cannot establish that a file was read.

**Keep four private working records.** Keep these outside the permanent guides, in the project's `local/` folder, which Git ignores. Update them as work proceeds so a new session can continue without guessing. They exist only on the owner's PC, so agree on a private backup place with the owner before the first security finding is written down. Never use the public repository for it.

| Record | Minimum contents |
|---|---|
| Source coverage | Path, revision, total lines, exact ranges read, purpose of each section, findings, decisions, resulting paths, evidence and status |
| Document inventory | Original path and section, current information, supporting evidence, conflicts, destination, proposed disposition and approval |
| Security verification | Requirement, applicability, evidence, result, finding, decision, retest and reviewed revision |
| Session handoff | Last completed range, next unread range, outstanding approvals, changes since the last review and checks still due |

Read large files in consecutive ranges. Check for gaps against the actual line count. Keep **read**, **changed** and **verified** separate. When lines move, reconcile the old and new revisions. Review all added or modified code and affected behavior. At closure, compare the records with the final file inventory, including additions, removals and renames.

**Before measurements.** Record the machine, browser, supported resolution, build, dataset, board scenarios, cache state and repeat count. Measure page loads, download sizes, redraws on busy boards, test duration, memory over repeated games, server workload and representative database timings. Agree on tolerances for normal variation. Record unavailable measurements explicitly.

Reconcile the Phase 12 carryovers, flaky tests and earlier deferred items against the starting revision. Give each live item one entry and a destination. Present the pilot's results, the inventory, exclusions, measurement plan and remaining issues for approval before routine changes begin.

## Epic 2 — Security and game integrity

Use [OWASP ASVS 5.0.0](https://asvs.owasp.org/) through Level 2 as the proposed verification target. Include applicable Level 1 requirements. Together the two levels hold 253 requirements. Use the [OWASP API Security Top 10, 2023 edition](https://api-security.owasp.org/editions/2023/en/0x03-introduction/) as a second check on coverage. Add Proxic Arena's own game rules and deployment requirements.

Record the build and configuration being reviewed, what information each role is allowed to receive and which component enforces each decision. Use an isolated test copy with test accounts and synthetic data for behavioral checks. Do not perform active tests against the live site. Document material differences between the test environment and the deployed configuration.

Begin by confirming the status of the concerns recorded before this phase, and settle them first. Treat them as prior reports until verified. Keep details in the private record.

| Area | Evidence the review must address |
|---|---|
| Accounts | Password handling, sessions, sign-out, resets, invitations, email changes and Discord linking follow approved account rules. |
| Permissions | Players, spectators, guests and administrators have only the intended access to decks, shares, rooms, reports and administrative actions. |
| Game integrity | The server and engine enforce permitted actions, priority, turn order and the authoritative match result. Reconnection preserves completed actions and records each result once. |
| Hidden information | Each role receives only permitted information about hands, libraries and face-down cards during play, spectating and reconnects. Check the information delivered as well as the visible screen. |
| Data protection | Account details, private decks, saved matches and backups follow the intended access and retention rules. |
| Application inputs | Decklists, uploads, pictures, chat and reports have defined validation, size limits and safe error handling. |
| Service availability | Resource limits and recovery behavior are defined for sign-ins, rooms, searches, print jobs and long-lived connections. |
| Unraid and containers | Service exposure, container privileges, storage permissions, configuration and secret handling match documented operational needs. |
| Dependencies | Record library and base-image versions, applicable published security notices, ownership and update decisions. |
| Database | Access permissions, integrity constraints, retention, backups and restoration protect player records. |
| GitHub and releases | Workflow permissions, protected credentials, build inputs and release responsibilities are documented and appropriately limited. |
| Logs and errors | Logs and reports support diagnosis while protecting credentials, personal data and hidden game information. |

**Attack test.** On the isolated test copy only, act as a dishonest player and try to break each area in the table above. Examples are reading an opponent's hand, opening someone else's private deck, acting out of turn, using an administrator action from a player account and flooding the server with requests. Use test accounts only. Record each attempt and its result, including the attempts that failed.

**Two security tools.** Run both after the read of this epic, so their results check the review and do not steer it.

| Tool | Status | Before it runs |
|---|---|---|
| Cloudflare's security audit skill | Installed December 26, 2026 | The owner approves the run. Its own estimate for Arena is about 259 agents and 4.7 hours at medium effort. It also asks to send the names and versions of public libraries to a public list of known weaknesses. |
| Claude Security plugin | Installed | The owner approves the run, after seeing its scope and expected usage. |

Compare the two lists with the review's own findings. Confirm each reported problem in the code or on the test copy before proposing a fix. A tool's clean result does not pass a requirement by itself. Keep both reports private.

**Private verification report.** Give each requirement a versioned ID or a clearly named game-specific rule. Record the expected outcome, evidence, actual outcome, affected build and date. Account for every requirement, including those that produced no finding.

| Result | Meaning |
|---|---|
| Passed | Evidence demonstrates the expected outcome for the reviewed build. |
| Failed | A requirement is unmet. Record impact, priority, corrective action and the retest result. |
| Accepted risk | The owner explicitly accepts a documented remaining risk in writing. Record the reason and when to reconsider it. Preserve the original finding separately from passes. |
| Not applicable | Explain why the requirement is outside this system or configuration. |
| Unverified | Evidence is missing, incomplete or stale. Keep the item open. |

A missing check cannot be closed by accepting an unknown risk. Report totals by result. Recheck corrections as they land and reopen affected items after later changes. Final security acceptance belongs in Epic 10.

## Epic 3 — Application architecture and dependencies

**Before major restructuring, show the owner how the application fits together today and how it should fit together afterward.** Security corrections approved for urgent release may proceed separately.

1. Map the current folders, entry points, major components, interfaces and dependencies. Show who owns game state, rules, presentation, persistence and external integrations.
2. Trace representative workflows end to end. Include loading a deck, joining a room, resolving a game action, reconnecting and saving a result. Identify where decisions are made and where data changes.
3. Identify circular dependencies, competing sources of truth, unrelated components sharing files, duplicate implementations, misplaced helpers and configuration scattered across features.
4. Present current and proposed layouts side by side. For each move, explain the problem, destination, public interface, affected callers and tests. Show what stays in place and why.
5. Agree on the dependency direction, migration order, verification scenarios and rollback points. Obtain approval for the design before moving components across the project.

### Rules for splitting and organizing files

- Evaluate every source file by responsibility. Split unrelated components even when their file is short. A file running to thousands of lines requires an explicit decision explaining what belongs together.
- Keep a feature's UI, state, operations and helpers near the feature. Give shared code a clear purpose and owner. Avoid miscellaneous utility folders, duplicate abstractions and files that only pass calls through.
- Keep one authoritative implementation of each shared rule where practical. Explain intentional duplication, including separate user feedback and server enforcement.
- Extract one responsibility at a time. Update imports, references and current guides together. Check initialization order, dependency cycles, event ownership, saved state and styles.
- Compare the result with the approved design. Judge the result by whether a developer can find and change one responsibility without navigating unrelated code.

**Completion test.** The owner can see where each important decision belongs, which modules may depend on one another and how the change can be reversed. Reconcile the implemented structure with this map in Epic 10.

## Epic 4 — Game screen

Read the battlefield, card layout, stack, combat, controls, dialogs, effects and shared UI in full. Compare representative dealt boards against the approved visual standards at supported resolutions. Include busy boards, transitions, pending decisions and reconnects.

If the battlefield mixes layout, card positioning, combat controls, stack presentation and independent dialogs, give each a proposed home. Keep genuinely shared board coordination together. Choose the boundaries from the code.

Capture matching before-and-after scenarios. Run the full test suite after each battlefield extraction. Compare appearance, interactions, state and redraw performance. Resolve unexplained changes before the next extraction.

## Epic 5 — Engine integration

Review the game controller, event ordering, rule decisions, state synchronization and recovery. Record why each local engine modification exists, whether it is still needed and how a future engine update would affect it.

Separate independent responsibilities in reversible steps. Replay the same scenarios before and after each controller extraction and run the full suite. Compare legal actions, priority, event order, resulting game state and match records. Preserve the approved rules.

## Epic 6 — Pages, Deck Builder, server and database

Read all pages, including Lobby, rooms, Hall of Champions, Deck Depot, Account, Admin, Sign In, Report a Problem and the complete Deck Builder. Trace each workflow through the server, storage and background tasks. Include accounts, matches, chat, records and email.

Apply the architecture decisions to older code and duplicated page logic. Check queries, indexes, migrations, data relationships, interrupted operations, retention and growth. Confirm references from older supported data and recovery workflows before proposing removal of tables or columns.

Verify restoration on an isolated copy before approved data changes. Demonstrate that representative accounts, decks, match histories and statistics survive the update. Record the rollback procedure and results.

## Epic 7 — Scripts, folders and infrastructure

Inventory build, test, deployment, maintenance and recovery scripts, GitHub workflows, folder conventions and configuration. Trace every invocation, including scheduled or manual tasks outside the repository when the owner makes them available.

Consolidate equivalent scripts only after confirming their callers, options and outputs. Verify a clean build, tests and the documented release process on the approved test copy. Check moved paths, including case-sensitive paths, workflow references and imports.

Present old branches, local work folders and obsolete scripts for separate removal decisions. Identify unique or uncommitted work before recommending deletion. Reconcile any files still without an owner or review assignment.

## Epic 8 — Reconstruct the documentation

Start the inventory in Epic 1 and verify guidance while reviewing the corresponding code. Finish with one organized set of current references. A reader should never have to compare old builds to learn which rule applies.

### Copy what still applies, then remove the old papers

The owner decided on December 26, 2026 that finished phase papers, approved specs and recorded decisions are removed once their current content has a new home. Source comments refer to those papers about 14,700 times, and some scripts and checks may read them, so the order matters:

1. **Read each paper by subject.** List every rule, reason and decision that is still in force, and its new home.
2. **Copy into the current guides.** Owner decisions still in force go into the guide for their subject, in the present tense, marked as the owner's choice so nobody reverses them by accident.
3. **Clean the source comments file by file.** Do this during Epics 4 to 7, while each file is already being read. Replace a reference with the rule or reason itself. Drop comments that only tell the history of a change. Database update files that have already run must not change at all, comments included. List their references as known exceptions.
4. **Update everything that reads the old paths,** including scripts, checks, links and instruction files.
5. **Prove nothing still depends on them.** Search for remaining references, then run the full test suite and the fresh-session test on a copy with the papers already removed.
6. **Show the owner the final list** and obtain approval for the removal itself. Mark the last commit that contains the papers with a Git tag, so any of them can be recovered.
7. **Remove them in one separate change** that contains nothing else and can be reversed.

Required licenses, notices and the CHANGELOG stay.

### Reconcile the original material

1. **Read by subject.** A single build note can contain a permanent rule, an obsolete workaround and unfinished work. Give each a separate disposition.
2. **Compare overlapping sources.** Find repeated and contradictory statements across phase plans, specifications, build notes, guides and Claude instructions. Identify one authoritative destination for each surviving subject.
3. **Verify accuracy.** Check descriptions of actual behavior against the final code, tests, configuration and observed results. Check intended rules against approved decisions. If they conflict, record both and ask the owner. Do not silently document a defect as intended behavior.
4. **Rewrite in the present tense.** Remove build diaries, completed tasks, stale prompts, patch summaries and changelog wording from active guides and source comments. Preserve constraints, the reasons behind important decisions and version details needed for compatibility or recovery.
5. **Separate future work and required records.** Put confirmed, approved future work on the ROADMAP. Keep required licenses, notices, historical release records and recovery instructions in their appropriate locations.
6. **Show what will disappear.** Present a grouped list of files to keep, rewrite, merge, move or retire. Trace each unique requirement to its destination. Check recoverability and obtain approval before removing originals. Update all links, scripts and instructions that relied on the old paths.

**Example of the writing standard**

> Old working note — “Added the reconnect fix in Phase 12 and adjusted it again in the next build.”
>
> Current guide — “When a player reconnects, the game restores that player's view of the match. The same visibility rules apply before and after reconnection.”

The example illustrates the wording. Confirm the actual rule before publishing it.

### Give each subject one home

Use the repository's conventions where possible. Split long subjects into focused pages linked from a short index. Other guides should link to the authoritative explanation.

| Proposed home | Contents |
|---|---|
| `README.md` | Purpose, supported scope, quick start, reading order and links (since Decision 189: only how to install Arena) |
| `docs/game/` | Current rules, supported formats, screen behavior, visibility, reconnects and known limitations |
| `docs/architecture/` | Component map, dependencies, boundaries, game state, engine integration, data flow, storage and lasting design decisions |
| `docs/development/` | Folder ownership, coding conventions, approved visual standards and rules for future changes |
| `docs/build-and-test/` | Prerequisites, configuration, build commands, test workflows and release requirements |
| `docs/operations/` | Unraid, deployment, updates, backup, restoration and rollback without secrets or unresolved sensitive details |
| `CLAUDE.md` or equivalent | Short starting instructions, owner approval boundaries and links to the relevant guides |
| `ROADMAP.md` | Approved outstanding and future work |

### Prove the guides work from a fresh start

Define the tasks here and run them once the Epic 9 standards and final guides are in place. Use a genuinely fresh Claude session with the approved checkout and no prior conversation history, saved project memories, retired plans or audit notes. Claude sessions in this project load saved memories by default, so confirm that none are loaded before the test starts. Start at the README and project instructions. Give the session these tasks without supplying the answers.

- Explain the application, its current scope and the responsibilities of the major components.
- Locate an approved rule, follow one game action from the screen through the engine and server, and identify its tests.
- Identify the correct home for a feature change and the coding, visual and approval rules that apply.
- Build and test the approved copy using the written instructions and available approved prerequisites.
- Locate and explain the release, recovery and rollback procedures without publishing a release.
- Identify remaining work from the ROADMAP.

Record the paths used, outcomes, missing steps, contradictions and any help required. Repair the guides and repeat failed tasks in a fresh session. If an independent session or required environment is unavailable, record the test as pending. Check all internal links and references to retired paths.

## Epic 9 — Permanent development standards

Put the following rules into the existing contribution and review process. Keep the full standards in the development guide and a short reminder in the Claude instructions. Avoid another permanent document for each build.

| For every future change | Evidence before completion |
|---|---|
| Follow the agreed architecture | The feature has a clear owner, uses the approved dependency direction and follows naming conventions. |
| Keep responsibilities focused | New components have a clear purpose. Unrelated additions have been separated. Growth in a large file is explained. |
| Reuse existing behavior | Equivalent helpers and rules were checked before adding another implementation. Superseded paths and temporary workarounds are removed when safe. |
| Preserve approved behavior | Relevant tests and representative scenarios pass. Any intended player-facing change has the owner's decision. |
| Maintain the current reference | Update the affected guide in place with the change. Check links and examples. Keep progress notes temporary and completed work off the ROADMAP. |
| Keep security evidence relevant | Revisit controls affected by changes to permissions, private information, dependencies, configuration or releases. Keep sensitive details private. |

Apply this checklist to a representative Phase 15 change. Confirm that a contributor can follow it using the repository alone. Fold short checks into the existing review template where available. Obtain approval before introducing new tooling. Run the fresh-session test from Epic 8 against these finished instructions.

## Epic 10 — Verify the closing build and obtain acceptance

1. **Play through the game.** Give the owner a checklist, representative boards and a test build. Include a complete game, reconnects, spectating, saving a deck and checking a result. Complete the agreed manual jump check. Record the owner's decision on each issue. Fix it or put approved future work on the ROADMAP. Keep security decisions separate.
2. **Repeat the baseline.** Use the same conditions and present each measurement beside its starting value, change, agreed tolerance and explanation. Investigate regressions. Repeat affected scenarios after corrections.
3. **Reconcile the entire project.** Review the final inventory against the coverage records and the actual structure against the approved architecture. Verify added, moved and changed files, callers and documentation. Complete a final project-wide pass. Resolve any new actionable issues and repeat the affected checks until the closing pass is clear.
4. **Repeat security verification on the release candidate.** Record the exact commit, dependency versions and configuration reviewed. Reconcile every requirement against that candidate. Repeat affected checks, reverify fixes and repeat critical account, permission, hidden-information, reconnect and match-integrity checks. Explain why any retained evidence still applies. No failed or unverified requirements may remain open. Show written risk acceptances separately.
5. **Confirm release readiness.** Check the recovery evidence, test handoffs, documentation results and remaining decisions. If the candidate changes, reopen every affected check, update the evidence and identify the new candidate.
6. **Close the release.** Follow the approved release process. Record the first GitHub run for the exact closing build. If a required check fails, preserve that result, investigate and report it. A successful retry does not satisfy the first-run requirement, with one exception: the failure was proven to come from outside the project, such as a GitHub or download service outage. Record the evidence and have the owner agree. A test that fails at random is a project problem and does not qualify.

### Owner's acceptance checklist

- [ ] Every project-owned source line has been reviewed. The final inventory reconciles with the records and agreed exclusions.
- [ ] The implemented architecture matches the agreed design. Unrelated responsibilities have been separated or retained by explicit decision. Large files that remain have a documented reason.
- [ ] Every finding has a recorded outcome. Approved changes are verified. The final pass found no new actionable work.
- [ ] All original documents are accounted for. Current subjects have one authoritative home. Old papers and obsolete working material were removed with approval and the fresh-session test passed.
- [ ] Permanent development rules are in place and have been exercised.
- [ ] The security report covers the closing build. The attack test and both security tools were run, and each result has an outcome. All applicable requirements passed or have a specific written risk acceptance. No unverified items remain.
- [ ] No unapproved changes to rules, appearance, workflows or player data remain. Agreed performance thresholds and recovery checks are met.
- [ ] Testing Fixes handoffs are resolved or have an explicit disposition. The owner completed the play-through and agreed manual checks.
- [ ] All required GitHub checks passed on the first run of the closing release, or the owner agreed that the only failure came from outside the project.
- [ ] The owner reviewed the closing evidence and accepted Phase 15.

## Choices the owner has made

Decided on December 26, 2026. More choices are in the private copy.

| Decision | Choice |
|---|---|
| Old papers | Copy what still applies into the current guides, then remove the old papers. See Epic 8. |
| Closing run | Allow a retry only when the failure is proven to come from outside the project and the owner agrees. |

## Operating choices, approved with the plan

They do not authorize downloads, external sharing or releases.

| Decision | Recommendation |
|---|---|
| Pilot | Take one small area through the whole process first, then approve the full read with real time and usage numbers. |
| Security scope | Use ASVS 5.0.0 through Level 2, the API Security Top 10 and the game-specific requirements in Epic 2. |
| Security tools | Run Cloudflare's skill and the Claude Security plugin once each, after the Epic 2 read. |
| Private records backup | Copy the records to a private place the owner chooses, outside the public repository. The place is still to be chosen. |
| Documentation rounds | Complete one consolidation and final review, then recheck corrections and subsequent changes. |
| Manual jump check | Check affected boards and representative boards using changed shared code. Keep this separate from the owner's play-through. |
| Large file splits | Approve the design first. Perform the largest extractions late in each area, after recording behavior and test coverage. |
| Releases | Release once per completed area with approved changes. Handle urgent security corrections separately. |
| Independent review | Consider a separate review of the sensitive areas before final acceptance. Agree on scope, access and cost before any engagement. |

**First step after approval** — Confirm the accepted Phase 13 revision and available project material. Begin Epic 1 with the pilot, then present the inventory, exclusions, baseline and decisions needed before routine implementation.
