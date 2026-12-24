# Files and tests

Moved from CLAUDE.md section 4.


| File | Purpose |
|---|---|
| `index.html` | Page shell and all CSS. Loads `config.js`, supabase-js, `js/content-rows.js`, `js/loader.js`. |
| `js/loader.js` | Starts the app: requires sign-in, loads content from the database (or the device copy), then loads the app files listed in `APP_FILES`, in order. |
| `js/content-rows.js` | Converts content to database rows and back (`buildRows`, `buildContent`). Shared by the browser and Node tools. |
| `js/core.js` | State, saving, helpers, audio, review timing. |
| `js/exercises.js` | Question building, checking and rendering; Mistakes recording (`misTrack`, `misRebuild`), recall question (`mkRecall`), repeat copy (`mkAgain`), word question of the Practise review (`reviewQ`). |
| `js/lessons.js` | View state, click handling, placement quiz, lesson flow, review session, settings. |
| `js/sections.js` | Themes list, grammar guide, theme and grammar pages, story reader, travel situations. |
| `js/exercise-types.js` | Match pairs, build sentence, listen and build, build English, fill the blank, quiz builder (`buildQuiz`). |
| `js/path.js` | Next-step planning (`planSteps`, `stepInfo`). |
| `js/listen.js` | Podcast, My words, text modes, Watch, player, video player. |
| `js/kanji.js` | Kana and kanji lessons, kanji cards, furigana, TV list. |
| `js/sync.js` | Database sync, and the Settings cards Account and Your data (`downloadData`). |
| `js/connect.html`, `js/connect.js` | The page where the user allows a Claude account to use their progress (docs/features/claude-connector.md). Not part of the app start. |
| `supabase/functions/language-steps/` | The Claude connector (Supabase Edge Function). Tests: `tests/connector.test.js`, `tests/connect-page.test.js`. |
| `js/today.js` | Daily list: content of the list, answers, review timing of travel phrases. No screen code (docs/features/today.md). Optional in the loader. |
| `js/today-screen.js` | The start screen “Today’s list” (`screenToday`) and its menu. Optional in the loader. |
| `js/ui.js` | Icons, components, the 4 tab screens, sub-screens (`openSub`), recommendations, the `render()` shell and start-up. |

The app files share one global scope and load in the order of `APP_FILES`. Keep that order; a file may only use, at load time,
names defined in earlier files (inside functions, any file's names can be used).
| `content/parts/*.js`, `content/manifest.js` | **Master copy of all learning content**, in parts (about 18 files) loaded in the order of the manifest; each part starts with `/*@part NAME*/`. Edit content here; the Deploy workflow uploads it. Also used by the app when no database is configured (tests). `tools/lib-content-files.js` reads and writes the parts. |
| `config.js` | Supabase URL and **anon** key (public by design). |
| `.env` (not in Git) | `SUPABASE_URL` and **`SUPABASE_SERVICE_ROLE_KEY`** for uploads. Never commit it; never put the service key in browser code. |
| `supabase.sql` | Tables and row-level security. Re-runnable. |
| `sw.js` | Service worker (offline). **Do not change `CACHE` by hand**: the Deploy workflow sets it to `ls-<commit ID>` on every release. |
| `.github/workflows/test.yml` | Runs `npm test` and `npm run lint` on every pull request (required check `test` before merging to `main`). |
| `.github/workflows/deploy.yml` | After a merge to `main`: test, upload content if a file under `content/` changed (secrets in GitHub), set `CACHE`, publish to GitHub Pages. |
| `.github/workflows/keep-database-active.yml` | 4 times a day: one read-only request to the `content` table with the public key, so that Supabase does not pause the free project for low activity. Fails when the database does not answer. |
| `.github/workflows/android.yml` | Builds and tests the Android widget (emulators with Android 10 and 15); on `main` publishes the signed APK as a release. |
| `tools/validate-content.js` | Structural check of the content, plus a content → rows → content round trip. |
| `tools/add-word-breaks.js`, `tools/lib-word-breaks.js`, `tools/check-word-breaks.js` | Word breaks of the example sentence of every word (docs/content-format.md): `--todo` lists words, `--check file.json` checks a file, `file.json` adds it to `content.js`. `check-word-breaks.js` reports tokens whose meaning differs from the taught meaning of the same word (for review; it does not change anything). |
| `tools/pin-actions.js` | Pins every GitHub Action in the workflow files by commit ID (a tag such as v4 can be moved to other code, a commit ID cannot): without a flag it prints what would change, with `--write` it rewrites the workflow files (protected files: run it in your own terminal or with `ALLOW_PROTECTED_EDIT=1`). |
| `tools/build-widget-phrases.js` | Writes the widget’s lines from the travel situations; the Android build runs it. |
| `android/` | The Android home screen widget app (docs/features/android-widget.md). |
| `tools/get-jmdict.js` | `npm run dict:get`: downloads the newest JMdict (English) to `tmp/dict/` for `tools/check-dictionary.js`, without the gh command. |
| `tools/dictionary-exceptions.json` | Confirmed exceptions of `tools/check-dictionary.js` (`npm run dict`), per language: `{"zh": {"word": "reason"}, "ja": {"word": "reason"}}`. |
| `tools/check-words.js` | `node tools/check-words.js <file.json>`: checks a JSON file of new Japanese themes before it is added to the content: 10 words per theme, 7 fields per word, no duplicate words, romaji that matches the kana, the word in its example. |
| `tools/check-sentences.js` | `node tools/check-sentences.js <language> <file.json> <firstThemeIndex>` (language: `ja` or `zh`; the first theme is index 0): checks a JSON file of theme sentences before it is added to the content: 6 sentences per theme, valid tokens and readings, words not taught yet, use of the theme’s own words. |
| `tools/check-chapters.js` | `node tools/check-chapters.js <language> <file.json> <firstThemeIndex>` (same arguments): checks a JSON file of story chapters before it is added to the content: 6 to 8 lines, at least 2 questions, valid tokens and readings, words not taught yet, how many of the theme’s words are used. |
| `tools/lib-known.js` | Shared code of the content checks: which words a learner has met when a theme is reached (`knownFor`), and whether a token is a form of a word (`formMatcher`). Used by `check-sentences.js`, `check-chapters.js`, `check-word-breaks.js`, `lib-word-breaks.js` and `validate-content.js`. |
| `tools/add-kanji.js` | Adds every kanji that the Japanese words use and `KANJI_JA` does not have yet, with meanings and readings from KANJIDIC2 and stroke paths from KanjiVG (needs the internet). `--dry` only lists the missing kanji. |
| `tools/yt-info.js` | `node tools/yt-info.js ID1 ID2`: prints the title, channel, length, views, likes, upload date and caption status of YouTube videos. Needs `YOUTUBE_API_KEY` in `.env`. |
| `tools/add-accent.js` | `--get` downloads the Kanjium accent file to `tmp/accent/`; without a flag it matches every Japanese word (word and reading) and rewrites the `ACCENT_JA` block in `content/parts/kana-tv-accent.js`; `--report` lists words without accent. The validator checks that each key is a Japanese word and each number fits the mora count (`moras` in js/content-rows.js). |
| `tools/upload-content.js` | Uploads content to the `content` table (`npm run upload`). Deletes rows that no longer exist. |
| `tests/smoke.js` | Simulated-browser flow test without a database. |
| `tests/sync.test.js` | Simulated-database test: sign-in screen, content from the database, two-device progress sync. |
| `tests/sign-in.test.js` | Sign-in screen (failed link, two taps, email limits, no connection), start without a connection with a saved sign-in, first sync after such a start, addresses in sw.js. |
| `tests/your-data.test.js` | Settings > Your data: content and name of the downloaded file, no sign-in data, nothing changed or sent, the line of text after the tap. |
| `tests/widget.test.js` | The widget’s lines, no permissions in the Android app, signing keys ignored by git. |
| `tests/today-data.test.js` | Daily list data: composition, answers, repeat, “Do 10 more”, new day, bad data, two devices, app files listed for offline use. |
| `tests/today.test.js` | The screen “Today’s list”: every item answered by taps in both languages, reload, double tap, menu and return, setting “Start screen”, fallback to the tabs. |
| `tests/today-review.test.js` | Daily list regressions: a sync during an open list, a settings row from an older app version, mixed offline cache files, a list dated in the future. |
| `tests/default-language.test.js` | Date-based default language, a chosen language stays, two devices. |
| `tests/phone/today.spec.js` | Phone and tablet tests of “Today’s list”: layouts, long options, word taps, System Back, fallback, offline reload, time of the first screen and of a tap. |
| `tests/features.test.js` | Player, My words (filters, search, 4 practice modes), Mistakes practice and video player (speed, section loop, synced subtitles). |
| `tests/review-timing.test.js` | Lapse counting, shorter gap after 2 lapses, kSet early practice, gradeCard on saved words, normalize of `lp`, sync of `lapses` and `saved_lapses` (stateRows, mergeRemote, cmpW, two devices). |
| `tests/lesson-recall.test.js` | Lesson Quiz step: recall question (meaning only, reading typed or spoken, same-meaning words), “I can’t speak right now” flag, up to 2 due earlier words, repeat of wrong answers (once, at most 5), Summary from first answers, review result of earlier words. |
| `tests/review-recall.test.js` | Practise review recall (`reviewQ`): recall in `startMixed` and `startReview`, rotation by box (box 3 or higher recall; box 0 to 2 recall, meaning, listen), no plain type question for words, srs result of a correct, wrong and “I do not know” answer, `setNoSpeak` in a review, Recap without recall, kanji and My words questions unchanged. |
| `tests/lesson-checkins.test.js` | js/lessons.js check-ins in New words: `buildCheckins`, `lessonMove`, `lessonSave`, `startLesson` resume for step 0. |
| `tests/placement.test.js` | Placement quiz in two parts (words, sentences): simulated learners with separate word and sentence positions, question counts, 90% range, starting theme, no repeated sentence, "I do not know" on every question, Finish now in each part, Back across the parts, marking of earlier themes. (Moved out of `tests/features.test.js`.) |
| `tests/exit-panel.test.js` | Exit panel: the panel shows only text, Stay and Exit now are in the bottom bar, the typed-answer field `#tin` is read-only while the panel is open. |
| `tests/smoke.js` design checks | On each tab screen: no emoji, at most one primary button, no icon button without a label. |
| `tests/kanji.test.js` | Kana lessons, kanji lessons and stroke steps, fading furigana (including the `FURI_DZ` table for づ and ぢ with both spellings), TV list, kanji/kana sync. |
| `tests/no-emoji.test.js` | Design rule 4: no emoji in `js/*.js` and index.html outside comments (only the safety net `deEmoji()` in js/ui.js is allowed); checks `plural()`. |
| `tests/exercise-options.test.js` | Answer options: wrong options never share a meaning with the right one (`mkQ`), Japanese Listen options with the same kana are rejected, Japanese words are spoken from kana (`sayWord`, `sayText`), typing accepts z/j for dz/dj (`normRomaji`). See docs/features/answer-options.md. |
| `tests/romaji-match.test.js` | `tools/romaji-match.js` (`romajiMatches`): 15 checks for づ, ぢ, を and は spellings and for real mismatches. |
| `tests/casual.test.js` | Casual speech: row hidden when empty, list, lesson, quiz paths, done mark, sync to a second device, design checks. |
| `tests/casual-text.test.js` | Casual speech with the real content: no “to to”, no “/” in an answer option, the “Casual (to …)” label, and the two validator rules (runs tools/validate-content.js on a temporary copy). |
| `tests/punctuation-wrap.test.js` | Punctuation groups of `glossHTML`: grouping, token order, speaker name and colon as direct children of `.gl`. |
| `tests/phone/punctuation.spec.js` | Measures sentences on the screen at both phone sizes and 320 px: no line starts or ends with the wrong punctuation mark, marks are beside their word, words are whole when they fit. Also checks the tap width of word buttons (phone sizes and 360 px) and that words are centred over their readings (phone sizes). Also checks sideways scrolling on the screens where it measures sentences, including the Theme page. |
| `tests/phone/row-wrap.spec.js` | Opens every theme, every level of All themes, Grammar guide, My words (with search), Lesson: summary for every theme and all Kanji cards (Japanese only), in both languages, at both phone widths and 320 px. Checks sideways scrolling, the play buttons of the rows (on the screen, at least 44 px, not reached by text), split English words and short status texts on more than one line. Also checks a Theme page row with an artificial very long word, and the Remove buttons on My words. |
| `tests/phone/phone.spec.js` | Real browser (Chromium) on the two phones the app is made for, with Playwright's device profiles: iPhone 15 Pro (393 x 659 in Safari) and Pixel 9 Pro (427 x 876 in Chrome); no other sizes (`playwright.config.js`; `PW_WEBKIT=1` runs the iPhone in WebKit, the engine of Safari; the `test` check runs both; first time: `npx playwright install webkit`): each tab in both languages and the first lesson. No script errors, no sideways scrolling (measured against the configured screen width, because in phone emulation `window.innerWidth` grows with wide content), at most one primary button, touch targets of at least 44 x 44 px; the test “${lang} Listen tab tile labels” fails if the `.tkind` label of a Listen tile overlaps the tile's character or icon (`npm run test:phone`; runs in the `test` check). Port: one per working copy, see docs/architecture.md. |
| `tests/phone/screens.js`, `tests/phone/screens/*.js`, `tests/screens.test.js` | `tests/phone/screens.js` is the registry: it merges the area files (`AREAS`: tabs, lists, kana-kanji, lessons, reading, practice) into `screens`, and exports `selected`, `filtered` and `skip`. Each area file `tests/phone/screens/<area>.js` lists the screens of that area (every `screenX`, `homeX`, and how to open it), including the screen “Lesson: new word, reading of the whole word” (Japanese only) and 5 placement quiz screens opened with `placeOpenAt(type)` in js/lessons.js; `tests/phone/screens/shared.js` holds the shared helpers `LEARNED` and `LESSON`. The phone test opens each registered screen in both languages and at both sizes (no script errors, no sideways scroll, one primary button, touch targets) and again with a wide monospace font, because the machine that runs the tests in GitHub has other fonts and text that cannot wrap then pushes the page sideways (a long status text in the lesson summary did exactly this). `screens.test.js` fails when a screen function is in neither the registry nor its skip list. Known breaches of rule 2 are listed there with `maxPrimary` (the screen “Your videos” has none: its buttons are secondary); known small touch targets are in `tests/phone/touch-baseline.json`. |
| `tests/phone/port.js`, `tests/phone/global-setup.js`, `tests/phone/serve.js`, `tests/phone/run.js` | `port.js`: root folder and port of the phone-test server. `global-setup.js` (set in `playwright.config.js` as `globalSetup`): fails at start-up when the server on the port serves another folder. `serve.js`: static server; `/__root` returns its folder. `run.js` (`npm run test:phone:area -- <area> [screen text]`): runs only the screens of the named areas. |
| `tests/phone/a11y.spec.js` | Accessibility check with axe (`@axe-core/playwright`, WCAG 2.2 A and AA) on every registered screen, in both languages, light and dark. Runs once, on the Pixel 9 Pro project only (about 2 minutes); skipped on the iPhone 15 Pro project and in the WebKit run. A violation that cannot be fixed at once goes in `tests/phone/a11y-baseline.json` (the file does not exist while there are none); a new violation fails the test. |
| `tests/keep-database-active.test.js` | Runs the shell step of the Keep database active workflow against a local stand-in for the database (needs bash, curl and jq; skipped without them on a computer). |
| `tests/workflows.test.js` | Reads the workflows in `.github/workflows/`: valid YAML, no `pull_request_target`, no comment or title text inside a `run:` command, explicit permissions; it reports how many action references are pinned by tag and not by commit ID. |
| `tests/content-parts.test.js` | The content parts: the manifest and the folder `content/parts/` agree, every part starts with its marker and parses on its own, rewriting the text changes no file. |
| `tests/run-all.js` | What `npm test` runs: the content validator, the smoke test, then every `tests/*.test.js` file in alphabetical order, stopping at the first failure. A new test file needs no change to `package.json`. |
| `tests/globals.test.js` | Parses `js/*.js`, `config.js` and `content/parts/*.js` and fails when a top-level function, class, const, let or var name is declared twice (the files share one global scope). |
| `tests/agents.test.js` | Checks every file in `.claude/agents/`: name, a `model:` line (opus, sonnet or haiku), description, tools, an `Output:` and `Done when:` line, no `gh` tool, tool scripts that exist, and the subagent count written in section 9. |
| `tests/hooks.test.js`, `tests/gh.test.js` | The safety-rail hooks and the release helper `tools/gh.js` (against a fake GitHub). |
| `tools/gh.js` | Release helper: `create` (draft pull request), `status`, `review` (record the verdict for one commit), `gate` (list what blocks the merge), `merge N --yes` (checks the gate of docs/loop.md, merges, waits for Deploy, checks the live app, deletes the branch, syncs main), `cleanup`. Uses the git credential, or `gh api` when there is none. |
| `tools/check-live.js`, `tests/check-live.test.js` | `node tools/check-live.js <commit>`: the published files and cache version equal that commit. Read-only, no sign-in. |
| `tools/shot.js` | `npm run shot -- --js "openPod(0)" --name x`: screenshots of any screen on the iPhone 15 Pro and the Pixel 9 Pro in `tmp/shots/` (`--lang`, `--dark`, `--after`). |
| `tests/helpers.js` | Shared jsdom setup, a simulated Supabase client, and an answer "solver" for tests. |
