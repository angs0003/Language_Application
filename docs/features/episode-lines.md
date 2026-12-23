# Episode lines

Update this file when the feature changes. Design: Doc "Anime lines: design for Language Steps" (approved by the owner 2026-12-20, defaults for all 12 questions).

Status: Phase 1 only. The database table `user_lines` is in `supabase.sql`; the renhome runner that processes it is in `angs0003/life-automation`, folder `anime-lines/`. No screen exists yet (Phase 2).

1. After an episode, a session of 5 lines from it: Hear it (text hidden first), Say it (the phone records the owner's try, kept on the phone), See it (word taps, furigana, speech-level tag), Choose (understood, or again tomorrow).
2. Lines come from the owner's voice capture while watching. No video, audio or subtitle file is taken from a streaming service.
3. Table `user_lines` (row-level security, own rows): states `to do` (captured), `waiting` (being processed, or a `note` for the owner), `done`. `line` uses the sentence format of docs/content-format.md, without the ` = English` part until the optional AI step (Phase 6).
4. Speech-level tags: `child` (listen only, at most 1 per session), `keigo`, `polite`, `casual`.
5. Line review uses `srsStep` and `INTERVAL` like words. Phase 2 must add the new progress fields to `stateRows`, `mergeRemote` and `normalize()`.
