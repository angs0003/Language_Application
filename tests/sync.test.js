/* Database test: sign-in screen, content loaded from the database, and progress synced
   between two devices through a simulated Supabase database. Run: node tests/sync.test.js */
const { mockDB, makeDom, wait, ready, tools } = require("./helpers");
const loadContent = require("../tools/load-content");
const { buildRows } = require("../js/content-rows");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };
(async () => {
  const store = {}; mockDB(store, null);
  store.tables.content = buildRows(loadContent(), "v-test");
  // 1. Signed out: the sign-in screen is shown and the app does not start.
  const d0 = makeDom({ db: mockDB(store, null), failures }); await wait(300);
  check(d0.window.document.getElementById("main").textContent.includes("Send sign-in link"), "signed-out user sees the sign-in screen");
  check(d0.window.eval("typeof render") === "undefined", "app does not start before sign-in");
  // 2. Device A: content from the database, do a lesson, save a word, read a chapter.
  const user = { id: "user-1", email: "ae@example.com" };
  const a = makeDom({ db: mockDB(store, user), failures }); await ready(a); await wait(100);
  const A = tools(a, failures);
  check(A.W.eval("LS_CONTENT_SOURCE") === "database", "device A loads content from the database");
  // Device check lines about the offline copy of the lessons
  check(A.W.eval("LS_STORE.cache") === "ok" && A.W.eval("LS_STORE.kb") > 0, "the offline copy of the content is saved and its size is known");
  const dev = () => A.W.eval("screenSettings().main");
  check(dev().includes("Offline copy of the lessons: saved on this device ("), "Settings says the offline copy is saved");
  check(dev().includes("Checking whether the browser keeps this copy"), "Settings says the protection is still being checked");
  A.W.eval("LS_STORE.persisted=true"); check(dev().includes("The browser keeps this copy"), "Settings says the browser keeps the copy when persistent storage is granted");
  A.W.eval("LS_STORE.persisted=false"); check(dev().includes("may remove this copy") && dev().includes("Home Screen"), "Settings warns that the browser may remove the copy when persistent storage is refused");
  A.W.eval("LS_STORE.cache='failed'"); check(dev().includes("could not be saved on this device"), "Settings says when the offline copy could not be saved");
  A.W.eval("LS_STORE.cache='ok';LS_STORE.persisted=null");
  A.lang("ja"); A.click("Skip and start"); A.startNext(); await wait(5); await A.doLesson();
  A.W.eval("const t=themes('ja')[0];startLesson(t.words.slice(0,5),t.title)"); A.d.querySelector(".starbtn").click(); A.W.eval("goHome()");
  A.W.eval("S.ja.chRead.push(0);save()");
  await wait(2200);
  const T = store.tables;
  check(T.word_progress.filter(r => r.user_id === "user-1").length >= 5, "word progress rows were saved");
  check(T.word_progress.some(r => r.saved), "saved word row was saved");
  check(T.activity.some(r => r.kind === "chapter" && r.key === "0"), "chapter activity row was saved");
  check(T.user_settings.length === 1, "settings row was saved");
  const learnedA = A.W.eval('learnedWords("ja").length'), savedA = A.W.eval("S.ja.saved.length");
  // 3. Device B (empty device, same account): gets the same progress.
  const b = makeDom({ db: mockDB(store, user), failures }); await ready(b); await wait(300);
  const B = tools(b, failures);
  check(B.W.eval('learnedWords("ja").length') === learnedA, "device B has the same learned words (" + learnedA + ")");
  check(B.W.eval("S.ja.saved.length") === savedA, "device B has the same saved words");
  check(B.W.eval("S.ja.chRead.includes(0)"), "device B has the chapter marked as read");
  check(B.W.eval("S.ja.placed") === true, "device B has the placement setting");
  // 4. Removing a saved word on device B updates the database.
  const w = B.W.eval("S.ja.saved[0].w");
  B.W.eval("S.ja.saved.splice(0,1);save()"); await wait(2200);
  const row = T.word_progress.find(r => r.word === w);
  check(!row || row.saved === false, "removed saved word is no longer saved in the database");
  // 5. Mistakes: an item on device A reaches the database and device C; removal on C reaches the database.
  A.W.eval(`view={s:"review",qs:[],i:0,finished:false};(function(){const q=mkGramQ({question:"Sync question?",options:["a","b"],answer:0},"ja",true);q.sel=q.opts.findIndex(o=>!o.ok);checkQ(q);})()`);
  await wait(2200);
  check(T.user_settings[0].data.per.ja.mis.length === 1, "a Mistakes item is saved in the database");
  const c = makeDom({ db: mockDB(store, user), failures }); await ready(c); await wait(300);
  const C = tools(c, failures);
  check(C.W.eval("S.ja.mis.length") === 1, "device C receives the Mistakes item");
  C.W.eval("S.ja.mis=[];save()"); await wait(2200);
  check(T.user_settings[0].data.per.ja.mis.length === 0, "removing the item on device C reaches the database");
  // 6. Real-situation log: a result on device A reaches the database and device D; a later result on D wins.
  const ph = A.W.eval("sentText(trip('ja',0)._p.say[0].p)");
  A.W.eval("view={s:'home'}");
  A.W.eval("libSec=null;view={s:'home'}");
  A.W.eval(`realSet("ja",${JSON.stringify(ph)},"repeat")`); await wait(2200);
  check(T.user_settings[0].data.per.ja.real[ph].r === "repeat", "a real-situation result is saved in the database");
  const dd = makeDom({ db: mockDB(store, user), failures }); await ready(dd); await wait(300);
  const D = tools(dd, failures);
  check(D.W.eval(`S.ja.real[${JSON.stringify(ph)}].r`) === "repeat" && D.W.eval("realReview('ja').length") === 1, "device D receives the result and lists the phrase");
  D.W.eval(`realSet("ja",${JSON.stringify(ph)},"ok")`); await wait(2200);
  check(T.user_settings[0].data.per.ja.real[ph].r === "ok", "a changed result on device D reaches the database");
  // The saved place of an unfinished lesson syncs to other devices
  A.W.eval("view={s:'home'};libSec=null;S.ja.resume=null;const t=themes('ja')[0];startLesson(t.words.slice(0,5),t.title);lessonMove(1);lessonMove(1)"); await wait(2200);
  check(T.user_settings[0].data.per.ja.resume && T.user_settings[0].data.per.ja.resume.i === 2, "a saved lesson place is saved in the database");
  const ee = makeDom({ db: mockDB(store, user), failures }); await ready(ee); await wait(300);
  const E = tools(ee, failures);
  check(E.W.eval("S.ja.resume && S.ja.resume.step") === 0 && E.W.eval("S.ja.resume.i") === 2 && E.W.eval("S.ja.resume.words.length") === 5, "another device receives the saved lesson place");
  E.W.eval("S.ja.resume=null;save()"); await wait(2200);
  check(T.user_settings[0].data.per.ja.resume === null, "clearing the saved place reaches the database");
  // The chosen language and the time of the choice reach another device
  A.W.eval("view={s:'home'};libSec=null;setLang('zh');setLang('ja')"); await wait(2200);
  const chosen = A.W.eval("S.settings.langChosen");
  check(chosen > 0 && T.user_settings[0].data.settings.langChosen === chosen, "the time of the language choice is saved in the database");
  const ff = makeDom({ db: mockDB(store, user), failures }); await ready(ff); await wait(300);
  check(ff.window.eval("S.lang") === "ja" && ff.window.eval("S.settings.langChosen") === chosen, "another device receives the chosen language");
  failures.forEach(f => console.log("FAIL:", f));
  console.log(failures.length ? failures.length + " failure(s)." : "Sync test OK.");
  process.exit(failures.length ? 1 : 0);
})().catch(e => { console.log("FAIL:", e.message); process.exit(1); });
