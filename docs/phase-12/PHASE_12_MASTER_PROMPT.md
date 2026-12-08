# Phase 12 — Battlefield Standardization

**Master prompt for the development agent | Owner review draft, revision 4 | December 8, 2026**

> **Phase 12 is not a collection of cosmetic fixes. It establishes a permanent, unified design, communication, language, interaction and presentation architecture for the battlefield. Every existing and future battlefield component must conform to the approved standards.**

## 1. Authority, intent and scope

This document consolidates the owner's Phase 12 direction and the agent's December 8, 2026 understanding. It is a review draft, not authorization to build or release. Once approved by the owner, it becomes the controlling Phase 12 direction, subject to existing binding project requirements and explicitly approved exceptions. Reconcile it with the roadmap, AGENTS.md, existing specifications, amendments and owner decisions before proceeding. Flag conflicts; do not silently override an approved requirement.

**Scope is the battlefield experience only:** the gameplay screen where cards are played, including its directly associated overlays, controls, stack, play log, inspection, player displays and supporting presentation data. Other game pages are excluded. Necessary supporting changes must be tightly scoped and approved; this is not an authorization for an engine rewrite, an application-wide redesign, new game features, a full refactor or security audit.

The battlefield must feel as though it was designed by one person, using one coherent system. It must let players understand at a glance:

- The current state of cards, players and the game.
- What abilities and effects are active, what they mean, and what is affecting a card.
- Whose action is required, what the action is, and what legal choices are available.
- What just happened, why when relevant, and what the result was.

The interface should communicate the complexity of Magic without adding complexity of its own. Preserve the approved game identity, rules, gameplay flow, stability and performance. Do not redesign for novelty.

### Authority classification — discovery first, no predetermined build

This phase is discovery-led: investigate, challenge assumptions, compare alternatives, propose standards, obtain approval, implement only the approved changes, and continue discovery and verification. Approval of this prompt authorizes the direction and required discovery process, not the construction of every suggested solution in it.

**Binding owner requirements (MUST):** battlefield-only scope; complete card, ability, mechanic and interaction coverage as defined in Section 2A; unified visual identity and graphic/message consistency; clear, rules-accurate language; predictable layering, input behavior and presentation; accurate and accessible visible game-state communication (including granted abilities such as haste); minimum necessary interruption without removing required decisions; protection of prior phases and private information; Forge is the authoritative rules engine and its files are read-only absent separately authorized patch approval; compliance with official applicable Magic: The Gathering rules is mandatory (Section 1A); persistent context and evidence; numbered canvases with plain-English questions, contextual explanation and explicit owner approval of every proposed change before implementation; owner-controlled release and acceptance. Previously approved project requirements remain binding until the owner explicitly changes them.

**Mandatory subjects of discovery, not predetermined features:** every category, component family, backlog item and known issue must be investigated. Discovery may conclude that a component is already compliant, should be retained, requires correction, or needs a different approach. No requirement to create a new component merely because a category is named.

**Proposals (NOT approved designs):** the seven-system organization, component anatomy, example text, icon allocation, exact layering, channel hierarchy, window designs, catalog format, record formats, technical architecture, candidate testing approaches and proposed gate sequence are starting hypotheses. All examples, figures, recommendations, mockups and suggested implementations are nonbinding unless separately approved. Where wording elsewhere sounds prescriptive about a particular solution, interpret it as a candidate for discovery, not build authorization, unless it is a binding owner requirement or verified existing approval. Do not use this rule to weaken any binding requirement.

The agent must independently evaluate the proposals against real application evidence, including alternative approaches, tradeoffs, existing successful components and simpler solutions. Challenge or recommend replacing any proposed approach that does not serve the objectives. Provide a numbered canvas and specific owner decision for proposed changes, including any change to a binding rule. The owner may choose to retain existing behavior, approve an alternative, revise the proposal or reject it. Do not blindly reproduce the visual guide or treat the documents as an implementation checklist.

### Document relationship

- `PHASE_12_MASTER_PROMPT.md` is the authoritative requirements document after owner approval.
- `PHASE_12_VISUAL_GUIDE.html` is a self-contained, offline visual review aid. Open it in a browser; it includes interactive demonstrations and concept comparisons.
- The `visuals/` folder contains the static figures embedded in this Markdown document. All figures are illustrative, not approved artwork, component dimensions, colors, layouts, exact layer orders or implementation specifications. Do not copy these designs literally.
- The agent must create and maintain `PHASE_12_DISCOVERY.md`, `PHASE_12_APPROVED_STANDARDS.md`, `PHASE_12_CONTEXT.md`, `PHASE_12_DECISIONS.md`, and a numbered canvas index (or equivalent existing project artifacts with explicit mappings). Incorporate binding standards and workflow rules into AGENTS.md and relevant specifications, subject to owner approval. See Sections 11A and 11B.

## 1A. Mandatory rules-engine protection and Magic rules compliance

These two requirements are binding owner rules, not proposed design solutions. They apply throughout discovery, design, implementation, testing, release and future battlefield development. Neither general Phase 12 approval nor approval of a presentation canvas waives them.

### Rule 1 — Forge is the rules engine; do not modify its files

Forge is the authoritative rules engine for this project. Treat its source code, card definitions/scripts, rules data, bundled or vendored engine files and other Forge-owned artifacts as read-only. Inspect and test Forge as needed for discovery, but do not edit, replace, regenerate, delete, upgrade or otherwise alter those files, directly or indirectly, without the owner's separate explicit authorization for the specific patch. Do not bypass this restriction through build scripts, dependency changes, runtime monkey patches, copied engine logic or a shadow rules engine in the application.

Keep Phase 12 work in the application's authorized presentation and integration boundaries. The interface must consume and accurately present authoritative engine state, legal actions and outcomes; it must not invent or override rules, legality, timing or game-state transitions. If the data needed for a truthful display is unavailable, investigate existing supported interfaces and document the limitation rather than guessing or fabricating state.

If a Forge patch appears necessary, stop work on the affected change before modifying any Forge file. Investigate the cause and distinguish an engine defect or limitation from a presentation/integration problem. Present a separate patch proposal using the mandatory numbered-canvas process: explain in plain English what is happening, why a patch is needed, relevant Magic rules and evidence, affected files and exact proposed scope, alternatives including a no-patch option, compatibility risks, verification and rollback plan. Obtain explicit owner authorization specifically for that Forge patch. Ordinary canvas approval, general design approval and prior patch approvals are not authorization to change Forge. Record the decision and scope in the durable decision register. If not authorized, leave Forge unchanged, record the blocker and continue only independently authorized work.

Identify the protected Forge paths and baseline version or file manifest at the start of the phase. Verify protected files remain unchanged against that baseline and any separately authorized patch record before implementation handoff and release. Report unexpected differences; do not silently overwrite unrelated existing changes.

### Rule 2 — Respect official Magic: The Gathering rules

All battlefield communication and interactions must be faithful to the applicable official Magic: The Gathering Comprehensive Rules, current authoritative Oracle card text and relevant format-specific rules. Research and cite the applicable rule or ruling when behavior is uncertain or a proposed change could affect rules meaning. Record the reference version/date and any discrepancy with the installed Forge version; do not assume a UI simplification, existing behavior or engine output proves that a rule is correct.

Forge remains the runtime authority for executing gameplay; official Magic rules are the standard for evaluating correctness. Preserve legal choices, priority and response opportunities, casting and activation costs, targeting restrictions, optional versus mandatory decisions, timing, ordering, zones, hidden information, replacement effects, triggers, combat, counters, continuous effects and all other applicable rules interactions. These examples are not an exhaustive inventory. Do not change official card rules text, silently automate a strategic decision, omit a required choice, permit an illegal action, or reinterpret an effect for visual or language convenience.

If Forge, the integration or the existing interface appears inconsistent with official rules, record the relevant card/mechanic, official source, reproducible evidence, actual and expected behavior, and affected coverage records. Do not conceal the discrepancy or compensate by implementing competing gameplay logic in the UI. Propose an approved presentation/integration correction where appropriate; if a Forge patch is required, follow Rule 1. Escalate unresolved rule questions to the owner with a numbered canvas and evidence before proceeding on the affected item. No visual or UX approval authorizes a deviation from Magic rules.

Include rule fidelity and Forge protection in every applicable discovery record, canvas proposal, specification, verification record and acceptance review. Document these binding rules in the persistent context and approved project standards, including AGENTS.md through the established approval process.

## 2. Discovery is a requirement, not a checklist

The owner cannot reasonably identify every battlefield communication defect, mechanic, graphical inconsistency, awkward message, missing indicator or unnecessary interaction. **The agent owns discovery.** All examples, known issues, previous phase references and backlog items in this document are starting points, not the limits of the phase.

Review the actual application, rendered gameplay, relevant source code and message pathways, approved specs, roadmap, supported mechanics, existing assets, Mechanics Lab and representative real games. Include every prior development phase that contributed to the battlefield, not only Phases 9 and 10. Review all existing components; change those that fail the approved standard. Do not assume a component is acceptable simply because it previously shipped. Identify unsupported cards and mechanics explicitly; do not silently enlarge scope to implement unsupported gameplay.

Create a living inventory of component families, variants, game states, messages and interaction paths. Map them to the existing implementations and proposed shared systems. Record missing or incorrect data, inconsistent styles, redundant windows, language defects, layering conflicts and scenarios where independently correct components fail when combined. Continue discovery throughout the phase, including during testing. Group findings by reusable solution, but identify each proposed change and obtain explicit owner approval with a numbered canvas for every change, individually or as part of an explicitly approved, fully enumerated batch.

For each finding record: identifier, category, observed behavior, evidence (screenshot/repro/spec or code reference), affected players/mechanics, player impact, severity, proposed standard/component, dependencies, scope, approval status, test and closure evidence. Mark out-of-scope discoveries separately. Account for the entire card and mechanic population under Section 2A, not just component families or representative examples. Unknown, unsupported and unverified cases must be visible in the coverage records; they do not count as verified passes.

## 2A. Exhaustive card, ability and mechanic coverage — mandatory, no sample-size stopping rule

**Every card, every ability, every mechanic and every battlefield-relevant interaction must be accounted for.** Discovery must cover the entire actual card catalog and the engine's full mechanic/ability inventory, including rare, old, unusual, multiplayer (where applicable), new and non-keyword effects. A review of 10, 100, 1,000 or any other arbitrary number of cards is not completion. Neither the examples in this prompt nor a list of common mechanics is a sufficient coverage boundary.

### Establish and reconcile the full population

- Identify the authoritative card database(s), engine card definitions/scripts, mechanic registries, rules/keyword references applicable to the engine version, format restrictions, supported content, generated objects, event/message sources and available test tooling. Record versions, sources, extraction method and actual counts. Cross-check these inventories against one another and explain discrepancies. Include cards not currently selectable or supported in the app's catalog and engine inventory; distinguish catalog-only, excluded and unsupported cases. Where external official Magic references are necessary to detect missing mechanics or cards, compare the applicable official corpus to the actual catalog and record differences and scope limits rather than silently ignoring them. Do not claim access to a complete population until the evidence establishes it.
- Create a durable, machine-readable coverage register (format and location to be proposed) with a stable record for every card/rules identity and traceable links to all relevant catalog entries/printings. Distinct faces, modes, alternate characteristics, tokens, copies, transformations, emblems and other generated game objects need coverage wherever they have distinct battlefield behavior. Identical printings may share evidence only with a documented equivalence mapping; no records may disappear from the denominator.
- Inventory every keyword and non-keyword ability, ability variant, mechanic, cost, trigger, replacement/prevention/continuous effect, state, player effect, choice, timing or priority situation, zone transition, combat relation, message/prompt path and other battlefield-relevant behavior found in the sources. Include conditional and optional branches, multiple targets, dynamic quantities, granted and removed abilities, expiration, simultaneous effects, unusual interactions, and different player perspectives. Discover additional categories rather than stopping at these examples.

### Map every card and behavior to the standards

For each card/face/variant and each relevant ability/mechanic, link its actual implementation path(s), visible game state, communication channels, graphics/indicators, wording, interaction/decision paths, layer/lifecycle requirements and evidence. Explicitly mark genuinely non-applicable criteria with reasons. Identify missing state, unsupported mechanics, inconsistent visual or language treatments, unclassified engine paths and special cases. Cross-reference the card-level register with a mechanic/ability matrix and the battlefield component compliance matrix. Use automated extraction and comparison where feasible; document limitations and investigate unmapped records instead of dropping them.

Shared implementations are encouraged. It is not necessary to design a separate window, icon or canvas for every card or manually replay every printing. Group cards only where evidence shows the same relevant behavior and constraints; maintain an explicit mapping of every member to the shared implementation and verification. Distinct branches and card-specific exceptions need separate evidence. Do not infer that all cards with the same keyword are equivalent without examining their actual behavior. A sampled play-through is supporting evidence, not a replacement for population-wide mapping and verification.

### Verify coverage without an arbitrary stopping point

Propose a practical scalable verification strategy for the complete population: automated enumeration, static mapping checks, rules/engine scenario tests, parameterized tests, and actual rendered gameplay evidence for each distinct relevant behavior/variant and interaction class. Include complex combinations, crowded boards, edge cases and recovery. Distinguish complete catalog accounting from exhaustive testing of every theoretically possible board state or combination of cards; do not claim the latter. Where an exact combination cannot be tested, document risk, coverage rationale and any remaining limitation for owner decision.

Track at minimum: total population, inventoried, mapped, verified, compliant, defect found, pending approval, pending implementation/verification, unsupported, excluded, blocked and unknown. Define status meanings and reconcile denominators; distinguish card counts from behavior/branch counts. Show explicit outstanding lists and evidence links. A card with multiple behaviors is not fully verified until every relevant behavior is accounted for and verified or explicitly dispositioned. Do not present mapped-only or unsupported entries as passing. Refresh the population and coverage as new discoveries or content changes occur. Checkpoints must preserve the last completed partition and outstanding records so context loss cannot cause skipped cards or repeated work.

### Closure rule

No arbitrary sample limit, time budget, agent context limit or successful representative demo may be used to declare Phase 12 complete. Every population entry and distinct relevant behavior must have a traceable disposition: verified compliant, corrected and verified after approval, or explicitly documented limitation/exclusion/deferral with owner decision. Missing records, unknown mappings and unreviewed paths remain open. Report complete accounting separately from verified compliance; approved exceptions must never be represented as tested or compliant. If tooling, data availability or engine limitations prevent complete verification, explain the exact gap and propose how to close it; only the owner may accept a documented exception. The phase remains battlefield standardization, not authorization to implement every unsupported Magic mechanic or rewrite the engine. Report unsupported functionality for owner disposition and separate future scope if needed.

The full coverage methodology, evidence thresholds and proposed solutions require owner review; the obligation to account for the entire population is non-negotiable.

### Seven integrated standards

![Seven standards that form Phase 12](visuals/01-seven-standards.png)

| Standard | Governs |
| --- | --- |
| Visual design | How every battlefield component looks and behaves visually. |
| Presentation architecture | How components render, overlap, receive input and coexist. |
| Communication | What is communicated, when, why, to whom and through which channel. |
| Language and messaging | How instructions, reports and labels are worded and structured. |
| Interaction | How players select, decide, respond and act. |
| Inspection and information | How current abilities, effects and additional detail are accessed. |
| Architectural enforcement | How these standards are reused and protected in future work. |

## 3. Battlefield Design System — mandatory foundation

Visual consistency is a primary acceptance criterion, not an optional polish pass. Investigate the existing design system and propose how to establish or extend a coherent approved standard before correcting individual graphics; preserve successful existing components. The result must not look like a collection of independent components introduced in different phases. Components that serve the same purpose must have the same recognizable anatomy, style, terminology and behavior, regardless of the mechanic that invoked them. Different component families may have different layouts, but must share a coherent visual language.

![Inconsistent versus standardized message families](visuals/02-message-family.png)

The agent must inventory and standardize the appearance of all in-scope components, including windows, notices, prompts, reports, buttons, player medallions, graphics, icons, card marks, counters, arrows, highlights, tooltips, inspection, stack, played-card previews, trays, turn headers, play-log presentation, animations and other discovered components. Existing approved styling and sizing are the starting point, not a license to invent a new theme. Retain the existing frame, medallion and `WHO · CARD` convention where appropriate; propose any change to these binding conventions for owner approval.

Define artistic direction, semantic colors, typography and hierarchy, icon family and asset quality, component dimensions, padding/spacing, borders/frames, background, transparency, corner treatment, alignment, visual states (normal/hover/focus/selected/disabled/error), placement, overflow, wrapping, motion and transitions. Define when each variant is used. Do not rely on color alone to convey meaningful game information. Maintain readability and hit targets at supported screen sizes, including crowded boards. Design compact and expanded forms that belong to the same family.

![Illustrative visual language for icons, arrows and controls](visuals/03-design-language.png)

Build reusable component families and central design definitions where appropriate. Avoid arbitrary styles, duplicated windows, card-specific CSS and one-off graphic systems. A standard change should propagate predictably to all consumers without requiring scattered individual fixes. Exceptions must be documented, justified and approved. Show representative components together in realistic battlefield canvases, not only in isolation. Compare existing screenshots against proposals; show at least three drawn directions per canvas as required by the existing process. The owner chooses the direction; examples in this package are not the chosen design.

## 4. Battlefield Presentation Layer Architecture — mandatory foundation

The owner has observed combat arrows appearing above a component in some situations and underneath it in others. Investigate the architectural cause rather than patching a single z-index. Establish a centrally governed presentation architecture with deterministic layer relationships and input priority for all battlefield elements.

![Illustrative layer hierarchy and overlapping battlefield components](visuals/04-presentation-layers.png)

Inventory current rendering roots, stacking contexts, transforms, clipping, SVG/canvas/DOM overlays, portals (if applicable), event handling and lifecycle behavior. Define a central source of truth for semantic layers and component assignments; choose an implementation suitable for the existing technology rather than mandating a rewrite. Document the relationship between backgrounds/zones, cards/tokens, marks/counters, highlights, combat and targeting arrows, animations, stack, previews, trays, notices, interaction prompts, tooltips, inspection, decision windows, chat and any additional discovered overlays. Exact layer order is a design decision to be approved; a higher visual layer is not automatically a higher input priority.

For each layer/family define the purpose, ordering, placement constraints, allowed overlaps, what must remain visible, clipping boundaries, pointer and keyboard behavior, focus rules, lifetime, and authorized contextual priority changes. Define how concurrent components and conflicts are resolved, including multiple prompts, inspection while choosing, stacks and animations. No component may arbitrarily assign itself a top priority or change layer based on incidental creation order, re-render, parent container or unrelated board updates. Non-interactive arrows/effects must not consume clicks intended for legal targets. Required decisions must remain accessible; focus and interaction blocking must reflect the actual required action. Overlays must not hide relevant cards, selection state or essential controls.

Maintain stable card positions (Phase 10). Arrows remain anchored to the correct source/target as layout and game state change; define their appearance, meaning, lifecycle, crossing/overlap behavior and removal. Prevent stale overlays, orphaned arrows, clipped controls, and delayed UI elements that survive a cancelled or completed action. Do not let cosmetic animations delay or modify authoritative game state. Separate presentation from rules enforcement while preserving the established engine and synchronization architecture.

Test simultaneous and adversarial compositions: attack arrows with prompts and inspection, multiple arrows, attached cards, many icons, long stacks, crowded zones, multiple triggers and target choices. Demonstrate predictable ordering, click-through where intended, and correct cleanup after cancellation, resolution, state changes or reconnection where relevant. Establish regression protection so new components cannot bypass the approved architecture.

## 5. Communication standard — minimum necessary interruption

The goal is not to communicate less information. It is to deliver the right information to the right player at the right time through the least intrusive effective channel. Establish an approved communication decision framework using the following proposed hierarchy.

![Five communication levels](visuals/05-communication-hierarchy.png)

1. **Persistent visual indicators:** ongoing card/player state, counters, restrictions and relevant abilities.
2. **On-demand information:** card inspection, tooltip, source/duration details and explanations.
3. **Non-blocking event communication:** played-card preview, arrow, brief notice, report or log entry when appropriate.
4. **Direct battlefield interaction:** highlight legal targets or selectable objects and give a concise action instruction.
5. **Dedicated decision window:** when the decision genuinely needs a separate interface, such as a complex mode choice, distribution, ordering or private-zone selection.

These levels are a decision aid, not a rigid sequence. Multiple channels may be justified if they serve distinct purposes. Avoid redundant notices, repeated rules text, needless confirmation/dismissal clicks and interruptions that provide no meaningful information. Informational events should not block gameplay unless a rules-critical or approved UX need justifies it. A standard report is not automatically the correct destination for every old word pill or top notice; reconcile the previously recorded report-window mandate with this revised direction and obtain owner approval before changing it.

### Played-card preview and action flow

When the played card is enlarged on the right of the battlefield, its rules text already provides context. Additional UI should state what the player must do, not paraphrase the whole card. Evaluate the preview, concise prompt, legal-target highlight, selection feedback and result communication as candidate coordinated channels; use only those justified and approved. Ensure the preview is associated with the correct source and the active decision, including when multiple triggers are pending.

![Unnecessary popup versus direct battlefield selection](visuals/06-target-selection.png)

Example: a spell that puts three +1/+1 counters on a target creature. If the action can be handled by selecting a legal creature directly, a short instruction and visible eligible targets may be sufficient. Do not require the player to acknowledge a redundant explanation before selecting. For an opponent, show a useful non-blocking summary only when relevant; preserve any real priority or response opportunity. The preview may be absent or insufficient in other contexts, so the prompt must contain enough actionable context to remain clear.

For each window, report, notice and prompt discovered, determine its purpose, audience, source, required action (if any), timing, redundancy, dismissal rules, obstruction risk and whether a simpler channel would suffice. Classify retain/reuse, simplify, consolidate, replace with direct interaction, remove, or justified exception. Do not remove real decisions, costs, response windows, mandatory interactions or legal restrictions to make the game faster.

## 6. Battlefield Language and Messaging Standard — mandatory foundation

All player-facing battlefield text must be concise, direct, natural and consistent. Write from the perspective of a Magic player, not the software engine. The agent owns the discovery of convoluted, technical, repetitive, ambiguous and inconsistent text, including dynamic messages and rare branches. Review actual messages from gameplay and source paths, not just the examples below.

![Before and after examples of concise player-facing language](visuals/07-language.png)

### Writing rules

- Start with the required action or relevant result. Use active voice and familiar Magic terms. Avoid filler such as "please indicate," "you are required to," "execute the effect," and implementation terms such as entity or Forge.
- Use the fewest words needed for a correct, unambiguous instruction. Preserve meaningful quantities, legal restrictions, timing, ownership/control, source, optionality, order and duration. A short sentence is not a success if it is misleading.
- Use a consistent vocabulary and grammatical patterns for equivalent interactions. Distinguish target from choose where it changes rules meaning; preserve may/must, exactly/up to, cast/put onto battlefield, and other rules-sensitive distinctions.
- Identify the acting player, object and card/effect source when needed. Use consistent perspective: instructions for the decision-maker, observation or waiting state for others, factual event language in the play log. Do not expose hidden information.
- Do not repeat the card's visible rules text unless needed for the decision. Keep official rules text separate and unchanged; simplify the game's own instructions, not the card's rules.
- Use meaningful button labels (Draw, Decline, Pass, Cancel, as appropriate). Use generic confirmation only when it genuinely fits. Error messages should explain the specific actionable reason where available, not merely report an invalid action.
- Use consistent case, punctuation, number formatting, pluralization and player/card naming. Provide additional detail on demand when the short instruction alone would not be sufficient. No arbitrary word cap that harms accuracy.

### Standard message anatomy and reusable language patterns

A message may include source/actor (`WHO · CARD` when applicable), action-first title or instruction, necessary constraints, progress and meaningful actions. Include only the fields that serve a purpose; avoid repeating a title in the body. Use approved frame, medallion, typography and button family. A compact prompt, event report and complex decision window must feel related but need not contain the same fields.

| Category | Example of clear language (illustrative, context dependent) |
| --- | --- |
| Target selection | Choose a target creature you control. |
| Counters | Choose a creature to receive three +1/+1 counters. |
| Additional cost | Sacrifice a creature to cast this spell. |
| Optional ability | Draw a card? |
| Granted ability | Gains haste until end of turn. |
| Required action | Discard two cards. |
| Selection progress | 2 of 3 selected. |
| Waiting | Waiting for opponent to declare blockers. |
| Game event | Your spell was countered. |
| Invalid action | This creature can't attack this turn. |
| Mode choice | Choose a mode. (Show actual mode text and required count.) |
| Ordering | Order your triggered abilities. (Make ordering consequences clear.) |

These examples assume the stated action/restrictions are accurate for the actual card and game state. Do not use a generic template when it omits a relevant constraint or changes the effect.

![Different messages for acting player, observer and log](visuals/08-audience.png)

Establish a shared terminology reference and reusable, context-aware message formatting where appropriate. Inventory underlying engine messages and map structured action/event data to approved presentation patterns rather than leaking raw engine output. Avoid brittle string substitutions that lose rules meaning. Unknown message types must retain a safe, accurate fallback that preserves required choices and legal constraints, and be recorded for discovery; do not invent missing facts. Keep diagnostics out of normal gameplay. Preserve player privacy and the authority of the rules engine.

Approval requires before/after examples from real application messages, including dense and unusual prompts, with visual context. Verify equivalent interactions use consistent wording across different cards, acting/responding perspectives and dynamic counts; validate rules accuracy, clipping, wrapping and readability. Make this language standard binding for future development.

## 7. Interaction and gameplay flow standard

Evaluate direct battlefield interactions as a preferred candidate when they provide a clear, legal and accessible way to complete an action; choose the approved method after discovery. Standardize eligible/selected/unavailable target treatments, click and keyboard behavior where supported, selection count and progress, deselection, confirmation, cancellation, decline, error recovery, and the return to normal play. Preserve actual required or optional choices, target legality, timing, ordering, priority, costs and game-engine authority. Do not automatically choose for a player when they are entitled to decide. Do not introduce a Cancel button where cancellation is illegal; do not use automatic dismissal for an outstanding required choice.

Evaluate sequences end to end: card played or ability triggered → source preview → decision (if required) → selection and feedback → any rules-required responses → resolution → result/state update and history. Distinguish a rules-relevant interruption from an unnecessary UI interruption. Ensure similar interactions behave consistently across different cards, including multiple choices, private zones, damage allocation, additional costs, ordering, yes/no prompts and any other discovered types. Clearly show whose action is required, including waiting states. Avoid blocking opponents or showing them acting-player instructions unnecessarily. Preserve visibility and privacy.

## 8. Inspection, card/player states and ability indicators

The battlefield must accurately represent current abilities, restrictions, characteristics, counters, statuses, attachments, relationships and temporary/permanent effects. Discover missing or poorly communicated information by comparing authoritative visible game state to what each player can actually see. **If a creature currently has haste, it must be recognizable as having haste, including when granted by another card rather than printed on the card.** Apply the same principle to other relevant abilities. Indicators must appear, update and disappear correctly as effects begin, change or expire, including when abilities are removed or suppressed.

![Card at a glance versus on-demand inspection](visuals/09-inspection.png)

Review keyword abilities (haste, flying, vigilance, trample, lifelink, deathtouch, protection, hexproof, shroud, ward, etc.), card/player statuses, combat restrictions, P/T changes, counters, activated/triggered/static effects where relevant, temporary and delayed effects, and mechanic-specific states. Examples are not exhaustive. Decide which warrant persistent visual marks, compact summaries, inspection, or another channel; don't indiscriminately place a badge for every ability. Define icon meanings, size, placement, priority, ordering, grouping, overflow and mark-key behavior so essential information remains discoverable and visible without making cards jump or overcrowding the board. The player should be able to inspect what an effect does, its source and duration when known and legally visible. Do not infer unknown sources or expose hidden state.

Keep the confirmed status backlog and mark key requirements in Section 10. Build on spec 0076 and existing Soulbond work where applicable. Review the original "I want 6 mark keys" requirement against the existing design and clarify its exact interpretation rather than assuming a fixed capacity or discarding it. Maintain rules-accurate display of counters versus temporary P/T changes.

## 8A. Comprehensive battlefield experience coverage

The seven standards apply to the entire gameplay experience, not only individual graphics and windows. During discovery, evaluate complete gameplay sequences, including routine play, complex simultaneous interactions, unusual states and recovery. The following categories are mandatory areas of review, not an exhaustive list or authorization to redesign the application:

| Discovery category | Required review |
| --- | --- |
| Card interaction states | Normal, actionable, eligible, selected, attacking, blocking, unavailable and other states; combined states must remain distinguishable and accurate. |
| Turn, phase and priority | Turn ownership, phase/step, priority, pass controls, required actions, opponent waiting, resolution and technical delays; clearly distinguish whose action is required. |
| Combat visualization | Attackers, attacked players/planeswalkers/battles, blockers, multiple blockers, restrictions, arrow direction and relationships, damage feedback and cleanup. |
| Event timing and lifecycle | Coordinate previews, prompts, reports, animations and state updates; control concurrent events, duplicate suppression, durations and stale-element cleanup. Never change rules timing or skip required choices/responses. |
| Gameplay zones | Hand, battlefield, graveyard, exile, library, stack, tokens and other supported zones; counts, piles, expanded views, ordering, empty states, transitions, attachment relationships and hidden information. Preserve approved layouts unless explicitly authorized. |
| Animation and feedback | Consistent motion, meaning, intensity, duration and feedback for relevant state changes; avoid delays, flicker, lingering effects and unnecessary movement. |
| Information density | Prioritize essential information, define overflow and grouping, keep inspection accessible, and prevent clutter on crowded boards. Do not silently hide essential gameplay state. |
| Graphical asset quality | Consistent artwork style, silhouettes, dimensions, sharpness, resizing, transparency, borders, shadows, lighting, asset naming and reuse; maintain an approved shared asset library. |
| Error handling and recovery | Clear, specific legal-action feedback; distinguish processing, waiting and connectivity; recover accurate visible state after interruptions; safe fallback for unknown messages. No unrelated engine or network rewrite. |
| Accessibility and readability | Contrast, legibility, icon recognition, hit areas, focus and keyboard behavior where applicable, motion and non-color cues at supported resolutions. |
| Gameplay efficiency | Compare end-to-end interactions for unnecessary clicks, reading, mouse movement, confirmations, waiting and interruptions while preserving meaningful choices. |
| Player perspectives | Validate actor, responder and observer views, appropriate public/private information and consistent communication of the same event. |

### Permanent battlefield component catalog — proposed deliverable format

Evaluate a living HTML component catalog for the actual game, using approved reusable components and assets where practical rather than detached replicas. Record each family and variant, its purpose, appearance, message anatomy and wording patterns, states, dimensions, usage rules, input behavior, layer assignment, lifecycle, combined-state examples and approved exceptions. If approved, the catalog must stay synchronized with implementation and serve as a visual reference for the owner and future agents. This is a development reference, not a new game page. Its location, design and implementation require the same numbered-canvas approval process.

### Battlefield-wide compliance matrix

For each discovered component family, record coverage of graphic consistency, language, layer assignment, input behavior, game-state accuracy, event lifecycle, efficiency, performance, reuse, testing and documentation (mark non-applicable criteria with reasons). Link evidence, canvas/decision IDs, specifications, implementation and verification. Use the matrix to demonstrate coverage and identify unreviewed cases; a passing example for one card is not sufficient evidence for an entire family. Record unknowns and approved exceptions rather than claiming unsupported completeness.

## 9. Architectural enforcement and protection of prior phases

The design system, layer architecture, communication channels, messaging patterns, interactions and inspection must operate together. Use centralized definitions and reusable mechanisms where appropriate, not one-off repairs. Define how new mechanics/components choose approved variants, register layer behavior, format messages, display state and obtain exceptions. Establish review and automated checks where practical, including coverage of unregistered styles/layers/messages and targeted visual/behavioral regressions. Do not force architectural changes unrelated to the objectives.

Existing protections remain binding, particularly:

- **Phase 11:** preserve speed, loading, redraw, network and reliability baselines; measure before/after as required for each build. Nothing new is sent to the browser on every snapshot unless measured and approved. Avoid gratuitous network/state updates and redraws for presentation.
- **Phase 10:** "nothing jumps"; new marks, windows and other overlays must not move cards or unnecessarily shift the battlefield.
- Supported screens: 1920×1080 and above; Chrome, Firefox, Safari per UI-006/UI-007.
- Picture/icon sizes: UI-008 sizes 28 / 40 / 56 / 80 / 120, edges outside; preserve existing approved conventions unless explicitly changed.
- Preserve game correctness, hidden information boundaries and all existing relevant project protections.
- **Forge and Magic rules (Section 1A):** protect Forge files as read-only unless a specific patch is separately authorized by the owner. Verify official rules fidelity; do not implement rules workarounds in the presentation layer.

Document approved standards and checks in AGENTS.md and supporting specs. Existing specifications, amendment requirements and owner decisions remain binding unless a conflict is resolved explicitly. Record remaining limitations and approved exceptions with reasons and ownership.

## 10. Existing Phase 12 backlog — retained, not exhaustive

The following is carried forward from the agent's December 8 understanding; its reported approvals and estimates should be reconciled against the authoritative project records. These are not the boundaries of discovery.

| Item | Direction |
| --- | --- |
| Confirmed statuses | Exerted, goaded, monstrous, renowned, suspected, saddled, Class level, Case solved, "doesn't untap": accurate state, on-card mark and close-up explanation. |
| Owner "Add all 4" (Nov 17) | Leaves/returns at end of turn (unearth, dash, Flickerwisp); player hexproof/can't lose/life can't change; exhaust/power-up used; battle protector. |
| Other status candidates | Player speed (Start your engines), harnessed, detained/can't attack or block, chosen name/type/color, plotted and warped marks. Include in discovery; approve grouped treatment before build. Soulbond marks reportedly shipped under spec 0111. |
| Mark key | In close-up, explain each gold square mark with its picture and a plain-language line; reconcile "I want 6 mark keys." Build on spec 0076 round counter badges. |
| Abilities and inspection | Current abilities, effect origins, restrictions, attachments/pairing; three drawn design directions per canvas; direct board interaction under Amendment 12. |
| Windows, arrows, notices | Review all previous battlefield work, including Phases 9/10, specs 0069/0070, `WHO · CARD`/medallions, and the original word-pill/top-notice-to-report requirement. Proposed replacement: choose channel by purpose; resolve conflict before building. |
| Cast button labels | Extra non-mana costs (Deadly Dispute, Tormenting Voice, Village Rites, reportedly ~215 spells): button reportedly shows entire rules text and no mana cost; review `deadly-dispute-label.html`. |
| Countered-spell play log | Investigate missing countered line (reported about twice a game); verify correct event delivery and formatting. |
| Unfinity stickers | Sticker selection, name placement, retention and card display. Deck acceptance change was listed too; it crosses battlefield scope and requires separate explicit authorization before touching other pages or acceptance logic. |
| Jump check | Evaluate an off-screen real window only if its behavior matches a visible run; settle regression conflict in Section 11. |
| Turn header | Fix clipped "YOUR OPPONENT'S T…" under approved standard. |
| Tall stack | Verify 40 px cast-by faces with long stacks (1.91.0). |
| Report window | Verify in real gameplay with new face sizes (1.91.0). |

Excluded: token-speed patch (owner closed Nov 29, "Take it off"); sound (Phase 13); full audit/refactor/security (Phase 14); other game pages and unrelated features.

## 11. Workflow, approval gates and open decisions

Begin with discovery and planning, not implementation. The mandatory context and canvas approval protocols in Sections 11A and 11B govern every proposed change and every decision. No approval gate, general design approval, previous discussion or implementation plan is blanket authorization to implement unspecified changes. Use existing specification numbering (next reported as 0169; verify), tests and documentation processes. No release without owner approval.

Proposed revised ten gates (reconcile with the existing ten-gate plan; not preapproved):

| Gate | Owner review / deliverable |
| --- | --- |
| 1 | Scope, methodology, protections, baseline, conflicts and plan. |
| 2 | Comprehensive initial inventory, actual screenshots, full card/ability/mechanic population reconciliation and coverage registers, discovered gaps and priorities. |
| 3 | Unified Battlefield Design System: visual directions, component families and shared standards. |
| 4 | Presentation Layer Architecture: rendering, input, overlap, lifecycle and realistic compositing canvases. |
| 5 | Communication and Language Standards: message anatomy, patterns, channels, audiences, unnecessary windows and real before/after examples. |
| 6 | Interaction Standard: targeting, selection, optional/mandatory decisions, costs, error/recovery and full flows. |
| 7 | Ability/status/mark-key and inspection standards: actual mechanic coverage, icon designs, overflow and granted/removed effects. |
| 8 | Consolidated implementation plan and specs: findings-to-standards mapping, backlog, exclusions, dependencies, approval scope and tests. |
| 9 | Implementation evidence: real app screenshots, tests, performance measurements, reconciled card/ability/mechanic coverage and exception inventory. |
| 10 | Owner gameplay review, final standards recorded and acceptance; release only with owner OK. |

Discovery continues after Gate 2. Reopen the relevant approval gate if findings materially change a previously approved standard or scope.

### Decisions to reconcile at Gate 1

- **Regression conflict:** original Phase 12 prompt reportedly calls for full jump/acceptance matrix, but the Nov 21 owner instruction reportedly ends ~5-hour full jump runs in favor of targeted Lab scenarios. Recommend targeted jump checks consistent with the later instruction, with broader runs only when explicitly authorized; owner must settle the conflict and confirm exact regression gates. Do not silently waive other tests.
- **Status candidates:** include all in discovery; owner may approve fully enumerated batches, with every proposed change mapped to a numbered canvas and explicit approval. Confirm mark-key interpretation.
- **Windows:** review all; change only those failing the approved standard. Reconcile the prior all-pills-to-report requirement against the least-intrusive communication principle.
- **Gates:** proposed structure above requires approval. Preserve existing workflow protections.
- **Original prompt:** the agent reports the Nov 25 source is unavailable. This draft may supersede it only after owner approval and reconciliation with binding project records. No claim is made that the original has been recovered.
- **Sticker deck acceptance:** explicitly outside the battlefield-only boundary unless separately approved.

## 11A. Mandatory Context Continuity and Project Memory Protocol

**Conversation history is not the source of truth.** Phase 12 is large enough that an agent may lose context through compaction, a new session, handoff, interruption or extended implementation. The agent is responsible for maintaining durable, accurate, current project records in the repository or other owner-approved persistent project location. Do not depend on the owner to reconstruct previous discussions or remind the agent of decisions. Do not rely on an unverified AI-generated summary in place of the authoritative records.

### Persistent records

Maintain a concise `PHASE_12_CONTEXT.md` as the current-state entry point, with links to the authoritative master prompt, AGENTS.md, specifications, approved standards, discovery inventory, canvas index and decision register. Reuse existing project structures if appropriate; document the mapping and keep a single source of truth for each fact. The context record must contain:

- Phase objective, battlefield-only scope, exclusions, non-negotiable rules and prior-phase protections; document versions and links to sources. Include the Forge protected-file baseline, applicable official Magic rules references, discrepancies, and separately authorized patch records (if any).
- Current gate, workstream, active task and its purpose; repository branch/commit or other version identifiers where available.
- Approved standards and decisions, exact approved canvas revisions and scoped change IDs; rejected, superseded, deferred and pending proposals.
- Completed work, work in progress, outstanding discoveries, dependencies, blockers, risks, unresolved conflicts and the next authorized action.
- Relevant baseline measurements, test/evidence links, open regressions, full-population coverage sources/counts, last completed partition, pending/unknown records, and handoff notes sufficient to resume without guessing.

Maintain a decision register (`PHASE_12_DECISIONS.md`) and canvas index, with stable IDs, dates, exact owner responses or attributable references, affected change IDs, current status, and revision history. Keep evidence and detailed specifications in linked records rather than duplicating entire documents into the context file. Never record a proposal, inference or recommendation as owner approval. Do not delete or overwrite the history of prior decisions or canvases.

### Required checkpoints and resumption

Read the current context entry point and relevant authoritative records at the start of Phase 12, at the beginning of every new session or agent handoff, after context compaction/reset, before presenting a decision and before implementing a change. Confirm the latest owner decisions, current gate, exact authorized scope, current code state, and next action. If the records conflict, are stale, cannot be located or do not establish authorization, reconcile them using available evidence and ask the owner only for the unresolved decision; do not guess, repeat answered questions or implement under uncertain approval.

Update the records immediately after each owner decision, discovery that affects the plan, canvas revision, completed implementation, failed test, scope change or other material event; checkpoint before ending a work session, handing off or approaching a context limit when feasible. Keep proposed, approved, implemented, verified and released status distinct. At each gate, reconcile the records against actual code and evidence, and identify remaining tasks. A resumed agent must be able to determine what has been done, why, what was approved, what is forbidden and what should happen next without reading the entire conversation.

In each owner review, include a concise current gate/workstream, the relevant decision/change IDs and a short status summary when helpful. Do not flood the owner with internal logs. Do not ask for a previously recorded decision unless new evidence or a material change makes reconsideration necessary; explain what changed and reference the earlier decision and revised canvas. Recordkeeping itself is required preparatory work, not approval to alter game functionality or binding project standards.

## 11B. Mandatory Numbered Canvas and Owner Approval Protocol — no exceptions for implementation

**Every single proposed change requires a numbered canvas and explicit owner approval before implementation.** This applies to all Phase 12 changes: graphics, language, messages, windows, icons, layout, interaction, layer architecture, code, supporting presentation data, fixes, removals, cleanup, refactoring, standards and testing/workflow changes. A change does not become exempt because it is small, obvious, technical, already covered by a general standard, or discovered while implementing something else. Read-only discovery, research, evidence gathering, draft proposals, canvases and required project recordkeeping are allowed before approval; do not modify production behavior or binding standards as part of them.

### Canvas identification and direct question linkage

Use a persistent, unique canvas number (for example `P12-C014`) and revision (`R1`, `R2`, etc.), visible prominently in the canvas itself, its filename/title and the owner-facing question. Keep the canvas index with a direct clickable link/path to each artifact, revision, associated decision and proposed change IDs. Number sequentially or use an existing approved convention; never reuse identifiers for unrelated proposals. Keep historical revisions available. A link alone is not a substitute for the visible number.

Every owner-facing proposal or decision question must include the **exact canvas number and revision immediately beside the question**, plus the direct link/path and exact option/panel/section when relevant. If several questions reference the same canvas, repeat the reference next to each question. Do not present a list of questions followed by an unlabeled collection of canvases. Never ask the owner to search for the relevant image or infer which canvas applies. If no relevant canvas exists, create one before asking for a decision. For nonvisual changes, draw the current and proposed flow, behavior, architecture, rules or test process so the owner can understand the effect; do not omit the canvas.

### Required owner-facing decision format

For each proposed change or explicitly enumerated batch, use this format, in plain English:

1. **Decision ID, change ID(s), title and current status.** Identify the current approval gate and workstream where relevant.
2. **Context (one or two short paragraphs).** Explain what happens today, what was discovered (with actual evidence where available), why it matters to the player, what is proposed and why. Explain the relationship to existing approved standards or prior decisions. Avoid unexplained technical jargon; use a representative gameplay example. Do not invent evidence.
3. **Question [number] — Canvas [ID], [revision], [panel/option if applicable] — [direct link/path].** Ask one specific, answerable question in plain English. Repeat the link and identifier at every question, not only in the header.
4. **Canvas and options.** Show the current behavior and the proposed change(s) in context. Preserve the existing requirement for at least three meaningful drawn design directions per canvas; if genuine alternatives cannot be identified, explain why and seek explicit owner approval of the proposed exception before implementation. Label every alternative consistently (A, B, C), and identify which graphic belongs to each option. Show realistic crowded or combined states when relevant.
5. **Recommendation and tradeoffs.** Say which option is recommended, why, what the alternatives would change and any meaningful downsides. State when a decision is necessary before other work can proceed.
6. **Exact approval scope.** Enumerate the changes, components/mechanics affected, relevant dependencies, what will not change, expected player impact and proposed verification. For a batch, map each change ID to its canvas/revision/panel and make the complete batch visible to the owner.
7. **Explicit response choices.** Ask the owner to approve a named option and defined change scope, reject, defer or request revision. Do not treat silence, a general expression of interest or approval of a concept as implementation approval.

### Approval, implementation and verification controls

- No production edits for a proposed change until the owner explicitly approves its numbered canvas revision, option and defined scope. Approval of the master prompt, an earlier design, an approval gate or a shared standard does not by itself authorize individual changes that have not been presented. No opportunistic fixes or unapproved adjacent changes.
- Group related changes to speed review, but every change must be enumerated and mapped to the approved canvas, option and scope. One clear owner approval may cover that exact batch. Do not create a separate question for every trivial implementation step already necessary to realize an explicitly approved change; any new or materially different proposed change must have its own canvas coverage and approval.
- Forge patch approval is a separate explicit decision under Section 1A; ordinary implementation approval does not authorize Forge modifications. No approval permits a violation of applicable official Magic rules.
- Record the owner decision, date, selected option, canvas number/revision, scope and any conditions in the durable decision register before starting implementation. Re-check approval against the proposed code/spec changes immediately before modifying them.
- If a change is rejected or deferred, do not implement it. If the owner requests a revision, create a new canvas revision, explain what changed, and request fresh approval. If implementation reveals a new design decision, changed behavior, scope expansion, technical tradeoff or needed correction not covered by existing approval, stop work on that item and present a numbered canvas and approval request. Continue only other independently authorized work.
- After implementation, demonstrate the actual result against the approved canvas with real app screenshots, relevant tests and performance evidence. Record differences and seek approval for deviations before implementing them; do not quietly substitute an alternative. Implementation approval does not imply release approval.
- Maintain the traceability chain: discovery → change ID → canvas ID/revision/panel → decision ID and explicit approval → spec → implementation → verification → owner acceptance/release decision. A change without this chain is not authorized or complete.

### Illustrative question format (not an actual project finding or approval)

**Decision P12-D014 / Change P12-CH014 — Combat arrow layering | Awaiting approval**

**Context:** Suppose a combat arrow sometimes appears above a card inspection window and sometimes underneath it. This makes targeting and inspection visually unpredictable. Discovery should identify the actual rendering cause before selecting a solution.

A shared semantic layer may provide predictable stacking instead of a series of local z-index fixes. The goal is to keep the arrow visible where appropriate without hiding required information or blocking input; combat rules remain unchanged.

**Question 1 — Canvas P12-C014, R1, panels A–C — [illustrative canvas reference in the visual guide](PHASE_12_VISUAL_GUIDE.html#approval-example):** Which layer relationship should combat arrows use when a card inspection window is open?

- A: Arrow above the window. B: Arrow above cards but below inspection/decision windows. C: Route around overlapping components where practical.
- Recommendation: B, subject to actual application discovery; simpler predictable stacking, with possible occlusion to evaluate.
- Approval scope: the enumerated arrow/inspection layer relationship and associated input behavior; no change to combat rules or unrelated components. Verify in crowded gameplay with simultaneous overlays.
- Owner response: approve A, B or C for the stated scope; request a revision; defer; or reject. No implementation until approval is recorded.

The sample IDs and graphics are illustrative only. The agent must use its actual, persistent numbered canvas artifacts and evidence when presenting real decisions.

## 12. Testing, evidence and completion

Use the existing per-spec targeted checks plus one real-click game; full suites on GitHub per push and release as reported in the current process; targeted Mechanics Lab cases for each new status; before/after Phase 11 measurements; and the confirmed jump/regression requirements. Verify on the real application with code and eyes, not merely a passing unit test. Supply screenshots, repro scenarios, test results and measurements. Validate supported browsers and resolutions, crowded and long-stack cases, simultaneous overlays, selection legality, optional and mandatory interactions, granted/removed abilities, counters, dynamic grammar, message privacy, state synchronization/cleanup and visual stability. Test message families across distinct behaviors and edge cases rather than only a single representative spell; map evidence to every applicable card and ability under Section 2A. Record gaps or untestable scenarios explicitly.

Completion requires all of the following, not simply checking off the known examples:

- A maintained context record, canvas index and decision register; every implemented change has traceable explicit approval of its numbered canvas and scope, plus verification evidence.
- An approved, maintained component reference (HTML catalog or better approved alternative) and completed family-level compliance matrix, with explicit links to the full card and mechanic coverage registers.

- Full population accounting and verification under Section 2A: every card, face, ability, mechanic and distinct relevant interaction path mapped, evaluated and dispositioned; reconciled counts and evidence; no unexplained omissions or arbitrary sample-based completion. Remaining limitations require explicit owner acceptance and must not be counted as verified compliance.
- Approved standards and any required, explicitly authorized implementations work together to meet the binding visual, presentation, communication, language, interaction and inspection objectives. Retain compliant existing systems and use approved alternatives rather than building every proposed system from scratch.
- All in-scope battlefield components reviewed against those standards; defects corrected or explicitly deferred/excepted by the owner. Similar components share consistent appearance and behavior; no arbitrary one-off layering/styling or convoluted messaging remains unreviewed.
- Missing relevant card/player state addressed; confirmed backlog status requirements resolved according to verified prior approvals or explicitly approved alternatives; mark key and ability inspection requirements reconciled and accepted. Current state is accurate and legible; no hidden-information leaks.
- Unnecessary interruptions eliminated or consolidated; necessary decisions and rules accuracy preserved; player-facing text concise and consistent. No unintentionally obscured legal targets or conflicting overlays.
- Existing backlog resolved or explicitly deferred/closed, with scope conflicts resolved. Previous performance, reliability, visual stability, screen/browser and size requirements satisfied.
- Permanent standards recorded in AGENTS.md and supporting specifications; reusable components and enforcement/checks established where practical; future development must follow them.
- Forge protection verified against the recorded baseline and separately authorized patch scopes; no unauthorized engine modifications or UI rules workarounds. Applicable official Magic rules verified for affected behaviors; unresolved discrepancies explicitly documented and brought to the owner, never represented as compliant.
- Actual gameplay evidence, test results and measurements delivered; owner play-through and acceptance completed. Release only with owner authorization.

## 13. First response required from the agent

Before writing production code, return a proposed plan in plain English: reconcile this prompt with existing project records, state scope and conflicts, describe discovery coverage and methodology, including full population sources, counts or how they will be established, exhaustive card/ability/mechanic mapping and verification strategy, identify relevant gameplay scenarios and measurement baselines, identify Forge protected paths/version and official rules references and explain how engine patch requests and rule discrepancies will be handled, challenge the proposed approaches where evidence warrants, propose the standards deliverables and approval gates, and list decisions the owner must make. Establish the context records and canvas index and present every proposed decision with its numbered canvas, direct reference, contextual explanation and exact scope. Then seek Gate 1 approval. Do not claim implementation or completeness based solely on this document.

## 14. Owner review notes (not additional requirements)

The following are optional review questions to help refine the draft. The agent must not interpret them as separate approved features:

- Is the existing artistic identity the intended starting point, or are specific battlefield components already approved as reference designs?
- Are any existing popups deliberately retained for teaching or accessibility? Should optional expanded explanations be considered within the battlefield only?
- Are there particular gameplay scenarios where readability or message volume is especially poor?
- Are there existing screenshots or examples of good behavior that should be protected as visual references?
- Is the proposed evidence and approval process sufficient to prevent future regressions without adding unnecessary owner review burden?

**Final principle:** the player should spend time evaluating cards and making strategic decisions, not deciphering the interface. The agent is responsible for discovering what the owner has not explicitly documented.
