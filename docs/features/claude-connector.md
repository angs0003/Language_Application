# Claude connector

Claude (claude.ai, the Claude apps) can read the learner's progress, add new words and save practice notes.
The connector is an MCP server (Model Context Protocol, the way Claude calls outside tools). The app does not
depend on it: everything in the app works without it, also in mainland China, where Claude is not supported.

## Parts

| Part | File |
|---|---|
| Server (Supabase Edge Function `language-steps`, "verify JWT" off) | `supabase/functions/language-steps/` |
| Page where the user allows a Claude account | `js/connect.html`, `js/connect.js` |
| Table `coach_notes` and the limits for Claude's sign-in | `supabase.sql`, section 6 |

Connector address: `https://<project>.supabase.co/functions/v1/language-steps`

## What Claude can do

`get_progress`, `list_words`, `list_travel_phrases`, `check_words`, `list_notes` read. `add_words` adds words to My words. `save_note` adds a
note or a recommendation. There is no tool and no database permission that changes or deletes a row.

## Security

1. Sign-in is OAuth 2.1 by Supabase Auth: the user allows each Claude account once on `js/connect.html`.
2. The page gives permission only to Claude's address `https://claude.ai/api/mcp/auth_callback`.
3. Each request uses the user's own token, so row-level security limits it to that user's rows.
4. Restrictive policies stop a token with a `client_id` (an OAuth sign-in) from changing or deleting rows, and from
   reading `user_settings` and `user_lines`. A new word from such a token must have the exact form that `add_words` writes.
5. The database rules do not cover the account addresses (`/auth/v1/...`). Supabase Auth 2.198.0 and later refuses
   an OAuth token there for password and email changes. Check the version before the OAuth server is turned on.
6. The token can read `word_progress`, `activity`, `coach_notes`, `content` and the account email.
7. Travel phrase progress is in `user_settings`, which the token cannot read. The database function
   `connector_travel` returns only `phr`, and the date, answers and item kinds of today's list, of the user's own row. It reads only.
8. No secret is stored in the repository or in Claude. The function uses the public key only.

## Sync rules

An added word has `updated_at` 1970-01-02. `mergeRemote` (js/sync.js) keeps the newer entry, so an entry for the same
word on a device always wins, also when the device was offline. A word that the database already holds is not changed.
The app shows added words after its next sync: when the app starts with internet, or Settings, Sync now.
Notes are not shown in the app; Claude reads them.

## Set-up (once)

0. Check that `https://<project>.supabase.co/auth/v1/health` reports version 2.198.0 or later.
1. Run `supabase.sql` (section 6) in the SQL Editor.
2. Deploy the function `language-steps` with "verify JWT" off.
3. Supabase dashboard, Authentication, OAuth Server: turn it on, set the Authorization Path to `js/connect.html`
   (the Site URL under Authentication, URL Configuration, must be the app's address), and turn on dynamic client registration.
4. In each Claude account: Settings, Connectors, Add custom connector, paste the connector address, Connect, Allow.

5. Turn dynamic client registration off again after all accounts are connected. To connect again later, turn it on for that step.

To disconnect: remove the connector in Claude, and delete the client in Supabase (Authentication, OAuth Apps).
A token that was already issued can stay valid until it expires (1 hour by default). Sign out in the app ends all
sessions of the account at once.
