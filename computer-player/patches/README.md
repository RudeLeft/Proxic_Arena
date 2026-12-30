# Patches to the computer player

**None.** This folder is for a fix to the engine's computer player that can't wait for the engine's own update.

1. The owner approves it first (AGENTS VEND-002), and its reason and date are written here.
2. It is a patch file, `0001-short-name.patch`, against the commit in `forge-pin.properties`. The image build applies
   these after `forge_patches/`.
3. It changes files under `forge-ai/` only. The image build stops at one that touches anything else: a fix to the rules
   belongs in `forge_patches/`.
4. `forge-ai` also works out for a player which cards can be paid for (`ComputerUtilMana`). A patch there needs the
   Mechanics Lab's cost games as well.
5. A test fails without it.
