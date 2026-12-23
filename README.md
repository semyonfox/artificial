# Artificial

A browser-based civilization incremental game built with JavaScript, Svelte and Vite. Guide a civilization through resource loops, worker automation, upgrades and progression across multiple historical and speculative eras.

## Highlights

- Resource production and consumption chains.
- Worker automation, offline progress and local save persistence.
- Upgrades, achievements, prestige, specializations, trade routes and wonders.
- Modular JavaScript game systems coordinated by a `GameManager` and surfaced through a reactive Svelte UI.
- Validated save import/export with migration and defensive handling of malformed data.
- Node-based tests for progression rules, offline production, formatting and save-import edge cases.
- Docker image served by nginx, deployed by Jenkins after GitHub CI passes.

## Technology

JavaScript · Svelte 5 · Vite · Tailwind CSS · Node test runner · Docker · Jenkins

## Run locally

CI and Docker use Node.js 26; the package manifest pins pnpm 12.30.1.

```bash
pnpm install
pnpm dev
```

## Validate

```bash
pnpm check
```

Run `pnpm test` or `pnpm build` individually when iterating on a focused change.

`pnpm check` runs the Node test suite and Vite build. For pull requests and
pushes to `main`, the GitHub Actions workflow also checks file sizes and
comments, runs the play simulator three ways and checks the Docker build inputs
with `scripts/validate-deploy-contract.sh`.

`pnpm install` points git at `.githooks/`. Its pre-commit hook blocks staged
files over 5,000 tokens (bytes / 4) and says how to split them. Lockfiles,
binaries, vendored and generated files are skipped. Files that were already over
the limit are listed in `.githooks/token-size-baseline.json` and may not grow.
CI runs `pnpm check:size`, which also fails when an entry there is stale, so the
list only shrinks. `pnpm check:comments` compares the number of comments in each
file with `scripts/comment-baseline.json`.

For balance changes, `pnpm simulate` plays the real game on a virtual clock and
reports minutes per era and where runs stall. `--wipe` starts every era from its
starter pack alone, `--runs 4` prestiges between runs and `--cps 0.5` plays
like a slower clicker.

## Deploy

Pushes to `main` trigger the homelab Jenkins job. Its pipeline lives in
`server-stacks` at `jenkins/artificial/Jenkinsfile`, not in this repo. It waits
for GitHub CI to pass on the commit, builds the Docker image, smoke-tests the
candidate container and swaps it into the `artificial` stack, rolling back if
the new container doesn't come up.

## Repository map

| Path | Purpose |
| --- | --- |
| `src/` | Svelte UI, components and reactive store |
| `js/` | game state, resources, workers, progression and feature systems |
| `tests/` | Node-based tests |
| `scripts/` | play simulator, deploy contract, file size and comment checks |
| `.githooks/` | pre-commit hook and its size baseline |
| `docs/` | design notes for era branches and currencies, decision records in `adr/` |

This is a game project, deliberately kept separate from the backend/platform work elsewhere on this profile.


### Anonymous reporting

Reporting is off by default. No service endpoint is included. To make the optional privacy switch available, an owner build must explicitly set `VITE_ANONYMOUS_TELEMETRY_ENABLED=true` and `VITE_ANONYMOUS_TELEMETRY_ENDPOINT` to an HTTPS endpoint ending in `/v1/events`, or an equivalent relative same-origin proxy. The player must then enable the switch in Privacy; Do Not Track and Global Privacy Control still prevent sending.

Only fixed screen counts and error categories are sent. Save contents, resource totals, input text, URLs and visitor identifiers are excluded. Requests omit credentials and referrers, time out after two seconds, and have no retries. Collection requires a separately configured self-hosted service; this application does not deploy or enable one.
