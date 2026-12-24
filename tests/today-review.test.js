/* Regression tests for the daily list: a sync during an open list, a settings row from an older app version, mixed offline cache files,
   and a list dated in the future. Run: node tests/today-review.test.js */
const { mockDB, makeDom, wait, ready } = require("./helpers");
const loadContent = require("../tools/load-content");
const { buildRows } = require("../js/content-rows");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };
const user = { id: "user-1", email: "user@example.com" };
const listMode = w => { delete w.LS_HOME; };
const newStore = () => { const store = {}; mockDB(store, null); store.tables.content = buildRows(loadContent(), "v-test"); return store; };
const start = async (opts) => { const dom = makeDom(Object.assign({ db: null, failures, setup: listMode }, opts)); await ready(dom); await wait(300); return dom.window; };
(async () => {
  /* 1. A pull replaces the list while the list is on the screen. */
  let store = newStore(), db = mockDB(store, user), gate = null, release;
  const from = db.from.bind(db);
  db.from = t => { const b = from(t); if (t === "user_lines") { const then = b.then.bind(b); b.then = (a, c) => Promise.resolve(gate).then(() => then(a, c)); } return b; };
  let W = await start({ db });
  const ev = s => W.eval(s), d = () => W.document, card = () => d().querySelector(".tdnow");
  ev(`S.ja=blank();S.zh=blank();render();tdLock=0`);
  /* The same position holds another phrase of the same type. */
  const swap = () => ev(`(function(){const l=S.lang,c=JSON.parse(JSON.stringify(S)),t=c[l].today,x=t.items[t.ans.length];
    x.key=[...tdPhrases(l).say.keys()].find(k=>!t.items.some(y=>y.key===k));S=normalize(c);})()`);
  const before = card().textContent;
  swap();
  card().querySelector(".tdrow .btn.pri").click();
  check(ev("S[S.lang].today.ans.length") === 0, "a tap on an item that the list no longer holds is refused");
  check(card().textContent !== before, "the page is drawn again after the refused tap");
  const item = JSON.parse(ev("JSON.stringify(tdItems(S.lang)[0])"));
  for (const [field, value] of [["date", "2000-01-01"], ["key", "x"], ["type", "say"]])
    check(ev(`tdAnswer(S.lang,0,"seen",${JSON.stringify(Object.assign({}, item, { [field]: value }))})`) === false, "tdAnswer refuses another " + field);
  check(ev(`tdAnswer(S.lang,0,"seen",tdItems(S.lang)[0])`) === true, "tdAnswer accepts the shown item");
  /* The pull draws the page before the episode lines arrive. */
  ev("render()");
  const shown = card().textContent;
  const remote = JSON.parse(ev(`(function(){const data=JSON.parse(JSON.stringify(stateRows(S,"${user.id}").settings.data)),t=data.per[S.lang].today;
    t.items[1].key=[...tdPhrases(S.lang).say.keys()].find(k=>!t.items.some(y=>y.key===k));t.items[1].type="learn";t.ans.push("seen");t.items[2]=Object.assign({},t.items[1]);return JSON.stringify(data);})()`));
  await wait(2200);
  store.tables.user_settings = [{ user_id: user.id, data: remote, updated_at: new Date(Date.now() + 60000).toISOString() }];
  gate = new Promise(r => { release = r; });
  const pull = ev("dbPull()"); await wait(100);
  check(ev("S[S.lang].today.ans.length") === 2 && card().textContent !== shown && card().dataset.i === "2", "the page is drawn again as soon as S is replaced, while the lines still load");
  release(); gate = null; await pull;

  /* 2. An older app version saved the settings row without phr and today. */
  store = newStore();
  W = await start({ db: mockDB(store, user) });
  W.eval(`tdEnsure("ja");tdAnswer("ja",0,"seen");S.ja.phr["a"]={b:2,d:5,u:7};save()`);
  await wait(2200);
  const oldRow = () => { const r = store.tables.user_settings[0]; for (const l of ["zh", "ja"]) { delete r.data.per[l].phr; delete r.data.per[l].today; } r.updated_at = new Date(Date.now() + 60000).toISOString(); };
  const saved = () => { const p = store.tables.user_settings[0].data.per.ja; return !!p.today && p.today.ans.length === 1 && !!p.phr && p.phr.a.b === 2; };
  oldRow(); await W.eval("dbPull()"); await wait(100);
  check(saved(), "after a pull, the push writes phr and today into a row that lacks them");
  oldRow();
  let atSignOut = null;
  W.eval("DB.auth").signOut = async () => { atSignOut = saved(); return { error: { message: "stop here" } }; };
  W.eval("view={s:'settings'};render()");
  await W.eval("dbSignOut()");
  check(atSignOut === true, "sign out writes phr and today back before the device copy is deleted");

  /* 3. The offline cache holds files of two versions. */
  const oldCore = { "js/core.js": s => s.replace("const TD_DEFAULT=", "const TD_NOT_HERE=") };
  const oldUi = { "js/ui.js": s => s.replace(/\blistHome\b/g, "uiListHome").replace(/\btdFromTabs\b/g, "uiFromTabs") };
  for (const [name, files] of [["new ui.js with an older core.js", oldCore], ["new lessons.js with an older ui.js", oldUi]]) {
    W = await start({ files });
    W.eval("goHome()");
    if (files === oldCore) {
      check(W.eval("view.s") === "home" && W.document.querySelectorAll(".tabb").length === 4, name + ": the tabs are drawn");
      W.eval("view={s:'settings'};render()");
      check(!W.document.getElementById("main").textContent.includes("Start screen"), name + ": Settings is drawn without “Start screen”");
    } else check(W.eval("view.s") === "home", name + ": “home” is the tabs");
  }

  /* 4. A list dated in the future. */
  W = await start();
  const day = n => W.eval(`(function(){const d=new Date();d.setDate(d.getDate()+${n});return tdDay(d);})()`);
  W.eval(`tdEnsure("ja");S.ja.today.d="${day(1)}";tdEnsure("ja")`);
  check(W.eval("S.ja.today.d") === day(1), "a list dated 1 day ahead is kept");
  W.eval(`S.ja.today.d="2099-01-01";tdEnsure("ja")`);
  check(W.eval("S.ja.today.d") === day(0), "a list dated more than 1 day ahead is replaced");
  const merge = (local, remote) => W.eval(`(function(){const list=d=>({d,n:1,items:[{k:"phr",key:"a",type:"say"}],ans:[],u:1});
    const st=normalize({ja:{today:list("${local}")}});return mergeRemote(st,[],[],{data:{per:{ja:{today:list("${remote}")}}},updated_at:new Date().toISOString()},null,null).ja.today.d;})()`);
  check(merge(day(0), "2099-01-01") === day(0), "a remote list far in the future does not win the merge");
  check(merge("2099-01-01", day(0)) === day(0), "a local list far in the future is replaced by the merge");
  check(merge(day(0), day(1)) === day(1), "a remote list 1 day ahead still wins");

  failures.forEach(f => console.log("FAIL:", f));
  console.log(failures.length ? failures.length + " failure(s)." : "Daily list review test OK.");
  process.exit(failures.length ? 1 : 0);
})().catch(e => { console.log("FAIL:", e.stack); process.exit(1); });
