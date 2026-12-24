# Data download

Update this file when the feature changes. Code: `dataFileName`, `dataFileText`, `dataDownload`, `dataCard` in js/lessons.js. Tests: `tests/data-download.test.js`, `tests/phone/data-download.spec.js`.

1. **Where:** Settings, card "Your data", after the Account card. One secondary button: "Download my data".
2. **File:** `language-steps-data-YYYY-MM-DD.json`, with the date on the device (local time, not UTC). It is made in the browser from the state in memory (a Blob and a link with `download`). There is no network request, so it also works offline.
3. **Content:** `{app, format: 1, createdAt, progress}`. `progress` is a copy of `S` after `normalize()`: `settings`, `zh` and `ja` with every per-language field (docs/architecture.md, "State, rendering and features"). A new progress field is included without a change here.
4. **Not in the file:** the sign-in session, the email address and the user ID (they are not part of `S`); the learning content; an episode line that the learner deleted and that is not deleted in the database yet (`op:"del"`).
5. **Message:** after the tap one line says "The file ... was made on this device." or "The file could not be made on this device." The app cannot see whether the browser saved the file, so the line does not say that it was saved.
6. **No change to progress:** `S`, `localStorage` and the database stay the same (`save()` is not called).
7. **Not built:** import of the file.
