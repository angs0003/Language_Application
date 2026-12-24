# 0011: Agents review and merge; the owner does not review pull requests

## Context
The owner asked on 2026-12-24 that a team of agents does the planning, testing, review and merge, when the tests pass twice.
Decision 0009 (pull request 103, the same day) said that the main session merges only after the owner's own message. On 2026-12-24 the
owner chose that again on a card and then corrected the choice in writing ("Oh sorry, it can merge"). This replaces decision 0009, point 2, and in decision 0010 (pull request 107, merged while this change
was tested) the parts of points 1 and 5 and of the consequence that say each merge needs the owner. The rest of decision 0010 stays.
Two protected files still have the old wording, because changing them needs the owner to name them: the comment in `.github/workflows/claude.yml`
and the upload message in `.claude/hooks/guard-release.js`.

## Decision
1. The loop and the merge conditions are in docs/loop.md. The main session merges when they hold, without a message from the owner; no subagent merges.
2. `tools/gh.js merge` enforces them: 2 passed `test` runs and none failed on the final commit, not behind `main`, a recorded approval of that commit, fewer than 3 rounds of changes, no weakened test, no protected file.
3. New agents: `code-reviewer` (independent review) and `ux-designer` (user story, screen design, persona walk-through). Personas are a document, not agents, and are not treated as users.
4. The owner still decides: live database, account settings, deleting data, costs, permission prompts, real-phone tests, the safety files, skipped tests, and the plan of a new feature.

## Consequence
A defect that the tests and the reviewer miss reaches the live app before the owner sees it. To undo: revert the merged pull request.
GitHub enforces only the `test` check; the other conditions hold only for merges made with `tools/gh.js`.
