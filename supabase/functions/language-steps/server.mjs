// Language Steps connector: an MCP server (Model Context Protocol, the way Claude calls outside tools).
// See docs/features/claude-connector.md. No dependencies, so npm test runs this file with Node.
// Every database request uses the signed-in user's own token, so the row-level security rules in supabase.sql apply.
// The connector never changes or deletes a row: it reads, and it adds new words and new notes.
// (The call of the database function connector_travel is a POST request that only reads.)

export const SLUG = "language-steps";
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
const LANGS = { chinese: "zh", japanese: "ja" };
const INTERVAL_STRONG = 4; // review box from which a word counts as strong (8 days or more between reviews)
/* A word added here gets this "updated" time. The app keeps the entry with the newer time, so progress on a device
   always wins over a word added by Claude, also when the device was offline. */
export const ADDED_AT = "1970-01-02T00:00:00.000Z";

const str = (description, max) => ({ type: "string", description, maxLength: max });
const language = { type: "string", enum: Object.keys(LANGS), description: "The language: chinese (Mandarin, Simplified) or japanese." };
const limit = (def, max) => ({ type: "integer", minimum: 1, maximum: max, default: def, description: "Number of results." });
const schema = (properties, required) => ({ type: "object", properties, required, additionalProperties: false });

export const TOOLS = [
  { name: "get_progress", description: "Summary of the learner's progress in one language: number of words, words due for review, difficult words, finished items and the newest notes. Call this first in a practice conversation.",
    inputSchema: schema({ language }, ["language"]), annotations: { readOnlyHint: true } },
  { name: "list_words", description: "Words from the learner's progress. difficult: answered wrong at least once, most wrong first. due: review is due now. strong: long time between reviews. recent: changed most recently. added: in the learner's My words list, newest first.",
    inputSchema: schema({ language, filter: { type: "string", enum: ["difficult", "due", "strong", "recent", "added"] }, limit: limit(30, 200) }, ["language", "filter"]), annotations: { readOnlyHint: true } },
  { name: "list_travel_phrases", description: "Travel phrases the learner practised on the start screen of the app. difficult: answered wrong at least once. due: review is due now. strong: long time between reviews. recent: answered most recently. A phrase that is not listed was not practised yet.",
    inputSchema: schema({ language, filter: { type: "string", enum: ["difficult", "due", "strong", "recent"] }, limit: limit(30, 200) }, ["language", "filter"]), annotations: { readOnlyHint: true } },
  { name: "check_words", description: "For each given word, say whether the learner's progress already holds it, and how well it is known.",
    inputSchema: schema({ language, words: { type: "array", items: str("A word in characters.", 40), minItems: 1, maxItems: 100 } }, ["language", "words"]), annotations: { readOnlyHint: true } },
  { name: "add_words", description: "Add new words to My words in the Language Steps app. Use literal meanings and a short literal example sentence. A word that the progress already holds is left unchanged. The app shows added words after its next sync.",
    inputSchema: schema({ language, words: { type: "array", minItems: 1, maxItems: 20, items: schema({ word: str("The word in Simplified Chinese or Japanese characters.", 40), reading: str("Pinyin with tone marks, or kana.", 80), meaning: str("Literal English meaning.", 200), example: str("A short example sentence in the same language.", 200) }, ["word", "reading", "meaning", "example"]) } }, ["language", "words"]), annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: "save_note", description: "Save a practice note (what was practised, what went wrong) or a recommendation (what to learn next). Both Claude accounts of the learner can read it with list_notes.",
    inputSchema: schema({ language, kind: { type: "string", enum: ["note", "recommendation"] }, text: str("The note, in literal English.", 2000) }, ["language", "kind", "text"]), annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: "list_notes", description: "Practice notes and recommendations saved earlier, newest first.",
    inputSchema: schema({ language, limit: limit(10, 50) }, ["language"]), annotations: { readOnlyHint: true } },
];

/* ---------- Arguments ---------- */
class InputError extends Error {}
function text(v, name, max) {
  if (typeof v !== "string" || !v.trim()) throw new InputError(`${name} must be text.`);
  if (v.trim().length > max) throw new InputError(`${name} is longer than ${max} characters.`);
  return v.trim();
}
function pick(v, name, list) { if (!list.includes(v)) throw new InputError(`${name} must be one of: ${list.join(", ")}.`); return v; }
function list(v, name, max) { if (!Array.isArray(v) || !v.length || v.length > max) throw new InputError(`${name} must be a list of 1 to ${max} entries.`); return v; }
const count = (v, def, max) => Number.isInteger(v) && v > 0 ? Math.min(v, max) : def;

/* ---------- Database ---------- */
function database(cfg, token) {
  async function request(path, init = {}) {
    const res = await cfg.fetch(`${cfg.supabaseUrl}/rest/v1/${path}`, { ...init, headers: { apikey: cfg.anonKey, authorization: `Bearer ${token}`, "content-type": "application/json", ...init.headers } });
    const body = await res.text();
    if (!res.ok) throw new Error(`The database answered ${res.status}: ${body.slice(0, 200)}`);
    return body ? JSON.parse(body) : null;
  }
  /* All rows: the database returns at most 1000 rows for one request. */
  async function all(path) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const rows = await request(`${path}&limit=1000&offset=${from}`);
      out.push(...rows);
      if (rows.length < 1000) return out;
    }
  }
  return { request, all };
}

/* ---------- Words ---------- */
const time = t => t ? Date.parse(t) : 0;
function summary(r, now) {
  const box = Math.max(r.box || 0, r.saved ? r.saved_box || 0 : 0);
  const due = (r.box && time(r.due) <= now) || (!!r.saved && time(r.saved_due) <= now);
  const o = { word: r.word, box, wrong: (r.lapses || 0) + (r.saved_lapses || 0), due };
  if (r.reading) o.reading = r.reading;
  if (r.meaning) o.meaning = r.meaning;
  return o;
}
const words = (db, lang) => db.all(`word_progress?select=word,box,due,saved,reading,meaning,saved_box,saved_due,saved_at,lapses,saved_lapses,updated_at&lang=eq.${lang}&order=word`);
const FILTERS = {
  difficult: (rows) => rows.filter(x => x.s.wrong > 0).sort((a, b) => b.s.wrong - a.s.wrong),
  due: (rows) => rows.filter(x => x.s.due).sort((a, b) => b.s.wrong - a.s.wrong),
  strong: (rows) => rows.filter(x => x.s.box >= INTERVAL_STRONG).sort((a, b) => b.s.box - a.s.box),
  recent: (rows) => rows.filter(x => time(x.r.updated_at) > time(ADDED_AT)).sort((a, b) => time(b.r.updated_at) - time(a.r.updated_at)),
  added: (rows) => rows.filter(x => x.r.saved).sort((a, b) => time(b.r.saved_at) - time(a.r.saved_at)),
};
/* ---------- Travel phrases ---------- */
const isObj = x => !!x && typeof x === "object" && !Array.isArray(x);
/* The travel phrase progress of one language, or null when it cannot be read (the database function is missing). */
async function travel(db, lang, now) {
  let data;
  try { data = await db.request("rpc/connector_travel", { method: "POST", body: "{}" }); } catch (e) { return null; }
  const part = (data && data[lang]) || {};
  const phrases = Object.entries(isObj(part.phr) ? part.phr : {}).filter(([, e]) => isObj(e))
    .map(([phrase, e]) => ({ phrase, box: e.b || 0, wrong: e.lp || 0, due: (e.d || 0) <= now, answered: e.u || 0 }));
  const t = part.today;
  const today = isObj(t) && Array.isArray(t.ans) && Array.isArray(t.items) ? { date: t.d, items: t.items.length,
    answered_correct: t.ans.filter(a => a === true).length, answered_wrong: t.ans.filter(a => a === false || a === null).length } : null;
  return { phrases, today };
}
const PHRASES = {
  difficult: x => x.filter(p => p.wrong > 0).sort((a, b) => b.wrong - a.wrong),
  due: x => x.filter(p => p.due).sort((a, b) => b.wrong - a.wrong),
  strong: x => x.filter(p => p.box >= INTERVAL_STRONG).sort((a, b) => b.box - a.box),
  recent: x => x.slice().sort((a, b) => b.answered - a.answered),
};
const shown = ({ answered, ...p }) => answered ? { ...p, last_answered: new Date(answered).toISOString().slice(0, 10) } : p;

const notes = (db, lang, n) => db.request(`coach_notes?select=kind,text,created_at&lang=eq.${lang}&order=created_at.desc&limit=${n}`);

export async function callTool(name, args, db, now) {
  if (!TOOLS.some(t => t.name === name)) throw new InputError(`There is no tool named ${name}.`);
  const a = args || {}, lang = LANGS[pick(a.language, "language", Object.keys(LANGS))];
  const read = async () => (await words(db, lang)).map(r => ({ r, s: summary(r, now) }));
  if (name === "get_progress") {
    const [rows, done, latest, trip] = await Promise.all([read(), db.all(`activity?select=kind,key&lang=eq.${lang}&order=kind,key`), notes(db, lang, 5), travel(db, lang, now)]);
    const finished = {};
    done.forEach(d => { finished[d.kind] = (finished[d.kind] || 0) + 1; });
    return { language: a.language, words: rows.length, words_due_now: FILTERS.due(rows).length, words_strong: FILTERS.strong(rows).length,
      words_answered_wrong: FILTERS.difficult(rows).length, words_in_my_words: rows.filter(x => x.r.saved).length,
      most_difficult: FILTERS.difficult(rows).slice(0, 15).map(x => x.s), finished_items: finished, newest_notes: latest,
      travel_phrases: trip ? { practised: trip.phrases.length, due_now: PHRASES.due(trip.phrases).length, strong: PHRASES.strong(trip.phrases).length,
        answered_wrong: PHRASES.difficult(trip.phrases).length, most_difficult: PHRASES.difficult(trip.phrases).slice(0, 15).map(shown) } : "could not be read",
      /* The list on the start screen: travel phrases, words and earlier mistakes together. */
      todays_list: trip ? trip.today : null };
  }
  if (name === "list_travel_phrases") {
    const trip = await travel(db, lang, now);
    if (!trip) throw new Error("The travel phrase progress could not be read.");
    const found = PHRASES[pick(a.filter, "filter", Object.keys(PHRASES))](trip.phrases);
    return { total: found.length, phrases: found.slice(0, count(a.limit, 30, 200)).map(shown) };
  }
  if (name === "list_words") {
    const found = FILTERS[pick(a.filter, "filter", Object.keys(FILTERS))](await read());
    return { total: found.length, words: found.slice(0, count(a.limit, 30, 200)).map(x => x.s) };
  }
  if (name === "check_words") {
    const asked = list(a.words, "words", 100).map(w => text(w, "word", 40));
    const have = new Map((await read()).map(x => [x.r.word, x.s]));
    return { words: asked.map(w => have.has(w) ? { ...have.get(w), in_progress: true } : { word: w, in_progress: false }) };
  }
  if (name === "add_words") {
    const at = new Date(now).toISOString();
    const rows = new Map();
    for (const w of list(a.words, "words", 20)) {
      const word = text(w && w.word, "word", 40);
      if (word.includes("|")) throw new InputError("word must not contain the character |.");
      /* Latin letters only: not a Chinese or Japanese word, and a name such as "constructor" breaks the app's sync. */
      if (/^[A-Za-z_]+$/.test(word)) throw new InputError("word must be written in Chinese or Japanese characters.");
      rows.set(word, { lang, word, box: 0, due: null, saved: true, reading: text(w.reading, "reading", 80), meaning: text(w.meaning, "meaning", 200),
        sentence: text(w.example, "example", 200), source: "Claude", saved_box: 0, saved_due: null, saved_at: at, lapses: 0, saved_lapses: 0, updated_at: ADDED_AT });
    }
    const user_id = db.userId;
    /* ignore-duplicates: the database adds only the rows that are new, and changes no existing row. */
    const added = await db.request("word_progress?on_conflict=user_id,lang,word&select=word", { method: "POST", headers: { prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify([...rows.values()].map(r => ({ user_id, ...r }))) });
    const done = added.map(r => r.word);
    return { added: done, already_in_progress: [...rows.keys()].filter(w => !done.includes(w)), note: "The app shows added words in My words after its next sync (when the app is opened with internet, or Settings, Sync now)." };
  }
  if (name === "save_note") {
    const row = { user_id: db.userId, lang, kind: pick(a.kind, "kind", ["note", "recommendation"]), text: text(a.text, "text", 2000) };
    await db.request("coach_notes", { method: "POST", headers: { prefer: "return=minimal" }, body: JSON.stringify(row) });
    return { saved: true };
  }
  return { notes: await notes(db, lang, count(a.limit, 10, 50)) };
}

/* ---------- HTTP and MCP ---------- */
const json = (status, body, headers = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const rpc = (id, result) => json(200, { jsonrpc: "2.0", id, result });
const rpcError = (id, code, message) => json(200, { jsonrpc: "2.0", id, error: { code, message } });

export function createHandler(config) {
  const cfg = { fetch: (...a) => fetch(...a), now: () => Date.now(), ...config };
  const resource = `${cfg.supabaseUrl}/functions/v1/${SLUG}`;
  const metadata = `${resource}/oauth-protected-resource`;
  const unauthorized = () => json(401, { error: "Sign in first." }, { "www-authenticate": `Bearer resource_metadata="${metadata}"` });
  async function user(token) {
    const res = await cfg.fetch(`${cfg.supabaseUrl}/auth/v1/user`, { headers: { apikey: cfg.anonKey, authorization: `Bearer ${token}` } });
    if (res.status === 401 || res.status === 403) return null;
    if (!res.ok) throw new Error(`The sign-in service answered ${res.status}.`);
    return res.json();
  }
  return async function handle(req) {
    const path = new URL(req.url).pathname;
    /* scopes_supported keeps Claude from asking for "openid", which needs a different signing key in the database. */
    if (req.method === "GET" && path.endsWith("/oauth-protected-resource"))
      return json(200, { resource, authorization_servers: [`${cfg.supabaseUrl}/auth/v1`], bearer_methods_supported: ["header"], scopes_supported: ["email"] });
    const token = (req.headers.get("authorization") || "").match(/^Bearer\s+(\S+)$/i);
    if (!token) return unauthorized();
    let who;
    try { who = await user(token[1]); } catch (e) { return json(503, { error: e.message }); }
    if (!who || !who.id) return unauthorized();
    if (req.method !== "POST") return json(405, { error: "Use POST." }, { allow: "POST" });
    let msg;
    try { msg = await req.json(); } catch (e) { return rpcError(null, -32700, "The request is not JSON."); }
    if (!msg || typeof msg !== "object" || Array.isArray(msg)) return rpcError(null, -32600, "Send one message per request.");
    if (msg.id === undefined || msg.method === undefined) return new Response(null, { status: 202 });
    const { id, method, params = {} } = msg;
    if (method === "initialize")
      return rpc(id, { protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: "Language Steps", version: "1.0.0" },
        instructions: "The learner's progress in the Language Steps app. Use literal language: no idioms, metaphors or sarcasm. Read the progress before a practice conversation, add new words the learner practised, and save a short note at the end." });
    if (method === "ping") return rpc(id, {});
    if (method === "tools/list") return rpc(id, { tools: TOOLS });
    if (method === "tools/call") {
      const db = database(cfg, token[1]);
      db.userId = who.id;
      try {
        const out = await callTool(params.name, params.arguments, db, cfg.now());
        return rpc(id, { content: [{ type: "text", text: JSON.stringify(out) }] });
      } catch (e) {
        return rpc(id, { content: [{ type: "text", text: e instanceof InputError ? e.message : `The request failed. ${e.message}` }], isError: true });
      }
    }
    return rpcError(id, -32601, `Unknown method: ${method}`);
  };
}
