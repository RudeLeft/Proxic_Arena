package net.barnflix.proxic.worker;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import forge.deck.DeckSection;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec 0215 (Phase 12 Decision 90) -- the optional sideboard, at import and
 * in the pool: which cards use a sideboard is Forge's own reading of each
 * card's script (ARCH-001), never a list of names; and a deck line marked
 * SIDEBOARD is built into Forge's sideboard, never its library.
 */
class Sideboard0215PoolTest {

    private static ForgeRuntime runtime;
    private static final Map<String, JsonObject> POOL = new HashMap<>();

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
        runtime = new ForgeRuntime(new File(res.toAbsolutePath().toString()));
        for (JsonElement card : CardPool.describe(runtime).getAsJsonArray("cards")) {
            POOL.put(card.getAsJsonObject().get("name").getAsString(), card.getAsJsonObject());
        }
    }

    private static String use(String name) {
        return runtime.resolve(name, null, null).sideboard;
    }

    /** F-0215-A -- the wishes, Learn, Wizened Arbiter and Karn reach the sideboard; companions are companions. */
    @Test
    void forgeSaysWhichCardsUseASideboard() {
        assertEquals("USES", use("Burning Wish"), "a wish: ChangeZone Origin$ Sideboard");
        assertEquals("USES", use("Research // Development"), "a split card's face");
        assertEquals("USES", use("Wizened Arbiter"), "puts a card into the sideboard");
        assertEquals("USES", use("Mountain Mover"));
        assertEquals("USES", use("Eyetwitch"), "Learn: a Lesson from outside the game");
        assertEquals("COMPANION", use("Lurrus of the Dream-Den"));
        assertEquals("COMPANION", use("Jegantha, the Wellspring"));
        assertNull(use("Lava Axe"), "an ordinary card uses none");
        assertNull(use("Grizzly Bears"));
        assertNull(use("Demonic Tutor"), "a library search is not the sideboard");
    }

    /** F-0215-B -- the pool carries the same word, so the Deck Builder can say "left out" before sending. */
    @Test
    void thePoolCarriesTheSameWord() {
        assertEquals("USES", POOL.get("Burning Wish").get("sideboard").getAsString());
        assertEquals("COMPANION", POOL.get("Lurrus of the Dream-Den").get("sideboard").getAsString());
        assertTrue(!POOL.get("Lava Axe").has("sideboard"), "absent for a card that uses none");
        long uses = POOL.values().stream().filter(c -> c.has("sideboard")).count();
        assertTrue(uses > 60 && uses < 400, "the ~62 reaching cards, the companions and Learn's: " + uses);
    }

    /** F-0215-C -- a SIDEBOARD line is built into Forge's sideboard; the deck keeps its own lines. */
    @Test
    void aSideboardLineGoesToTheSideboard() {
        ForgeRuntime.BuiltDeck built = runtime.buildDeckObject(List.of(
                new ForgeRuntime.DeckRequest("Burning Wish", null, null, 4),
                new ForgeRuntime.DeckRequest("Mountain", null, null, 56),
                new ForgeRuntime.DeckRequest("Lava Axe", null, null, 2, ForgeRuntime.DeckRequest.SIDEBOARD),
                new ForgeRuntime.DeckRequest("Lurrus of the Dream-Den", null, null, 1,
                        ForgeRuntime.DeckRequest.SIDEBOARD)), "spec 0215");
        assertTrue(built.unresolved.isEmpty(), built.unresolved.toString());
        assertEquals(60, built.deck.getMain().countAll());
        assertEquals(3, built.deck.get(DeckSection.Sideboard).countAll());
        assertEquals(2, built.deck.get(DeckSection.Sideboard).countByName("Lava Axe"));
        assertEquals(0, built.deck.getMain().countByName("Lava Axe"), "never in the library");
    }
}
