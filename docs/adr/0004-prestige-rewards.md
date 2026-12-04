# ADR-0004. Reward deep production in prestige

Prestige awards points from the run's cumulative production. Spending resources leaves that total intact. When loading old saves that predate lifetime counters, the current stock is the best available starting estimate.

Resource era increases the weight of later production so a deep run earns more than farming early stock. Route resources use the era that unlocks their route. The squared log keeps point rewards growing over long runs while dampening the effect of very large output. The square-root production multiplier then limits how quickly that advantage compounds in later runs.

Prestige starts every run in the Paleolithic. Era-skip perks encouraged rushing, so mastery rewards advancing past an era instead. Reaching the final era qualifies for its mastery because there is no further transition.
