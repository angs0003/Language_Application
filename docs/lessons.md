# Lessons

One line per lesson: date, what happened, what prevents it. See docs/loop.md, "Improving the team".

1. 2026-12-24: the release hooks did not block a push to `main` in a cloud session. Prevention: do not rely on hooks; merge only with `tools/gh.js`.
