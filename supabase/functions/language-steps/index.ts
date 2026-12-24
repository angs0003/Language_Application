// Entry point of the Supabase Edge Function. The logic is in server.mjs.
// Deploy with "verify JWT" off: the function checks the sign-in itself, and Claude's first request has no token
// (it must receive the 401 answer that says where to sign in).
import { createHandler } from "./server.mjs";

Deno.serve(createHandler({ supabaseUrl: Deno.env.get("SUPABASE_URL")!, anonKey: Deno.env.get("SUPABASE_ANON_KEY")! }));
