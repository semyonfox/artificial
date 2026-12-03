# AGENTS.md

attribution: on

Run `pnpm check` before pushing. For balance changes also run `pnpm simulate`, including `--wipe` and `--runs 4`, and keep every run completing.

Deploys run from `server-stacks/jenkins/artificial/Jenkinsfile` on push to `main`, after GitHub CI passes. The repo only holds the Dockerfile and `scripts/validate-deploy-contract.sh`, which pins what the pipeline's smoke test relies on (the `dist` copy, wget and `HEALTHCHECK`).
