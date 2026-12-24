"use strict";
/* Language Steps: connect.js. The page js/connect.html, where the user allows Claude to use their progress (docs/features/claude-connector.md).
   It is not one of APP_FILES. The database sends the browser here with ?authorization_id=... when a Claude account asks to connect. */
(function () {
  /* The only address that may receive the permission: Claude's own. Another program that asks is refused. */
  const CLAUDE = "https://claude.ai/api/mcp/auth_callback";
  const CFG = window.LS_CONFIG || {};
  const box = document.getElementById("box");
  function show(title, lines, buttons) {
    box.replaceChildren();
    const h = document.createElement("h1"); h.textContent = title; box.append(h);
    for (const t of lines) { const p = document.createElement("p"); p.textContent = t; box.append(p); }
    for (const [label, cls, fn] of buttons || []) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.className = cls;
      b.addEventListener("click", () => { box.querySelectorAll("button").forEach(x => { x.disabled = true; }); fn(); });
      box.append(b);
    }
  }
  const forClaude = url => typeof url === "string" && (url === CLAUDE || url.startsWith(CLAUDE + "?"));
  const stop = why => show("Claude is not connected", [why]);

  async function start() {
    if (window.top !== window.self) return stop("This page cannot be shown inside another page.");
    const id = new URLSearchParams(location.search).get("authorization_id") || "";
    if (!/^[A-Za-z0-9_-]{1,200}$/.test(id)) return stop("This page works only when Claude sends you here. In Claude, open Settings, then Connectors, and connect Language Steps.");
    if (!window.supabase || !CFG.supabaseUrl) return stop("The page could not load. Check the internet connection, then start again from Claude.");
    const db = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
    const { data } = await db.auth.getSession();
    const session = data && data.session;
    if (!session) return stop("You are not signed in to Language Steps in this browser. Open the Language Steps app in this browser and sign in. Then start again from Claude.");
    const api = async (path, body) => {
      const res = await fetch(`${CFG.supabaseUrl}/auth/v1/oauth/authorizations/${id}${path}`, {
        method: body ? "POST" : "GET",
        headers: { apikey: CFG.supabaseAnonKey, authorization: "Bearer " + session.access_token, "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.msg || out.message || out.error_description || "The database answered " + res.status + ".");
      return out;
    };
    const send = url => forClaude(url) ? location.assign(url) : stop("The request does not come from Claude, so it was refused.");
    const details = await api("");
    /* A connection that was allowed before has no new question: the database answers with the address to return to. */
    if (!details.authorization_id && details.redirect_url) return send(details.redirect_url);
    if (!forClaude(details.redirect_uri)) return stop("The request does not come from Claude, so it was refused. Nothing was shared.");
    const { count } = await db.from("word_progress").select("word", { count: "exact", head: true }).eq("user_id", session.user.id);
    const answer = action => () => api("/consent", { action }).then(out => send(out.redirect_url)).catch(e => stop(e.message));
    show("Connect Claude", [
      `Account: ${session.user.email}${typeof count === "number" ? `. Words in this account: ${count}.` : "."}`,
      "Claude can read your progress, add new words to My words, and save practice notes.",
      "Claude cannot change or delete your progress.",
      "Allow only if you started this yourself, in your own Claude account, a moment ago.",
    ], [["Allow", "pri", answer("approve")], ["Do not allow", "", answer("deny")]]);
  }
  start().catch(e => stop(e.message || String(e)));
})();
