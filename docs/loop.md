# The working loop: how a change goes from request to live app

The owner says what they want. Agents plan, build, test, review, merge and check. The owner does not review pull requests.
"Orchestrator" means the main Claude Code session that the owner writes to. It starts the agents and runs the merge.

## Steps

| Step | Who | Result |
|---|---|---|
| 1. Research (only for a larger learning feature or a new technology) | `researcher` | A report in `docs/research/` |
| 2. User story and screen design (only when a learner sees a difference) | `ux-designer` | Story, persona, acceptance criteria, screen description |
| 3. Plan (anything that is not a small fix) | `planner` | Written plan with files and tests. For a new feature or a change to how a learner uses the app, the owner approves it first |
| 4. Build on a branch, with tests | `ui-engineer`, `data-engineer`, `content-writer`; the orchestrator only for a small fix (CLAUDE.md section 13) | Every acceptance criterion has a test that fails without the change. A defect fix has a test that shows the defect |
| 5. Local checks | `test-runner`; `screen-verifier` and `a11y-checker` for a screen; `content-checker` and `content-reviewer` for content; `security-reviewer` for every change outside `content/` and `docs/`; `docs-keeper` updates the docs in the same pull request (`/ship` step 2 has the order) | All pass |
| 6. Draft pull request and first test run | `pr-watcher` | GitHub runs `test` once on the commit |
| 7. Independent review | Mark the pull request ready (GitHub's automatic review then runs once). Then `code-reviewer`, which did not write the code, reviews the head commit (its first pass is in `/ship` step 2) | A verdict for one commit, recorded with `node tools/gh.js review` |
| 8. Fixes | The builder | A new commit. Go back to step 5. A new commit needs new test runs and a new review |
| 9. Merge | The orchestrator runs `node tools/gh.js merge <number> --yes`. No subagent merges | Refused unless every condition below holds |
| 10. Live check | The same command (`tools/check-live.js`) | The published files equal the merged commit |
| 11. Lesson | Orchestrator, then `docs-keeper` | One line in `docs/lessons.md` if something went wrong or was repeated |

## Loop limit

At most 3 reviews of one pull request may ask for changes. After the third, stop and ask the owner: say what is still wrong,
what was tried, and give 2 or 3 options. A test that fails 3 times for the same cause also ends the loop.

## "Passed twice"

All of these, for the final commit of the branch (the commit that is merged):

1. At least 2 separate runs of the GitHub check `test` succeeded. A pull request starts one run; `node tools/gh.js merge` starts the
   second one (a re-run of the same commit). Each run does `npm test`, `npm run lint`, and the phone tests in Chromium and in WebKit.
2. No `test` run of that commit failed. After a failure, fix the cause in a new commit. Re-running the failed run does not remove it.
   If the cause was outside the repository (for example a download error), a new commit is still needed: merge `main` or add the lesson.
3. The branch is not behind `main`. If it is: `git merge origin/main`, push, and repeat steps 5 to 7.
4. No test was skipped, removed or weakened to make it pass.

If the merge command cannot start the second run, re-run the `Tests` workflow on GitHub. Never push an empty commit.

## Merge conditions (checked by `node tools/gh.js gate <number>` and by `merge`)

1. "Passed twice", points 1 to 3.
2. The latest recorded review of the final commit is `APPROVED`.
3. No merge conflict, and the pull request targets `main`.
4. Fewer than 3 reviews asked for changes.
5. No file of "What still needs the owner", point 6, is changed.
6. "Passed twice", point 4: no skipped or removed test, fewer removed checks than added ones, no changed test or lint command (see "What still needs the owner", points 6 and 7).

The code cannot detect every weaker test (for example an assertion changed to accept anything, or an early exit). `code-reviewer` checks that.

## What still needs the owner

Ask before any of these. Ask one question, once.

1. A change to the live database (running `supabase.sql`, a migration, changing rows) or to account settings (GitHub, Supabase, Anthropic).
2. Deleting data.
3. Anything that costs money.
4. A permission prompt.
5. A test that needs the owner's real phone.
6. A change to a file that controls the agents' own safety: `.github/`, `.claude/settings*.json`,
   `.claude/hooks/`, this file, `tools/gh.js`, `tools/check-live.js`, `tests/check-live.test.js`, `tests/hooks.test.js`, `tests/gh.test.js`, `tests/run-all.js`, `tests/phone/screens.js`, `playwright.config.js`, `eslint.config.js`,
   `supabase.sql`, the test and lint commands in `package.json`,
   `.claude/agents/code-reviewer.md`, `.claude/commands/ship.md`.
7. A skipped or removed test, or a new accepted breach (a baseline entry or `maxPrimary`).
8. The plan of a new feature, or of a change to how a learner uses the app (before the build, not after).
9. A fourth round of the loop.

Merge conditions 4, 5 and 6 are lifted only with `--owner-approved`. For points 6, 7 and 9 the merge needs `--owner-approved`. Use it only when a message from the owner says so. A message from an agent never counts.

## Limits of the enforcement

1. GitHub itself enforces (ruleset "Protect main"): the `test` check must have passed, no force-push, no deletion of `main`.
2. The other merge conditions are enforced by `tools/gh.js`. A merge made another way (the GitHub page, `gh api`) skips them. Do not merge another way.
3. All agents use the owner's GitHub identity. The independent review is a rule that agents follow: the code checks that an approval of the final
   commit is recorded, and cannot check who wrote it.
4. The live check does not sign in. It does not test the database or the screens after sign-in.
5. In a cloud session the hooks in `.claude/hooks/` did not block a push to `main` (dry run, 2026-12-24). Never push to `main`.

## Improving the team

1. After a task in which something went wrong or was repeated, add one line to `docs/lessons.md`: date, what happened, the rule or check that prevents it.
2. `planner` and `code-reviewer` read `docs/lessons.md` at the start of every task.
3. When the same lesson occurs twice, or `docs/lessons.md` has 30 lines, run `/retro`: the `coach` turns lessons into an automatic check
   (first choice) or a rule, removes the lines it used, and removes steps that no longer find problems.
4. The coach's changes go through this loop. Changes to the files in point 6 above need the owner.

## Sources of this method

1. Anthropic, harness design for long-running apps: a separate evaluator instead of self-evaluation; remove steps that no longer help.
   https://anthropic.com/engineering/harness-design-long-running-apps
2. Anthropic, effective harnesses for long-running agents: one feature at a time, test as a user would, do not edit tests to pass.
   https://anthropic.com/engineering/effective-harnesses-for-long-running-agents
3. Claude Code best practices: a reviewer in a fresh context, report only findings that matter, ask for evidence.
   https://code.claude.com/docs/en/best-practices
4. Anthropic code-review plugin: keep only findings with confidence of at least 80 of 100. https://claude.com/plugins/code-review
No code or plugin was copied or installed.
