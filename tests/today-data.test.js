/* Daily list data (js/today.js): list composition, answers, repeat, "do more", new day, bad data, two devices, offline file list.
   Run: node tests/today-data.test.js */
const fs = require("fs"), path = require("path");
const { mockDB, makeDom, wait, ready, root } = require("./helpers");
const loadContent = require("../tools/load-content");
const { buildRows } = require("../js/content-rows");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };
/* Answers every open item of the current list: "seen" for learn, else the value of f(item). */
const PLAY_ALL = `window.playAll=function(l,f){let n=0;for(;;){const s=tdState(l);if(!s||s.done||n++>60)break;const it=tdItems(l)[s.next];if(!tdAnswer(l,s.next,it.type==="learn"?"seen":f?f(it):true))throw new Error("answer refused at "+s.next);}}`;
(async () => {
  /* 1. Every app file is saved for offline use. */
  const read = f => fs.readFileSync(path.join(root, f), "utf8");
  const list = (src, name) => JSON.parse("[" + src.match(new RegExp(name + " = \\[([^\\]]*)\\]"))[1] + "]");
  const files = list(read("js/loader.js"), "APP_FILES"), core = list(read("sw.js"), "CORE");
  check(files.every(f => core.includes("./" + f)), "every APP_FILES entry is in the CORE list of sw.js");
  check(files.indexOf("js/today.js") >= 0 && files.indexOf("js/today.js") < files.indexOf("js/ui.js"), "js/today.js is loaded before js/ui.js");

  const dom = makeDom({ db: null, failures }); await ready(dom);
  const W = dom.window, ev = s => W.eval(s), J = s => JSON.parse(W.eval("JSON.stringify(" + s + ")"));
  ev(PLAY_ALL);
  const reset = () => ev("S=normalize({});view={s:'home'}");

  for (const l of ["ja", "zh"]) {
    /* 2. A new learner: travel only, because nothing else is due. */
    reset();
    let it = J(`tdItems("${l}")`);
    const types = t => it.filter(x => x.type === t);
    check(it.length === 10 && it.every(x => x.k === "phr"), l + ": a new learner gets 10 travel items");
    check(types("listen").length === 1 && types("learn").length === types("say").length && types("learn").length >= 3, l + ": one listen item, and each new phrase has a learn and a say item");
    check(types("say").every(s => it.findIndex(x => x.key === s.key && x.type === "learn") < s.i), l + ": learn comes before say");
    check(types("learn")[0].key === ev(`sentText(trip("${l}",0)._p.say[0].p)`), l + ": new phrases start with the first situation");
    check(it.filter(x => x.type !== "learn").every(x => x.options.length === 3 && x.options.filter(o => o.ok).length === 1 && new Set(x.options.map(o => x.type === "say" ? o.text : o.meaning)).size === 3), l + ": every question has 3 different options, one is right");
    check(it.every(x => x.text && x.meaning && x.situation), l + ": every item has text, meaning and situation");

    /* 3. With due words, saved words and mistakes: 7 travel then 3 others, oldest first. */
    reset();
    ev(`(function(){const ws=allWords("${l}");S["${l}"].srs[ws[0].w]={b:1,d:3000,u:1};S["${l}"].srs[ws[1].w]={b:1,d:9000,u:1};
      S["${l}"].saved=[{w:ws[2].w,r:ws[2].r,m:ws[2].m,b:1,d:1000,t:1,u:1}];
      S["${l}"].mis=[{id:"gram|q|a/b",k:"gram",t:2000,question:"q",plain:true,why:"",big:"",opts:[{text:"a",ok:true},{text:"b",ok:false}]},{id:"build|x",k:"build",t:1,sent:{},tiles:[],answer:[]}];})()`);
    it = J(`tdItems("${l}")`);
    check(it.length === 10 && it.slice(0, 7).every(x => x.k === "phr") && it.slice(7).map(x => x.type).join() === "saved,mistake,word", l + ": 7 travel then the 3 oldest others; a build mistake is left out");
    check(JSON.stringify(J(`tdItems("${l}")`)) === JSON.stringify(it), l + ": the options keep their order");
    ev(`S=normalize(JSON.parse(localStorage.getItem(KEY)))`);
    check(JSON.stringify(J(`tdItems("${l}")`).map(x => x.options)) === JSON.stringify(it.map(x => x.options)), l + ": the same list and order after a reload");
  }

  /* 4. Answers, the repeat, and the schedule. */
  reset();
  check(ev(`tdEnsure("ja");S.updatedAt===0`), "making a list does not count as a change of the learner");
  let it = J('tdItems("ja")');
  check(!ev('tdAnswer("ja",3,true)') && !ev('tdAnswer("ja",0,true)') && ev('S.ja.today.ans.length') === 0, "an answer out of order or of the wrong kind is refused");
  const first = it[0];
  check(first.type === "learn", "the first item of a new learner is learn");
  ev(`window.bad=tdItems("ja").find(x=>x.type==="say").key; playAll("ja",x=>x.key===bad&&x.type==="say"?null:true)`);
  it = J('tdItems("ja")');
  check(it.length === 11 && it[10].rep && it[10].key === W.bad, "an unknown item returns once at the end");
  check(ev("S.ja.phr[bad].b") === 1 && ev("S.ja.phr[bad].d") === 0 && ev("S.ja.phr[bad].lp") === 1, "the repeat does not change the schedule of the first answer");
  check(ev('S.ja.today.ans.includes(null)') && ev('tdState("ja").done'), "the list is finished, and \"I do not know\" is stored as null");
  /* A wrong repeat does not come back again. */
  reset(); ev('playAll("ja",()=>false)');
  check(ev('tdItems("ja").length') === 10 + J('tdItems("ja")').filter(x => x.type !== "learn" && !x.rep).length && ev('tdState("ja").done'), "a wrong repeat does not return a second time");
  /* Words, saved words and mistakes. */
  reset();
  ev(`(function(){const ws=allWords("zh");S.zh.srs[ws[0].w]={b:2,d:5,u:1};S.zh.saved=[{w:ws[1].w,r:ws[1].r,m:ws[1].m,b:1,d:6,t:1,u:1}];
    S.zh.mis=[{id:"blank|e|0",k:"blank",t:7,sent:{tokens:[["a","",""],["b","",""]],english:"e"},idx:0,opts:[{text:"a"},{text:"c"},{text:"d"},{text:"f"}]}];window.w0=ws[0].w;})()`);
  ev('playAll("zh")');
  check(ev("S.zh.srs[w0].b") === 3 && ev("S.zh.saved[0].b") === 2 && ev("S.zh.mis.length") === 0, "right answers move the word and the saved word up and remove the mistake");
  const mi = J('tdItems("zh")').find(x => x.type === "mistake");
  check(mi && !mi.gone && mi.options.length === 3 && mi.options.some(o => o.ok && o.text === "a"), "the answered mistake can still be shown after it was removed");

  /* 5. Do 10 more. */
  reset();
  check(ev('tdEnsure("ja");tdMore("ja")') === false, "\"do more\" is refused while the list is not finished");
  ev('playAll("ja")');
  check(ev('tdMore("ja")') === true && ev("S.ja.today.n") === 2 && ev('tdState("ja").total') === 10 && ev('tdState("ja").answered') === 0, "\"do more\" adds a list of 10");
  it = J('tdItems("ja")');
  const right = new Set(J("S.ja.today.items.filter((x,i)=>S.ja.today.ans[i]===true).map(x=>x.key)"));
  check(it.filter(x => x.list === 2).every(x => !right.has(x.key)), "the new list has nothing that was answered correctly today");

  /* 6. A saved word that was removed does not block the list. */
  reset();
  ev(`(function(){const ws=allWords("ja");S.ja.saved=[{w:ws[0].w,r:ws[0].r,m:ws[0].m,b:1,d:1,t:1,u:1}];})();tdEnsure("ja");S.ja.saved=[];playAll("ja")`);
  check(ev('tdState("ja").done') && J('tdItems("ja")').some(x => x.gone), "a removed saved word is skipped");

  /* 7. New day. */
  reset(); ev("window.realDate=tdDate;tdDate=()=>'2030-01-01'"); ev('tdEnsure("ja");tdAnswer("ja",0,tdItems("ja")[0].type==="learn"?"seen":true)');
  ev("tdDate=()=>'2030-01-02'"); ev('tdEnsure("ja")');
  check(ev("S.ja.today.d") === "2030-01-02" && ev("S.ja.today.ans.length") === 0 && ev("S.ja.today.n") === 1, "a new date gives a new list and drops unanswered items");
  ev("tdDate=()=>'2030-01-01'"); ev('tdEnsure("ja")');
  check(ev("S.ja.today.d") === "2030-01-02", "a list with a later date is kept");
  ev("tdDate=realDate");

  /* 8. Bad data. */
  const bad = J(`normalize({settings:{home:"x"},ja:{phr:{a:null,b:{b:9,d:0,u:0},c:{b:1,d:2,u:3,lp:-1},d:"no"},today:{d:"yesterday",n:1,items:[],ans:[],u:1}},
    zh:{phr:[1],today:{d:"2030-01-01",n:1,items:[{k:"phr",key:"a",type:"say"}],ans:[true,false],u:1}}})`);
  check(bad.settings.home === "" && JSON.stringify(bad.ja.phr) === '{"c":{"b":1,"d":2,"u":3}}' && bad.ja.today === null && bad.zh.today === null && JSON.stringify(bad.zh.phr) === "{}", "normalize() removes bad data");
  check(J('normalize({settings:{home:"tabs"}})').settings.home === "tabs" && J('normalize({})').settings.home === "", "settings.home keeps \"tabs\" and defaults to the app default");

  /* 9. Merge rules. */
  const merge = (a, b, localAt, base) => J(`(function(){const st=normalize(${JSON.stringify(Object.assign({ updatedAt: localAt }, a))});
    const d=stateRows(normalize(${JSON.stringify(b)}),"u").settings.data;return mergeRemote(st,[],[],{data:d,updated_at:new Date(5000).toISOString()},null,${base ? "{at:0,data:stateRows(st,'u').settings.data}" : "null"});})()`);
  const day = (d, ans, u) => ({ d, n: 1, items: [{ k: "phr", key: "a", type: "say" }, { k: "phr", key: "b", type: "say" }], ans, u });
  const ph = (b, u) => ({ b, d: 0, u });
  for (const [localAt, base] of [[1000, false], [9000, false], [1000, true]]) {
    const where = base ? " (first pull)" : localAt > 5000 ? " (this device saved later)" : " (database saved later)";
    let m = merge({ ja: { phr: { x: ph(1, 20), y: ph(1, 10) }, today: day("2026-01-01", [true, true], 1) } }, { ja: { phr: { x: ph(2, 10), y: ph(3, 20), z: ph(4, 1) }, today: day("2026-01-01", [false], 9) } }, localAt, base);
    check(m.ja.phr.x.b === 1 && m.ja.phr.y.b === 3 && m.ja.phr.z.b === 4, "each phrase comes from the newer side" + where);
    check(m.ja.today.ans.length === 2, "on the same date the list with more answers stays" + where);
    m = merge({ ja: { today: day("2026-01-01", [true, true], 9) } }, { ja: { today: day("2026-01-02", [], 1) } }, localAt, base);
    check(m.ja.today.d === "2026-01-02", "the later date wins" + where);
    m = merge({ ja: { today: day("2026-01-01", [true], 1) } }, { ja: { today: day("2026-01-01", [false], 2) } }, localAt, base);
    check(m.ja.today.ans[0] === false, "with the same number of answers the newer list wins" + where);
  }

  /* 10. Two devices through the simulated database: phr, today and settings.home reach the second device. */
  const store = {}; mockDB(store, null); store.tables.content = buildRows(loadContent(), "v-test");
  const user = { id: "user-1", email: "user@example.com" };
  const device = async () => { const d = makeDom({ db: mockDB(store, user), failures }); await ready(d); await wait(300); d.window.eval(PLAY_ALL); return d.window; };
  const A = await device();
  A.eval(`S.settings.home="list";S.settings.colours="light";save();tdEnsure("ja");for(let i=0;i<4;i++){const x=tdItems("ja")[i];tdAnswer("ja",i,x.type==="learn"?"seen":true);}`);
  await wait(2200);
  const data = store.tables.user_settings[0].data;
  check(data.settings.home === "list" && data.per.ja.today.ans.length === 4 && Object.keys(data.per.ja.phr).length > 0, "settings.home, today and phr are saved in the database");
  const B = await device();
  const same = f => B.eval(`JSON.stringify(${f})`) === A.eval(`JSON.stringify(${f})`);
  check(B.eval("S.settings.home") === "list", "device B receives settings.home");
  check(B.eval("S.settings.colours") === "light", "device B receives settings.colours");
  check(same("S.ja.phr"), "device B receives the phrase timing");
  B.eval('tdEnsure("ja")');
  check(same("S.ja.today") && B.eval('tdState("ja").next') === 4, "device B continues the same list, and tdEnsure does not replace it after the pull");
  check(A.eval("S.updatedAt") > 0, "answers are saved as changes");
  B.eval('playAll("ja")'); await wait(2200);
  await A.eval("dbPull()"); A.eval('tdEnsure("ja")');
  check(A.eval('tdState("ja").done') && same("S.ja.today") && same("S.ja.phr"), "device A receives the answers of device B");

  failures.forEach(f => console.log("FAIL:", f));
  console.log(failures.length ? failures.length + " failure(s)." : "Daily list data test OK.");
  process.exit(failures.length ? 1 : 0);
})().catch(e => { console.log("FAIL:", e.stack); process.exit(1); });
