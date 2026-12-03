# AGENTS.md

attribution: on

Run `pnpm check` before pushing. For balance changes also run `pnpm simulate`, including `--wipe` and `--runs 4`, and keep every run completing.

Deploys run from `server-stacks/jenkins/artificial/Jenkinsfile` on push to `main`, after GitHub CI passes. There is no deploy config in this repo beyond the Dockerfile.
