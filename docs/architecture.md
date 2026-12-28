# App architecture

Moved from CLAUDE.md section 5 (features are in docs/features/).


### Start-up (js/loader.js)
1. No database configured → load `content/manifest.js` and each part of `content/parts/` in its order, then the app files (`LS_CONTENT_SOURCE="bundled"`).
2. Database configured and no session → show the sign-in screen only. The app files are not loaded.
   One request for a sign-in email at a time (the button is off while it runs), because a second email cancels the link in the first one.
   A link that failed returns with `#error=...` in the address: `failedLink()` shows the reason and removes it from the address before the database library reads it.
   `sendError()` turns the replies of the server (wait N seconds, email limit, no connection) into literal text.
2a. **A saved sign-in, but no connection** (or a stopped database): the library cannot renew a sign-in that is older than one hour and returns no session. The library keeps the saved sign-in in `localStorage` in that case (`savedSignIn()`), and removes it only when the sign-in has really ended. With a device copy of the content the app starts from the copy: at once when the device reports that it is offline, otherwise after at most 5 seconds. `window.LS_USER` holds the user for js/sync.js.
3. Session → read `meta:version` from `content`. If it differs from the device copy (`localStorage["ls-content-cache"]`),
   download all content rows and rebuild the globals with `buildContent`. Then load the app files
   (`LS_CONTENT_SOURCE="database"`). Offline → use the device copy.
   `js/today.js` and `js/today-screen.js` are optional: when one of them does not load, the loader continues and the tabs are shown with a note.
3a. **Offline copy protection** (`window.LS_STORE` in js/loader.js, `storageLines` in js/lessons.js): after the content is loaded the loader checks that the device copy was saved (`cache` ok or failed, size in `kb`) and asks the browser not to remove it (`navigator.storage.persist()`, `persisted` true, false or null while unknown). Settings > Device check shows these as literal lines. Safari answers `persist()` from usage history and shows no prompt; a refusal is shown with the advice to add the app to the Home Screen.
4. Content globals: `ZH, JA, GR, STORY_ZH, STORY_JA, STORY, TRIP_ZH, TRIP_JA, PARTS, LEVELS, VIDS`.

5. **Files from other hosts:** the database library and the font styles have `crossorigin` in index.html and are listed in `OTHER` in sw.js, so that the service worker can save them. Keep the addresses in both files the same (tested in `tests/sign-in.test.js`).

### Database tables (supabase.sql)
- `content(key, lang, kind, ord, level, part, data)`: kinds `theme`, `chapter`, `grammar`, `trip`, `meta`
  (`meta:parts`, `meta:levels`, `meta:vids`, `meta:casual`, `meta:basics`, `meta:version`). Readable by signed-in users; written only by the upload tool.
- `word_progress(user_id, lang, word, box, due, saved, reading, meaning, sentence, source, saved_box, saved_due, saved_at, lapses, saved_lapses, updated_at)`.
- `activity(user_id, lang, kind, key, done_at)`: kinds `chapter`, `trip`, `trip_open`, `podcast`, `grammar`.
- `user_settings(user_id, data, updated_at)`: settings plus per-language details (placed, gi, lc, lst, hist, lastLesson, videos, phr, today).
- `coach_notes(id, user_id, lang, kind, text, created_at)`: practice notes from the Claude connector (docs/features/claude-connector.md).
- Row-level security: each user reads and writes only their own progress rows. A sign-in with a `client_id` (Claude) cannot change or delete rows.

### Progress sync (js/sync.js)
- The in-memory state `S` is the working model (also saved in `localStorage` key `language-steps-v1`).
- `save()` → `dbQueue()` → after 1.5 s `dbPush()`: converts `S` to rows (`stateRows`), sends only changed rows,
  deletes word rows that no longer exist. Offline errors keep changes on the device; the `online` event retries.
- `dbSession()` runs before every pull and push: without a renewed sign-in the database answers with empty tables instead of an error. After a start without a connection the first sync is a pull (`dbPulled`), so older progress on this device does not replace newer progress from another device.
- The first pull after a start merges settings and progress details value by value (`takeSettings`, base = the values at the start). A pull waits while a lesson or review is open: `dbCanMerge()` allows it only on the views `home`, `settings` and `today` (“Today’s list” looks its items up by key). `dbSignOut()` deletes the device copy only after the progress was saved and the sign out reached the database.
- Start-up `dbPull()`: reads all three tables and merges with `mergeRemote`: settings from the newer side,
  each word from the newer side (timestamp `u` on srs and saved entries), activity as a union.
- `mergeToday` (js/sync.js) merges `phr` and `today` on every pull: each phrase from the side with the newer `u`; the list of the later date; on the same date the list with more answers, then the newer `u`. A list dated more than 1 day ahead of this device (`tdTooFar`) does not win.
- The language: `mergeLang` runs on every pull, the later `settings.langChosen` wins, and without a choice the device date decides (docs/features/today.md). Before a settings row is written, `keepChoice` reads the row and keeps a later choice from another device.
- **Any new progress field must be added to `stateRows` and `mergeRemote`, and to `normalize()`.**

### State, rendering and features
- `S`: `{v:1, updatedAt, lastActive, lang, tab, settings:{...}, zh:{...}, ja:{...}}`. Per language: `placed, srs{word:{b,d,u,lp}},
  gi, grDone[], lc, lst, chRead[], tripDone{}, tripOpen{}, podDone{}, hist[], lastLesson[], saved[], videos[], mis[], phr{phrase:{b,d,u,lp}}, today{d,n,items,ans,u}` (or null). `settings.home` is `"list"`, `"tabs"` or `""` (the default `TD_DEFAULT`, js/core.js). Saved entries and `ja.kana`/`ja.kanji` entries also carry `lp` (lapses). `settings.langChosen` is the time when the user chose a language (0 = never).
  Always load through `normalize()`. Call `save()` after any change.
- `render()` (js/ui.js) calls one `screenX()` per view (`view.s`): `home, lesson, place, review, test, settings, theme, gram, story,
  trip, pod, cards, casual, today`. Each returns `{row, title, prog, main, back:{label,fn,dis}, next:{label,fn,dis}, exit}`, except `screenToday`, which returns `{today:true, main, bar, sheet, back, after}`: `render()` hides the top bar and the tab bar and puts `bar` in the bottom bar.
- Start screen (js/ui.js): `listHome()` is true when “Today’s list” is available and chosen; `openToday()` opens it; `openFromMenu(k)` opens a tab or Settings from its menu; `tdFromTabs` is true after a tab was opened from the menu, so that “home” is then a tab screen. `ICONS.menu` is the menu icon. The list data is in `js/today.js` (`tdUsed`: items answered correctly today; `tdCanMore`: “Do 10 more” has items).
- Tests set `window.LS_HOME="tabs"` to make the tabs the start screen.
- Buttons use `data-a="${A(fn)}"`; one delegated listener calls the function.
- Tab screens (js/ui.js): `homeLearn` (language switch, level, path built from themes and chapters; the next step comes
  from `planSteps()`), `homePractise` (one mixed session `startMixed()`, then My words, Kanji, Kana, Grammar),
  `homeListen` (filter, Continue card from `S[lang].lastListen`, tiles, Add a video, TV list), `homeTravel`.
  Sub-screens open with `openSub(key)` (themes, kanji, kana, grammar, watchadd) and reuse the older section renderers.
- Lesson: New words → Grammar → Story (theme's chapter) → Quiz → Summary (`AI_OFF=true` skips the Dialogue step). Step 0 (New words) has check questions after groups of at most 3 words; the items are in `view.items0`; check answers are practice only (no srs, not in the Summary) (docs/features/lesson-checkins.md). The Japanese New word card shows a note for words whose reading belongs to the whole word (`WHOLE_READING`, docs/features/word-card.md). The Quiz step has Match the pairs, one question per word (recall, meaning, listen, fill the blank), sentence questions, up to 2 earlier words and a repeat of wrong answers (docs/features/lesson-recall.md).
- Exercises: meaning, listen, type, speak, recall (type the reading from the meaning), match pairs, build sentence, listen-and-build, build English, fill blank, grammar choice. The placement quiz also uses fill the blank and the three build types (docs/features/placement-quiz.md).
  Sentence exercises (build, blank) are wrapped in `.qarea` (js/exercise-types.js `exHTML`): the prompt and the answer row stay at the top and the word tiles (`.bank`) or options (`.opts`) sit at the bottom, above the bottom bar, within thumb reach (min-height from `100svh`; if the header or bottom bar height changes, adjust `.qarea` in index.html; a media query for screens under 720 px high, such as the iPhone in Safari, tightens the spacing so that the tiles fit without scrolling). The prompt of "Build the English meaning" and "Listen and build" and the sentence of "Choose the missing word" are in a speech bubble (`.bubblerow`, `.bubble`); the feedback of a sentence question shows `Meaning: English` (`sentMeaningHTML`). `sentHTML` and `sentMeaningHTML` use `glossHTML`, which always groups: closing punctuation stays with the word before it, opening punctuation with the word after it (`.tkg`, docs/features/word-card.md). A MutationObserver runs `fitMarks`, which calls `fitWords` (both in js/lessons.js), after a page change. The CSS variable `--hang` (index.html) is how far a word and its mark may reach into the free space beside the sentence.
- Practise review word questions come from `reviewQ(w,l,i)` (js/exercises.js, used by `startMixed` and `startReview`): box 3 or higher is a recall question; box 0 to 2 rotates recall, meaning, listen. Recap, Sentences, Mistakes, Sounds and kanji are unchanged (docs/features/review-recall.md).
- Review timing: `srsSet()` and `srsStep()` (js/core.js), `INTERVAL=[0,1,2,4,8,16]` days by box. A wrong answer goes to box 1 and is due now. `HARD={lapses:2,factor:0.5}`, `gapDays(e)`, `srsStep(e,ok,learn)`. A wrong answer counts a lapse (`lp`) unless the entry is already in box 1 and due now. From 2 lapses the gap after a correct due answer is halved (minimum 1 day). A correct answer before the due date keeps the schedule when box >= `learn`; kana and kanji (`kSet`) use `learn=2`, so they still reach box 2 through early practice. Details: docs/features/review-timing.md.
- Phone tests (`npm run test:phone`): the server port is one per working copy. It comes from a hash of the folder (4200 to 5199); `PHONE_PORT` overrides it (`tests/phone/port.js`). If the server on the port serves another folder, the run fails at start-up: stop that server or set `PHONE_PORT`. Short runs: `npm run test:phone:area -- <area>` or `PHONE_AREA=` / `PHONE_SCREEN=`. `UPDATE_BASELINE=1` needs a full, unfiltered run.
- Levels and parts: `PARTS` and `LEVELS` (in content); `grFor()` maps a theme to its grammar point.
- AI: `AI_OFF=true`. Never call AI APIs from the browser. If AI is added later, use a server function.