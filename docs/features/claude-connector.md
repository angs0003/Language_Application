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

`get_progress`, `list_words`, `check_words`, `list_notes` read. `add_words` adds words to My words. `save_note` adds a
note or a recommendation. There is no tool and no database permission that changes or deletes a row.

## Security

1. Sign-in is OAuth 2.1 by Supabase Auth: the user allows each Claude account once on `js/connect.html`.
2. The page gives permission only to Claude's address `https://claude.ai/api/mcp/auth_callback`.
3. Each request uses the user's own token, so row-level security limits it to that user's rows.
4. Restrictive policies stop a token with a `client_id` (an OAuth sign-in) from changing or deleting rows.
5. No secret is stored in the repository or in Claude. The function uses the public key only.

## Sync rules

An added word has `updated_at` 1970-01-02. `mergeRemote` (js/sync.js) keeps the newer entry, so an entry for the same
word on a device always wins, also when the device was offline. A word that the database already holds is not changed.
The app shows added words after its next sync: when the app starts with internet, or Settings, Sync now.
Notes are not shown in the app; Claude reads them.

## Set-up (once)

1. Run `supabase.sql` (section 6) in the SQL Editor.
2. Deploy the function `language-steps` with "verify JWT" off.
3. Supabase dashboard, Authentication, OAuth Server: turn it on, set the Authorization Path to `js/connect.html`
   (the Site URL under Authentication, URL Configuration, must be the app's address), and turn on dynamic client registration.
4. In each Claude account: Settings, Connectors, Add custom connector, paste the connector address, Connect, Allow.

To disconnect: remove the connector in Claude, and revoke the client in Supabase (Authentication, OAuth Apps).
