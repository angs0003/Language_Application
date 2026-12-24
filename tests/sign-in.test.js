/* Sign-in and start without a connection: the messages on the sign-in screen, one email at a time, the start from the device copy
   when the sign-in cannot be renewed, and the first sync after such a start. Run: node tests/sign-in.test.js */
const fs = require("fs"),
  path = require("path");
const { mockDB, makeDom, wait, ready, tools, root } = require("./helpers");
const loadContent = require("../tools/load-content");
const { buildRows, buildContent } = require("../js/content-rows");
const failures = [];
const check = (ok, msg) => {
  if (!ok) failures.push(msg);
  else console.log("ok:", msg);
};
const user = { id: "user-1", email: "ae@example.com" };
const AUTH = "sb-db-auth-token"; // the name that the database library uses for https://db.test
const text = (d) => d.window.document.getElementById("main").textContent;
(async () => {
  const store = {};
  mockDB(store, null);
  store.tables.content = buildRows(loadContent(), "v-test");
  const copy = JSON.stringify(buildContent(store.tables.content));

  // 1. A failed link shows the reason, and the reason is removed from the address.
  const f = makeDom({
    db: mockDB(store, null),
    failures,
    url: "https://app.test/index.html#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
  });
  await wait(200);
  check(
    text(f).includes("This sign-in link did not work.") && text(f).includes("Open the newest sign-in email"),
    "a failed link shows the reason and the next step",
  );
  check(f.window.location.hash === "", "the error is removed from the address");
  const n = makeDom({ db: mockDB(store, null), failures });
  await wait(200);
  check(!text(n).includes("did not work"), "no message without a failed link");

  // 2. Two taps send one email; the address stays in the field.
  const db = mockDB(store, null);
  let sent = 0,
    reply = { error: null };
  db.auth.signInWithOtp = async () => {
    sent++;
    await wait(60);
    if (reply instanceof Error) throw reply;
    return reply;
  };
  const s = makeDom({ db, failures });
  await wait(200);
  const d = s.window.document,
    send = async () => {
      d.getElementById("lsem").value = "ae@example.com";
      d.getElementById("lsgo").click();
      await wait(120);
    };
  d.getElementById("lsem").value = "ae@example.com";
  d.getElementById("lsgo").click();
  d.getElementById("lsgo").click();
  check(d.getElementById("lsgo").disabled, "the button is off while the email is sent");
  await wait(120);
  check(sent === 1, "two taps send one email");
  check(
    text(s).includes("A sign-in link was sent to ae@example.com") &&
      d.getElementById("lsem").value === "ae@example.com",
    "the sent message is shown and the address stays in the field",
  );

  // 3. Literal messages for each failure.
  reply = { error: { message: "For security purposes, you can only request this after 26 seconds." } };
  await send();
  check(text(s).includes("wait 26 seconds"), "a request within one minute shows the seconds to wait");
  reply = { error: { message: "email rate limit exceeded" } };
  await send();
  check(
    text(s).includes("the limit for sign-in emails is reached") && text(s).includes("wait one hour"),
    "the email limit is explained",
  );
  reply = { error: { name: "AuthRetryableFetchError", message: "Failed to fetch" } };
  await send();
  check(text(s).includes("could not connect to the database"), "no connection is explained");
  reply = new Error("Failed to fetch");
  await send();
  check(
    text(s).includes("could not connect to the database") && !d.getElementById("lsgo").disabled,
    "a thrown error is explained and the button works again",
  );

  // 4. A saved sign-in that cannot be renewed: the app starts from the device copy.
  const seed = (w) => {
    w.localStorage.setItem(AUTH, JSON.stringify({ access_token: "x", refresh_token: "r", expires_at: 1, user }));
    w.localStorage.setItem("ls-content-cache", copy);
  };
  let online = false;
  const odb = mockDB(store, user);
  odb.auth.getSession = async () =>
    online
      ? { data: { session: { user } } }
      : { data: { session: null }, error: { name: "AuthRetryableFetchError", message: "Failed to fetch" } };
  const o = makeDom({ db: odb, failures, setup: seed });
  await ready(o);
  await wait(100);
  const O = tools(o, failures);
  check(
    O.W.eval("LS_CONTENT_SOURCE") === "database" && O.d.querySelectorAll(".tabb").length === 4,
    "without a connection the lessons open from the device copy",
  );
  check(O.W.eval("dbUser.email") === user.email, "the user is known without a connection");
  // 5. The first sync after that start gets the newer progress of another device before it sends anything.
  const at = new Date(Date.now() + 60000).toISOString();
  store.tables.word_progress.push({
    user_id: user.id,
    lang: "ja",
    word: "水",
    box: 4,
    due: at,
    saved: false,
    saved_box: 0,
    lapses: 0,
    saved_lapses: 0,
    updated_at: at,
  });
  O.W.eval(`S.ja.srs["水"]={b:1,d:1000,u:1000,lp:0};save()`);
  await wait(1800);
  check(
    store.tables.word_progress.length === 1 && store.tables.user_settings.length === 0,
    "nothing is sent without a renewed sign-in",
  );
  online = true;
  o.window.dispatchEvent(new o.window.Event("online"));
  await wait(300);
  check(
    store.tables.word_progress.find((r) => r.word === "水").box === 4 && O.W.eval(`S.ja.srs["水"].b`) === 4,
    "newer progress from another device is kept when the connection returns",
  );
  check(store.tables.user_settings.length === 1, "the progress of this device is sent when the connection returns");

  // 5b. A device with old progress details, used without a connection: newer details of another device are kept.
  const seedOld = (w) => {
    seed(w);
    w.localStorage.setItem(
      "language-steps-v1",
      JSON.stringify({ v: 1, updatedAt: 1000, lang: "ja", ja: { gi: 2, lc: 2 }, zh: {} }),
    );
  };
  const cloud = () => {
    const c = {};
    mockDB(c, null);
    c.tables.content = store.tables.content;
    c.tables.user_settings.push({
      user_id: user.id,
      data: { v: 1, lang: "ja", per: { ja: { gi: 40, lc: 40, videos: [{ id: "x", t: "x" }] }, zh: {} } },
      updated_at: new Date().toISOString(),
    });
    return c;
  };
  const c2 = cloud();
  let up = false;
  const sdb = mockDB(c2, user);
  sdb.auth.getSession = async () => (up ? { data: { session: { user } } } : { data: { session: null } });
  const st = makeDom({ db: sdb, failures, setup: seedOld });
  await ready(st);
  await wait(100);
  const ST = tools(st, failures);
  ST.tab("Listen");
  ST.W.eval("S.ja.lc=3;save()"); // changed on this device without a connection
  ST.W.eval(`view={s:"cards"}`);
  up = true;
  st.window.dispatchEvent(new st.window.Event("online"));
  await wait(200);
  check(ST.W.eval("S.ja.gi") === 2, "progress is not merged while a session is open");
  ST.W.eval("goHome();save()");
  await wait(2000);
  const per = c2.tables.user_settings[0].data.per.ja;
  check(per.gi === 40 && per.videos.length === 1, "newer progress details of another device are kept");
  check(per.lc === 3, "a detail changed on this device without a connection is kept");
  // 5c. Sign out without a connection deletes nothing.
  ST.W.eval(
    `window.__out=0;DB.auth.signOut=async()=>{window.__out++;return{error:{message:"Failed to fetch"}}};S.ja.lc=4`,
  );
  await ST.W.eval("dbSignOut()");
  check(
    ST.W.eval("__out") === 1 &&
      ST.W.localStorage.getItem("language-steps-v1") &&
      ST.W.eval("dbMsg").includes("nothing was deleted"),
    "a sign out that fails deletes nothing",
  );
  up = false;
  await ST.W.eval("dbSignOut()");
  check(
    ST.W.eval("__out") === 1 && ST.W.eval("dbMsg").includes("could not be saved"),
    "unsent progress stops the sign out",
  );
  // 5d. Another account in another tab: nothing is sent for it.
  up = true;
  ST.W.eval("window.LS_OTHER=1");
  sdb.auth.getSession = async () => ({ data: { session: { user: { id: "user-2" } } } });
  ST.W.eval(`S.ja.chRead.push(9);save()`);
  await wait(1800);
  check(
    !c2.tables.activity.some((r) => r.key === "9") && ST.W.eval("dbUser.id") === user.id,
    "progress is not sent to another account",
  );
  // 6. No answer at all: the app starts after the waiting time.
  const hdb = mockDB(store, user);
  hdb.auth.getSession = () => new Promise(() => {});
  const h = makeDom({
    db: hdb,
    failures,
    setup: (w) => {
      seed(w);
      Object.defineProperty(w.navigator, "onLine", { value: false });
    },
  });
  await ready(h);
  check(true, "the app starts when the database does not answer");
  // 7. No device copy, or a sign-in that has ended.
  const e = makeDom({
    db: Object.assign(mockDB(store, null), {}),
    failures,
    setup: (w) => {
      seed(w);
      w.localStorage.removeItem("ls-content-cache");
    },
  });
  await wait(200);
  check(
    text(e).includes("Content could not be loaded") && text(e).includes("could not connect"),
    "without a device copy the missing connection is named",
  );
  const x = makeDom({
    db: mockDB(store, null),
    failures,
    setup: (w) => {
      seed(w);
      w.localStorage.removeItem(AUTH);
    },
  });
  await wait(200);
  check(text(x).includes("Send sign-in link"), "a sign-in that has ended shows the sign-in screen");

  // 8. The service worker saves the same files from other hosts that index.html loads.
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8"),
    sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  const tags = html.match(/<script src="https:[^>]*>|<link href="https:[^>]*rel="stylesheet"[^>]*>/g) || [];
  check(
    tags.length === 2 &&
      tags.every((t) => /crossorigin/.test(t) && sw.includes('"' + t.match(/(?:src|href)="([^"]*)"/)[1] + '"')),
    "sw.js lists the files from other hosts, and they can be saved",
  );

  if (failures.length) {
    console.log("\nFAILED:\n- " + failures.join("\n- "));
    process.exit(1);
  }
  console.log("\nSign-in test passed");
  process.exit(0);
})().catch((e) => {
  console.log("FAILED:", e);
  process.exit(1);
});
