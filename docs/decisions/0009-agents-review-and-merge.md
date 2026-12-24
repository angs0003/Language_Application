# 0009: Agents review and merge; the owner does not review pull requests

## Context
The owner asked on 2026-12-24 that a team of agents does the planning, testing, review and merge, when the tests pass twice.
This replaces the parts of decisions 0004, 0005, 0006 and 0008 that say the owner merges.
Two protected files still have the old wording, because changing them needs the owner to name them: the comment in `.github/workflows/claude.yml`
and the upload message in `.claude/hooks/guard-release.js`.

## Decision
1. The loop and the merge conditions are in docs/loop.md.
2. `tools/gh.js merge` enforces them: 2 passed `test` runs and none failed on the final commit, not behind `main`, a recorded approval of that commit, fewer than 3 rounds of changes, no weakened test, no protected file.
3. New agents: `code-reviewer` (independent review) and `ux-designer` (user story, screen design, persona walk-through). Personas are a document, not agents, and are not treated as users.
4. The owner still decides: live database, account settings, deleting data, costs, permission prompts, real-phone tests, the safety files, skipped tests, and the plan of a new feature.

## Consequence
A defect that the tests and the reviewer miss reaches the live app before the owner sees it. To undo: revert the merged pull request.
GitHub enforces only the `test` check; the other conditions hold only for merges made with `tools/gh.js`.
