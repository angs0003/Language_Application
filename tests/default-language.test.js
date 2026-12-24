/* Date-based default language: Chinese up to and including 2027-01-31, Japanese from 2027-02-01, until the user chooses a language. Run: node tests/default-language.test.js */
const { mockDB, makeDom, wait, ready, tools } = require("./helpers");
const loadContent = require("../tools/load-content");
const { buildRows } = require("../js/content-rows");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };
const user = { id: "user-1", email: "user@example.com" };
const BEFORE = [2027, 0, 31, 23, 50], AFTER = [2027, 1, 1, 0, 10];
const newStore = () => { const store = {}; mockDB(store, null); store.tables.content = buildRows(loadContent(), "v-test"); return store; };
/* A device with its own faked date. move(date) changes the date while the app stays open. saved is the progress already on the device. */
async function device(date, { store, saved, list } = {}) {
  let now, start, real;
  const move = d => { start = new Date(...d).getTime(); now = real(); };
  const dom = makeDom({ db: store ? mockDB(store, user) : null, failures, setup: w => {
    const R = w.Date; real = R.now.bind(R); move(date);
    const fake = () => start + (real() - now);
    w.Date = class extends R { constructor(...a) { super(...(a.length ? a : [fake()])); } static now() { return fake(); } };
    delete w.LS_KEEP_LANG; if (list) delete w.LS_HOME;
    if (saved) w.localStorage.setItem("language-steps-v1", JSON.stringify(saved));
  } });
  await ready(dom); await wait(300);
  const W = dom.window, ev = s => W.eval(s);
  return { W, ev, move, t: tools(dom, failures) };
}
(async () => {
  let A = await device(BEFORE);
  check(A.ev("S.lang") === "zh", "on 2027-01-31 the default is Chinese");
  A = await device(AFTER);
  check(A.ev("S.lang") === "ja", "on 2027-02-01 the default is Japanese");

  const old = { v: 1, updatedAt: 1000, lang: "ja" };
  A = await device(BEFORE, { saved: old });
  check(A.ev("S.lang") === "zh" && A.ev("S.settings.langChosen") === 0, "progress from before this rule gets the date default");
  check(A.ev("S.updatedAt") === 1000, "the default does not change updatedAt");

  A = await device(BEFORE);
  A.t.lang("ja");
  check(A.ev("S.settings.langChosen") > 0, "a language chosen in the menu is marked as chosen");
  let saved = JSON.parse(A.ev("localStorage.getItem('language-steps-v1')"));
  check((await device(BEFORE, { saved })).ev("S.lang") === "ja", "a chosen language stays at the next start");
  A = await device(BEFORE); A.t.lang("zh");
  saved = JSON.parse(A.ev("localStorage.getItem('language-steps-v1')"));
  check((await device(AFTER, { saved })).ev("S.lang") === "zh", "choosing the shown language also keeps it after 2027-02-01");

  /* The app stays open on the list over midnight. */
  A = await device(BEFORE, { list: true });
  check(A.ev("view.s") === "today" && A.ev("S.lang") === "zh", "the list starts in Chinese");
  const u = A.ev("S.updatedAt");
  A.move(AFTER); A.ev("tdNewDay()");
  check(A.ev("S.lang") === "ja" && A.ev("document.body.dataset.lang") === "ja" && A.ev("S.updatedAt") === u, "the list changes to Japanese on the new day without saving");
  A = await device(BEFORE, { list: true });
  A.W.document.querySelector("#bbar .langb").click();
  A.ev("tdLock=0"); A.W.document.querySelector("#bbar .langb").click();
  A.move(AFTER); A.ev("tdNewDay()");
  check(A.ev("S.lang") === "zh" && A.ev("S.settings.langChosen") > 0, "a choice with the button on the list stays on the new day");
  A = await device(BEFORE, { list: true });
  A.ev("const t=themes('zh')[0];startLesson(t.words.slice(0,5),t.title)");
  A.move(AFTER); A.ev("tdNewDay()");
  check(A.ev("S.lang") === "zh" && A.ev("view.s") === "lesson", "the language does not change during a lesson");

  /* Two devices. */
  const store = newStore(), row = () => store.tables.user_settings[0].data;
  A = await device(BEFORE, { store }); A.t.lang("ja"); await wait(2200);
  check(row().lang === "ja" && row().settings.langChosen > 0, "the choice reaches the database");
  /* The second device saved later and never chose a language. */
  const B = await device([2027, 0, 31, 23, 55], { store, saved: { v: 1, updatedAt: new Date(...BEFORE).getTime() + 3e6, lang: "zh" } });
  check(B.ev("S.lang") === "ja" && B.ev("S.settings.langChosen") === row().settings.langChosen, "a second device receives the choice, also when it saved later");
  B.t.lang("zh"); await wait(2200);
  /* The first device is still open and saves before it loads the choice of the second device. */
  A.ev("save()"); await wait(2200);
  check(row().lang === "zh", "an older choice does not replace a later one");
  await A.ev("dbPull()"); await wait(100);
  check(A.ev("S.lang") === "zh", "the first device receives the later choice");

  const s2 = newStore(), r2 = () => s2.tables.user_settings[0].data;
  A = await device(BEFORE, { store: s2 }); A.ev("save()"); await wait(2200);
  const C = await device(BEFORE, { store: s2 }), D = await device(AFTER, { store: s2 });
  check(r2().settings.langChosen === 0 && D.ev("S.lang") === "ja", "a default from another device does not replace the default of this date");
  C.t.lang("zh"); await wait(2200);
  D.ev("save()"); await wait(2200);
  check(r2().lang === "zh" && r2().settings.langChosen > 0, "a default that nobody chose does not replace a chosen language in the database");

  failures.forEach(f => console.log("FAIL:", f));
  console.log(failures.length ? failures.length + " failure(s)." : "Default language test OK.");
  process.exit(failures.length ? 1 : 0);
})().catch(e => { console.log("FAIL:", e.stack); process.exit(1); });
