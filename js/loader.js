/* Starts the app: signs the user in, gets the content (from the database or the
   copy saved on this device), then loads the app files (APP_FILES) in order. */
(function () {
  const CFG = window.LS_CONFIG || {};
  const CACHE_KEY = "ls-content-cache";
  const main = () => document.getElementById("main");
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Could not load " + src)); document.body.appendChild(s); }); }
  const APP_FILES = ["js/core.js", "js/exercises.js", "js/lessons.js", "js/sections.js", "js/exercise-types.js", "js/path.js", "js/listen.js", "js/kanji.js", "js/sync.js", "js/episodes.js", "js/today.js", "js/today-screen.js", "js/ui.js"];
  /* Without the daily list files the app still works with the tabs (js/ui.js shows a note). */
  async function loadApp() { for (const f of APP_FILES) await loadScript(f).catch(e => { if (!/^js\/today/.test(f)) throw e; }); }
  function apply(G) { for (const k of ["ZH", "JA", "GR", "STORY_ZH", "STORY_JA", "STORY", "TRIP_ZH", "TRIP_JA", "PARTS", "LEVELS", "VIDS", "KANJI_JA", "KANA", "TVREC", "CASUAL", "BASICS", "ACCENT_JA"]) window[k] = G[k]; window.LS_CONTENT_VERSION = G.version; }
  function screen(html) { const m = main(); if (m) m.innerHTML = html; const b = document.getElementById("bbar"); if (b) b.innerHTML = ""; }
  /* A sign-in link that failed returns to the app with the reason in the address (#error=...). Returns the text for the sign-in screen, or "".
     The reason is removed from the address before the database library reads it: the library would end a sign-in that still works. */
  function failedLink() {
    const p = new URLSearchParams(location.hash.replace(/^#/, "") + "&" + location.search.replace(/^\?/, ""));
    if (!p.get("error") && !p.get("error_code") && !p.get("error_description")) return "";
    history.replaceState(null, "", location.pathname);
    return "This sign-in link did not work. A link works one time and for a limited time, and a new sign-in email cancels the link in an earlier email. Open the newest sign-in email and tap its link. If that link does not work, send a new link.";
  }
  /* Literal text for a sign-in email that was not sent. */
  function sendError(error) {
    const m = String(error && error.message || error), sec = m.match(/after (\d+) seconds?/);
    if (sec) return "No new email was sent, because an email was sent less than one minute ago. Open the newest sign-in email and tap its link, or wait " + sec[1] + " seconds and send a new link.";
    if (/rate limit/i.test(m)) return "No email was sent, because the limit for sign-in emails is reached. If you have a sign-in email that you did not use, open the newest one and tap its link. If not, wait one hour and send a new link.";
    if ((error && error.name === "AuthRetryableFetchError") || /fetch|network|load failed/i.test(m)) return "No email was sent, because the app could not connect to the database. Check the internet connection, then try again. If the internet connection works, the database may be stopped.";
    return "Could not send the link: " + m;
  }
  function signIn(db, msg, email) {
    screen(`<div class="card tint"><h2>Language Steps</h2><p>Sign in to start. Your progress is saved to your account, so it is the same on every device.</p>
      <label class="small muted" for="lsem">Email</label><input id="lsem" type="text" inputmode="email" autocomplete="email" placeholder="Your email address" value="${esc(email || "")}">
      ${msg ? `<p class="small" role="status"><strong>${esc(msg)}</strong></p>` : ""}<button id="lsgo" class="btn pri full" style="margin-top:8px">Send sign-in link</button>
      <p class="small muted" style="margin:10px 0 0">You receive an email with a link. Open it on this device and tap the link. You stay signed in on this device.</p></div>`);
    const go = document.getElementById("lsgo");
    go.onclick = async () => {
      const email = document.getElementById("lsem").value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) return signIn(db, "This is not a valid email address.", email);
      // One request at a time: a second email cancels the link in the first one.
      go.disabled = true; go.textContent = "Sending the link";
      let error; try { error = (await db.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } })).error; } catch (e) { error = e; }
      signIn(db, error ? sendError(error) : "A sign-in link was sent to " + email + ". Open the newest email on this device and tap the link.", email);
    };
  }
  /* The sign-in that the database library saved on this device, or null. The library removes it when the sign-in has really ended,
     and keeps it when it only could not connect. */
  function savedSignIn() {
    try { const v = JSON.parse(localStorage.getItem("sb-" + new URL(CFG.supabaseUrl).hostname.split(".")[0] + "-auth-token")); return v && v.refresh_token && v.user ? v : null; } catch (e) { return null; }
  }
  /* The result of p, or null when it takes longer than 5 seconds. Used only when there is a device copy to start from. */
  const WAIT_MS = 5000;
  const orNull = p => Promise.race([p, new Promise(r => setTimeout(() => r(null), navigator.onLine === false ? 0 : WAIT_MS))]);
  async function fetchAllContent(db) {
    const out = []; let from = 0;
    for (;;) {
      const { data, error } = await db.from("content").select("key,lang,kind,ord,data").order("key").range(from, from + 999);
      if (error) throw error; out.push(...data); if (data.length < 1000) break; from += 1000;
    }
    return out;
  }
  async function start() {
    const hasDB = !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase);
    if (!hasDB) { await loadScript("content/manifest.js"); for (const p of window.LS_CONTENT_PARTS) await loadScript("content/parts/" + p + ".js"); window.LS_DB = null; window.LS_CONTENT_SOURCE = "bundled"; return loadApp(); }
    let cached = null; try { cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); } catch (e) {}
    const linkMsg = failedLink();
    const db = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
    window.LS_DB = db;
    const loading = () => screen(`<div class="card"><p style="margin:0">Loading the learning content.</p></div>`);
    // Without a connection the library cannot renew a sign-in that is older than one hour. The device copy is then used, and js/sync.js renews the sign-in later.
    if (savedSignIn()) loading();
    const answer = db.auth.getSession(), got = await (cached && savedSignIn() ? orNull(answer) : answer);
    const session = got && got.data && got.data.session, saved = session ? null : savedSignIn();
    if (!session && !saved) return signIn(db, linkMsg);
    window.LS_USER = (session || saved).user;
    window.LS_STORE = { cache: "ok", persisted: null }; // read by Settings > Device check
    let G = cached;
    if (session || !cached) try {
      loading();
      if (!session) throw new Error("The app could not connect to the database.");
      const ask = db.from("content").select("data").eq("key", "meta:version").maybeSingle();
      const { data: meta, error } = await (cached ? orNull(ask) : ask) || { error: new Error("No answer from the database.") };
      if (error) throw error;
      const version = meta && meta.data && meta.data.version;
      if (!version) throw new Error("The database has no content yet. Run tools/upload-content.js (README step 3).");
      if (!cached || cached.version !== version) {
        G = LSContentRows.buildContent(await fetchAllContent(db));
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(G)); } catch (e) { window.LS_STORE.cache = "failed"; }
      }
    } catch (e) {
      if (!cached) return screen(`<div class="card"><h2>Content could not be loaded</h2><p>${esc(e.message || e)}</p><p class="small muted">Check the internet connection, then reload the page.</p></div>`);
    }
    apply(G); window.LS_CONTENT_SOURCE = "database";
    try { if (window.LS_STORE.cache === "ok") { const t = localStorage.getItem(CACHE_KEY); window.LS_STORE.kb = t ? Math.round(t.length / 1024) : 0; if (!t) window.LS_STORE.cache = "failed"; } } catch (e) { window.LS_STORE.cache = "failed"; }
    // Ask the browser not to remove the offline copy (Safari and Chrome answer from usage history; no prompt is shown).
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(p => { window.LS_STORE.persisted = !!p; if (window.view && view.s === "settings" && window.render) render(); }, () => {}); } catch (e) {}
    return loadApp();
  }
  start().catch(e => screen(`<div class="card"><h2>The app could not start</h2><p>${esc(e.message || e)}</p></div>`));
})();
