package net.barnflix.proxic.worker;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/** Where Forge's own files are, for every test that reads them. */
public final class ForgeFiles {

    private ForgeFiles() {
    }

    /**
     * Forge's {@code forge-gui/res}: the folder named by {@code -Dforge.res} or
     * {@code FORGE_RES}, else the checkout's, else the image build's. A test that
     * finds none fails: skipped, it would prove nothing and nobody would know.
     */
    public static Path res() {
        List<Path> candidates = new ArrayList<>();
        String given = System.getProperty("forge.res", System.getenv("FORGE_RES"));
        if (given != null) {
            candidates.add(Path.of(given));
        }
        candidates.add(Path.of("..", "spikes", "forge-phase0a", "forge-upstream", "forge-gui", "res"));
        candidates.add(Path.of("/forge/forge-gui/res"));
        return candidates.stream()
                .filter(p -> Files.isDirectory(p.resolve("cardsfolder")) && Files.isDirectory(p.resolve("languages")))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Forge's resources not found in " + candidates
                        + " -- set -Dforge.res=<forge-gui/res>"))
                .toAbsolutePath();
    }
}
