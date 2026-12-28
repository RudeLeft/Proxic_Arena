package net.barnflix.proxic.worker.game.report;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

/**
 * Spec 0074, Amendment 1 (owner 2026-11-12) -- who is shown the report
 * window for a mill, a counter, or cards out of a graveyard or exile. Spec
 * 0097, item 7 (owner 2026-11-16): never the player who did it, whoever it
 * happened to (F-0097-E). The other kinds keep Amendment 13 item 7: not the
 * player who made the choices.
 */
class ActionReportsTest {

    private static final String ALICE = "Alice";
    private static final String BOB = "Bob";

    @Test
    void anteCardsTakenOutAreToldToTheDecksOwnerOnly() {
        // Spec 0124 (owner Q3 "Report window"): Alice's Contract from Below.
        assertTrue(ReportWords.tells(ActionReports.Kind.ANTE, ALICE, ALICE, ALICE, ALICE));
        assertFalse(ReportWords.tells(ActionReports.Kind.ANTE, BOB, ALICE, ALICE, ALICE));
        assertFalse(ActionReports.toBoth(ActionReports.Kind.ANTE));
    }

    @Test
    void yourMillOnBobIsShownToBobOnly() {
        // Glimpse the Unthinkable: Alice acts, Bob's library. Spec 0097: no
        // window for Alice, who did it.
        assertFalse(ReportWords.tells(ActionReports.Kind.MILL, ALICE, ALICE, BOB, ALICE));
        assertTrue(ReportWords.tells(ActionReports.Kind.MILL, BOB, ALICE, BOB, ALICE));
    }

    @Test
    void millingYourselfIsShownOnlyToTheOtherPlayer() {
        assertFalse(ReportWords.tells(ActionReports.Kind.MILL, ALICE, ALICE, ALICE, ALICE));
        assertTrue(ReportWords.tells(ActionReports.Kind.MILL, BOB, ALICE, ALICE, ALICE));
    }

    @Test
    void bobsCounterspellOnYourSpellIsShownToYouOnly() {
        assertTrue(ReportWords.tells(ActionReports.Kind.COUNTER, ALICE, BOB, ALICE, BOB));
        // Spec 0097: Bob countered it -- no window for Bob.
        assertFalse(ReportWords.tells(ActionReports.Kind.COUNTER, BOB, BOB, ALICE, BOB));
        // Countering your own spell: the other player only.
        assertFalse(ReportWords.tells(ActionReports.Kind.COUNTER, BOB, BOB, BOB, BOB));
    }

    @Test
    void aCounteredAbilityIsToldToItsControllerOnly() {
        // F-0101-B: Bob Stifles Alice's Pyromancer ping -- Alice only.
        assertTrue(ReportWords.tells(ActionReports.Kind.COUNTER_ABILITY, ALICE, BOB, ALICE, BOB));
        assertFalse(ReportWords.tells(ActionReports.Kind.COUNTER_ABILITY, BOB, BOB, ALICE, BOB));
        // Stifling your own ability: nobody (it was yours, and you did it).
        assertFalse(ReportWords.tells(ActionReports.Kind.COUNTER_ABILITY, BOB, BOB, BOB, BOB));
        assertFalse(ReportWords.tells(ActionReports.Kind.COUNTER_ABILITY, ALICE, BOB, BOB, BOB));
        assertEquals("Bob countered Prodigal Pyromancer's ability with Stifle.",
                ReportWords.abilityCounteredWords("Bob", "Prodigal Pyromancer", "Stifle"));
    }

    @Test
    void aCounterspellsOwnMoveAfterItResolvedStartsNoNewReport() {
        // Spec 0101: Stifle resolves; Forge then moves its card to the
        // graveyard with Stifle still the stack's top. That move must not start
        // a new effect under Stifle, or the next permanent spell (Wingshield
        // Agent) to resolve is gathered under it and told as countered.
        Object stifle = new Object();
        Object agent = new Object();
        assertFalse(ActionReports.startsResolving(stifle, stifle), "Stifle's own move after it resolved");
        // The Agent resolving next is its own effect (no COUNTER kind).
        assertTrue(ActionReports.startsResolving(agent, stifle), "the next spell starts its own");
        assertTrue(ActionReports.startsResolving(stifle, null), "a spell resolving the first time");
        assertFalse(ActionReports.startsResolving(null, stifle), "nothing on the stack");
    }

    @Test
    void bobsRaiseDeadIsShownToYouNotToBob() {
        assertTrue(ReportWords.tells(ActionReports.Kind.RETURN, ALICE, BOB, BOB, BOB));
        assertFalse(ReportWords.tells(ActionReports.Kind.RETURN, BOB, BOB, BOB, BOB));
        // Bojuka Bog: Alice exiles Bob's graveyard -- Bob only (spec 0097).
        assertFalse(ReportWords.tells(ActionReports.Kind.RETURN, ALICE, ALICE, BOB, ALICE));
        assertTrue(ReportWords.tells(ActionReports.Kind.RETURN, BOB, ALICE, BOB, ALICE));
    }

    @Test
    void aRestartIsToldToTheOtherPlayerOnly() {
        // Spec 0097, item 4: Bob's Karn Liberated.
        assertTrue(ReportWords.tells(ActionReports.Kind.RESTART, ALICE, BOB, BOB, BOB));
        assertFalse(ReportWords.tells(ActionReports.Kind.RESTART, BOB, BOB, BOB, BOB));
        assertEquals("Bob restarted the game. This is game 2.", ReportWords.restartWords(BOB, 2));
    }

    @Test
    void anUnpaidTriggerSaysWhoCouldNotPay() {
        // Spec 0097, item 3: the fizzle window, both players (a FIZZLE).
        assertEquals("Bob's Lightning Rift did nothing: they couldn't pay {1}.",
                ReportWords.unpaidSentence(BOB, "Lightning Rift", "{1}"));
        assertEquals("Your Lightning Rift did nothing: you couldn't pay {1}.",
                ReportWords.unpaidSentence(null, "Lightning Rift", "{1}"));
    }

    @Test
    void theOtherKindsStillSpareTheOneWhoChose() {
        // Mind Rot on Bob: Bob chose his discards; Alice is shown them.
        assertTrue(ReportWords.tells(ActionReports.Kind.DISCARD, ALICE, ALICE, BOB, BOB));
        assertFalse(ReportWords.tells(ActionReports.Kind.DISCARD, BOB, ALICE, BOB, BOB));
        assertFalse(ReportWords.tells(ActionReports.Kind.SEARCH, ALICE, ALICE, ALICE, ALICE));
    }

    // --- spec 0075: the remaining card actions -------------------------------------

    @Test
    void bobsUnsummonOnYourCreatureIsShownToYouAlone() {
        // F-0075-A: Bob acts, the Bears were yours (the subject).
        assertTrue(ReportWords.tells(ActionReports.Kind.BOUNCE, ALICE, BOB, ALICE, BOB));
        assertFalse(ReportWords.tells(ActionReports.Kind.BOUNCE, BOB, BOB, ALICE, BOB));
        // Your Unsummon on his: his window only.
        assertTrue(ReportWords.tells(ActionReports.Kind.BOUNCE, BOB, ALICE, BOB, ALICE));
        assertFalse(ReportWords.tells(ActionReports.Kind.BOUNCE, ALICE, ALICE, BOB, ALICE));
        // Bouncing your own creature: nobody.
        assertFalse(ReportWords.tells(ActionReports.Kind.BOUNCE, ALICE, ALICE, ALICE, ALICE));
        assertFalse(ReportWords.tells(ActionReports.Kind.BOUNCE, BOB, ALICE, ALICE, ALICE));
    }

    @Test
    void cyclingIsShownOnlyToTheOtherPlayer() {
        // F-0075-B: Bob cycles -- your window; you cycle -- none.
        assertTrue(ReportWords.tells(ActionReports.Kind.CYCLE, ALICE, BOB, BOB, BOB));
        assertFalse(ReportWords.tells(ActionReports.Kind.CYCLE, BOB, BOB, BOB, BOB));
    }

    @Test
    void choicesAndFlipsAreTheOtherPlayers() {
        // F-0075-C: a choice report is told by its values: Bob's colour to you,
        // your own colour or flip to nobody.
        assertFalse(ReportWords.tells(ActionReports.Kind.CHOICE, ALICE, BOB, BOB, BOB));
        assertTrue(ReportWords.showsValue(ALICE, BOB, "color"));
        assertFalse(ReportWords.showsValue(BOB, BOB, "color"));
        assertFalse(ReportWords.showsValue(BOB, BOB, null));
        // Owner 2026-11-12: a flip is luck -- the flipper sees their own too.
        assertTrue(ReportWords.showsValue(BOB, BOB, "coin"));
        assertTrue(ReportWords.showsValue(ALICE, BOB, "coin"));
        // The empty look is made for its one reader (ActionReports#emptyLook), never by kind.
        assertFalse(ReportWords.tells(ActionReports.Kind.EMPTY_LOOK, ALICE, ALICE, BOB, ALICE));
    }

    // --- spec 0079: a spell that fizzled ------------------------------------------------

    @Test
    void aFizzleIsShownToBothPlayersTheCasterToo() {
        // F-0079-D (owner Q4 A): Alice's Bolt fizzled -- Alice's window and Bob's.
        assertTrue(ReportWords.tells(ActionReports.Kind.FIZZLE, ALICE, ALICE, ALICE, ALICE));
        assertTrue(ReportWords.tells(ActionReports.Kind.FIZZLE, BOB, ALICE, ALICE, ALICE));
        assertTrue(ActionReports.toBoth(ActionReports.Kind.FIZZLE));
    }

    @Test
    void theFizzleSentenceIsTheCanvasOne() {
        assertEquals("Alice's Lightning Bolt did nothing: its target was gone.",
                ReportWords.fizzleSentence("Alice", "Lightning Bolt", false, true, false));
        assertEquals("Your Lightning Bolt did nothing: its target was gone.",
                ReportWords.fizzleSentence(null, "Lightning Bolt", false, true, false));
        // A copy (Fork's) says so; several targets are plural.
        assertEquals("Your copy of Lightning Bolt did nothing: its target was gone.",
                ReportWords.fizzleSentence(null, "Lightning Bolt", true, true, false));
        assertEquals("Bob's Electrolyze did nothing: its targets were gone.",
                ReportWords.fizzleSentence("Bob", "Electrolyze", false, true, true));
        // A target still there but no longer allowed (it gained protection).
        assertEquals("Bob's Lightning Bolt did nothing: its target could no longer be chosen.",
                ReportWords.fizzleSentence("Bob", "Lightning Bolt", false, false, false));
    }

    // --- spec 0100, item 8: a beam that changes target -------------------------------

    @Test
    void bobsSpellskiteOnYourBoltIsToldToYouOnly() {
        // F-0100-B: Bob (actor) changed Alice's (subject) Bolt: Alice, the caster, is told.
        assertTrue(ReportWords.tells(ActionReports.Kind.RETARGET, ALICE, BOB, ALICE, BOB));
        // Bob, who did it, gets no window.
        assertFalse(ReportWords.tells(ActionReports.Kind.RETARGET, BOB, BOB, ALICE, BOB));
    }

    @Test
    void redirectingYourOwnSpellTellsNobody() {
        // F-0100-B: Alice's own Deflecting Swat on her own Bolt.
        assertFalse(ReportWords.tells(ActionReports.Kind.RETARGET, ALICE, ALICE, ALICE, ALICE));
        assertFalse(ReportWords.tells(ActionReports.Kind.RETARGET, BOB, ALICE, ALICE, ALICE));
    }

    @Test
    void theRetargetSentenceIsTheSpecs() {
        assertEquals("Bob changed your Lightning Bolt's target to Spellskite.",
                ReportWords.retargetWords("Bob", "Lightning Bolt", "Spellskite"));
        assertEquals("Bob changed your Lightning Bolt's target to you.",
                ReportWords.retargetWords("Bob", "Lightning Bolt", "you"));
    }

    @Test
    void aControlledTurnIsToldToTheControlledPlayerOnly() {
        // F-0102-B: Bob sacrificed Mindslaver; Alice's turn -- Alice only.
        assertTrue(ReportWords.tells(ActionReports.Kind.CONTROL, ALICE, BOB, ALICE, BOB));
        assertFalse(ReportWords.tells(ActionReports.Kind.CONTROL, BOB, BOB, ALICE, BOB));
        assertEquals("Bob is playing your turn.", ReportWords.controlWords("Bob"));
    }

    @Test
    void aControlledSearchIsToldToTheSearcherOnly() {
        // F-0242-D: Alice casts Demonic Tutor, Bob has Opposition Agent -- Alice only.
        for (ActionReports.Kind kind : java.util.List.of(ActionReports.Kind.SEARCH_CONTROL, ActionReports.Kind.SEARCHED_FOR)) {
            assertTrue(ReportWords.tells(kind, ALICE, BOB, ALICE, BOB));
            assertFalse(ReportWords.tells(kind, BOB, BOB, ALICE, BOB));
        }
        assertEquals("Bob controls you while you search your library.", ReportWords.searchControlWords("Bob"));
        assertEquals("Bob searched your library for you and exiled Grizzly Bears.",
                ReportWords.searchedForWords("Bob", "Grizzly Bears", null));
        assertEquals("Bob searched your library for you and found nothing.",
                ReportWords.searchedForWords("Bob", null, null));
        assertEquals("Bob searched your library for you, putting Grizzly Bears into your hand.",
                ReportWords.searchedForWords("Bob", "Grizzly Bears", "putting Grizzly Bears into your hand"));
    }

    @Test
    void anEndedTurnIsToldToEveryoneButWhoEndedIt() {
        // F-0102-D: Bob's Time Stop on Alice's Bolt -- Alice only.
        assertTrue(ReportWords.tells(ActionReports.Kind.END_TURN, ALICE, BOB, BOB, BOB));
        assertFalse(ReportWords.tells(ActionReports.Kind.END_TURN, BOB, BOB, BOB, BOB));
        assertEquals("Bob ended the turn: the spells on the stack were exiled.",
                ReportWords.endTurnWords("Bob", true));
        assertEquals("Bob ended the turn.", ReportWords.endTurnWords("Bob", false));
    }

    @Test
    void aSkipIsToldAsItsEffectResolvesInTheSpecsWords() {
        // F-0102-D (Decided 2): told to everyone but the one who did it.
        assertTrue(ReportWords.tells(ActionReports.Kind.SKIP, ALICE, BOB, ALICE, BOB));
        assertFalse(ReportWords.tells(ActionReports.Kind.SKIP, BOB, BOB, ALICE, BOB));
        // Meditate: Bob skips his own turn, told to Alice.
        assertTrue(ReportWords.tells(ActionReports.Kind.SKIP, ALICE, BOB, BOB, BOB));
        // Spec 0113 (W1-156): the card by its name, "next two turns".
        assertEquals("Bob's Meditate: you skip your next turn.",
                ReportWords.skipWords("Bob", "Meditate", null, null, 1));
        assertEquals("Bob's Fatespinner: you skip your next combat.",
                ReportWords.skipWords("Bob", "Fatespinner", null, "combat", 0));
        assertEquals("Bob's Meditate: Bob skips their next turn.",
                ReportWords.skipWords("Bob", "Meditate", "Bob", null, 1));
        assertEquals("Bob's Time Walk: you skip your next 2 turns.",
                ReportWords.skipWords("Bob", "Time Walk", null, null, 2));
        // What Forge's effect card skips, in the player's words.
        assertEquals("combat", Skips.stepWords("BeginCombat"));
        assertEquals("draw step", Skips.stepWords("Draw"));
        assertEquals("main phase", Skips.stepWords("Main"));
        assertEquals(2, Skips.turns("Number$2"));
        assertEquals(1, Skips.turns(null));
    }

    /**
     * Spec 0109, item 7 -- the kinds whose window may go when the animation
     * showed it all, and the places a card lands in sight (test 2): a
     * library or a face-down card keeps the window. The five tests as a
     * whole are scripts/check-quiet-reports.py's, on real games.
     */
    @Test
    void onlyAShownMoveToASeenPlaceMayBeQuiet() {
        assertTrue(ActionReports.mayBeQuiet(ActionReports.Kind.BOUNCE));
        assertTrue(ActionReports.mayBeQuiet(ActionReports.Kind.RETURN));
        assertTrue(ActionReports.mayBeQuiet(ActionReports.Kind.COUNTER));
        assertFalse(ActionReports.mayBeQuiet(ActionReports.Kind.FIZZLE));
        assertFalse(ActionReports.mayBeQuiet(ActionReports.Kind.MILL));
        assertFalse(ActionReports.mayBeQuiet(ActionReports.Kind.PHASE));
        assertFalse(ActionReports.mayBeQuiet(ActionReports.Kind.SEARCH));
        assertTrue(ActionReports.landsInSight(forge.game.zone.ZoneType.Hand, false));
        assertTrue(ActionReports.landsInSight(forge.game.zone.ZoneType.Graveyard, false));
        assertTrue(ActionReports.landsInSight(forge.game.zone.ZoneType.Battlefield, false));
        assertTrue(ActionReports.landsInSight(forge.game.zone.ZoneType.Exile, false));
        assertFalse(ActionReports.landsInSight(forge.game.zone.ZoneType.Library, false));
        assertFalse(ActionReports.landsInSight(forge.game.zone.ZoneType.Exile, true));
        assertFalse(ActionReports.landsInSight(forge.game.zone.ZoneType.Battlefield, true));
    }
}
