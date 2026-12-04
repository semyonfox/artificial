# ADR-0002. Keep save validation in the game layer

The browser save adapter owns storage, clipboard and confirmation APIs. The game layer validates and serialises the data. Browser persistence and exports share the same sanitised representation, so both recovery paths apply the same rules.

A rejected save stays in storage until the player chooses how to recover. Imports keep one backup of the preceding save and last-active timestamp so the player can undo the latest import.

A save with a resource map treats omitted resources as absent. Merging fresh defaults into that map would give back resources the player had already spent. Resource and worker maps stay sparse across resets. Prestige clears run-specific choices and routes and preserves completed wonders.
