/* Chinese from zero: row, list, lesson, quiz, words that come back, progress and sync. Run: node tests/basics.test.js */
const { mockDB, makeDom, wait, ready, tools } = require("./helpers");
const loadContent = require("../tools/load-content");
const { buildRows } = require("../js/content-rows");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };
(async () => {
  const dom = makeDom({ db: null, failures }); await ready(dom);
  const { d, W, M, click, tab, lang } = tools(dom, failures);
  lang("ja"); tab("Learn");
  check(!M().includes("Chinese from zero"), "the row is not shown for Japanese");
  lang("zh"); tab("Learn");
  check(M().includes("Chinese from zero") && M().includes("Placement quiz"), "the row is shown before the placement quiz");
  click("Skip and start"); check(M().includes("Lesson 1 of 6"), "the row names the next lesson");
  click("Chinese from zero"); check(M().includes("0 of 6 done"), "the list shows the count");
  click("The 4 tones");
  const m = M(), at = x => m.indexOf(x);
  check(at("1. SOUNDS") >= 0 && at("1. SOUNDS") < at("2. GRAMMAR") && at("2. GRAMMAR") < at("3. WORDS"), "the order is sounds, grammar, words");
  check(["qī", "yào", "háishi", "in total"].every(x => m.includes(x)), "pinyin and English are shown");
  check(d.querySelectorAll("#main .play").length === 9 && d.querySelectorAll("#main svg.tones").length === 4, "every item has audio and every sound has a drawn tone");
  /* Every lesson: all questions can be built, with 4 different options and one correct answer. */
  const bad = JSON.parse(W.eval(`(()=>{const o=[];basicsList("zh").forEach((c,i)=>{for(let k=0;k<20;k++)for(const q of basicsQuiz("zh",i)){const t=q.opts.map(x=>x.text);if(t.length!==4||new Set(t).size!==4||q.ans<0||!q.opts[q.ans].ok)o.push(i+": "+t.join(","));}openBasics(i);});return JSON.stringify(o)})()`));
  check(!bad.length, "every quiz question has 4 different options " + bad.slice(0, 2).join(" "));
  W.eval("openBasics(0)"); click("Start the quiz");
  const n = W.eval("view.items.length"); check(n === 8, "lesson 1 has 8 questions");
  const play = wrong => { for (let k = 0, t = W.eval("view.items.length"); k < t; k++) { const w = W.eval("view.items[view.k].bw||''"); if (wrong.includes(w)) click("I do not know"); else { d.querySelectorAll("#main .opt:not(.dk)")[W.eval("view.items[view.k].ans")].click(); click("Check answer"); } click("Continue"); } };
  play(["现金"]);
  check(M().includes("Correct: 6 of 8") && M().includes("Words you missed") && M().includes("现金"), "the result names the missed word");
  check(W.eval("Object.keys(S.zh.basics.miss).join()") === "现金" && W.eval("!!S.zh.basics.done[0]"), "the missed word and the finished lesson are saved");
  check(W.eval("S.zh.mis.length") === 0 && !W.eval("!!S.zh.srs['现金']"), "Mistakes and word reviews do not change");
  click("Back to the list"); check(M().includes("1 of 6 done"), "the list shows the finished lesson");
  click("The light tone"); click("Start the quiz");
  check(W.eval("view.items[0].bw") === "现金", "the next quiz starts with the missed word");
  play([]); check(W.eval("Object.keys(S.zh.basics.miss).length") === 0, "a correct answer removes the word from the missed words");
  /* Wrong once and correct once in the same quiz: the word stays missed. */
  W.eval("openBasics(0);startBasicsQuiz(view)");
  const first = W.eval("view.items.findIndex(q=>q.bw==='还是')");
  for (let k = 0; k < W.eval("view.items?view.items.length:0"); k++) { if (k === first) click("I do not know"); else { d.querySelectorAll("#main .opt:not(.dk)")[W.eval("view.items[view.k].ans")].click(); click("Check answer"); } click("Continue"); }
  check(W.eval("!!S.zh.basics.miss['还是']"), "a word missed once in a quiz stays in the missed words");
  W.eval("openBasics(0);startBasicsQuiz(view)"); check(W.eval("view.items[0].bw") === "还是", "repeating the same lesson also starts with its missed word");
  check(W.eval("JSON.stringify(normalize({v:1,zh:{basics:[1]}}).zh.basics)") === '{"done":{},"miss":{}}', "damaged or old progress loads");
  W.eval("basicsList('zh').forEach((c,i)=>S.zh.basics.done[i]=1);view={s:'home'};render()"); tab("Learn");
  check(M().indexOf("Chinese from zero") > M().indexOf("NEXT THEME"), "after all lessons the row is below the next theme");
  W.eval("delete BASICS.zh;render()"); check(!M().includes("Chinese from zero"), "older content without these lessons shows no row");
  /* Sync to a second device. */
  const store = {}; mockDB(store, null); store.tables.content = buildRows(loadContent(), "v-test");
  const user = { id: "user-1", email: "ae@example.com" };
  const a = makeDom({ db: mockDB(store, user), failures }); await ready(a); await wait(100);
  tools(a, failures).W.eval("basicsState('zh').done[0]=5;basicsState('zh').miss['现金']=6;save()"); await wait(2200);
  const b = makeDom({ db: mockDB(store, user), failures }); await ready(b); await wait(300);
  check(tools(b, failures).W.eval("S.zh.basics.done[0]===5&&S.zh.basics.miss['现金']===6"), "a second device receives the progress");
  check(tools(b, failures).W.eval("basicsList('zh').length") === 6, "the lessons load from the database rows");
  failures.forEach(f => console.log("FAIL:", f));
  console.log(failures.length ? failures.length + " failure(s)." : "Chinese from zero test OK.");
  process.exit(failures.length ? 1 : 0);
})().catch(e => { console.log("FAIL:", e.message); process.exit(1); });
