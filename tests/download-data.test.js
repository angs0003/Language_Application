/* Settings card "Your data" (docs/features/download-my-data.md): file name, content, no sign-in data, nothing changed or sent, and the line after the tap.
   Run: node tests/download-data.test.js */
process.env.TZ = "Asia/Tokyo"; // not UTC, so that the date test fails when the file name uses the UTC date (GitHub runs in UTC)
const { mockDB, makeDom, wait, ready, tools } = require("./helpers");
const loadContent = require("../tools/load-content");
const { buildRows } = require("../js/content-rows");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };
(async () => {
  const user = { id: "user-id-1234", email: "learner@example.test" }, store = {};
  const db = mockDB(store, user);
  store.tables.content = buildRows(loadContent(), "v1");
  const dom = makeDom({ db, failures }); await ready(dom); await wait(300);
  const { d, W, M, click } = tools(dom, failures);
  // The browser parts that jsdom does not have: keep the file and the link that was clicked.
  W.eval(`window.made=[];window.clicked=[];window.revoked=0;window.sent=0;window.fetch=()=>{sent++;return Promise.reject(new Error("no network"));};navigator.sendBeacon=()=>{sent++;return true;};XMLHttpRequest.prototype.send=()=>{sent++;};URL.createObjectURL=b=>{made.push(b);return "blob:test";};URL.revokeObjectURL=()=>{revoked++;};
    HTMLAnchorElement.prototype.click=function(){clicked.push({href:this.href,name:this.download});};`);
  W.eval(`S.settings.size=10;
    S.zh.srs={"你好":{b:2,d:5,u:4}};S.ja.srs={"水":{b:3,d:9,u:8}};
    S.zh.saved=[{w:"茶",r:"chá",m:"tea"}];S.ja.saved=[{w:"山",r:"yama",m:"mountain"}];S.ja.kana={"あ":{b:1,d:0,u:1}};
    S.ja.eplines={a:{id:"a",heard:"いち",b:0,op:"new"},b:{id:"b",heard:"に",b:1},c:{id:"c",heard:"さん",b:1,op:"del"}};
    view={s:"settings"};render();`);
  const card = () => [...d.querySelectorAll("#main .card")].find(c => c.querySelector("h2") && c.querySelector("h2").textContent === "Your data");
  check(card() && card().querySelectorAll("button").length === 1 && card().querySelector("button").classList.contains("sec"), "Settings has the card Your data with one secondary button");
  check(!card().querySelector('[role="status"]'), "no result line before the tap");

  const state = W.eval("JSON.stringify(S)"), stored = W.eval("localStorage.getItem(KEY)"), tables = JSON.stringify(store.tables);
  W.eval("window.dbCalls=0;{const f=DB.from;DB.from=t=>{dbCalls++;return f(t);};}");
  click("Download my data");
  check(W.eval("made.length") === 1 && W.eval("clicked.length") === 1, "one tap makes one file");
  check(W.eval("clicked[0].href") === "blob:test", "the link points to the file");
  const now = new Date(), two = n => String(n).padStart(2, "0"), name = `language-steps-data-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`;
  check(W.eval("clicked[0].name") === name, "file name with the date on the device: " + name);
  check(card().querySelector('[role="status"]').textContent === `The file ${name} was made.`, "the line after the tap says that the file was made");

  const text = await new Promise(res => { const r = new W.FileReader(); r.onload = () => res(r.result); r.readAsText(W.eval("made[0]")); });
  const file = JSON.parse(text), p = file.progress, S = JSON.parse(state);
  const want = JSON.parse(state); delete want.ja.eplines.c; delete want.ja.eplines.a.op;
  check(JSON.stringify(p) === JSON.stringify(want), "the file has every field of the state, without deleted lines and sync marks");
  check(p.settings.size === 10 && p.zh.srs["你好"].b === 2 && p.ja.srs["水"].b === 3 && p.zh.saved[0].w === "茶" && p.ja.saved[0].w === "山" && p.ja.kana["あ"].b === 1, "settings, both languages, saved words and kana are in the file");
  check(Object.keys(p.ja.eplines).join() === "a,b" && S.ja.eplines.c, "episode lines are in the file; a deleted line is not");
  check(W.eval("dbUser&&dbUser.email") === user.email, "the test is signed in");
  check(!text.includes(user.email) && !text.includes(user.id) && !/access_token|refresh_token|"email"|user_id/.test(text), "no sign-in data in the file");

  await wait(1700); // longer than the delay of the database sync (1.5 s)
  check(W.eval("JSON.stringify(S)") === state && W.eval("localStorage.getItem(KEY)") === stored, "the progress on the device did not change");
  check(W.eval("revoked") === 0, "the file stays available after the tap (Safari asks first)");
  check(W.eval("sent") === 0, "no network request");
  check(W.eval("dbCalls") === 0 && JSON.stringify(store.tables) === tables, "nothing was sent to the database");

  check(new Date(2027, 0, 5, 0, 1).toISOString().startsWith("2027-01-04"), "the test runs in a time zone where the local date and the UTC date differ");
  // The date is the one on the device, not the UTC date: one minute after midnight and one minute before midnight, local time.
  check(W.eval("dataFile(new Date(2027,0,5,0,1)).name") === "language-steps-data-2027-01-05.json" && W.eval("dataFile(new Date(2027,0,5,23,59)).name") === "language-steps-data-2027-01-05.json", "local date with two digits for month and day");

  // The file cannot be made.
  W.eval('URL.createObjectURL=()=>{throw new Error("blocked");};');
  click("Download my data");
  check(card().querySelector('[role="status"]').textContent === "The file was not made. Your progress was not changed.", "the line says that the file was not made");
  check(d.querySelectorAll('#main [role="status"]').length === 1, "one line only");
  W.eval("goHome();view={s:'settings'};render()");
  check(!M().includes("The file was not made"), "the line is gone when Settings is opened again");

  if (failures.length) { console.error("FAILED:\n- " + failures.join("\n- ")); process.exit(1); }
  console.log("Download data test passed."); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
