/* Exit panel: the panel shows only text, the bottom bar holds Stay and Exit now. Run: node tests/exit-panel.test.js */
const { makeDom, wait, ready, tools } = require("./helpers");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };
(async () => {
  const dom = makeDom({ db: null, failures }); await ready(dom);
  const { d, W, M, click, lang } = tools(dom, failures);
  lang("ja"); click("Skip and start");
  const panel = () => d.querySelector("#main .confirm");
  const bar = () => [...d.querySelectorAll("#bbar button")];
  const nb = () => d.getElementById("nextbtn");
  const openPanel = () => d.querySelector('#hd button[aria-label="Exit"]').click();
  const place = () => W.eval("JSON.stringify([view.s,view.step,view.i,view.k,view.phase,view.mode])");
  const checkOpen = label => {
    check(!!panel() && M().includes("Exit now?"), label + ": the panel is open");
    check(bar().map(b => b.textContent.trim()).join("|") === "Stay|Exit now" && bar().every(b => !b.disabled), label + ": the bottom bar holds exactly Stay and Exit now, both enabled");
    check(bar()[0].classList.contains("sec") && nb() === bar()[1] && nb().classList.contains("pri") && !nb().classList.contains("okbtn"), label + ": Stay is secondary, Exit now is primary and not green");
    check(d.querySelectorAll(".btn.pri").length === 1, label + ": exactly one primary button on the page");
    check(!panel().querySelector("button"), label + ": the panel has no button");
  };
  const words = "const t=themes('ja')[0];";
  const screens = [
    ["Lesson", `S.ja.resume=null;{${words}startLesson(t.words.slice(0,5),t.title,false,true);view.i=1;render();}`, "home"],
    ["Review", `{${words}startReview(t.words.slice(0,5));}`, "home"],
    ["Test", "startTest(0)", "home"],
    ["Placement quiz", "startPlacement()", "home"],
    ["Trip practice", "openTrip(0);startTripPractice(view)", "trip"],
    ["Casual quiz", "CASUAL.ja.length=0;CASUAL.ja.push({t:'T',e:'E.',p:[['私|watashi|I / 。 = I.','俺|ore|I / 。 = I.','a friend']]});openCasual(0);startCasualQuiz(view)", "home"],
    ["Episode lines session", "S.ja.eplines={x1:{id:'x1',show:'S',ep:'1',spk:'A',heard:'いち。',line:'いち|ichi|one / 。 = One.',tag:'polite',tnote:'',state:'done',note:null,nw:[],b:0,d:0,lp:0,at:1,u:1}};save();epStart()", "eplist"]
  ];
  for (const [label, open, after] of screens) {
    W.eval("goHome()"); W.eval(open); await wait(30);
    const before = place(), main = M(), prim = nb().textContent;
    openPanel(); checkOpen(label);
    click("Stay");
    check(!panel() && place() === before && M() === main && nb().textContent === prim && bar()[0].textContent === "Back", label + ": Stay closes the panel on the same item and the bottom bar is as before");
    openPanel(); click("Exit now");
    check(W.eval("view.s") === after && !panel() && (label !== "Trip practice" || W.eval("view.mode") === "read"), label + ": Exit now runs the exit of the screen");
  }

  // --- After a correct answer (green Continue) ---
  W.eval(`goHome();{${words}startReview(t.words.slice(0,5));}`);
  W.eval("view.q=view.qs[0]=mkQ('meaning',view.qs[0].word,'ja');render();solve(view.q)"); click("Check answer");
  check(nb().classList.contains("okbtn"), "a correct answer makes Continue green");
  openPanel(); checkOpen("Review after a correct answer");
  click("Stay");
  check(nb().classList.contains("okbtn") && nb().textContent === "Continue" && !!d.querySelector("#fbp .fb.ok"), "Stay keeps the feedback and the green Continue");

  // --- Typed answer: typing while the panel is open cannot disable Exit now ---
  W.eval(`goHome();{${words}startReview(t.words.slice(0,5));}view.qs[0]=mkRecall(view.qs[0].word,'ja');render()`);
  openPanel();
  check(d.getElementById("tin").readOnly && !nb().disabled, "the answer field is read-only while the panel is open");
  click("Stay");
  check(!d.getElementById("tin").readOnly && nb().disabled && nb().textContent === "Check answer", "after Stay the answer field and Check answer work as before");

  failures.forEach(f => console.log("FAIL:", f));
  console.log(failures.length ? failures.length + " failure(s)." : "Exit panel test OK.");
  process.exit(failures.length ? 1 : 0);
})().catch(e => { console.log("FAIL:", e.stack); process.exit(1); });
