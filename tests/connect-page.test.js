/* The page where the user allows a Claude account (js/connect.html, js/connect.js): it gives permission only to Claude's
   address and only after a tap. Run: node tests/connect-page.test.js */
const fs = require("fs"), path = require("path"), { JSDOM } = require("jsdom");
const read = f => fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8");
const CLAUDE = "https://claude.ai/api/mcp/auth_callback";
let failed = 0;
const ok = (cond, name) => { console.log((cond ? "ok: " : "FAIL: ") + name); if (!cond) failed++; };
const wait = () => new Promise(r => setTimeout(r, 20));

/* Opens the page. details: the database's answer about the request. Returns the page, the requests and the addresses the page went to. */
async function open({ details, session = true }) {
  const dom = new JSDOM(read("connect.html").replace(/<script[^>]*><\/script>/g, ""), { url: "https://app.test/js/connect.html?authorization_id=abc", runScripts: "outside-only" });
  const w = dom.window, sent = [], went = [];
  w.LS_CONFIG = { supabaseUrl: "https://db.test", supabaseAnonKey: "anon" };
  w.supabase = { createClient: () => ({
    auth: { getSession: async () => ({ data: { session: session ? { access_token: "t", user: { id: "u1", email: "learner@example.com" } } : null } }) },
    from: () => ({ select: () => ({ eq: async () => ({ count: 2 }) }) }) }) };
  w.fetch = async (url, init) => {
    sent.push({ url, method: init.method, body: init.body });
    const out = url.endsWith("/consent") ? { redirect_url: CLAUDE + "?code=c" } : details;
    return { ok: true, status: 200, json: async () => out };
  };
  /* jsdom cannot leave the page, so the script gets a "location" that records the address. */
  w.goTo = url => went.push(url);
  w.eval(read("connect.js").replace(/location\.assign\(/g, "goTo("));
  await wait();
  const button = t => [...w.document.querySelectorAll("button")].find(b => b.textContent === t);
  return { text: () => w.document.getElementById("box").textContent, button, sent, went };
}

(async () => {
  const ask = redirect_uri => ({ authorization_id: "abc", redirect_uri });
  let p = await open({ details: ask(CLAUDE) });
  ok(p.button("Allow") && p.text().includes("learner@example.com") && !p.sent.some(r => r.method === "POST"), "a request from Claude shows the account and waits for a tap");
  p.button("Allow").click(); await wait();
  ok(p.sent.at(-1).body === '{"action":"approve"}' && p.went[0] === CLAUDE + "?code=c", "Allow sends approve and returns to Claude");
  p = await open({ details: ask(CLAUDE) });
  p.button("Do not allow").click(); await wait();
  ok(p.sent.at(-1).body === '{"action":"deny"}', "Do not allow sends deny");
  for (const other of ["https://evil.example/cb", CLAUDE + ".evil.example", CLAUDE + "/x"]) {
    p = await open({ details: ask(other) });
    ok(!p.button("Allow") && !p.went.length && p.text().includes("refused"), "refused: " + other);
  }
  p = await open({ details: { redirect_url: "https://evil.example/cb?code=c" } });
  ok(!p.went.length && p.text().includes("refused"), "an earlier permission for another address is not followed");
  p = await open({ details: { redirect_url: CLAUDE + "?code=c" } });
  ok(p.went[0] === CLAUDE + "?code=c", "an earlier permission for Claude returns to Claude");
  p = await open({ details: ask(CLAUDE), session: false });
  ok(!p.button("Allow") && !p.sent.length && p.text().includes("not signed in"), "without a sign-in nothing is asked and nothing is shared");
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
