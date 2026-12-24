/* The Claude connector (supabase/functions/language-steps/server.mjs) with a database in memory, and what the app does
   with a word that Claude added. Run: node tests/connector.test.js */
const path = require("path"), { pathToFileURL } = require("url");
const { makeDom, ready } = require("./helpers");
let failed = 0;
const ok = (cond, name) => { console.log((cond ? "ok: " : "FAIL: ") + name); if (!cond) failed++; };

const URL_ = "https://example.supabase.co", NOW = Date.parse("2026-12-24T00:00:00Z");
const row = (word, over) => ({ user_id: "u1", lang: "zh", word, box: 1, due: "2026-12-01T00:00:00+00:00", saved: false, reading: "", meaning: "", saved_box: 0, saved_due: null, saved_at: null, lapses: 0, saved_lapses: 0, updated_at: "2026-12-01T00:00:00+00:00", ...over });
const tables = { word_progress: [row("水", { lapses: 3 }), row("茶", { box: 5, due: "2027-02-01T00:00:00+00:00" })], activity: [{ kind: "chapter", key: "1" }], coach_notes: [] };
const calls = [];
const PHR = { "请给我水。": { b: 1, d: NOW - 1, u: NOW - 1000, lp: 2 }, "谢谢。": { b: 5, d: NOW + 9e8, u: NOW } };
let travelData = { zh: { phr: PHR, today: { d: "2026-12-24", items: [1, 2, 3], ans: [true, null] } }, ja: { phr: null, today: null } };
async function fakeFetch(url, init = {}) {
  const u = new URL(url), method = init.method || "GET", auth = init.headers.authorization;
  calls.push({ method, url: u.pathname + u.search });
  if (u.pathname === "/auth/v1/user") return auth === "Bearer good" ? new Response('{"id":"u1"}') : new Response("{}", { status: 401 });
  if (u.pathname === "/rest/v1/rpc/connector_travel") return travelData ? new Response(JSON.stringify(travelData)) : new Response("{}", { status: 404 });
  const table = u.pathname.replace("/rest/v1/", "");
  if (method === "POST") {
    const rows = [].concat(JSON.parse(init.body));
    if (table === "coach_notes") { tables.coach_notes.unshift(...rows.map(r => ({ ...r, created_at: new Date(NOW).toISOString() }))); return new Response(null, { status: 201 }); }
    /* Like the real database: without the "prefer" header a duplicate is an error, and "merge-duplicates" replaces the row. */
    const same = r => tables[table].findIndex(x => x.lang === r.lang && x.word === r.word);
    const prefer = init.headers.prefer || "";
    if (prefer.includes("merge-duplicates")) rows.forEach(r => { if (same(r) >= 0) tables[table][same(r)] = r; });
    else if (!prefer.includes("ignore-duplicates") && rows.some(r => same(r) >= 0)) return new Response("duplicate key", { status: 409 });
    const fresh = rows.filter(r => same(r) < 0);
    tables[table].push(...fresh);
    return new Response(JSON.stringify(fresh.map(r => ({ word: r.word }))), { status: 201 });
  }
  const lang = (u.searchParams.get("lang") || "").replace("eq.", "");
  const offset = +u.searchParams.get("offset") || 0, max = +u.searchParams.get("limit") || 1000;
  return new Response(JSON.stringify(tables[table].filter(r => !r.lang || r.lang === lang).slice(offset, offset + max)));
}

(async () => {
  const { createHandler, ADDED_AT } = await import(pathToFileURL(path.join(__dirname, "../supabase/functions/language-steps/server.mjs")));
  const handle = createHandler({ supabaseUrl: URL_, anonKey: "anon", fetch: fakeFetch, now: () => NOW });
  const at = URL_ + "/functions/v1/language-steps";
  const post = (body, token = "good") => handle(new Request(at, { method: "POST", headers: token ? { authorization: "Bearer " + token } : {}, body: JSON.stringify(body) }));
  const call = async (name, args) => { const r = (await (await post({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).json()).result; return { error: !!r.isError, text: r.content[0].text, data: r.isError ? null : JSON.parse(r.content[0].text) }; };

  const none = await post({ jsonrpc: "2.0", id: 1, method: "tools/list" }, "");
  ok(none.status === 401 && none.headers.get("www-authenticate").includes(`${at}/oauth-protected-resource`), "no sign-in: 401 with the address of the sign-in information");
  ok((await post({ jsonrpc: "2.0", id: 1, method: "tools/list" }, "bad")).status === 401, "a wrong token: 401");
  ok(!calls.some(c => c.url.startsWith("/rest/")), "without sign-in nothing is read from the database");
  const meta = await (await handle(new Request(at + "/oauth-protected-resource"))).json();
  ok(meta.resource === at && meta.authorization_servers[0] === URL_ + "/auth/v1", "sign-in information names this connector and the database sign-in");
  const init = await (await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } })).json();
  ok(init.result.protocolVersion === "2025-06-18" && init.result.capabilities.tools, "initialize answers with the requested protocol version");
  ok((await post({ jsonrpc: "2.0", method: "notifications/initialized" })).status === 202, "a notification gets 202");
  const unknown = await (await post({ jsonrpc: "2.0", id: 2, method: "server/discover" })).json();
  ok(unknown.error.code === -32601, "an unknown method gets the error code -32601");
  const names = (await (await post({ jsonrpc: "2.0", id: 3, method: "tools/list" })).json()).result.tools.map(t => t.name);
  ok(names.join() === "get_progress,list_words,list_travel_phrases,check_words,add_words,save_note,list_notes", "tool list");

  const p = (await call("get_progress", { language: "chinese" })).data;
  ok(p.words === 2 && p.words_due_now === 1 && p.words_strong === 1 && p.words_answered_wrong === 1 && p.finished_items.chapter === 1, "get_progress counts the words");
  ok((await call("list_words", { language: "chinese", filter: "difficult" })).data.words[0].word === "水", "list_words difficult");
  const tp = p.travel_phrases;
  ok(tp.practised === 2 && tp.due_now === 1 && tp.strong === 1 && tp.answered_wrong === 1 && p.todays_list.answered_correct === 1 && p.todays_list.answered_wrong === 1, "get_progress counts the travel phrases and today's list");
  const hard = (await call("list_travel_phrases", { language: "chinese", filter: "difficult" })).data;
  ok(hard.total === 1 && hard.phrases[0].phrase === "请给我水。" && hard.phrases[0].wrong === 2, "list_travel_phrases difficult");
  ok((await call("get_progress", { language: "japanese" })).data.travel_phrases.practised === 0, "a language without phrase progress gives 0");
  travelData = null;
  const without = (await call("get_progress", { language: "chinese" })).data;
  ok(without.words === 2 && without.travel_phrases === "could not be read", "get_progress still works when phrase progress cannot be read");
  ok((await call("list_travel_phrases", { language: "chinese", filter: "due" })).error, "list_travel_phrases says when it cannot read");

  const c = (await call("check_words", { language: "chinese", words: ["水", "火"] })).data.words;
  ok(c[0].in_progress && !c[1].in_progress, "check_words");

  const before = JSON.stringify(tables.word_progress[0]);
  const w = (word, example) => ({ word, reading: "huǒ", meaning: "fire", example });
  const added = (await call("add_words", { language: "chinese", words: [w("水", "这是水。"), w("火", "这是火。")] })).data;
  ok(added.added.join() === "火" && added.already_in_progress.join() === "水" && JSON.stringify(tables.word_progress[0]) === before, "add_words adds new words and changes no existing word");
  const fire = tables.word_progress.find(r => r.word === "火");
  ok(fire.user_id === "u1" && fire.saved && fire.updated_at === ADDED_AT && fire.sentence === "这是火。", "the added word belongs to the signed-in user and has the old update time");
  ok(calls.every(x => x.method === "GET" || (x.method === "POST" && /^\/(auth|rest\/v1\/(word_progress|coach_notes|rpc\/connector_travel))/.test(x.url))), "the connector sends no change and no delete request");
  ok((await call("add_words", { language: "chinese", words: [w("土", "")] })).error, "a word without an example is refused");
  ok((await call("add_words", { language: "chinese", words: [w("constructor", "x。")] })).error, "a word of Latin letters only is refused");
  ok((await call("save_note", { language: "french", kind: "note", text: "x" })).error, "another language is refused");
  ok((await call("save_note", { language: "chinese", kind: "note", text: "Practised ordering tea." })).data.saved, "save_note");
  ok((await call("list_notes", { language: "chinese" })).data.notes[0].text === "Practised ordering tea.", "list_notes");

  /* The database rules (supabase.sql section 6). They were run on a PostgreSQL server during development; here they must still be in the file. */
  const sql = require("fs").readFileSync(path.join(__dirname, "../supabase.sql"), "utf8").replace(/\s+/g, " ");
  ok(sql.includes("array['word_progress', 'activity', 'user_settings', 'user_lines', 'coach_notes']") && sql.includes("array['insert', 'update', 'delete']") && sql.includes("as restrictive for %s to authenticated"), "database rules: no change and no delete by Claude in all five tables");
  const insert = (sql.match(/create policy "no oauth insert" on public\.word_progress as restrictive for insert.*?;/) || [""])[0];
  ok(["lang in ('zh', 'ja')", "position('|' in word) = 0", "word !~ '^[A-Za-z_]+$'", "box = 0", "due is null", "saved_box = 0", "lapses = 0", "source = 'Claude'", "updated_at = timestamptz '1970-01-02 00:00:00+00'"].every(x => insert.includes(x)), "database rules: a word added by Claude has no review history and the old update time");
  ok(["user_settings", "user_lines"].every(t => sql.includes(`create policy "no oauth read" on public.${t} as restrictive for select`)), "database rules: Claude cannot read settings or episode lines");
  ok(sql.includes("grant select, insert on public.coach_notes to authenticated;"), "database rules: the notes table is open to signed-in users, for reading and adding only");

  const fn = (sql.match(/create or replace function public\.connector_travel\(\).*?\$\$;/) || [""])[0];
  ok(fn.includes("stable security definer set search_path = ''") && fn.includes("where user_id = auth.uid()") && !/insert|update|delete/.test(fn) && sql.includes("revoke all on function public.connector_travel() from public, anon;") && !fn.includes(",today}'") && !fn.includes("'mis"), "database rules: the phrase function reads only the signed-in user's own row and is closed to visitors");

  /* The app: the added word appears in My words and is due; progress on the device wins over an added word. */
  const failures = [], app = makeDom({ failures });
  await ready(app);
  const out = app.window.eval(`(()=>{
    const added=${JSON.stringify(fire)};
    const fresh=mergeRemote(normalize({}),[added],[],null);
    const mine=normalize({zh:{saved:[{w:"火",r:"r",m:"device",s:"",src:"",b:3,d:5e12,t:2,u:Date.now()}]}});
    const kept=mergeRemote(mine,[added],[],null);
    const again=stateRows(fresh,"u1").words.find(x=>x.word==="火");
    S=fresh;S.lang="zh";
    return {saved:fresh.zh.saved.length,srs:Object.keys(fresh.zh.srs).length,due:savedDue("zh").length,kept:kept.zh.saved[0].m,box:kept.zh.saved[0].b,same:JSON.stringify(cmpW(again))===JSON.stringify(cmpW(added))};
  })()`);
  ok(out.saved === 1 && out.due === 1 && out.srs === 0, "the added word is in My words and due");
  ok(out.kept === "device" && out.box === 3, "an entry on the device wins over an added word");
  ok(out.same, "the app does not send an added word back as a change");
  ok(!failures.length, "no page error " + failures.join(" "));
  app.window.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
