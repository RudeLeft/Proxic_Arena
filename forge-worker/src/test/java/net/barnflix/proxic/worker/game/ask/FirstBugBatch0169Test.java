package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import forge.LobbyPlayer;
import forge.StaticData;
import forge.deck.Deck;
import forge.game.Game;
import forge.game.GameActionUtil;
import forge.game.Match;
import forge.game.ability.ApiType;
import forge.game.card.Card;
import forge.game.card.CardFactory;
import forge.game.player.IGameEntitiesFactory;
import forge.game.player.Player;
import forge.game.player.PlayerController;
import forge.game.player.RegisteredPlayer;
import forge.game.spellability.SpellAbility;
import forge.game.zone.ZoneType;
import forge.item.PaperCard;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import net.barnflix.proxic.worker.ForgeRuntime;
import net.barnflix.proxic.worker.game.run.GameHost;
import net.barnflix.proxic.worker.game.report.PlayLog;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Spec 0169 (Phase 12, Canvas 3, Decision 17) -- the first bug batch's
 * worker halves, on Forge's own cards and stack (the scripts are real, read
 * from the pinned resources): B2 the play log's countered check over an empty
 * stack, B3 a spell's cost is its mana cost, B5 the attach effect's second
 * ask answered by the target click. The games themselves are
 * scripts/play-a-game.py (B2, B3) and the browser's match-attachments spec
 * (B5), on the local stack.
 */
class FirstBugBatch0169Test {

    @BeforeAll
    static void loadForge() {
        List<Path> candidates = new ArrayList<>();
        String given = System.getProperty("forge.res", System.getenv("FORGE_RES"));
        if (given != null) {
            candidates.add(Path.of(given));
        }
        candidates.add(Path.of("..", "spikes", "forge-phase0a", "forge-upstream", "forge-gui", "res"));
        candidates.add(Path.of("/forge/forge-gui/res"));
        Path res = candidates.stream().filter(p -> Files.isDirectory(p.resolve("cardsfolder"))).findFirst()
                .orElseThrow(() -> new AssertionError("Forge's resources not found in " + candidates
                        + " -- set -Dforge.res=<forge-gui/res>"));
        new ForgeRuntime(new File(res.toAbsolutePath().toString())).ensureLoaded();
    }

    /** A seat with no controller: enough for a stack, a zone and a card's abilities. */
    private static final class TestSeat extends LobbyPlayer implements IGameEntitiesFactory {
        TestSeat(String name) {
            super(name);
        }

        @Override
        public void hear(LobbyPlayer player, String message) {
        }

        @Override
        public PlayerController createMindSlaveController(Player master, Player slave) {
            return null;
        }

        @Override
        public Player createIngamePlayer(Game game, int id) {
            return new Player(getName(), game, id);
        }
    }

    private static Game game() {
        List<RegisteredPlayer> seats = List.of(
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Alice")),
                new RegisteredPlayer(new Deck()).setPlayer(new TestSeat("Bob")));
        Match match = new Match(GameHost.matchRules(), seats, "spec 0169");
        return new Game(seats, GameHost.matchRules(), match);
    }

    private static PaperCard paper(String name) {
        PaperCard paper = StaticData.instance().getCommonCards().getCard(name);
        assertNotNull(paper, name + " is not in Forge's cards");
        return paper;
    }

    /** A real id: Forge leaves a negative-id (view-only) card without its abilities. */
    private static Card card(String name) {
        return CardFactory.getCard(paper(name), null, 1, null);
    }

    private static SpellAbility spell(Card card) {
        for (SpellAbility sa : card.getSpellAbilities()) {
            if (sa.isSpell()) {
                return sa;
            }
        }
        throw new AssertionError(card.getName() + " has no spell");
    }

    // --- B2 -------------------------------------------------------------------------------------

    /** F-0169-B: an empty stack while something resolves is "not countered", not a thrown peek. */
    @Test
    void anEmptyStackWhileResolvingIsNotCounteredAndDoesNotThrow() {
        Game game = game();
        PlayLog log = new PlayLog(game, player -> 1);
        game.getStack().setResolving(true);
        assertTrue(game.getStack().isEmpty(), "the test's stack is empty");
        // Before spec 0169: NullPointerException from MagicStack.peekAbility.
        assertFalse(log.countered(7));
        game.getStack().setResolving(false);
        assertFalse(log.countered(7), "nothing resolving: nothing countered");
    }

    // --- B3 -------------------------------------------------------------------------------------

    /** F-0169-C: a spell with an additional cost shows its mana cost; the extra cost stays in the words. */
    @Test
    void aSpellWithAnAdditionalCostShowsItsManaCost() {
        SpellAbility dispute = spell(card("Deadly Dispute"));
        assertEquals("{1}{B}", MatchController.costOf(dispute));
        SpellAbility rites = spell(card("Village Rites"));
        assertEquals("{B}", MatchController.costOf(rites));
        SpellAbility voice = spell(card("Tormenting Voice"));
        assertEquals("{1}{R}", MatchController.costOf(voice));
        // The extra cost is in Forge's own words for the spell, which describe() keeps.
        assertTrue(String.valueOf(dispute).contains("sacrifice an artifact or creature"),
                "Deadly Dispute's words: " + dispute);
        // A plain spell and an X spell are as before.
        assertEquals("{R}", MatchController.costOf(spell(card("Lightning Bolt"))));
        assertEquals("{X}{R}", MatchController.costOf(spell(card("Fireball"))));
    }

    /** F-0169-C: an activated ability keeps Forge's whole cost line (unchanged). */
    @Test
    void anActivatedAbilityKeepsItsWholeCost() {
        Card splitter = card("Bonesplitter");
        SpellAbility equip = equipOf(splitter);
        assertEquals("{1}", MatchController.costOf(equip));
    }

    /**
     * F-0169-C: a flashback cast and an escape cast show their own cost (checked
     * before the change went in, as the canvas asked): Forge builds the
     * alternative cast with that cost as its pay costs.
     */
    @Test
    void flashbackAndEscapeCastsShowTheirOwnCost() {
        Game game = game();
        Player alice = game.getPlayers().get(0);
        Card twice = CardFactory.getCard(paper("Think Twice"), alice, game);
        alice.getZone(ZoneType.Graveyard).add(twice);
        SpellAbility flashback = alternativeCast(twice, alice);
        assertEquals("{2}{U}", MatchController.costOf(flashback), "Think Twice's flashback: " + flashback);
        Card cling = CardFactory.getCard(paper("Cling to Dust"), alice, game);
        alice.getZone(ZoneType.Graveyard).add(cling);
        SpellAbility escape = alternativeCast(cling, alice);
        assertEquals("{3}{B}", MatchController.costOf(escape), "Cling to Dust's escape: " + escape);
        assertTrue(String.valueOf(escape).toLowerCase().contains("exile"),
                "the exile part stays in the words: " + escape);
    }

    private static SpellAbility alternativeCast(Card card, Player who) {
        SpellAbility first = card.getFirstSpellAbility();
        List<SpellAbility> alternatives = GameActionUtil.getAlternativeCosts(first, who, false);
        assertFalse(alternatives.isEmpty(), card.getName() + " offers no alternative cast from its graveyard");
        return alternatives.get(0);
    }

    // --- B5 -------------------------------------------------------------------------------------

    private static SpellAbility equipOf(Card equipment) {
        for (SpellAbility sa : equipment.getSpellAbilities()) {
            if (sa.getApi() == ApiType.Attach) {
                return sa;
            }
        }
        throw new AssertionError(equipment.getName() + " has no attach ability");
    }

    /** F-0169-E: the attach effect's one candidate is the equip's own target: answered by the first click. */
    @Test
    void theAttachEffectsSecondAskIsAnsweredByTheTargetClick() {
        Card splitter = card("Bonesplitter");
        Card goblin = CardFactory.getCard(paper("Raging Goblin"), null, 2, null);
        Card other = CardFactory.getCard(paper("Raging Goblin"), null, 3, null);
        SpellAbility equip = equipOf(splitter);
        assertTrue(equip.usesTargeting(), "Bonesplitter's equip targets a creature");
        equip.getTargets().add(goblin);
        assertTrue(MatchController.answeredByTheTargetClick(equip, List.of(goblin), false));
        // Still asked: a candidate the equip did not target, an optional choice,
        // two candidates, or an ability with no targets at all.
        assertFalse(MatchController.answeredByTheTargetClick(equip, List.of(other), false));
        assertFalse(MatchController.answeredByTheTargetClick(equip, List.of(goblin), true));
        assertFalse(MatchController.answeredByTheTargetClick(equip, List.of(goblin, other), false));
        SpellAbility rites = spell(card("Village Rites"));
        assertFalse(rites.usesTargeting());
        assertFalse(MatchController.answeredByTheTargetClick(rites, List.of(goblin), false));
        assertFalse(MatchController.answeredByTheTargetClick(null, List.of(goblin), false));
    }
}
