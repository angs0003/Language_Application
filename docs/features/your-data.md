# Your data

Settings card “Your data” with one secondary button, “Download my data” (`dataCard`, `downloadData`, `dataFileText`, `dataFileName` in js/sync.js; the card is placed after Account in `screenSettings`).

1. A tap makes one JSON file on the device and downloads it. Nothing is sent to a server, and nothing is deleted or changed (`save()` is not called).
2. File name: `language-steps-data-YYYY-MM-DD.json`, with the date on the device (local time, not UTC).
3. Content: `{app, madeAt, progress}`. `progress` is a copy of the whole state `S` (both languages, settings, saved words, episode lines), so a new progress field is included without a change here. Times inside `progress` are milliseconds since 1970; `madeAt` is UTC.
4. Not in the file: sign-in data (email address, user ID, session; none of it is in `S`), the lessons themselves, and episode lines that the learner deleted and that still wait for the next sync (`op:"del"`). Never store sign-in data in `S`.
5. After the tap, one line in the card says “The file was made: …” or “The file was not made. Your progress was not changed.” (`view.dataMsg`, removed when Settings closes). The app cannot see whether the browser saved the file, so the line says only that the file was made.

Not built: import of the file. Tests: `tests/your-data.test.js`, and “Download my data” in `tests/phone/phone.spec.js` (a real download).
