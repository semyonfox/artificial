# ADR-0003. Keep each era playable from its own economy

Population is the settlement's headcount. Workers are assigned from it. When a population loss forces the game to drop assignments, later-era and later-added workers go first to preserve early survival jobs. Population and same-era workforce raise resource soft caps. Production slows past a cap and can still supply downstream recipes.

Workers from previous eras are released on advancement. Each era needs an ongoing source for support and worker inputs because inherited stock can run out. Main-era requirements must be reachable without production from an optional branch. Branch validation therefore uses a copy of the parent's reachable resources and upgrades.

Starter packs provide finite stock on entry. The balance tests wipe carried stock to check that each era can get going with that pack alone. The play simulator uses the real game manager and a virtual clock to exercise worker cycles, cooldowns, trade and events at a scripted player's pace. Run `pnpm simulate --wipe` to check the starter-pack path.
