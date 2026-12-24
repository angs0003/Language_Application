/* The one-page start screen (js/today-screen.js): every item is answered with taps in both languages, reload, double tap, menu and return,
   the setting “Start screen”, and the fallback to the tabs. The list itself is tested in today-data.test.js. Run: node tests/today.test.js */
const { makeDom, wait, ready, tools } = require("./helpers");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };
const listMode = w => { delete w.LS_HOME; };
const start = async (setup) => { const dom = makeDom({ db: null, failures, setup: w => { listMode(w); w.spoken = []; w.speechSynthesis.speak = u => { w.spoken.push(u.text); }; if (setup) setup(w); } }); await ready(dom); return dom; };
(async () => {
  let dom = await start();
  let { d, W, click } = tools(dom, failures);
  const ev = s => W.eval(s), $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  const now = () => $(".tdnow"), unlock = () => ev("tdLock=0");
  const btn = (root, text) => [...root.querySelectorAll("button")].find(b => b.textContent.trim() === text);
  check(ev("view.s") === "today" && !!now(), "the app starts on the list of today");
  check($("#tabs").hidden && $("#hd").hidden, "no tab bar and no top bar on the list");
  check(/^1 of \d+$/.test($(".tdcount").textContent) && !!$("#bbar .tdmenub[aria-label=Menu]") && !!$("#bbar .langb"), "bottom bar: position, language button, menu button");
  check(ev("S.updatedAt") === 0, "opening the list does not count as a change");

  /* Every item of a list, with taps: all right, except one “I do not know” and one wrong answer. */
  async function playList(l) {
    const types = new Set(), hid = new Set(); let n = 0, did = 0;
    while (ev(`!tdState("${l}").done`) && n++ < 60) {
      const s = JSON.parse(ev(`JSON.stringify(tdState("${l}"))`)), it = JSON.parse(ev(`JSON.stringify(tdItems("${l}")[${s.next}])`));
      const card = now(); types.add(it.type);
      if (card.dataset.type !== it.type) failures.push(l + ": card type " + card.dataset.type + " is not " + it.type);
      if ($$(".tdnow .btn.pri").length > 1) failures.push(l + ": more than one primary button");
      if (it.type !== "learn") {
        if (card.querySelector(".tk")) failures.push(l + ": words can be tapped in an open question (" + it.type + ")");
        if (!btn(card, "I do not know")) failures.push(l + ": no “I do not know” (" + it.type + ")");
        const detail = $(".td-detail").textContent;
        if (it.type === "say" && detail.includes(it.text)) failures.push(l + ": the details show the answer of a say question: " + it.text);
        if (it.type !== "say" && it.meaning.length > 3 && detail.includes(it.meaning)) failures.push(l + ": the details show the answer: " + it.meaning);
      }
      if (it.type !== "learn") {
        /* The answered cards above must not show the answer of the open question. */
        const all = JSON.parse(ev(`JSON.stringify(tdItems("${l}"))`)), same = all.filter(x => x.answered && x.k === it.k && x.key === it.key);
        const list = $(".td-list").textContent, kind = it.rep ? "repeat" : it.type;
        if (same.some(x => $(`.tddone[data-i="${x.i}"]`))) failures.push(l + ": the card of the open " + kind + " item is shown: " + it.key);
        if ((it.type === "say" || it.rep) && it.text && list.includes(it.text)) failures.push(l + ": the list shows the text of the open " + kind + " item: " + it.text);
        if ((it.type === "say" || it.rep) && it.meaning.length > 3 && list.includes(it.meaning)) failures.push(l + ": the list shows the meaning of the open " + kind + " item: " + it.meaning);
        if (same.length) { if (it.type === "say") hid.add("say"); if (it.rep) hid.add("repeat"); }
      }
      if (it.type === "listen") {
        if (card.textContent.includes(it.text)) failures.push(l + ": the listen item shows the text before “Show the text”");
        unlock(); btn(card, "Show the text").click();
        if (!now().textContent.includes(it.text)) failures.push(l + ": “Show the text” does not show the text");
      }
      unlock();
      if (it.type === "learn") btn(now(), "Next").click();
      else {
        did++;
        if (did === 1) btn(now(), "I do not know").click();
        else { const i = it.options.findIndex(o => did === 2 ? !o.ok : o.ok); $$(".tdnow .tdopt")[i].click(); }
      }
      if (ev(`S["${l}"].today.ans.length`) !== s.next + 1) failures.push(l + ": the tap did not answer item " + s.next);
    }
    types.hid = hid;
    return types;
  }
  for (const l of ["ja", "zh"]) {
    if (ev("S.lang") !== l) { unlock(); $("#bbar .langb").click(); }
    check(ev("view.s") === "today" && ev("S.lang") === l && d.body.dataset.lang === l, l + ": the language button keeps the list");
    const types = await playList(l);
    check(["learn", "say", "meaning", "listen"].every(t => types.has(t)), l + ": all travel item types were answered (" + [...types].join(" ") + ")");
    check(types.hid.has("say") && types.hid.has("repeat"), l + ": “say” and repeat items with an earlier card were checked");
    check(now().textContent.includes("Today’s list is finished") && $(".tdcount").textContent === "List finished", l + ": finish card");
    check(!!btn(now(), "Do 10 more") && !!btn(now(), "Start placement quiz") && $$(".tdnow .btn.pri").length === 1, l + ": “Do 10 more” and the placement quiz");
    check($$(".tdno").length >= 2 && $(".td-list").textContent.includes("You did not know."), l + ": answered cards show the result");
    check($$(".tddone").length === ev(`S["${l}"].today.ans.length`) && $$(".tddone").every(c => c.querySelector("[aria-label^='Listen to']")), l + ": each answered item has a listen button");
    unlock(); btn(now(), "Do 10 more").click();
    check(ev(`tdState("${l}").list`) === 2 && !!now().dataset.type, l + ": “Do 10 more” adds a list");
    /* word and mistake items, on a list that has them */
    ev(`(function(){const ws=allWords("${l}");S["${l}"]=blank();S["${l}"].placed=true;S["${l}"].srs[ws[0].w]={b:1,d:3000,u:1};S["${l}"].saved=[{w:ws[1].w,r:ws[1].r,m:ws[1].m,b:1,d:1000,t:1,u:1}];
      const q=mkGramQ(validQ({question:"q",options:["a","b"],answer:0})?{question:"Which is right?",options:[{text:"a",reading:"",english:"first"},{text:"b"}],answer:0,why:"Reason."}:null,"${l}",true);q.lang="${l}";misAdd(q);
      const th=themes("${l}")[0],s=CUR["${l}"][0].sents[0],t=contentToks(s)[0];const b=mkBlank("${l}",s,{w:t[0],r:t[1],m:t[2]},poolFor("${l}",th.words));misAdd(b);view={s:"today"};render();})()`);
    const more = await playList(l);
    check(["word", "saved", "mistake"].every(t => more.has(t)), l + ": word, saved word and mistake items were answered");
    check(!!btn(now(), "Do 10 more") && $$(".tdnow .btn").length === 2, l + ": a placed learner gets “Do 10 more” and the next lesson");
  }

  /* Reload: the same place and the same options. */
  ev(`S=normalize({});S.lang="ja";view={s:"today"};render()`);
  for (let k = 0; k < 2; k++) { unlock(); btn(now(), "Next").click(); }
  const before = now().textContent, stored = ev("localStorage.getItem(KEY)");
  dom = await start(w => w.localStorage.setItem("language-steps-v1", stored));
  ({ d, W, click } = tools(dom, failures));
  check(now().textContent === before && /^3 of /.test($(".tdcount").textContent) && ev("S.ja.today.ans.length") === 2, "after a reload: the same item, the same options, 2 answered");
  check(now().dataset.type === "say" && $$(".tddone").length === 1, "the card of the open “say” question is left out");
  /* A sync pull replaces S: the options keep their order. */
  ev("S=normalize(JSON.parse(JSON.stringify(S)));render()");
  check(now().textContent === before, "after S is replaced: the same options in the same order");

  /* Double tap */
  const answered = () => ev("S.ja.today.ans.length");
  unlock(); const n0 = answered(); now().querySelector(".tdopt").click(); now().querySelector("button:not(.play)").click(); now().querySelector("button:not(.play)").click();
  check(answered() === n0 + 1, "a second tap within 350 ms is ignored");
  await wait(380); [...now().querySelectorAll("button")].pop().click();
  check(answered() === n0 + 2, "a tap after 350 ms is used");

  /* Sound: read after a tap when autoRead is on; not for a say question; a literal line on failure */
  ev(`S=normalize({});S.lang="ja";view={s:"today"};render()`);
  W.spoken.length = 0; unlock(); btn(now(), "Next").click();
  check(W.spoken.length === 1, "the next item is read aloud after a tap");
  ev("S.settings.autoRead=false"); W.spoken.length = 0; unlock(); btn(now(), "Next").click(); check(W.spoken.length === 0, "not read when the setting is off");
  W.speechSynthesis.speak = () => { throw new Error("no sound"); };
  unlock(); $(".tddone [aria-label^='Listen']").click();
  check(!$("#tdnote").hidden && $("#tdnote").textContent.includes("did not play the sound"), "a literal line when the sound did not play");

  /* The word buttons of the details speak the kana of a kanji word */
  W.speechSynthesis.speak = u => { W.spoken.push(u.text); };
  const kw = JSON.parse(ev(`JSON.stringify(allWords("ja").find(w=>w.k&&w.k!==w.w))`));
  ev(`S=normalize({});S.lang="ja";view={s:"today"};render();
    document.querySelector(".td-detail").innerHTML=tdDetail("ja",[],{type:"learn",tokens:[[${JSON.stringify(kw.w)},${JSON.stringify(kw.r)},"x"]]})`);
  W.spoken.length = 0; unlock(); $(".td-detail .tdw").click();
  check(W.spoken[0] === kw.k, "a word button of the details speaks the kana: " + kw.w + " " + W.spoken[0]);
  W.speechSynthesis.speak = () => { throw new Error("no sound"); };
  unlock(); $(".td-detail .tdw").click();
  check(!$("#tdnote").hidden, "a word button: the “did not play” line");

  /* The app stays open overnight */
  W.speechSynthesis.speak = u => { W.spoken.push(u.text); };
  ev(`S=normalize({});S.lang="ja";view={s:"today"};render()`);
  unlock(); btn(now(), "Next").click();
  for (const [type, target] of [["visibilitychange", "document"], ["pageshow", "window"]]) {
    ev(`S.ja.today.d="2000-01-01";${target}.dispatchEvent(new Event("${type}"))`);
    check(ev("S.ja.today.d===tdDate()&&S.ja.today.ans.length===0") && /^1 of /.test($(".tdcount").textContent), type + ": a list of an earlier date is replaced");
    unlock(); btn(now(), "Next").click();
  }
  const kept = now().textContent; ev(`document.dispatchEvent(new Event("visibilitychange"))`);
  check(now().textContent === kept && ev("S.ja.today.ans.length") === 1, "the list of today stays when the app is shown again");

  /* A stored mistake copy that is not well-formed is dropped; a good one is kept */
  const good = { k: "gram", question: "q", opts: [{ text: "a", ok: true }, { text: "b" }] };
  const bad = [null, 5, { k: "gram", opts: [null, null] }, { k: "gram", question: "q", opts: [{ text: "a", ok: true }, null] },
    { k: "blank", idx: 0, opts: good.opts, sent: { tokens: [["a"], null] } }, { k: "blank", idx: 0, opts: good.opts, sent: {} }];
  const copies = JSON.parse(ev(`JSON.stringify([${JSON.stringify(bad.concat(good))}].flat().map(x=>{const t=normToday({d:tdDate(),n:1,u:1,ans:[true],items:[{k:"mis",key:"m",type:"mistake",x}]});return "x" in t.items[0];}))`));
  check(copies.slice(0, -1).every(v => !v) && copies[copies.length - 1], "a bad mistake copy is dropped, a good one is kept");
  ev(`S=normalize({v:1,lang:"ja",ja:{today:{d:tdDate(),n:1,u:1,ans:[true],items:[{k:"mis",key:"m",type:"mistake",x:{k:"gram",opts:[null,null]}},{k:"phr",key:[...tdPhrases("ja").say.keys()][0],type:"learn"}]}}});view={s:"today"};render()`);
  check(ev("view.s") === "today" && !!now(), "a list with a bad mistake copy is shown");

  /* Menu, tab screens, “Today’s list” */
  unlock(); $(".tdmenub").click();
  check(["Learn", "Practise", "Listen", "Travel", "Settings"].every(t => !!$$("#sheet .lrow").find(b => b.textContent.includes(t))) && !!btn($("#sheet"), "Close"), "the menu lists the 4 tabs, Settings and Close");
  btn($("#sheet"), "Close").click(); check(!$("#sheet .tdsheet"), "Close closes the menu");
  for (const t of ["Learn", "Practise", "Listen", "Travel"]) {
    $(".tdmenub").click(); $$("#sheet .lrow").find(b => b.textContent.includes(t)).click();
    check(ev("view.s") === "home" && !$("#tabs").hidden && $$(".tabb").length === 4 && !!btn($("#tabs"), "Today’s list"), "menu opens the " + t + " tab, with “Today’s list”");
    btn($("#tabs"), "Today’s list").click(); check(ev("view.s") === "today", t + ": “Today’s list” returns");
  }
  $(".tdmenub").click(); $$("#sheet .lrow").find(b => b.textContent.includes("Learn")).click();
  click("Skip and start"); W.eval("openTheme(0)"); W.eval("goHome()");
  check(ev("view.s") === "home", "from the tabs, “home” stays the tabs");
  btn($("#tabs"), "Today’s list").click();
  W.eval("openTheme(0)"); W.eval("goHome()"); check(ev("view.s") === "today", "from the list, “home” is the list");

  /* Setting “Start screen” */
  $(".tdmenub").click(); $$("#sheet .lrow").find(b => b.textContent.includes("Settings")).click();
  check(btn($("#main"), "One page").getAttribute("aria-selected") === "true", "Settings: “One page” is selected by default");
  btn($("#main"), "Tabs").click(); click("Done");
  check(ev("view.s") === "home" && ev("S.settings.home") === "tabs" && !btn($("#tabs"), "Today’s list"), "“Tabs”: Done shows the tabs, without “Today’s list”");
  const tabsState = ev("localStorage.getItem(KEY)");
  dom = await start(w => w.localStorage.setItem("language-steps-v1", tabsState));
  ({ d, W, click } = tools(dom, failures));
  check(ev("view.s") === "home", "“Tabs” is kept after a reload");
  W.eval("view={s:'settings'};render()"); btn($("#main"), "One page").click(); click("Done");
  check(ev("view.s") === "today", "“One page”: Done shows the list");

  /* Fallback: the screen throws, on start and on a tap */
  ev("tdResolve=function(){throw new Error('test')};console.error=()=>{};render()");
  check(ev("view.s") === "home" && !$("#tabs").hidden && $("#main").textContent.includes("Today’s list could not be shown."), "an error in the list shows the tabs with a note");
  dom = await start(); ({ d, W } = tools(dom, failures));
  ev("tdAnswer=function(){throw new Error('test')};console.error=()=>{};tdLock=0"); btn(now(), "Next").click();
  check(ev("view.s") === "home" && $("#main").textContent.includes("could not be shown"), "an error on a tap shows the tabs with a note");

  /* While a question is open the tablet panel shows no words of an earlier phrase: the asked word can be one of them, the missing word of a blank item, or be inside a longer word */
  dom = await start(); ({ d, W } = tools(dom, failures));
  const last = `[{key:"p",text:"ありがとうございます",meaning:"Thank you very much.",tokens:[["ありがとうございます","arigatou gozaimasu","thank you very much"],["水","mizu","water"]]}]`;
  const detail = cur => ev(`(function(){const e=document.createElement("div");e.innerHTML=tdDetail("ja",${last},${cur});return [...e.querySelectorAll(".tdwt")].map(x=>x.textContent).join(",")+"|"+e.textContent;})()`);
  for (const [name, cur] of [["longer word", `{type:"word",key:"a",text:"ありがとう",meaning:"thank you"}`], ["blank item", `{type:"mistake",mk:"blank",key:"b",text:"水をください",meaning:"Water, please.",tokens:[["水","mizu","water"]],idx:0}`], ["other word", `{type:"word",key:"x",text:"駅",meaning:"station"}`]]) {
    const out = detail(cur);
    check(out.split("|")[0] === "" && !out.includes("ありがとう") && !out.includes("thank you") && !out.includes("water"), "open question (" + name + "): no words of the last phrase: " + out);
    check(out.includes("The words of this item show here after your answer."), "open question (" + name + "): the panel says when the words show");
  }
  check(detail("null").includes("Words of your last answer"), "no open question: the words of the last phrase are shown");

  /* Colours: dark by default, applied before the app files, kept after a reload; bad values are normalised */
  const theme = () => d.documentElement.getAttribute("data-theme");
  check(theme() === "dark" && ev("S.settings.colours") === "dark", "colours are dark by default");
  check(ev('normalize({settings:{colours:"blue"}}).settings.colours') === "dark", "a bad colours value becomes dark");
  ev("view={s:'settings'};render()");
  check(btn($("#main"), "Dark").getAttribute("aria-selected") === "true", "Settings: “Dark” is selected");
  btn($("#main"), "Light").click(); check(theme() === "light" && d.querySelector('meta[name="theme-color"]').content === "#2F4A8A", "“Light” applies at once");
  btn($("#main"), "Same as the phone").click(); check(theme() === null, "“Same as the phone” removes data-theme");
  for (const c of ["light", "phone"]) {
    const saved = JSON.stringify({ v: 1, settings: { colours: c } });
    let early = "unset";
    dom = makeDom({ db: null, failures, setup: w => { w.localStorage.setItem("language-steps-v1", saved); w.document.addEventListener("DOMContentLoaded", () => { early = w.document.documentElement.getAttribute("data-theme"); }); } });
    await ready(dom);
    check(early === (c === "phone" ? null : c) && dom.window.document.documentElement.getAttribute("data-theme") === early, "saved colours “" + c + "” apply on start: " + early);
  }

  failures.forEach(f => console.log("FAIL:", f));
  console.log(failures.length ? failures.length + " failure(s)." : "Today screen test OK.");
  process.exit(failures.length ? 1 : 0);
})().catch(e => { console.log("FAIL:", e.stack); process.exit(1); });
