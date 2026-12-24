# Download my data

**Where:** Settings, card “Your data”, one secondary button “Download my data” (`dataCard`, `dataDownload`, `dataFile` in js/lessons.js).

1. A tap makes one JSON file on the device and gives it to the browser as a download. Nothing is sent, saved, changed or deleted.
2. File name: `language-steps-data-YYYY-MM-DD.json`, with the date on the device (local time, not UTC).
3. Content: `{app, madeAt, progress}`. `progress` is a copy of the state `S` (docs/architecture.md): `settings`, and for `zh` and `ja` all progress, including review data (`srs`), saved words (`saved`), kana, kanji, videos and episode lines (`eplines`). A new progress field in `S` is included without a change here.
4. Left out: episode lines that the learner deleted and that wait for the sync (`op` is `del`), the sync mark `op`, the learning content, and sign-in data. Sign-in data is never in `S`: the session belongs to supabase-js and the user to `dbUser`. Do not add an email address, user ID or token to `S`.
5. After the tap one line says “The file (name) was made.” or “The file was not made. Your progress was not changed.” The app cannot know whether the browser saved the file, so the line does not say so. The line goes away when Settings is closed.
6. The file has the progress that this device holds. Progress from another device is in it after a sync.

Not built: import of the file, account deletion.

Tests: `tests/download-data.test.js`; a real download in `tests/phone/phone.spec.js` (“Settings: Download my data”); the screen “Settings” in `tests/phone/screens/tabs.js` is opened with the line after the tap visible.
