package net.barnflix.proxic.computer;

import forge.ai.LobbyPlayerAi;
import forge.game.Game;
import forge.game.player.Player;
import forge.game.player.PlayerController;

import net.barnflix.proxic.worker.game.run.GameHost;

import java.nio.file.Path;

/**
 * A seat the computer plays. It extends the engine's own computer player
 * because the engine makes a seat of any other kind play a slower way in the
 * copies of the game it thinks on (GameCopier#clonePlayer).
 */
public final class ComputerPlayer extends LobbyPlayerAi {
    private final GameHost host;
    private final Level level;
    /** The game on the table. Any other is a copy to think on, where nothing is shown or waited for. */
    private Game table;

    public ComputerPlayer(String name, Level level, Path resources, GameHost host) {
        super(name, null);
        Level.load(resources);
        this.level = level;
        this.host = host;
        setAiProfile(level.profile());
    }

    @Override
    public Player createIngamePlayer(Game game, int id) {
        if (table != null) {
            return super.createIngamePlayer(game, id);
        }
        table = game;
        // Both are for the game, not the seat. A level without them never looks ahead.
        game.AI_FLAT_MONTE_CARLO = game.AI_FLAT_MONTE_CARLO || level == Level.HARD;
        game.AI_FLAT_MONTE_CARLO_MAX = game.AI_FLAT_MONTE_CARLO;
        Player player = new Player(getName(), game, id);
        player.setFirstController(new ComputerController(game, player, this, host, host.seatOf(this)));
        return player;
    }

    /** The computer takes another player's turn (Mindslaver). */
    @Override
    public PlayerController createMindSlaveController(Player master, Player slave) {
        return slave.getGame() == table
                ? new ComputerController(table, slave, this, host, host.seatOf(slave.getOriginalLobbyPlayer()))
                : super.createMindSlaveController(master, slave);
    }
}
