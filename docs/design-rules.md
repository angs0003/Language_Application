# Design rules (do not break these)

Moved from CLAUDE.md section 3. The approved design is on the owner's design canvas ("Language Steps app mockups", row "Full-detail screens"). Match it for any new screen.


1. **Navigation:** the app starts on “Today’s list” (`view.s="today"`, docs/features/today.md), which has no tab bar, no top bar and no Back button.
   Its bottom bar holds the position, the language button and the menu button. The menu opens the 4 tabs and Settings; each tab screen then has the button “Today’s list” above the tab bar.
   The setting “Start screen” (“One page” or “Tabs”) makes the tabs the start screen.
   The tab screens have a bottom tab bar with 4 tabs: **Learn**, **Practise**, **Listen**, **Travel**. The tabs share one colour (see rule 6).
   The language drop-down (Japanese or Chinese) and the profile button (Settings) are in the top bar of a tab screen.
   Do not add a 5th tab; put new features inside an existing tab.
2. **One primary action per screen.** On tab screens it is the button inside the highlighted card (`.card.hero`).
   On all other screens it is the right-hand button of the bottom bar. Back is the left-hand button.
   “Today’s list” has no Back button. It has at most one primary button: “Next” on a “learn” item, “Do 10 more” on the last card.
3. **Lesson template:** close button and progress bar at the top, one content area, Back and Continue at the bottom.
   Quiz feedback appears in the bottom panel (`#fbp`), green for correct and red for incorrect.
   While the exit panel is open, the bottom bar shows Stay and Exit now.
   “Today’s list” does not use this template and has no bottom panel: the result shows on the answered card.
4. **No emoji in the interface.** Use the line icons in `ICONS` (js/ui.js) through `ico(name)`, and the status marks
   `STATUS.ok / half / todo / no`. No emoji appears in `js/*.js` or index.html outside comments (tests/no-emoji.test.js fails otherwise).
   `deEmoji()` stays only as a safety net; do not rely on it for new code. `PLAY` is `ico("speaker",20)` (js/ui.js). Tuple slots that once held an emoji
   are `""` (js/path.js step info, `LIB`, `SITS`, `STEPS`).
   Count text uses `plural(n,one,many)` (js/core.js): `plural(1,"word")` is “1 word”, `plural(0,"word")` is “0 words”; pass the plural form for irregular nouns.
5. **Components** (js/ui.js): `uiCard`, `uiLabel`, `uiBtn` (styles `pri`, `sec`, `link` only), `uiSeg`, `uiRow`,
   `uiTileIcon`, `uiTileChar`, `uiBar`, plus `.ibtn` icon buttons and `.tile` content tiles. Every icon-only button needs an `aria-label`.
   Icons inside text buttons use `.btn .ico`; `.btn.sec` is a row (`flex-direction:row`; an older `.sec` rule was a flex column). A row with two `.btn.sec` buttons uses the classes `inline pair` (equal width).
   The “Watch” buttons on video cards are `btn sec` (the screen “Your videos” has no primary action).
6. **Colour and type:** tokens are CSS variables in index.html (`--c-learn`, `--t-learn`, ...). The **language** sets the colours of the whole app
   through `body[data-lang]`: Japanese is indigo blue (`--ja`, `--jaT`), Chinese is red (`--zh`, `--zhT`), with a slightly tinted background for Chinese.
   Tabs and sections do not have their own colours. Fonts: Atkinson Hyperlegible; Noto Sans JP/SC for characters.
   Characters (kanji, kana, hanzi) are used as artwork instead of photos.
7. **Touch targets** at least 44 px (most are 48 to 56 px). Body text 17 px.
8. **No timers, no auto-advance, no streak loss, no leaderboards, no flashing or animation.**
9. **Literal feedback**, "I do not know" on every question, Check answer before any result, Back to see earlier answers.
   Exception, “Today’s list”: one tap on an option answers, there is no Check answer and no Back button; answered items stay above the current item. Every question still has “I do not know”. The next item appears after the tap, with no timer. Lessons, reviews and the other screens keep the rule above.
10. **Word readings appear when a word is tapped**: a callout opens above the word (below it when there is no room above) with the reading and the meaning, and the word is read aloud when you tap it (`openWord`, `placeCallout` in js/lessons.js). Saving a word to My words is the star at the top right of the New word card in a lesson (`starWord`). It closes on a tap outside, on Escape, on a tap of the same word, and on every redraw. The older bottom sheet (`openWordSheet`, `sheetHTML`) is kept for when AI is turned on. The setting "gloss" can show readings under every word.
11. Light and dark mode through the tokens. The app is dark by default; Settings > Colours offers “Dark”, “Light” and “Same as the phone” (`S.settings.colours`, applied as `<html data-theme>` by `lsColours` in index.html).
   Dark mode has high contrast (near-black background, white text, at least 7:1 for text). The `data-theme="dark"` blocks and the `prefers-color-scheme` blocks must stay identical. Use ’ and “ ” in visible text.
