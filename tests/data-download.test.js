/* Data download (docs/features/data-download.md): the card "Your data" in Settings, the file name, the content of the file,
   no sign-in data, no change to progress, no request to the database, and the failure message. Run: node tests/data-download.test.js */
const { mockDB, makeDom, wait, ready, tools } = require("./helpers");
const loadContent = require("../tools/load-content");
const { buildRows } = require("../js/content-rows");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };
const EMAIL = "secret-person@example.com", UID = "user-secret-1", TOKEN = "secret-token-1";
(async () => {
  const store = {}; mockDB(store, null); store.tables.content = buildRows(loadContent(), "v-test");
  const user = { id: UID, email: EMAIL, access_token: TOKEN };
  const db = mockDB(store, user), from = db.from; let calls = 0; db.from = t => { calls++; return from(t); };
  const dom = makeDom({ db, failures }); await ready(dom); await wait(100);
  const { d, W, M, click } = tools(dom, failures);
  // Supabase keeps its session in localStorage under a key of its own
  W.localStorage.setItem("sb-db-auth-token", JSON.stringify(user));
  // jsdom has no object URLs and no downloads: the test keeps the Blob and the clicked link
  W.eval(`window.__f=[];URL.createObjectURL=b=>{window.__blob=b;return "blob:test";};URL.revokeObjectURL=()=>{};
    HTMLAnchorElement.prototype.click=function(){window.__f.push({name:this.download,href:this.href});};`);
  W.eval(`S.zh.placed=true;S.ja.placed=true;S.settings.size=10;S.settings.furi="always";
    S.zh.srs["你好"]={b:2,d:5,u:6,lp:1};S.ja.srs["水"]={b:3,d:7,u:8};S.ja.kana["あ"]={b:1,d:1,u:1};
    S.zh.saved=[{w:"茶",r:"chá",m:"tea",s:"",src:"story",b:0,d:0,t:1,u:1}];S.ja.saved=[{w:"犬",r:"inu",m:"dog",s:"",src:"story",b:0,d:0,t:1,u:1}];
    S.zh.chRead=[0,2];S.ja.tripDone={a:true};
    S.ja.eplines={l1:{id:"l1",show:"Spy x Family",heard:"ちちは",state:"done",u:1},l2:{id:"l2",heard:"けした",state:"done",op:"del",u:1}};save();`);
  await wait(2300);
  W.eval(`S.ja.eplines.l2={id:"l2",heard:"けした",state:"done",op:"del",u:1};view={s:"settings"};render()`);
  check(!M().includes("was made on this device"), "no message before the tap");
  const btn = [...d.querySelectorAll("#main button")].filter(b => b.textContent.trim() === "Download my data");
  check(btn.length === 1 && btn[0].classList.contains("sec"), "Settings has one secondary button Download my data");
  check(btn[0].closest(".card").querySelector("h2").textContent === "Your data" && btn[0].closest(".card").querySelectorAll("button").length === 1, "the button is the only button of the card Your data");
  const S0 = W.eval("JSON.stringify(S)"), L0 = JSON.stringify({ ...W.localStorage }), T0 = JSON.stringify(store.tables), c0 = calls;
  click("Download my data");
  const files = JSON.parse(W.eval("JSON.stringify(window.__f)"));
  const t = new Date(), name = `language-steps-data-${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}.json`;
  check(files.length === 1 && files[0].name === name && files[0].href === "blob:test", "one tap makes one file with today's date in its name");
  check(W.eval("dataFileName(new Date(2027,0,5,0,30))") === "language-steps-data-2027-01-05.json" && W.eval("dataFileName(new Date(2027,0,5,23,30))") === "language-steps-data-2027-01-05.json", "the date is the local date, with two digits for month and day");
  const text = await new Promise((res, rej) => { const r = new W.FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(W.eval("window.__blob")); });
  const f = JSON.parse(text), s0 = JSON.parse(S0);
  delete s0.ja.eplines.l2;
  check(JSON.stringify(f.progress) === JSON.stringify(s0), "the file holds the whole progress state of both languages, without the deleted line");
  check(f.progress.zh.srs["你好"].b === 2 && f.progress.ja.srs["水"].b === 3 && f.progress.settings.size === 10 && f.progress.zh.saved[0].w === "茶" && f.progress.ja.saved[0].w === "犬" && f.progress.ja.eplines.l1.heard === "ちちは", "words, settings, saved words and episode lines are in the file");
  check(![EMAIL, UID, TOKEN].some(x => text.includes(x)), "no email address, user ID or sign-in token in the file");
  check(d.querySelectorAll("#main [role=status]").length === 1 && d.querySelector("#main [role=status]").textContent === `The file ${name} was made on this device.`, "one line says that the file was made");
  await wait(1800); // longer than the 1.5 s delay of the progress sync
  check(W.eval("JSON.stringify(S)") === S0 && JSON.stringify({ ...W.localStorage }) === L0, "progress and device storage are unchanged");
  check(calls === c0 && JSON.stringify(store.tables) === T0, "no request to the database");
  check(!d.querySelector("a[download]"), "the temporary link is removed");
  W.eval(`URL.createObjectURL=()=>{throw new Error("blocked");}`);
  click("Download my data");
  check(d.querySelector("#main [role=status]").textContent === "The file could not be made on this device." && !M().includes("was made on this device"), "a failure is shown in one line");
  if (failures.length) { console.error("\nData download test FAILED:\n- " + failures.join("\n- ")); process.exit(1); }
  console.log("Data download test OK.");
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
