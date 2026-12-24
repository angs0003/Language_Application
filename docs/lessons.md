# Lessons

One line per lesson: date, what happened, what prevents it. See docs/loop.md, "Improving the team".

1. 2026-12-24: the release hooks did not block a push to `main` in a cloud session. Prevention: do not rely on hooks; merge only with `tools/gh.js`.
2. 2026-12-24: several agents ran phone tests at the same time in one working copy and shared one test server; it probably stopped with the agent that had started it, and 37 tests failed with "connection refused". Prevention: give each agent that runs phone tests at the same time its own `PHONE_PORT`.
