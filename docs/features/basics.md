# Chinese from zero

**Chinese from zero** (Learn tab row, Chinese only; `BASICS[lang]` in content/parts/basics.js, database row `meta:basics`; `openSub("basics")`, `view.s="basics"`, `homeBasics`, `screenBasics`, `basicsQuiz` at the end of js/sections.js): 6 first lessons for a learner who knows no Chinese.

1. **Row:** above the other cards of the Learn tab (also before the placement quiz) until every lesson is done, then below them. Hidden when `BASICS[lang]` is empty or missing (Japanese, older cached content).
2. **Lesson:** one page in this order: 4 sounds with drawn tones, one grammar pattern with sentences, 2 or 3 words. Characters, pinyin and English are always shown together. Audio is slow (`BASICS_SLOW`).
3. **Quiz:** up to 3 earlier words (missed words first), 2 tone questions (`mkSoundQ`), then each new word heard and read. Audio at normal speed. Answers do not change Mistakes or the review timing of words.
4. **Progress:** `S[lang].basics` = `{done:{lessonIndex:timestamp}, miss:{word:timestamp}}`, synced inside `user_settings.data.per[lang]` (last-write-wins, no SQL change). A missed word stays in `miss` until a later quiz has it correct. The key is the position of the lesson: **only append new lessons.**
