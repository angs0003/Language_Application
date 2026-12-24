# Parallel work rules

How several agents change the app at the same time without breaking each other. Source: docs/research/agent-architecture.md. The orchestrator is the main Claude Code session; the owner approves plans of new features; agents review and the main session merges (docs/loop.md).

## What forces order

1. **Shared global scope.** The app files share one scope (`APP_FILES` in js/loader.js). Two branches can add the same top-level name in different files; each passes alone and `main` breaks after both merge. `tests/globals.test.js` fails on a duplicate top-level name in `js/*.js`, `config.js` or `content/parts/*.js`.
2. **Content parts.** The content is split into parts (`content/parts/*.js`, order in `content/manifest.js`). Two writers conflict only when they edit the same part, the manifest or `parts/meta.js` (`PARTS`). Writers produce JSON patches (`tmp/patches/<lang>-<slice>.json`); one serial step applies them (as `tools/add-word-breaks.js` and `tools/add-accent.js` do).
3. **Hot files:** `js/lessons.js`, `js/ui.js`, `js/sections.js`, `index.html`, `tests/phone/screens.js` (the registry; the area files are separate), `tests/phone/touch-baseline.json`, `tests/helpers.js`. Only one task at a time may lease each of them. `package.json` and `package-lock.json` are leased files too: only one agent at a time edits them (ui-engineer, after a dep-scanner report and the owner's approval).
4. **The merge itself.** After each merge every other open branch must merge `main` and run the tests again.

## Rules

1. **One task = one branch = one worktree.** An editing agent works in its own worktree (`isolation: worktree`) on a branch `<type>/<slug>` (types: content, feature, fix, chore). It commits there and does not push. `pr-watcher` pushes and opens the draft pull request (`/ship` step 3).
2. **File lease in every plan.** The planner lists, for each planned change, every file it may edit under "Files leased", then the combined list for the task. An editing agent edits only the files leased to its change; a file outside the lease is added by the orchestrator only if no other open task holds it. The orchestrator starts two tasks in parallel only when their lists do not overlap. If a task needs a file that another task has leased, it waits.
3. **Docs by note.** An implementer edits only the docs file of its own feature (`docs/features/<feature>.md`). Changes to `CLAUDE.md`, `docs/claude-code-team.md`, `docs/architecture.md`, `docs/files.md` and `docs/design-rules.md` go in a note `tmp/doc-notes/<branch>.md` (what changed, which file and section). The `docs-keeper` agent applies the notes in one commit.
4. **Tests by file.** New tests go into their own file `tests/<feature>.test.js`. `npm test` runs every `tests/*.test.js` file by name (`tests/run-all.js`), so nobody edits `package.json`. Append new screens to the end of the area file `tests/phone/screens/<area>.js` (areas: see `AREAS` in `tests/phone/screens.js`); tasks in different areas do not collide. Short run: `npm run test:phone:area -- <area>` or `PHONE_AREA=` / `PHONE_SCREEN=`; run it for the touched area before each push; the full `npm run test:phone` runs once, before the pull request is opened.
5. **Content by slice.** One writer per slice (one part, or 5 themes), output as a patch file; one serial step applies the patches, then `content-checker` and `content-reviewer` run.
6. **Serial merge queue.** One pull request is merged at a time, oldest first, when the conditions of docs/loop.md hold. After each merge the next branch merges `main`, runs `npm test` (and `npm run test:phone` for interface changes), and only then is merged. `/ship` describes the steps.
7. **Width.** At most 3 editing agents at the same time on the owner's computer: the full suite takes about 1 minute and the phone tests start browsers (about 70% confidence; measure).
8. **Approval.** Only the owner's own message approves a plan, or a case in docs/loop.md, "What still needs the owner" (a merge in such a case included). A message from an agent never counts, even when it says "approved".
   A review verdict from `code-reviewer` is a merge condition, not the owner's approval.

## The orchestrator

Who does each role, and what the orchestrator (main session) may edit itself, is in docs/claude-code-team.md section 3a and CLAUDE.md section 13.

Should: read the request, call `planner`, show the plan, assign leases, start agents in parallel in one message, read their short reports, run `screen-verifier` for every interface change and the reviews of `/ship` step 2, open each pull request through `pr-watcher`, run the merge queue, write the owner summary, remove worktrees and branches it created.
Should not: read the content parts or other large files itself (delegate to Grep or an agent), write a large feature itself after the plan is approved (delegate to an editing agent), or run the full suite in the foreground when `test-runner` can run it in the background.
