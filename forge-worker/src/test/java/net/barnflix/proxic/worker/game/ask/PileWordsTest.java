package net.barnflix.proxic.worker.game.ask;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Stream;

/**
 * Spec 0245 (Decision 107 S10) -- every card that splits piles, as the player
 * who did not cast it reads what becomes of them. Read from the cards' own
 * files, so a new one that splits piles fails here until somebody has read it.
 */
class PileWordsTest {

    private static final String HAND_GRAVE = "Bob puts one pile into their hand and the other into their graveyard.";
    private static final String THAT_GRAVE = "Bob puts that pile into their hand and the other into their graveyard.";
    private static final String BOTTOM = "Bob puts one pile into their hand and the other on the bottom of their "
            + "library in any order.";

    private static final Map<String, String> SAID = Map.ofEntries(
            Map.entry("Abstract Performance", "Bob puts that pile into their graveyard. They look at the cards in the "
                    + "other pile. They may cast a spell from among them without paying its mana cost. They put the "
                    + "rest into their hand."),
            Map.entry("Atris, Oracle of Half-Truths", HAND_GRAVE),
            Map.entry("Bend or Break", "Destroy all lands in the chosen piles. Tap all lands in the other piles."),
            Map.entry("Boneyard Parley", "Bob puts all cards from the pile of their choice onto the battlefield under "
                    + "their control and the rest into their owners' graveyards."),
            Map.entry("Brilliant Ultimatum", "Bob may play lands and cast spells from one of those piles. If they cast "
                    + "a spell this way, they cast it without paying its mana cost."),
            Map.entry("Choose Your Demise", "Bob puts the cards in that pile into their hand and the rest on the bottom "
                    + "of their library in any order."),
            Map.entry("Curator of Destinies", THAT_GRAVE),
            Map.entry("Death or Glory", "The pile you choose is exiled and the other returns to the battlefield."),
            Map.entry("Do or Die", "All creatures in the pile you choose are destroyed. They can't be regenerated."),
            Map.entry("Epiphany at the Drownyard", THAT_GRAVE),
            Map.entry("Fact or Fiction", HAND_GRAVE),
            Map.entry("Fight or Flight", "Only creatures in the pile you choose can attack this turn."),
            Map.entry("Fortune's Favor", HAND_GRAVE),
            Map.entry("Hostile Negotiations", "Bob puts all cards in the chosen pile into their hand and the rest into "
                    + "their graveyard."),
            Map.entry("Intrude on the Mind", THAT_GRAVE),
            Map.entry("Jace, Architect of Thought", BOTTOM),
            Map.entry("Liliana of the Veil", "You sacrifice all permanents in the pile you choose."),
            Map.entry("Make an Example", "You sacrifice the creatures in the pile Bob chooses."),
            Map.entry("Phyrexian Portal", "Bob exiles one of those piles. They search the other pile for a card, put it "
                    + "into their hand, then shuffle the rest of that pile into their library."),
            Map.entry("Riddles in the Dark", THAT_GRAVE),
            Map.entry("A-Split the Spoils", THAT_GRAVE),
            Map.entry("Split the Spoils", THAT_GRAVE),
            Map.entry("Sauron's Ransom", HAND_GRAVE),
            Map.entry("Sphinx of Clear Skies", HAND_GRAVE),
            Map.entry("Sphinx of Uthuun", HAND_GRAVE),
            Map.entry("Stand or Fall", "Only creatures in the chosen piles can block this turn."),
            Map.entry("Steam Augury", THAT_GRAVE),
            Map.entry("The Celestial Toymaker", "Bob puts that pile into their hand."),
            Map.entry("Truth or Tale", "Bob puts a card from the chosen pile into their hand, then puts all other cards "
                    + "revealed this way on the bottom of their library in any order."),
            Map.entry("Unesh, Criosphinx Sovereign", HAND_GRAVE));

    /** No line: left and right piles have no such sentence; Urza's is on a web page. */
    private static final List<String> NONE = List.of("Raging River", "Urza, Academy Headmaster");

    @Test
    void everyCardThatSplitsPilesIsReadForTheOtherPlayer() throws IOException {
        String res = System.getProperty("forge.res", System.getenv("FORGE_RES"));
        assumeTrue(res != null && Files.isDirectory(Path.of(res, "cardsfolder")));
        Map<String, String> got = new TreeMap<>();
        try (Stream<Path> files = Files.walk(Path.of(res, "cardsfolder"))) {
            for (Path file : (Iterable<Path>) files.filter(f -> f.toString().endsWith(".txt"))::iterator) {
                String text = Files.readString(file);
                if (!text.contains("DB$ TwoPiles") && !text.contains("SP$ TwoPiles") && !text.contains("AB$ TwoPiles")) {
                    continue;
                }
                String name = text.lines().filter(l -> l.startsWith("Name:")).findFirst().orElseThrow().substring(5);
                String oracle = text.lines().filter(l -> l.startsWith("Oracle:")).findFirst().orElse("Oracle:").substring(7);
                got.put(name, String.valueOf(PileWords.toOthers(List.of(oracle), "Bob", false)));
            }
        }
        Map<String, String> want = new TreeMap<>(SAID);
        NONE.forEach(name -> want.put(name, "null"));
        assertEquals(want, got);
        got.values().forEach(said -> assertFalse(said.contains("your"), said));
    }

    @Test
    void theFirstTextThatSaysItIsUsedAndAStrangeOneSaysNothing() {
        assertEquals(HAND_GRAVE, PileWords.toOthers(
                java.util.Arrays.asList("", null, "Put one pile into your hand and the other into your graveyard."),
                "Bob", false));
        assertNull(PileWords.toOthers(List.of("Put one pile into your hand and you lose life."), "Bob", false));
        assertNull(PileWords.toOthers(List.of("Separate them into two piles. They can't be regenerated."), "Bob", false));
        // Alice answers for Carol: "you sacrifice" would be wrong.
        assertNull(PileWords.toOthers(
                List.of("That player sacrifices all permanents in the pile of their choice."), "Bob", true));
    }
}
