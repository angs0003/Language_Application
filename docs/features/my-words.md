# My words

Moved from CLAUDE.md section 5. Update this file when the feature changes.

**⭐ My words** (`view.s="vocab"`, `screenVocab`): search (filters the list in the DOM, no re-render), source filter
(`srcKind` from the saved item's `src`), and 4 practice modes: Flashcards (`screenCards`), Sentence order (needs the
saved sentence tokens `tk`), Meaning quiz, Listen and choose. Practice answers update the saved item's own schedule
(`q.vitem` in `onAnswer`).
Saved items keep a lapse count `lp` (synced as `saved_lapses`); `gradeCard` and `onAnswer` update it through `srsStep` (see review-timing.md). The "Practice finished" card of Flashcards says: "Words you did not know come back today. Words you find hard come back sooner."
Word list rows (`li.vword`, CSS in index.html): word, reading and meaning on the left, play and Remove beside them, and below them the source line (`.status`: video title or theme name, and " · due") over the full width of the row. A word without a source that is not due has no source line. DOM order: text, buttons, source line.
