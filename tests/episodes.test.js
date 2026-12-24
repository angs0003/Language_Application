/* Episode lines (docs/features/episode-lines.md): Listen row, capture, line picking, the 5-line session, review,
   and sync with the user_lines table (including a database where the table is not set up yet). Run: node tests/episodes.test.js */
const { mockDB, makeDom, wait, ready, tools } = require("./helpers");
const loadContent = require("../tools/load-content");
const { buildRows } = require("../js/content-rows");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };
const emoji = s => /\p{Extended_Pictographic}/u.test(s);
const LINE = "ちち|chichi|father / は|wa|(topic) / かっこいいです|kakkoiidesu|cool / 。";
const seed = (id, o) => Object.assign({ id, show: "Spy x Family", ep: "S1 E1", spk: "Loid", heard: "ちちはかっこいいです。", line: LINE, tag: "polite", tnote: "Staff, strangers, coworkers", state: "done", note: null, nw: ["ちち", "かっこいい"], b: 0, d: 0, lp: 0, at: 1, u: 1 }, o || {});
(async () => {
  // 1. Without a database: Listen row, capture, picking, session, review.
  const dom = makeDom({ db: null, failures }); await ready(dom);
  const { d, W, M, click, tab, lang } = tools(dom, failures);
  const designOk = label => {
    check(!emoji(M() + d.getElementById("hd").textContent), label + ": no emoji");
    check(d.querySelectorAll("#bbar .btn.pri").length + d.querySelectorAll("#main .btn.pri").length <= 1, label + ": at most one primary button");
    check([...d.querySelectorAll("button")].every(b => b.textContent.trim() || b.getAttribute("aria-label")), label + ": icon buttons have labels");
  };
  lang("zh"); click("Skip and start"); tab("Listen");
  check(!M().includes("Episode lines"), "Chinese: no Episode lines row");
  lang("ja"); if (M().includes("Skip and start")) click("Skip and start"); tab("Listen");
  check(M().includes("Episode lines") && M().includes("Learn lines from an episode you watched"), "Japanese: the Listen tab shows the Episode lines row");
  W.eval("openEpList()");
  check(M().includes("Capture a line") && d.getElementById("nextbtn").textContent.includes("Capture a line"), "list without ready lines offers Capture a line");
  designOk("list");
  // Capture
  W.eval("openEpCapture()"); designOk("capture");
  check(d.getElementById("nextbtn").disabled, "Save line is off while the text is empty");
  const ta = d.getElementById("eptext"); ta.value = "ちちはかっこいいです。"; ta.dispatchEvent(new W.Event("input", { bubbles: true }));
  check(!d.getElementById("nextbtn").disabled, "typing a line turns on Save line");
  d.getElementById("epshow").value = "Spy x Family"; d.getElementById("epshow").dispatchEvent(new W.Event("input", { bubbles: true }));
  click("Loid"); click("Save line");
  const saved = JSON.parse(W.eval("JSON.stringify(Object.values(S.ja.eplines))"));
  check(saved.length === 1 && saved[0].state === "to do" && saved[0].op === "new" && saved[0].spk === "Loid" && saved[0].show === "Spy x Family", "a saved line is 'to do' with its show and speaker");
  check(M().includes("Line saved"), "the capture screen says the line was saved");
  check(W.eval("S.ja.epLast.show") === "Spy x Family", "the show is remembered for the next capture");
  check(W.eval("epReady('ja').length") === 0, "an unprocessed line is not ready for a session");
  // Picking: same order as anime-lines pick_lines
  W.eval(`S.ja.eplines={};
    [["a","とても長い一行です",["x"],"polite"],["b","短い",["x","y"],"casual"],["c","子ども1",["x"],"child"],["dd","子ども2",["x"],"child"],["e","多い",["p","q","r","s"],"casual"],["f","少し多い",["p","q","r"],"casual"],["g","全部",[],"casual"]]
      .forEach(([id,h,nw,tag])=>S.ja.eplines[id]=({id,show:"",ep:"",spk:"",heard:h,line:"${LINE}",tag,tnote:"",state:"done",note:null,nw,b:0,d:0,lp:0,at:1,u:1}));`);
  check(W.eval("epPick('ja',5).map(x=>x.id).join()") === "b,c,a,f,e", "lines are picked like the runner's rule (1 or 2 new words first, at most 1 child line)");
  W.eval(`S.ja.eplines={c:S.ja.eplines.c,dd:S.ja.eplines.dd,g:S.ja.eplines.g};openEpList()`);
  check(W.eval("epReady('ja').length") === 3 && W.eval("epPick('ja',5).length") === 2 && d.getElementById("nextbtn").textContent.includes("Start 2 lines"), "the Start button counts the lines the session has (3 ready, 2 child lines, so 2 lines)");
  W.eval(`S.ja.eplines={};
    [["a","とても長い一行です",["x"],"polite"],["b","短い",["x","y"],"casual"]].forEach(([id,h,nw,tag])=>S.ja.eplines[id]=({id,show:"",ep:"",spk:"",heard:h,line:"${LINE}",tag,tnote:"",state:"done",note:null,nw,b:0,d:0,lp:0,at:1,u:1}));`);
  W.eval(`S.ja.eplines.a.d=Date.now()+86400000`);
  check(!W.eval("epReady('ja').some(x=>x.id==='a')"), "a line that is not due yet is not ready");
  // Session
  W.eval(`S.ja.eplines={l1:${JSON.stringify(seed("l1"))},l2:${JSON.stringify(seed("l2", { tag: "child", tnote: "Listen only: adults do not say it this way", spk: "Anya" }))}};save();epStart()`);
  check(W.eval("view.s") === "eps" && W.eval("view.items.length") === 2, "the session starts with the ready lines");
  check(!d.getElementById("main").innerHTML.includes("かっこいい"), "step 1 hides the text");
  designOk("session step 1");
  const first = W.eval("view.items[0]"), child = W.eval("S.ja.eplines[view.items[0]].tag==='child'");
  click("Continue");
  check(W.eval("view.phase") === (child ? "see" : "say"), "Continue goes to Say it (or to See it for a child line)");
  if (!child) { designOk("session step 2"); check(M().includes("Record your try") && M().includes("stays on this phone"), "step 2 offers a recording that stays on the phone"); click("Continue"); }
  check(d.querySelectorAll("#main .tk:not(.pu)").length === 3 && M().includes("Polite"), "step 3 shows the words and the speech level");
  designOk("session step 3");
  click("I understood it");
  const e1 = JSON.parse(W.eval(`JSON.stringify(S.ja.eplines["${first}"])`));
  check(e1.b === 1 && e1.d > Date.now() && e1.op === "rev", "I understood it raises the line's box and sets a due date");
  // second line
  if (W.eval("view.phase") === "hear") click("Continue");
  if (W.eval("view.phase") === "say") click("Continue");
  const second = W.eval("view.items[1]");
  if (W.eval(`S.ja.eplines["${second}"].tag==='child'`)) check(M().includes("listening only"), "a child line says step 2 was skipped");
  click("Show it again tomorrow");
  const e2 = JSON.parse(W.eval(`JSON.stringify(S.ja.eplines["${second}"])`));
  check(e2.b === 1 && e2.d > Date.now() + 86000000 && e2.d < Date.now() + 86500000, "Show it again tomorrow brings the line back in one day, not in the same session");
  check(M().includes("Session finished") && M().includes("1 understood"), "the session ends with a summary");
  check(M().includes("1 line comes back tomorrow.") && M().includes("The other line comes back later"), "the summary names the line for tomorrow and the other line");
  check(W.eval("[epLaterText(1,0),epLaterText(3,0),epLaterText(3,1),epLaterText(3,2),epLaterText(2,2)].join('|')") === "The line comes back later, at longer gaps.|The lines come back later, at longer gaps.|The other lines come back later, at longer gaps.|The other line comes back later, at longer gaps.|", "the later text names the lines exactly: one, all, the other lines, the other line, or none");
  W.eval(`S.ja.eplines={l3:${JSON.stringify(seed("l3"))}};save();epStart()`);
  click("Continue"); click("Continue"); click("Show it again tomorrow");
  check(M().includes("1 line comes back tomorrow.") && !M().includes("back later"), "when every line comes back tomorrow, the summary does not mention other lines");
  W.eval("window.__st=0;window.__v={rec:{recording:true,mr:{stop(){window.__st=1;}},url:null}};epStopRec(window.__v)");
  check(W.eval("window.__st")===1 && W.eval("window.__v.rec")===null, "leaving the Say step stops a running recording");
  W.eval("window.__w={phase:'say',rec:null};view=window.__w;window.__tok=(epStopRec(window.__w),window.__w.recTok)");
  check(W.eval("epRecLive(window.__w,window.__tok)")===true, "a recording that is still on the Say step may start");
  W.eval("epGo(window.__w,'see')");
  check(W.eval("epRecLive(window.__w,window.__tok)")===false, "a recording whose permission prompt was answered after leaving the Say step is closed at once");
  // Close button and exit panel of a session
  const hdBtn = n => d.querySelector(`#hd button[aria-label="${n}"]`);
  const bbarBack = () => d.querySelector("#bbar .btn.sec");
  const panel = () => d.querySelector("#main .confirm");
  const hasExit = step => check(!!hdBtn("Exit") && !hdBtn("Back"), step + ": the top bar has Exit and no Back arrow");
  const EP_TEXT = "Lines you already graded are saved. The other lines stay ready for your next session.";
  W.eval(`S.ja.eplines={x1:${JSON.stringify(seed("x1", { heard: "いち。" }))},x2:${JSON.stringify(seed("x2", { heard: "に。" }))}};save();epStart()`);
  hasExit("Hear");
  bbarBack().click();
  check(!!panel() && W.eval("view.s") === "eps", "bottom Back on Hear opens the exit panel");
  check(M().includes("Exit now? " + EP_TEXT) && !M().includes("in this lesson"), "the panel shows the Episode lines text, not the lesson text");
  click("Stay");
  check(!panel() && W.eval("view.s") === "eps" && W.eval("view.k") === 0 && W.eval("view.phase") === "hear", "Stay returns to the same line and step");
  click("Continue"); hasExit("Say");
  click("Continue"); hasExit("See");
  hdBtn("Exit").click();
  check(!!panel() && W.eval("view.s") === "eps" && M().includes(EP_TEXT), "Exit on See opens the panel and keeps the session");
  click("Stay");
  check(!panel() && W.eval("view.k") === 0 && W.eval("view.phase") === "see", "Stay on See returns to the same line and step");
  click("I understood it");
  const graded = W.eval("view.items[0]");
  click("Continue");
  W.eval("window.__stop=0;window.__abort=0;view.rec={recording:true,mr:{stop(){window.__stop++;}},url:null};view.sr={abort(){window.__abort++;}}");
  hdBtn("Exit").click();
  check(!!panel() && W.eval("view.s") === "eps" && W.eval("window.__stop") === 0, "Exit on Say opens the panel; the recording is not stopped yet");
  click("Exit now");
  check(W.eval("window.__stop") === 1 && W.eval("window.__abort") === 1, "Exit now stops the recording and speech recognition");
  check(W.eval("view.s") === "eplist" && !panel(), "Exit now opens the Episode lines list");
  check(W.eval(`S.ja.eplines["${graded}"].b`) === 1 && W.eval(`S.ja.eplines["${graded}"].op`) === "rev", "the line graded before the exit stays graded");
  W.eval(`S.ja.eplines={x3:${JSON.stringify(seed("x3"))}};save();epStart()`);
  click("Continue"); click("Continue"); click("I understood it");
  hasExit("Summary");
  check(bbarBack().disabled && d.getElementById("nextbtn").textContent === "Back to Listen", "the summary keeps Back off and Back to Listen");
  hdBtn("Exit").click();
  check(!!panel() && W.eval("view.s") === "eps" && M().includes("Exit now? Every line you graded is saved."), "Exit on the summary opens the panel with the summary text");
  click("Exit now");
  check(W.eval("view.s") === "eplist", "Exit now on the summary opens the Episode lines list");
  W.eval("S.ja.eplines={};save();epStart()");
  check(M().includes("No lines are ready") && !!hdBtn("Back") && !hdBtn("Exit"), "the screen without ready lines keeps its Back arrow");
  // normalize drops broken lines
  W.eval(`S.ja.eplines.bad={id:"bad"};S.ja.eplines.ok2=${JSON.stringify(seed("ok2", { lp: -1 }))};S=normalize(JSON.parse(JSON.stringify(S)))`);
  check(!W.eval("'bad' in S.ja.eplines") && W.eval("!('lp' in S.ja.eplines.ok2)"), "normalize() removes a line without text and a wrong lapse count");

  // 2. With a database: capture is sent, runner columns come back, review keeps them, a second device sees the line, delete removes it.
  const store = {}; mockDB(store, null); store.tables.content = buildRows(loadContent(), "v-test");
  const user = { id: "user-ep", email: "ep@example.com" };
  const a = makeDom({ db: mockDB(store, user), failures }); await ready(a); await wait(100);
  const A = tools(a, failures); A.lang("ja"); A.click("Skip and start");
  A.W.eval("openEpCapture();view.text='食べてる?';view.spk='Anya';epSave(view)");
  await wait(2300);
  const T = store.tables;
  let row = T.user_lines.find(r => r.user_id === "user-ep");
  check(row && row.state === "to do" && row.heard === "食べてる?" && row.speaker === "Anya" && !("line" in row), "the captured line is sent with the app's columns only");
  check(A.W.eval("Object.values(S.ja.eplines)[0].op") === undefined, "the line has no unsent change after the push");
  // the renhome runner processes it
  Object.assign(row, { state: "done", line: "食べてる|tabeteru|to eat / ?", level_tag: "child", level_note: "Listen only: adults do not say it this way", new_words: ["食べる"], note: null, updated_at: new Date().toISOString() });
  await A.W.eval("dbPullLines()");
  const id = A.W.eval("Object.keys(S.ja.eplines)[0]");
  check(A.W.eval(`S.ja.eplines["${id}"].state`) === "done" && A.W.eval(`S.ja.eplines["${id}"].tag`) === "child", "the runner's result comes back to the phone");
  A.W.eval(`S.ja.eplines["${id}"].u=1;epGrade(S.ja.eplines["${id}"],true)`); check(A.W.eval(`S.ja.eplines["${id}"].u`)>1, "grading a line updates its change time"); await wait(2300);
  row = T.user_lines.find(r => r.id === id);
  check(row.box === 1 && row.line === "食べてる|tabeteru|to eat / ?" && row.state === "done", "a review updates the box and keeps the runner's columns");
  const b = makeDom({ db: mockDB(store, user), failures }); await ready(b); await wait(400);
  const B = tools(b, failures);
  check(B.W.eval(`S.ja.eplines["${id}"]&&S.ja.eplines["${id}"].b`) === 1, "a second device gets the line with its review box");
  B.W.eval(`epDelete("${id}")`); await wait(2300);
  check(!T.user_lines.some(r => r.id === id) && !B.W.eval(`"${id}" in S.ja.eplines`), "deleting a line removes it from the database and the phone");

  B.W.eval(`epDb.msg="Could not sync lines: test. They are kept on this phone.";openEpList();epDelete("gone")`);
  B.W.eval(`S.ja.eplines.n1=${JSON.stringify(seed("n1"))};S.ja.eplines.n1.op="new";save()`); await B.W.eval("epPush()");
  check(B.W.eval("epDb.msg") === "" && !B.M().includes("Could not sync lines"), "a push that works removes an old Could not sync lines message");

  // 3. Speech recognition on the Say step belongs to its line.
  const recs = [];
  const sr = makeDom({ db: null, failures, setup(w) { w.SpeechRecognition = function () { this.aborted = false; this.start = () => {}; this.abort = () => { this.aborted = true; }; recs.push(this); }; } }); await ready(sr);
  const R = tools(sr, failures); R.lang("ja"); if (R.M().includes("Skip and start")) R.click("Skip and start");
  R.W.eval(`S.ja.eplines={s1:${JSON.stringify(seed("s1", { heard: "いち。" }))},s2:${JSON.stringify(seed("s2", { heard: "に。" }))}};save();epStart()`);
  R.click("Continue"); R.click("Check: show what the phone heard");
  const r1 = recs[recs.length - 1];
  R.click("Continue");
  check(r1.aborted && R.W.eval("view.sr") === null, "leaving the Say step stops speech recognition");
  R.click("I understood it"); R.click("Continue");
  r1.onresult({ results: [[{ transcript: "いち" }]] }); r1.onend();
  check(R.W.eval("view.heardTry") === "" && !R.M().includes("The phone heard") && !R.M().includes("No speech was heard"), "a late result from the first line does not appear on the next line");
  R.click("Check: show what the phone heard");
  const r2 = recs[recs.length - 1];
  r2.onresult({ results: [[{ transcript: "に" }]] });
  check(R.W.eval("view.heardTry") === "に" && R.M().includes("The phone heard"), "a result on the line's own Say step is shown");
  R.click("Check: show what the phone heard"); const r3 = recs[recs.length - 1]; R.click("Back");
  check(r3.aborted, "going back from the Say step to Hear it stops speech recognition");

  // 4. The table is not set up yet: words still sync, lines stay on the phone with a plain message.
  const store2 = {}; mockDB(store2, null); store2.tables.content = buildRows(loadContent(), "v-test"); delete store2.tables.user_lines;
  const c = makeDom({ db: mockDB(store2, { id: "user-old", email: "old@example.com" }), failures }); await ready(c); await wait(100);
  const Cc = tools(c, failures); Cc.lang("ja"); Cc.click("Skip and start");
  Cc.W.eval("openEpCapture();view.text='はい';epSave(view)"); await wait(2300);
  check(store2.tables.user_settings.some(r => r.user_id === "user-old"), "settings still sync when the lines table is missing");
  check(Cc.W.eval("epDb.off") === true && Cc.W.eval("Object.values(S.ja.eplines)[0].op") === "new", "the line stays on the phone with its change kept");
  Cc.W.eval("openEpList()");
  check(Cc.M().includes("not set up in the database yet") && Cc.M().includes("supabase.sql"), "the Episode lines screen says the table is not set up");

  if (failures.length) { console.error("\nEpisode lines test FAILED:\n- " + failures.join("\n- ")); process.exit(1); }
  console.log("Episode lines test OK.");
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
