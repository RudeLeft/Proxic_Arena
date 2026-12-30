package net.barnflix.proxic.worker;

import org.junit.jupiter.api.extension.BeforeAllCallback;
import org.junit.jupiter.api.extension.ExtensionContext;

/**
 * Forge's language data, loaded once before the first test class of the run.
 *
 * <p>Forge reads its phase and game names through {@code Localizer}; a class
 * whose static set-up touches them ({@code PriorityStops}, {@code GameHost}
 * via {@code PhaseType}) fails to load if no test loaded the languages first,
 * and the JVM then refuses that class to every later test. Which test runs
 * first depends on the file system's order, so a test that set nothing up
 * passed or failed by luck: a release image build once ran
 * {@code ThrownAwayTest} first and took {@code LoudFailureTest} down with it.
 * Registered for every test class through
 * {@code META-INF/services} and {@code junit-platform.properties}, so no test
 * has to remember it.
 */
public final class ForgeLanguages implements BeforeAllCallback {

    private static volatile boolean loaded;

    @Override
    public void beforeAll(ExtensionContext context) {
        load();
    }

    /** Loads the languages once; safe to call from any test. */
    public static synchronized void load() {
        if (loaded) {
            return;
        }
        forge.util.Localizer.getInstance().initialize("en-US", ForgeFiles.res() + "/languages");
        loaded = true;
    }
}
