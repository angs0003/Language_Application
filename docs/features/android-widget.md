# Android home screen widget

A small separate Android app in `android/`. Its widget shows the lines of one travel situation on the home screen. It is not part of the web app and does not change it.

## Behaviour (version 1.1)

- The widget lists one travel situation: the “You say” lines (polite form), then the “You will hear” lines, marked “They say”. The list scrolls.
- A tap on a line speaks it with the phone’s own offline voice. If there is none, a message offers the voice settings.
- Buttons at the bottom: previous and next situation, the other language (中文 or 日本語), Test, Talk. Chinese is the first language. Each language keeps its own situation.
- Test lists the “You say” lines in English only. A tap speaks the line and shows it, with a white border.
- Talk opens Claude with a practice request for the situation. It needs internet. The request (language and situation name only) goes to claude.ai when the page opens; a conversation starts only when the user presses send.
- Dark in every mode of the phone, with high contrast (the owner’s choice for the widget). From 560 dp wide (tablets) the list has two columns.
- The app asks for no permission. No sign-in and no sync. No timers, no streaks, nothing moves on its own.

## Install on a phone

1. On the phone, open the newest “Android widget” release on the repository’s Releases page.
2. Tap `language-steps-widget.apk`. Allow the browser to install apps when Android asks.
3. If Play Protect asks, choose to install anyway.
4. Open Language Steps and tap “Add the widget to the home screen”.
5. Turn on flight mode and tap both voice tests. Install a missing voice while online.

An update is the same steps 1 to 3 when the signing secrets are set. Without them, first remove the app (the widget starts again at the first situation).

## Signing key (once, optional)

Updates install over the old app only when the repository has these two secrets (Settings, Secrets and variables, Actions). Without them, `.github/workflows/android.yml` signs each release with a key that exists for that build only.
`ANDROID_KEYSTORE_BASE64` (a keystore with the key alias `widget`, as base64) and `ANDROID_KEYSTORE_PASSWORD` (its password, used for the keystore and the key).
Keep a copy of both. Without the same key, an update is refused and the app must be removed and installed again.

## Android developer verification

Checked 2026-12-24 ([Google’s guide](https://developer.android.com/developer-verification/guides)): from 2026-09-30 it is enforced in Brazil, Indonesia, Singapore and Thailand only; the global rollout is in 2027 without an announced date.
If it reaches the phone, an APK that is not registered can still be installed with Android’s “advanced flow” (developer mode, one-day wait) or with adb. A free limited distribution account is the other way.

## Tests

- `tests/widget.test.js` (part of `npm test`): the lines and the rules that need no Android.
- `android/app/src/test/`: situations, Test, and the choice of voice.
- `android/app/src/androidTest/`: on emulators (Android 10 and 15 phone, Android 15 tablet) in GitHub Actions: the test places the real widget, taps its buttons and rows, checks the buttons at the smallest size and saves pictures.
- Only a real device can show: the look on its launcher, the sound of its voices, whether the Claude app takes the prepared request, and behaviour after a restart.

## Version 2 (not built)

A scheduled task writes a short message and the owner taps one of 3 replies. No API key. The widget keeps its state in `DeckStore`.
