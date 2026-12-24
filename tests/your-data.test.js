/* Settings > Your data (docs/features/your-data.md): the content and the name of the file, no sign-in data, nothing changed or sent,
   and the line of text after the tap. Run: node tests/your-data.test.js */
process.env.TZ = "Asia/Tokyo"; // a time zone ahead of UTC, so that a file name with the UTC date fails the test
const { mockDB, makeDom, wait, ready, tools } = require("./helpers");
const loadContent = require("../tools/load-content");
const { buildRows } = require("../js/content-rows");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };
(async () => {
  const user = { id: "user-secret-id", email: "learner@example.com" }, store = {};
  mockDB(store, null); store.tables.content = buildRows(loadContent(), "v-test");
  const dom = makeDom({ db: mockDB(store, user), failures }); await ready(dom); await wait(100);
  const { d, W, M, click } = tools(dom, failures);
  const card = () => [...d.querySelectorAll("#main .card")].find(c => c.querySelector("h2") && c.querySelector("h2").textContent === "Your data");
  W.eval(`
    S.ja.placed=S.zh.placed=true;S.settings.size=10;S.settings.furi="always";
    S.zh.srs["你好"]={b:2,d:5,u:4,lp:1};S.ja.srs["ねこ"]={b:3,d:9,u:8};S.ja.kana["あ"]={b:1,d:2,u:1};S.ja.kanji["日"]={b:1,d:2,u:1};
    S.zh.saved=[{w:"猫",r:"māo",m:"cat",s:"",src:"",b:0,d:0,t:1,u:1}];S.ja.saved=[{w:"いぬ",r:"inu",m:"dog",s:"",src:"",b:0,d:0,t:1,u:1}];
    S.ja.eplines={kept:{id:"kept",heard:"いくよ",state:"to do",op:"new"},gone:{id:"gone",heard:"けした",state:"done",op:"del"}};
    view={s:"settings"};render();`);
  check(!!card() && card().querySelectorAll("button").length === 1, "Settings has the card Your data with one button");
  check(card().querySelector("button").className.includes("sec"), "the button is a secondary button");
  check(!card().querySelector("[role=status]"), "no line of text before the tap");

  await wait(1700); // let an earlier save() reach the simulated database, so that a later change can only come from the tap
  const state = () => W.eval("JSON.stringify(S)"), device = () => JSON.stringify({ ...W.localStorage }), tables = () => JSON.stringify(store.tables);
  const before = [state(), device(), tables()];

  // The browser cannot make the file (jsdom has no URL.createObjectURL): the line says so.
  click("Download my data");
  check(card().querySelector("[role=status]").textContent === "The file was not made. Your progress was not changed.", "a failure is reported in one line");

  W.eval(`window.made=[];window.clicked=[];
    URL.createObjectURL=b=>{made.push(b);return "blob:test";};URL.revokeObjectURL=()=>{};
    HTMLAnchorElement.prototype.click=function(){clicked.push([this.href,this.download]);};`);
  check(state() === before[0], "a failed tap does not change the progress");
  click("Download my data");
  check(W.eval("made.length===1&&clicked.length===1&&clicked[0][0]==='blob:test'"), "one tap makes one file");
  const text = await new Promise(res => { const r = new W.FileReader(); r.onload = () => res(r.result); r.readAsText(W.eval("made[0]")); });
  const file = JSON.parse(text), p = file.progress, name = W.eval("clicked[0][1]");
  check(/^language-steps-data-\d{4}-\d\d-\d\d\.json$/.test(name) && name === W.eval("dataFileName(new Date())"), "file name has the date of today");
  check(W.eval("dataFileName(new Date(2027,0,5,0,1))") === "language-steps-data-2027-01-05.json" && W.eval("dataFileName(new Date(2027,0,5,23,59))") === "language-steps-data-2027-01-05.json", "the date is the date on the device, with two digits for month and day");
  check(card().querySelector("[role=status]").textContent === "The file was made: " + name, "the line of text says that the file was made");

  const expected = JSON.parse(before[0]); delete expected.ja.eplines.gone;
  check(JSON.stringify(p) === JSON.stringify(expected), "the file holds the whole state, without the deleted episode line");
  check(p.settings.size === 10 && p.zh.srs["你好"].b === 2 && p.ja.srs["ねこ"].b === 3 && p.ja.kana["あ"] && p.ja.kanji["日"], "both languages and the settings are in the file");
  check(p.zh.saved[0].w === "猫" && p.ja.saved[0].w === "いぬ" && p.ja.eplines.kept.heard === "いくよ", "saved words and episode lines are in the file");
  check(M().includes(user.email) && !text.includes(user.email) && !text.includes(user.id), "the email address and the user ID are not in the file");

  await wait(1700); // longer than the delay of dbQueue
  check(state() === before[0], "the progress is not changed");
  check(device() === before[1], "the storage of the device is not changed");
  check(tables() === before[2], "nothing is sent to the database");
  W.eval("goHome();view={s:'settings'};render()");
  check(!card().querySelector("[role=status]"), "the line is gone when Settings is opened again");

  if (failures.length) { console.error("FAILED:\n" + failures.join("\n")); process.exit(1); }
  console.log("Your data test passed"); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
