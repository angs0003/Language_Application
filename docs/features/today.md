# Today’s list (one-page start screen)

The app starts on one page with a short list of items. Data and rules: `js/today.js` (no screen code). Screen: `js/today-screen.js`. CSS: the block “Start screen” in index.html.

## Screen (`view.s="today"`, `screenToday`)
1. No top bar and no tab bar. The bottom bar holds the position (“3 of 10”) with a progress line, the language button and the menu button.
2. The current item is a small card directly above the bottom bar. Answered items (all lists of today) are cards above it, each with a listen button. After an answer the page is at the bottom, without animation.
3. One tap answers an item and the next item appears. There is no timer. Every question has “I do not know”. A “learn” item has Listen and Next.
4. Taps are ignored for 350 ms after an answer (`TD_LOCK_MS`), so that a double tap does not answer the next item.
5. When the setting “Read words and sentences aloud” is on, the next item is read after a tap (not for “say” and mistake items, because that would give the answer). “Listen” items have “Show the text”. When the sound does not play: “This device did not play the sound. Read the text instead.”
6. Words can be tapped (`openWord`) on “learn” items and on answered cards, never in an open question.
7. Last card: “Do 10 more” (`tdMore`, shown when `tdCanMore`) and one secondary button: “Start placement quiz” when not placed, otherwise the next step of `planSteps` (lesson or story).
8. `tdAnswer` refuses an item that is not the shown one (other date, key or type, for example after a sync replaced the list), and the page is drawn again.
9. While a question is open, answered cards with the same item, text or meaning are not shown (`tdGives`); they return after the answer.

## The list and its date
1. A new list is made when there is none or when the stored list is from an earlier date.
2. A list dated 1 day ahead of this device is kept (another time zone). A list dated more than 1 day ahead is replaced, and it does not win a sync (`tdTooFar`).
3. When the app is shown again (`visibilitychange`, `pageshow`) and the list is from an earlier date, the page is drawn again with a new list (`tdNewDay`, which also applies the date-based default language).

## Sizes
1. Phone, also sideways: one column.
2. Width 700 px and height 560 px or more, upright: answered items and details in the upper area, the current item below. With nothing answered, the details use the whole upper area.
3. Width 900 px and height 560 px or more, landscape: three columns (answered items, current item, details).
4. Details (tablets only): the words of the phrase (each can be heard), and the facts and etiquette of the travel situation. During a question no words are shown, and facts with Japanese or Chinese text or with a word of the right meaning are left out (`tdSafe`).

5. While a question is open, the details show no words of an earlier phrase. After the last item, they show the words of the last answer.

## Date-based default language
1. While the user has not chosen a language, the app shows Chinese when the device date is 2027-01-31 or earlier, and Japanese from 2027-02-01 (`dateLang`, `applyDateLang`, js/core.js).
2. A tap on a language control (the language button on this page, or the language menu on the tab screens, also on the language that is already shown) sets `S.settings.langChosen` to the time of the tap. That language then stays.
3. The default is applied at start, after a sync, and by `tdNewDay` when the app is shown again on this page. It is not applied during a lesson. It does not save and does not change `S.updatedAt`.
4. Sync: the later `langChosen` wins (`mergeLang`, `keepChoice` in js/sync.js). A language that was not chosen never replaces a chosen one.
5. Progress from before this rule has no `langChosen`, so it gets the date default until the first tap.

## Menu, return and setting
1. The menu button opens Learn, Practise, Listen, Travel, Settings and Close. Each tab screen then has the button “Today’s list” above the tab bar. System Back on a tab screen returns to the list; on the list it leaves the app; with the menu open it closes the menu.
2. “Go to home” from a lesson goes to the list, or to the tab screen when the lesson was opened from the tabs (`tdFromTabs`).
3. Settings > Start screen: “One page” or “Tabs” (`S.settings.home`: `"list"`, `"tabs"`, `""` = `TD_DEFAULT` in js/core.js).
4. Fallback: when `js/today.js` or `js/today-screen.js` does not load, or the screen throws an error, the tabs are shown with a literal note.

## Tests
- `tests/today-data.test.js` (data), `tests/today.test.js` (screen), `tests/today-review.test.js` (sync, older data, future date), `tests/phone/today.spec.js` (phone, tablet, offline, speed), registry names “Today list…” in tests/phone/screens/tabs.js.
- `tests/default-language.test.js` (date-based default, chosen language, two devices). tests/helpers.js sets `window.LS_KEEP_LANG`, which switches the date default off in the other tests.
- `window.LS_HOME="tabs"` makes the tabs the start screen. tests/helpers.js, phone.spec.js, a11y.spec.js and tools/shot.js set it (in `npm run shot`, open the list with `--js "openToday()"`).
