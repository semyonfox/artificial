# Optional eras

`eraOrder` is the main ladder. A branch is an ordinary definition in `eraData` with a `parentEra` pointing to a non-final main era. It can only be entered from its parent and rejoins at the parent's next main era. Several branches can share a parent, but a run can take only one at that point. Each branch defines its entry cost and its own advancement cost. The direct transition keeps its existing price.

Saves already store `currentEra` by ID, so the same field can hold a branch ID. `completedBranches` records the optional eras cleared this run and defaults to an empty list in older saves. Merely entering a branch leaves it incomplete. On prestige, cleared branch IDs join `completedEras` alongside the completed main eras. Entering a branch counts as leaving its parent, and the parent remains the highest main era reached until the run advances again. Mastery perks use exact IDs in `requiresCompletedEra`. Cultural Memory can remember the first upgrade of a branch cleared in an earlier run.

An active branch inherits the parent's numeric tier for growth, population capacity and the main timeline. Branch-only resources use that tier in `resourceEra`, including for soft caps and prestige weighting. Their owning era stays explicit in `resourcesByEra`. Era gates use IDs so a resource tier never unlocks a sibling branch. Later currencies and civilisation choices can attach to the same era IDs.

Config validation checks branch parents, references and transition costs. The progression validator tests each detour with a copy of the resources and upgrades reachable in its parent. Those results never feed the direct path, so the main ladder cannot pass validation by relying on a branch.

The Copper Age is a detour from the Neolithic to Bronze. It adds crucibles, copper ingots and an early smelting chain. Its Cast Copper upgrade improves copper and bronze output for the rest of the run. Taking the short route avoids the entry price and the work of building the smelting chain.
