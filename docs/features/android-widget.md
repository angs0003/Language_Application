# Android home screen widget

A small separate Android app in `android/`. Its widget shows one travel phrase on the home screen. It is not part of the web app and does not change it.

## Behaviour

- The widget shows the situation, the phrase, its reading, and the buttons Back, Listen and Meaning. After Meaning, that button becomes Next.
- The widget can be resized. From 360 by 360 dp (a tablet, or a tall widget) it uses larger text and buttons.
- The button at the top right changes the language. Each language keeps its own place.
- Phrases: every “You say” phrase of the travel situations (polite form), in situation order. `tools/build-widget-phrases.js` writes them into the app at build time.
- Listen uses the phone’s own text-to-speech voice, and only a voice that works without internet. If there is none, a message offers the voice settings.
- The app asks for no permission. It has no internet access, no sign-in and no sync. No timers, no streaks, nothing moves on its own.

## Install on a phone

1. On the phone, open the newest “Android widget” release on the repository’s Releases page.
2. Tap `language-steps-widget.apk`. Allow the browser to install apps when Android asks.
3. If Play Protect asks, choose to install anyway.
4. Open Language Steps and tap “Add the widget to the home screen”.
5. Turn on flight mode and tap both voice tests. Install a missing voice while online.

An update is the same steps 1 to 3 when the signing secrets are set. Without them, first remove the app (the widget starts again at the first phrase).

## Signing key (once, optional)

Updates install over the old app only when the repository has these two secrets (Settings, Secrets and variables, Actions). Without them, `.github/workflows/android.yml` signs each release with a key that exists for that build only.
`ANDROID_KEYSTORE_BASE64` (a keystore with the key alias `widget`, as base64) and `ANDROID_KEYSTORE_PASSWORD` (its password, used for the keystore and the key).
Keep a copy of both. Without the same key, an update is refused and the app must be removed and installed again.

## Android developer verification

Checked 2026-12-24 ([Google’s guide](https://developer.android.com/developer-verification/guides)): from 2026-09-30 it is enforced in Brazil, Indonesia, Singapore and Thailand only; the global rollout is in 2027 without an announced date.
If it reaches the phone, an APK that is not registered can still be installed with Android’s “advanced flow” (developer mode, one-day wait) or with adb. A free limited distribution account is the other way.

## Tests

- `tests/widget.test.js` (part of `npm test`): the phrases and the rules that need no Android.
- `android/app/src/test/`: the place in the list and the choice of voice.
- `android/app/src/androidTest/`: on emulators (Android 10 and 15 phone, Android 15 tablet) in GitHub Actions: the buttons, no cut-off text at the smallest, large and tablet sizes, pictures in light and dark mode.
- Only a real phone can show: the look on its launcher, the sound of its voices, and behaviour after a restart.

## Version 2 (not built)

A scheduled task writes a short message and the owner taps one of 3 replies. No API key. The widget keeps its state in `DeckStore`.
