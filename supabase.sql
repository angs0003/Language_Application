-- Language Steps database. Run once in Supabase: SQL Editor > New query > paste > Run.
-- Safe to run again: it only creates what is missing and resets the security rules.

-- 1. Learning content (uploaded by tools/upload-content.js with the private service key).
create table if not exists public.content (
  key text primary key,          -- for example "ja:theme:20", "zh:chapter:3", "meta:version"
  lang text not null,            -- "zh", "ja", or "*" for shared rows
  kind text not null,            -- theme, chapter, grammar, trip, meta
  ord int not null default 0,    -- order within its kind and language
  level int,                     -- level number, when it applies
  part int,                      -- part number within the language, when it applies
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- 2. One row per user and word: review timing and saved words (My words).
create table if not exists public.word_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  lang text not null,
  word text not null,
  box int not null default 0,
  due timestamptz,
  saved boolean not null default false,
  reading text, meaning text, sentence text, source text,
  saved_box int not null default 0,
  saved_due timestamptz,
  saved_at timestamptz,
  lapses int not null default 0,
  saved_lapses int not null default 0,
  sentence_tokens jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, lang, word)
);

alter table public.word_progress add column if not exists sentence_tokens jsonb;
alter table public.word_progress add column if not exists lapses int not null default 0;
alter table public.word_progress add column if not exists saved_lapses int not null default 0;

-- 3. One row per finished item: chapter, trip, trip_open, podcast, grammar.
create table if not exists public.activity (
  user_id uuid not null references auth.users (id) on delete cascade,
  lang text not null,
  kind text not null,
  key text not null,
  done_at timestamptz not null default now(),
  primary key (user_id, lang, kind, key)
);

-- 4. One row per user: settings and other progress details.
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Security rules (row level security).
alter table public.content enable row level security;
alter table public.word_progress enable row level security;
alter table public.activity enable row level security;
alter table public.user_settings enable row level security;

drop policy if exists "signed-in users read content" on public.content;
create policy "signed-in users read content" on public.content for select to authenticated using (true);

drop policy if exists "own word progress" on public.word_progress;
create policy "own word progress" on public.word_progress for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own activity" on public.activity;
create policy "own activity" on public.activity for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own settings" on public.user_settings;
create policy "own settings" on public.user_settings for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 5. Episode lines (anime lines design, approved 2026-12-20): one row per line the owner captured from an
--    episode. Private: the line text is never in the public repository or the shared content table.
--    The phone writes state 'to do'; the anime-lines runner on renhome (angs0003/life-automation,
--    anime-lines/) splits and tags it and writes 'done', or 'waiting' with a note for the owner.
create table if not exists public.user_lines (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lang text not null,
  id text not null,                  -- made by the phone, unique per user and language
  show text, episode text,           -- for example "Spy x Family", "S1 E3"
  minute numeric,                    -- where in the episode, when known
  speaker text,                      -- chip chosen at capture (Anya, Loid, Yor, Bond, other adult, other child)
  source text not null default 'capture',  -- capture, youtube, file, subtitle
  clip_url text,                     -- a lawful clip (YouTube section or a file on renhome), when there is one
  heard text not null,               -- the text speech recognition wrote (or the owner typed)
  line text,                         -- sentence string "text|reading|meaning / ..." written by the runner
  level_tag text,                    -- child, keigo, polite, casual
  level_note text,
  casual_markers jsonb,
  new_words jsonb,
  missing_meanings jsonb,
  state text not null default 'to do' check (state in ('to do', 'waiting', 'done')),
  note text,                         -- why the line waits on the owner
  box int not null default 0,        -- review timing, same rules as words
  due timestamptz,
  lapses int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, lang, id)
);
create index if not exists user_lines_state on public.user_lines (lang, state, created_at);

alter table public.user_lines enable row level security;
-- Supabase does not give a new table to signed-in users by itself.
grant select, insert, update, delete on public.user_lines to authenticated;
drop policy if exists "own lines" on public.user_lines;
create policy "own lines" on public.user_lines for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 6. Claude connector (docs/features/claude-connector.md). Claude signs in as the user through OAuth and uses
--    the function supabase/functions/language-steps.
create table if not exists public.coach_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lang text not null check (lang in ('zh', 'ja')),
  kind text not null check (kind in ('note', 'recommendation')),
  text text not null check (char_length(text) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists coach_notes_newest on public.coach_notes (user_id, lang, created_at desc);
alter table public.coach_notes enable row level security;
-- Supabase does not give a new table to signed-in users by itself. The connector only reads and adds notes.
grant select, insert on public.coach_notes to authenticated;
drop policy if exists "own notes" on public.coach_notes;
create policy "own notes" on public.coach_notes for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

--    Limits for a sign-in that came through OAuth (its token has a client_id; the app's own sign-in has none).
--    It can read, add new words and add notes. It cannot change or delete any row.
--    "as restrictive" means: this rule applies in addition to the "own ..." rules above. A new table needs the same rules.
do $$
declare t text; a text;
begin
  foreach t in array array['word_progress', 'activity', 'user_settings', 'user_lines', 'coach_notes'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    foreach a in array array['insert', 'update', 'delete'] loop
      execute format('drop policy if exists %I on public.%I', 'no oauth ' || a, t);
      if a = 'insert' and t in ('word_progress', 'coach_notes') then continue; end if;
      execute format('create policy %I on public.%I as restrictive for %s to authenticated %s ((auth.jwt() ->> ''client_id'') is null)',
        'no oauth ' || a, t, a, case when a = 'insert' then 'with check' else 'using' end);
    end loop;
  end loop;
end $$;

--    A new word from an OAuth sign-in must have the form that the connector writes: a new word in My words,
--    no review history, and the old update time. Any other row could make the app delete or replace real progress.
create policy "no oauth insert" on public.word_progress as restrictive for insert to authenticated with check (
  (auth.jwt() ->> 'client_id') is null or (
    lang in ('zh', 'ja') and position('|' in word) = 0 and char_length(word) between 1 and 40 and word !~ '^[A-Za-z_]+$'
    and box = 0 and due is null and saved and saved_box = 0 and saved_due is null
    and lapses = 0 and saved_lapses = 0 and sentence_tokens is null and source = 'Claude'
    and updated_at = timestamptz '1970-01-02 00:00:00+00'
    and char_length(coalesce(reading, '')) <= 80 and char_length(coalesce(meaning, '')) <= 200
    and char_length(coalesce(sentence, '')) <= 200));

--    The connector does not use settings or episode lines, so an OAuth sign-in cannot read them.
drop policy if exists "no oauth read" on public.user_settings;
create policy "no oauth read" on public.user_settings as restrictive for select to authenticated using ((auth.jwt() ->> 'client_id') is null);
drop policy if exists "no oauth read" on public.user_lines;
create policy "no oauth read" on public.user_lines as restrictive for select to authenticated using ((auth.jwt() ->> 'client_id') is null);

--    Travel phrase progress is inside user_settings.data. This function gives only the phrase review timing, and the date,
--    answers and item kinds of today's list, of the signed-in user's own row, so user_settings stays closed to an OAuth sign-in. It reads only.
--    "security definer": it reads the row although "no oauth read" is on; the line "user_id = auth.uid()" limits it.
create or replace function public.connector_travel() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'zh', jsonb_build_object('phr', data #> '{per,zh,phr}', 'today', jsonb_build_object('d', data #> '{per,zh,today,d}', 'ans', data #> '{per,zh,today,ans}',
      'items', jsonb_path_query_array(data, '$.per.zh.today.items[*].k'))),
    'ja', jsonb_build_object('phr', data #> '{per,ja,phr}', 'today', jsonb_build_object('d', data #> '{per,ja,today,d}', 'ans', data #> '{per,ja,today,ans}',
      'items', jsonb_path_query_array(data, '$.per.ja.today.items[*].k'))))
  from public.user_settings where user_id = auth.uid()
$$;
revoke all on function public.connector_travel() from public, anon;
grant execute on function public.connector_travel() to authenticated;

-- Remove the table from the first version of this app, if it exists.
drop table if exists public.progress;
