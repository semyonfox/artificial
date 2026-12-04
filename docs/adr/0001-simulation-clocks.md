# ADR-0001. Own simulation clocks in game state and the game loop

The game manager owns click cooldowns so every caller follows the same timing rules. Its live loop advances worker clocks without spawning a timer per worker type. A long animation frame can catch up at most five minutes of production, and periodic maintenance runs once after a long frame.

Offline replay uses the same worker-cycle rules as live play. It runs due cycles in time order because one worker's output can feed another worker later in the same interval. Event transitions split replay into intervals so the right modifiers apply on either side of a transition. A page may close after its last save. Offline replay advances the saved event timers through that gap before awarding production. Periodic saves refresh the last-active timestamp because a killed tab can miss both closing events.

An established trade route stores its own clock alongside the route ID in the save. Keeping both together lets load, import, reset and prestige restore or discard them as a unit. The loader deduplicates known route IDs and clamps each clock to one payout to prevent stacked bonuses or banked payouts.
