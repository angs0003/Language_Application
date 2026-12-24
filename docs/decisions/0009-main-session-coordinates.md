# 0009: The main session coordinates, agents do the work

## Context
In pull requests 95, 96 and 97 (2026-12-24) the main session edited the files, ran the tests and lint, opened the pull requests and, after the owner asked, merged them itself. Only screen-verifier was used; planner, ui-engineer, data-engineer, test-runner, pr-watcher and security-reviewer were not. The owner expected the agent team to do the work. Decision 0008 moved screenshots and pull requests to agents inside /ship, but nothing required the main session to delegate outside /ship.

## Decision
Pull request 103:
1. CLAUDE.md section 13 "Who does the work": the main session coordinates (talks to the owner, calls the planner, assigns file leases, starts subagents, reads their reports). It edits a file itself only for a small fix (CLAUDE.md section 12, point 2: under 30 changed lines, one file, no behaviour change). Everything else goes to the agent named in the role table in docs/claude-code-team.md section 3a.
2. The merge stays with the main session through /ship step 5, only after the owner's own message. (Replaced by decision 0011: no message of the owner is needed; only the main session merges.) No agent merges, because a subagent receives the owner's message only as a copy from the main session and cannot check it.
3. If an agent reports that it is blocked, the main session tells the owner before doing the step itself.
4. Gaps closed: test-runner runs npm run lint; pr-watcher opens a ready pull request only when the owner asks; ui-engineer may edit package.json and package-lock.json only after a dep-scanner report and the owner's approval; data-engineer owns all of supabase.sql, comments included; /ship runs a11y-checker for screen changes and security-reviewer for changes to config.js, supabase.sql, js/sync.js, js/loader.js, sw.js or .claude/hooks/.

## Consequence
1. Each task takes more turns. @claude runs on GitHub are limited to 40 turns, so a medium task may run out of turns.
2. tests/team-roles.test.js checks that the rule text and the role table exist; it cannot check that a session follows the rule. A hook could enforce it, but that needs .claude/settings.json, which is protected.
3. In a cloud container without a stored git login, pr-watcher cannot open a pull request (tools/gh.js reads git credential fill). The main session then asks the owner and opens it itself (this happened for pull request 103).
