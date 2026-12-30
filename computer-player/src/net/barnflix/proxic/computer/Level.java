package net.barnflix.proxic.computer;

import forge.ai.AiProfileUtil;
import forge.ai.simulation.AiCardLists;
import forge.ai.simulation.ComboCatalog;
import forge.util.FileUtil;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.function.Supplier;

/** How well the computer plays. */
public enum Level {
    EASY,
    HARD;

    private static boolean loaded;

    /** Its name to the engine, and its file in `levels/`. */
    String profile() {
        return name().toLowerCase(Locale.ROOT);
    }

    /**
     * The engine reads its levels from files in one folder: ours are its own Default with our lines after it (the last
     * one of a name counts). [resources] is the engine's folder of data files.
     */
    static synchronized void load(Path resources) {
        if (loaded) {
            return;
        }
        try {
            String usual = Files.readString(resources.resolve("ai/Default.ai"), StandardCharsets.UTF_8);
            Path folder = Files.createTempDirectory("proxic-levels");
            for (Level level : values()) {
                Files.writeString(folder.resolve(level.profile() + ".ai"), usual + "\n" + level.ours());
            }
            AiProfileUtil.loadAllProfiles(folder.toString());
            for (Level level : values()) {
                Files.delete(folder.resolve(level.profile() + ".ai"));
            }
            Files.delete(folder);
        } catch (IOException e) {
            throw new UncheckedIOException("the computer's levels could not be read", e);
        }
        // What the engine knows about single cards and combinations.
        Path lists = resources.resolve("lists");
        AiCardLists.configure(lines(lists, "ai-card-roles.txt"), lines(lists, "commander-bracket-combos.txt"),
                lines(lists, "ai-commander-combos.txt"));
        ComboCatalog.configure(lines(lists, "ai-combos.txt"));
        loaded = true;
    }

    private String ours() throws IOException {
        try (InputStream file = Level.class.getResourceAsStream("/levels/" + profile() + ".ai")) {
            return new String(file.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private static Supplier<List<String>> lines(Path folder, String name) {
        return () -> FileUtil.readFile(folder.resolve(name).toString());
    }
}
