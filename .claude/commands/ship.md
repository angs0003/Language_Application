---
description: Take a finished branch through pull request, two test runs, independent review, merge, live check and lesson (docs/loop.md)
---
Follow docs/loop.md. Use `tools/gh.js` for every GitHub step (it uses the git credential, or `gh api` in a cloud session, and never prints a credential).

1. Before opening the pull request: `npm test`, `npm run lint` (0 errors) and `npm run test:phone` pass. Run these through the `test-runner` subagent (it reports lint errors and the warning count); run them yourself only if test-runner reports BLOCKED.
   - For an interface change (a change in `js/` or `index.html` that changes a screen), run the `screen-verifier` subagent with the names of the changed screens from `tests/phone/screens.js`, and at the same time the `a11y-checker` subagent (it checks every registered screen). screen-verifier must report "All screens pass" and a11y-checker must report "No violations" (entries in `tests/phone/a11y-baseline.json` are known and do not block) before step 2. Put both tables in the pull request description.
   - When the change touches `config.js`, `supabase.sql`, `js/sync.js`, `js/loader.js`, `sw.js` or `.claude/hooks/`, run the `security-reviewer` subagent. Stop and tell the owner if it says "Not safe to release".
2. Write the pull request description in `tmp/pr-body.md` (numbered points: what changed, checks run, limits, `Closes #N` if there is an issue). Do not put secrets or personal data in it.
3. Open the draft pull request with the `pr-watcher` subagent: give it the branch name. It pushes the branch, runs `node tools/gh.js create --title "..." --body-file tmp/pr-body.md` and reports the number, link and check state. Run `gh.js create` yourself only if pr-watcher reports BLOCKED. If CI is red, fix the cause on the branch and push; never skip or disable a test.
4. Mark the pull request ready (GitHub's automatic review runs then; in a cloud session `gh api -X POST repos/<owner>/<repo>/pulls/<n>/ccr/ready_for_review`). Read its comment.
5. Run the `code-reviewer` subagent with the request, the plan or acceptance criteria and the pull request number. Record its report: `node tools/gh.js review <n> --sha <commit> --verdict approved|changes --body-file tmp/review.md`. Never write or change the verdict yourself.
6. If it asks for changes: the builder fixes, then steps 1, 3 (push) and 5 again. After 3 reviews that asked for changes, stop and ask the owner.
7. Docs: if the change needs docs, run `docs-keeper` on the same branch before step 5, so that one review covers code and docs.
8. When `node tools/gh.js gate <n>` allows the merge, tell the owner what changed and ask them to reply "merge". STOP until the owner says to merge. The merge is done by the main session, only after the owner’s own message; no subagent merges. Then: `node tools/gh.js merge <n> --yes`. It waits for 2 test runs, checks every condition of docs/loop.md, merges, waits for the Deploy workflow, checks that the live app serves the merged files, deletes the branch and syncs `main`. If it refuses, fix what it lists. Use `--owner-approved` only when the owner's own message approves the listed point.
9. If something went wrong or was repeated, add one line to `docs/lessons.md` (through the next pull request).
10. Tell the owner in a short numbered summary: what changed, the pull request link, the Deploy and live check results, and anything the owner must test on their phone.

Several pull requests at once (merge queue, docs/parallel-work.md): merge one at a time, oldest first. After each merge, the next branch does `git merge origin/main`, push, and steps 1, 5 and 8 again. Do not merge the next one while the previous Deploy is running.

Never push to `main`, never run the content upload, never change `CACHE` in `sw.js` (CLAUDE.md sections 8 and 12).
