# Word card and sentence word groups

Update this file when the feature changes.

**New word card** (New words step of a lesson, `js/lessons.js`):
1. Japanese words listed in `WHOLE_READING` (js/core.js, 31 words; 今年 and 時計 were added) have a reading that belongs to the whole word, not to each kanji. `wholeReading(word)` tells whether a word is in the list; `wholeReadingNote` is the one-line note “This reading belongs to the whole word, not to each kanji.” The card shows the note for these words (Japanese only).
2. Kun readings of the kanji 日 are ひ, -び, -か (content change).

**Word groups in sentences** (`glossHTML` in js/lessons.js, used by every sentence shown word by word):
1. Closing punctuation (`TRAIL`, including ： ； : ;) stays with the token before it, opening punctuation (`LEAD`: 「 『 “ （ () with the token after it, in `<span class="tkg">` (CSS in index.html), so that a line never starts or ends with the wrong mark. A word that fits on the line stays whole: the group may reach a few pixels (`--hang`) into the free space beside the sentence. A word longer than the line wraps inside its own button: its first line starts at the opening mark and its last line ends at the closing mark. A word on one line stays centred over its reading and meaning, with the mark beside its button. A mark never takes the tap of the word beside it (`pointer-events:none`). `fitMarks` moves a mark down to the line of its character; `fitWords` makes a word with furigana smaller (not below 14 px) when the browser (Safari) cannot break it. Both run after every change of the page.
2. The speaker name and colon of a story line (`spkSkip`) are not grouped: the story reader hides them as direct children of `.gl`.

**Tests:** smoke checks in tests/smoke.js; phone screen "Lesson: new word, reading of the whole word" (Japanese only) in tests/phone/screens.js; a phone test in tests/phone/phone.spec.js; one entry in tests/phone/touch-baseline.json. Word groups: tests/punctuation-wrap.test.js (order and grouping) and tests/phone/punctuation.spec.js (line breaks measured on the screen).
