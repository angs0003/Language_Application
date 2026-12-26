# Lessons

One line per lesson: date, what happened, what prevents it. See docs/loop.md, "Improving the team".

1. 2026-12-24: the release hooks did not block a push to `main` in a cloud session. Prevention: do not rely on hooks; merge only with `tools/gh.js`.
2. 2026-12-24: several agents ran phone tests at the same time in one working copy and shared one test server; it probably stopped with the agent that had started it, and 37 tests failed with "connection refused". Prevention: give each agent that runs phone tests at the same time its own `PHONE_PORT`.
3. 2026-12-24: the screen registry opens only the first theme and one Kanji card, so long texts on other themes and cards pushed the play button off the screen without a failing test. Prevention: a screen whose content varies needs a test that opens every item.
4. 2026-12-24: one agent removed CSS lines for a proof in the shared folder while another agent ran the tests there, so that test run did not count and was repeated. Prevention: a proof that breaks the code on purpose runs in a separate copy.
5. 2026-12-24: a new layout test passed locally and failed on GitHub, because the fallback font there is wider and the test measured words without their brackets and commas. Prevention: run a new layout test also with a wider font (for example DejaVu Sans), and measure a word together with the marks attached to it.
