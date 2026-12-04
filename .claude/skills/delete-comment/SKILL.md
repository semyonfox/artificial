---
name: delete-comment
description: Use when auditing or deleting code comments, adding a decision comment, or updating the comment baseline.
---

# Delete comments

1. Run `pnpm check:comments --list` to inventory comments. Review each against the implementation. Delete a tautology or stale comment. Delete an excuse and file an issue for the underlying hack, grouping trivial instances with the same fix.
2. Keep a decision inline if it matters only there and fits in one or two lines. Put longer decisions and decisions that span files in `docs/adr/`. Leave a single `ADR-NNNN` pointer wherever the local context needs one.
3. Leave applied migrations alone. The check excludes migration, generated, vendored and fixture files. Tool directives, licence headers, shebangs and ADR pointers are exempt.
4. Run `pnpm check:comments`. Update `scripts/comment-baseline.json` to match the remaining count in each file. Omit zero counts. Shrink counts after deletions. If a necessary comment raises a count, include the baseline increase in the same PR and explain what the comment records.
5. Check the diff for changes outside comments. Run the existing tests for affected code and report the category counts, comment lines removed and comments left.

The check parses JavaScript, Svelte, CSS and HTML. It also checks standalone hash comments in shell scripts, YAML and repository configuration.
