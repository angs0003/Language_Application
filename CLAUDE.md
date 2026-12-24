# CLAUDE.md: context for Claude Code

Read this whole file before changing anything. It is the single source of truth for how
this project works and how the owner wants changes made.

## 1. What this is

Language Steps is a static, single-page web app (PWA) for learning **Mandarin Chinese
(Simplified)** and **Japanese**, hosted on GitHub Pages. No build step, no framework,
no AI. **Supabase is the database for both progress and content.** Sign-in (email magic link)
is required. The device keeps a copy of content and progress for offline use.

The owner (AE) is learning both languages for a trip to Japan and China, and is a visual
learner who needs audio. The app must be **autism- and ADHD-friendly** (see section 3).

## 2. How to work with the owner

1. **Agree the plan before building** a new feature or a change to how a learner uses the app: describe
   what, where and how it behaves, and wait for approval. Everything after that, the merge included, is done by agents (docs/loop.md).
2. Communicate **literally and precisely**: no idioms, sarcasm, metaphors or implied meaning.
3. **Lead with the answer.** Use numbered steps for processes and short sections for explanations.
4. State **assumptions and next steps** explicitly. Use the same term for the same thing.
5. Ask **one specific question at a time**.
6. State uncertainty directly, with a confidence level (for example "about 70%").
7. No guessing of emotions, no social pleasantries.
8. Prefer direct, outcome-focused conclusions over heavily qualified answers.

## Where to read what

Read this file first. Then read only what the task needs:

| Task | Read |
|---|---|
| Any screen, style or interaction | docs/design-rules.md, docs/architecture.md, and the file of the feature in docs/features/README.md |
| Stored data, sync, database | docs/architecture.md (start-up, tables, sync), supabase.sql |
| Content (words, stories, grammar, videos, travel) | docs/content-format.md |
| Which file does what, which test covers what | docs/files.md |
| Research, plans, agent team | docs/research/, docs/claude-code-team.md, docs/decisions/ |
| **How a change is planned, reviewed, merged** | **docs/loop.md**, docs/lessons.md, docs/personas.md |
| Several agents or branches at once | docs/parallel-work.md (file leases, docs notes, tests by file, merge queue) |
| Planned work | docs/roadmap.md |
| Why the agent team looks as it does, and open points | docs/decisions/0006-agent-team-migration.md |

## 3. Design rules (summary; full text in docs/design-rules.md)

1. The app starts on “Today’s list” (docs/features/today.md). Its menu opens the 4 tabs (Learn, Practise, Listen, Travel); no 5th tab. Tab screens: tab bar; language drop-down and profile button at the top.
2. One primary action per screen (the highlighted card on tab screens, the right-hand bottom button elsewhere). Back is the left-hand button (“Today’s list” has no Back).
3. Lesson template: close button and progress bar, one content area, Back and Continue. Quiz feedback in the bottom panel (green correct, red incorrect).
4. No emoji in the interface: line icons through `ico(name)`, status marks `STATUS.*`.
5. Components from js/ui.js (`uiCard`, `uiBtn` with pri, sec, link, `uiRow`, ...); every icon-only button needs an `aria-label`.
6. Colour comes from the language (`body[data-lang]`): Japanese indigo, Chinese red. Tabs have no colours of their own. Fonts: Atkinson Hyperlegible; Noto Sans JP/SC for characters.
7. Touch targets at least 44 px; body text 17 px.
8. No timers, no auto-advance, no streak loss, no leaderboards, no flashing or animation.
9. Literal feedback, "I do not know" on every question, Check answer before any result, Back to see earlier answers (“Today’s list”: one tap answers).
10. Tapping a word opens a callout with its reading and meaning and reads it aloud; the star on the New word card saves it.
11. Light and dark mode through the tokens. Use ’ and “ ” in visible text.

## 4. Files (full table in docs/files.md)

`index.html` (page shell and all CSS), `js/*.js` (app files; shared global scope, loaded in the order of `APP_FILES` in js/loader.js; a file may use at load time only names from earlier files), `content/parts/*.js` with `content/manifest.js` (master copy of all content, in parts), `tools/`, `tests/`, `docs/`, `.claude/` (agents, commands, hooks).
Never commit `.env`; never put the service key in browser code; do not change `CACHE` in `sw.js` (the Deploy workflow sets it).

## 5. App architecture (details in docs/architecture.md and docs/features/)

- Progress state `S` is saved with `save()` after any change and loaded through `normalize()`. **Any new progress field must be added to `stateRows`, `mergeRemote` and `normalize()`.**
- `render()` (js/ui.js) calls one `screenX()` per view (`view.s`; start: `today`); buttons use `data-a="${A(fn)}"`.
- AI: `AI_OFF=true`. Never call AI APIs from the browser.

## 6. Content format (docs/content-format.md)

Key rules: literal language (no idioms, metaphors or sarcasm); spoken register (friends use plain form, staff and strangers polite); no duplicate words within a language; every Japanese kanji must exist in `KANJI_JA`; every word has an example with word breaks; chapters equal themes. `npm test` validates the structure.

## 7. How to add a content part (docs/content-format.md)

The steps for a part of 150 words (themes, grammar points, chapters, kanji, word breaks, checks) are in docs/content-format.md; the `/add-part` command follows them.

## 8. Definition of done (every change)

1. `npm test` passes (content check, round trip, smoke, sync, features and kanji tests), `npm run lint` reports no errors,
   and `npm run test:phone` passes (first time on a computer: `npx playwright install chromium`).
2. No design rule in docs/design-rules.md is broken.
3. New visible text is literal and uses the existing terms.
4. Changes are committed to a branch (never to `main`) and a pull request to `main` is open. Never push to `main`.
   Do not change `CACHE` in `sw.js` and do not run `npm run upload`: the Deploy workflow does both after the merge.
5. **Agents review and merge; the owner does not** (docs/loop.md): `test` passes twice on the final commit and `code-reviewer` approves that commit, then the main
   session runs `node tools/gh.js merge <n> --yes` (`/ship` step 6); no subagent merges. At most 3 review rounds. **Still the owner:** database, account, deleting data, costs, safety files.
   Tell the owner the changes in numbered points, with the link.
6. For a UI change: run the `screen-verifier` subagent (screenshots in both languages at both phone sizes), and test every screen where the feature appears. A new screen is added to the area file `tests/phone/screens/<area>.js`. Before each push, run the phone tests of the touched area: `npm run test:phone:area -- <area>`. Run the full `npm run test:phone` once, before the pull request is opened.
7. Points 1 to 6 run without a question: after an approved plan (or a small fix) is built, the main session follows `.claude/commands/ship.md`.
   In GitHub Actions: section 12.

## 9. Team setup in .claude/

Commands (`.claude/commands/`): `/add-part`, `/check-content`, `/design-check`, `/release`, `/add-video`, `/curate-videos`, `/research`,
`/retro`, `/maintain`, `/ux-review`, `/content-report` (local only), `/content-gaps` (safe for public logs), `/ship` (pull request, 2 test runs, review, merge, live check),
`/shot` (screenshots of any screen at the phone sizes).
Subagents (`.claude/agents/`, 18, each with a `model:` line: opus for `planner`, `researcher`, `coach`, `content-reviewer`, `code-reviewer`, `ux-designer`; haiku for `test-runner`, `pr-watcher`, `content-checker`, `a11y-checker`, `dep-scanner`; sonnet for the rest): `planner` (read-only; writes the plan before any change), `researcher` (web research with sources; writes only `docs/research/`), `content-writer`, `content-checker` (runs the automatic content checks), `content-reviewer` (naturalness and consistency on a sample, at most 2 rounds), `screen-verifier` (screenshots against the design rules), `a11y-checker` (axe accessibility check on every screen), `dep-scanner` (outdated and vulnerable dependencies), `docs-keeper` (the only agent that edits CLAUDE.md and shared docs, from notes in `tmp/doc-notes/`),
`code-reviewer` (independent review; a merge condition), `ux-designer` (story and screen design),
`ui-engineer`, `test-runner`, `pr-watcher` (opens a pull request (draft unless the owner asks for ready) and reports checks; never merges), `coach`, `security-reviewer` (runs inside `/release` and `/ship`), `video-curator`
(checks videos and writes the VIDS entry text; read-only, the content-writer adds approved entries), `data-engineer` (owns supabase.sql, js/sync.js, normalize() defaults and the sync tests).
Hooks (`.claude/settings.json`, scripts in `.claude/hooks/`): the content validator runs after edits to a content part (`content/parts/*.js`) or `content/manifest.js`.
Safety rails (tested in `tests/hooks.test.js`): `guard-release.js` blocks a push to `main` or `master` (also by refspec, behind git options such as `git -C`, inside `bash -c`, `sh -c`, `eval` or `$(...)`,
and a push with no target while on main), `git push --all` and `--mirror`, every force-push (also `+branch`), a commit on `main`, and the content upload, and requires `npm test` to pass before any commit or push
(the result is remembered for the exact working tree, so a commit followed by a push runs the suite once). `guard-files.js` blocks edits with the Edit or Write tool, and Bash commands that could write, to `.env*`,
`.github/workflows/*`, `.claude/settings*.json`, the guard scripts and any change to `CACHE` in `sw.js`. The owner can allow one protected edit by starting Claude Code with `ALLOW_PROTECTED_EDIT=1`.
Changing the guards or `.claude/settings.json` needs the owner to name the file.
Improvement loop: `/retro` after every release (coach subagent proposes edits to this file, the agents, the commands and the
tests, with evidence), `/maintain` and `/content-gaps` monthly (automatic, see section 12), `/ux-review` quarterly,
`/content-report` monthly on the owner's computer. Inputs: GitHub issues (label `content-error` for content problems),
`docs/ux-notes.md`, `docs/decisions/`. Delivery (decision 0004): agents work on a branch and open a pull request;
GitHub Actions runs `test` on the pull request; `main` accepts changes only through a pull request with a green `test` check;
after the merge, `deploy.yml` tests again, uploads content, sets `CACHE` and publishes to GitHub Pages.
Guide for the owner: `docs/claude-code-team.md`. Keep these consistent.

## 10. Roadmap

See docs/roadmap.md (content batches, feature batches, open content task, ideas not built).

## 11. Known limitations

1. Audio uses the device's speech voices. Quality depends on the device.
2. Speech recognition works in Chrome (Android and computers). On iPhone it depends on Safari settings.
3. Vibration does not work on iPhone browsers.
4. Content was written without a native-speaker review. In November 2026 agents rewrote lines that were too formal or written-style; this is not a native review. Some written-style words remain in the word lists on purpose (changing a word list risks duplicate words and
   lost review progress). If the owner reports an error, fix it in the content part and re-run the checks.
5. `tools/check-chapters.js` reports "uses only 5 of the theme's 10 words" for Level 1 themes 1 to 8, because those themes have 5 words. Ignore that warning there.

## 12. Working unattended in GitHub (decision 0005)

The repository is public: every Actions log, comment and pull request is public.

1. **Triggers:** `claude.yml` (the owner writes `@claude` in an issue or comment), `review.yml` (every non-draft pull request),
   `monthly.yml` (1st of every month: `/maintain` and `/content-gaps`, each opens an issue). Login: the owner's
   Claude subscription token (`CLAUDE_CODE_OAUTH_TOKEN`). These workflows never receive the Supabase secrets.
2. **Plan first:** for anything that is not a small fix (under 30 changed lines, one file, no behaviour change), use the
   `planner` subagent, post the plan as a comment and stop. Build only after the owner comments `@claude approved`.
3. A `@claude` run on GitHub does not merge; a session finishes it (docs/loop.md).
   **One issue, one branch, one pull request.** Branch names: `content/...`, `feature/...`, `fix/...`, `chore/...`.
   The pull request description lists the changes in numbered points and contains `Closes #N`.
4. **Never:** push to `main`, run `npm run upload`, change `CACHE`, edit `.github/workflows/` or `.claude/settings.json`
   unless the issue names the file, read the database, or print environment variables.
   No run in GitHub Actions merges a pull request.
5. **Reports** (monthly runs, reviews) change no files. The owner acts on them with `@claude do items N and M`.
6. **Work queue labels** (`queue-labels.yml`, no AI, labels only): an issue with `@claude` gets `needs-plan`; the planner's comment sets `plan-posted`; the owner's `@claude approved` sets `approved`; a pull request with `Closes #N` sets `pr-open`. `needs-owner` (a decision is needed) and `size:small` (no plan needed) are set by hand. Monthly reports run on Sonnet.
7. **Personal data** (learning progress) is never read in GitHub Actions. `/content-report` runs only on the owner's computer.

## 13. Who does the work (table: docs/claude-code-team.md section 3a)

The main session coordinates: it talks to the owner, calls the planner, assigns file leases, starts subagents, reads their reports, and merges when docs/loop.md allows it (`/ship` step 6). It edits a file itself only for a small fix (section 12, point 2). Everything else goes to the agent named in the table: code to ui-engineer or data-engineer, content to content-writer, test runs and lint to test-runner, pull requests to pr-watcher, screenshots to screen-verifier, docs to docs-keeper. If an agent reports that it is blocked, tell the owner before doing the step yourself.
