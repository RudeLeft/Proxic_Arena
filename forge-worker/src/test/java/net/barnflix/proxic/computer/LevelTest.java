package net.barnflix.proxic.computer;

import static org.junit.jupiter.api.Assertions.assertEquals;

import forge.ai.AiProfileUtil;
import forge.ai.AiProps;
import net.barnflix.proxic.worker.ForgeFiles;
import org.junit.jupiter.api.Test;

/** The two levels as the engine reads them (computer-player/levels/). */
class LevelTest {
    @Test
    void neitherLevelCheatsAndOnlyHardTriesMovesOut() {
        for (Level level : Level.values()) {
            var player = new ComputerPlayer("Computer", level, ForgeFiles.res(), null);
            assertEquals("false", AiProfileUtil.getAIProp(player, AiProps.CHEAT_WITH_MANA_ON_SHUFFLE), level + " cheats");
            assertEquals(String.valueOf(level == Level.HARD),
                    AiProfileUtil.getAIProp(player, AiProps.FLAT_MC_ENABLED), level + " tries moves out");
        }
    }
}
