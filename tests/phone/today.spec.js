/* Phone and tablet tests of the one-page start screen (js/today-screen.js): a phone, an 8.8 inch tablet upright and sideways.
   The size of the Playwright project is replaced by these sizes, so the tests run once, in the first project.
   Checks: nothing cut off, no sideways scrolling, main buttons in the bottom 60% of the screen, touch targets, offline reload, speed. */
const { test, expect } = require("@playwright/test");
const http = require("http"), fs = require("fs"), path = require("path");

const SIZES = { "phone 393 x 659": { width: 393, height: 659 }, "tablet upright 800 x 1280": { width: 800, height: 1280 }, "tablet sideways 1280 x 800": { width: 1280, height: 800 }, "sideways phone 852 x 393": { width: 852, height: 393 } };
const SLOW = process.env.CI ? 3 : 1.5; // shared test machines are slower than the phone limits: 1.5 s for the first screen, 100 ms for a tap

test.beforeEach(({}, info) => { test.skip(info.project.name !== "iPhone 15 Pro" && info.project.name !== "iPhone 15 Pro (WebKit)", "the sizes are set in the test: one project is enough"); });

async function open(page, lang) {
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/config.js", r => r.fulfill({ contentType: "text/javascript", body: "window.LS_CONFIG={};" }));
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.goto("/");
  await page.locator(".tdnow").waitFor();
  if (lang) await page.evaluate(l => { if (S.lang !== l) setLang(l); }, lang);
  return errors;
}
/* The current item and the bar: inside the screen, main buttons low, targets 44 px. */
async function checkList(page, where, size) {
  const r = await page.evaluate(([w, h]) => {
    const vis = e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== "hidden"; };
    const box = e => e.getBoundingClientRect(), bar = box(document.getElementById("bbarw")), now = box(document.querySelector(".tdnow"));
    const main = [...document.querySelectorAll(".tdnow .btn.pri, .tdnow .tdopt, .tdnow .btn.link, .tdnow .tdrow .btn, .tdfin .btn")].filter(vis);
    return {
      wide: document.documentElement.scrollWidth - w,
      nowTop: now.top, nowBottom: now.bottom, nowLeft: now.left, nowRight: now.right, barTop: bar.top, barBottom: bar.bottom,
      high: main.filter(e => box(e).top < h * 0.4).map(e => e.textContent), under: main.filter(e => box(e).bottom > bar.top + 1).map(e => e.textContent),
      small: [...document.querySelectorAll("button")].filter(vis).filter(e => box(e).width < 43.5 || box(e).height < 43.5).map(e => e.className + " " + e.textContent.slice(0, 20)),
      cut: [...document.querySelectorAll(".td *")].filter(vis).filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== "visible").map(e => e.className),
      outside: [...document.querySelectorAll(".td button, .td p, .td h2, .td li")].filter(vis).filter(e => box(e).left < -1 || box(e).right > w + 1).map(e => e.className),
      pri: [...document.querySelectorAll(".btn.pri")].filter(vis).length
    };
  }, [size.width, size.height]);
  expect(r.wide, `${where}: sideways scrolling`).toBeLessThanOrEqual(1);
  expect(r.nowLeft, `${where}: current item cut at the left`).toBeGreaterThanOrEqual(0);
  expect(r.nowRight, `${where}: current item cut at the right`).toBeLessThanOrEqual(size.width);
  expect(r.nowBottom, `${where}: current item is under the bar`).toBeLessThanOrEqual(r.barTop + 1);
  expect(r.barTop - r.nowBottom, `${where}: the current item sits directly above the bar`).toBeLessThanOrEqual(24);
  expect(Math.round(r.barBottom), `${where}: the bar is at the bottom`).toBe(size.height);
  if (size.height >= 560) {
    expect(r.nowTop, `${where}: the current item starts above the screen`).toBeGreaterThanOrEqual(0);
    expect(r.high, `${where}: main buttons above the bottom 60% of the screen`).toEqual([]);
  }
  expect(r.under, `${where}: buttons under the bar`).toEqual([]);
  expect(r.small, `${where}: touch targets under 44 px`).toEqual([]);
  expect(r.cut.concat(r.outside), `${where}: cut off content`).toEqual([]);
  expect(r.pri, `${where}: primary buttons`).toBeLessThanOrEqual(1);
}
const step = page => page.evaluate(() => {
  const s = tdState(S.lang); if (s.done) return false;
  const it = tdItems(S.lang)[s.next]; tdAnswer(S.lang, s.next, it.type === "learn" ? "seen" : s.next % 3 ? true : false); render(); return true;
});

for (const [name, size] of Object.entries(SIZES)) {
  for (const lang of ["ja", "zh"]) {
    test(`${lang} today list, ${name}: every item of a list`, async ({ page }) => {
      await page.setViewportSize(size);
      const errors = await open(page, lang);
      let n = 0;
      do { await checkList(page, `${lang} ${name} item ${n + 1}`, size); n++; } while (n < 40 && await step(page));
      await checkList(page, `${lang} ${name} finished`, size);
      await expect(page.locator(".tdfin")).toContainText("Today’s list is finished");
      await page.locator(".tdmenub").click();
      await expect(page.locator("#sheet .lrow")).toHaveCount(5);
      await page.locator("#sheet .tdclose").scrollIntoViewIfNeeded();
      await expect(page.locator("#sheet .tdclose")).toBeInViewport();
      expect(errors, "script errors").toEqual([]);
    });
  }
}

/* The longest phrases as options: nothing is pushed off the screen on the phone or the tablet. */
for (const lang of ["ja", "zh"]) {
  test(`${lang} today list: longest phrases as options on a phone`, async ({ page }) => {
    const size = SIZES["phone 393 x 659"];
    await page.setViewportSize(size);
    const errors = await open(page, lang);
    await page.evaluate(() => {
      const long = [...tdPhrases(S.lang).say.keys()].sort((a, b) => b.length - a.length)[0];
      S[S.lang].today = { d: tdDate(), n: 1, items: [{ k: "phr", key: long, type: "say", s: 1 }], ans: [], u: 1 }; view = { s: "today" }; render();
    });
    await checkList(page, `${lang} longest phrase`, size);
    expect(errors, "script errors").toEqual([]);
  });
}

test("today list: tablet layout", async ({ page }) => {
  await page.setViewportSize(SIZES["tablet sideways 1280 x 800"]);
  const errors = await open(page, "ja");
  for (let k = 0; k < 4; k++) await step(page);
  const cols = () => page.evaluate(() => [".td-list", ".td-now", ".td-detail"].map(s => { const b = document.querySelector(s).getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), bottom: Math.round(b.bottom) }; }));
  let [list, now, detail] = await cols();
  expect(list.x < now.x && now.x < detail.x, "sideways: list, current item, details").toBe(true);
  await expect(page.locator(".td-detail")).toContainText("Words of");
  await page.setViewportSize(SIZES["tablet upright 800 x 1280"]);
  [list, now, detail] = await cols();
  expect(list.x < detail.x && list.bottom <= now.y && detail.bottom <= now.y, "upright: list and details above the current item").toBe(true);
  await page.setViewportSize(SIZES["sideways phone 852 x 393"]);
  await expect(page.locator(".td-detail"), "a sideways phone has the phone layout").toBeHidden();
  expect(errors, "script errors").toEqual([]);
});

test("today list: words can be tapped, and System Back", async ({ page }) => {
  await page.setViewportSize(SIZES["phone 393 x 659"]);
  const errors = await open(page, "ja");
  await page.locator(".tdnow .tk:not(.pu)").first().click();
  await expect(page.locator("#callout")).toBeVisible();
  await page.keyboard.press("Escape");
  const where = () => page.evaluate(() => view.s + (view.tdMenu ? ":menu" : ""));
  await page.locator(".tdmenub").click();
  await page.goBack(); await expect.poll(where, "Back closes the menu").toBe("today");
  await page.locator(".tdmenub").click();
  await page.locator("#sheet .lrow", { hasText: "Travel" }).click();
  await expect(page.locator(".tabb[aria-current=page]")).toHaveText(/Travel/);
  await page.goBack(); await expect.poll(where, "Back on a tab screen returns to the list").toBe("today");
  await page.locator(".tdmenub").click();
  await page.locator("#sheet .lrow", { hasText: "Learn" }).click();
  await page.locator("#tabs button", { hasText: "Today’s list" }).click();
  await expect.poll(where).toBe("today");
  await page.goBack(); await expect.poll(() => page.url(), "Back on the list leaves the app").toBe("about:blank");
  expect(errors, "script errors").toEqual([]);
});

test("today list: the tabs are shown when js/today.js does not load", async ({ page }) => {
  await page.route("**/js/today.js", r => r.abort());
  await page.route("**/config.js", r => r.fulfill({ contentType: "text/javascript", body: "window.LS_CONFIG={};" }));
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.goto("/");
  await expect(page.locator(".tabb")).toHaveCount(4);
  await expect(page.locator("#main")).toContainText("Today’s list could not be loaded. The tabs are shown instead.");
});

/* Offline is made by stopping a server of its own, not with context.setOffline: WebKit does not let the service worker answer while setOffline is on. */
test("today list: offline reload", async ({ page }) => {
  await page.setViewportSize(SIZES["phone 393 x 659"]);
  const ROOT = path.join(__dirname, "..", ".."), TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png" };
  const server = http.createServer((req, res) => {
    const name = new URL(req.url, "http://x").pathname, f = path.join(ROOT, name === "/" ? "index.html" : name);
    if (name === "/config.js") { res.writeHead(200, { "Content-Type": "text/javascript" }); return res.end("window.LS_CONFIG={};"); } // no database
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  });
  await new Promise(done => server.listen(0, "localhost", done));
  const stop = () => new Promise(done => { server.close(done); server.closeAllConnections(); });
  try {
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator(".tdnow").waitFor();
    // The app registers the service worker only on https; the test registers it.
    await page.evaluate(async () => { await navigator.serviceWorker.register("sw.js"); await navigator.serviceWorker.ready; });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.reload(); await page.locator(".tdnow").waitFor(); // the content parts are saved now
    await page.locator(".tdnow .btn.pri").click();
    await page.waitForTimeout(500);
    await stop();
    await page.reload();
    await expect(page.locator(".tdnow")).toBeVisible();
    await expect(page.locator(".tdcount")).toHaveText("2 of 10");
    expect(errors, "script errors").toEqual([]);
  } finally { if (server.listening) await stop(); }
});

test("today list: time of the first screen and of a tap", async ({ page }) => {
  await page.setViewportSize(SIZES["phone 393 x 659"]);
  const t0 = Date.now();
  await open(page);
  const first = Date.now() - t0;
  const taps = [];
  for (let k = 0; k < 6; k++) {
    await page.waitForTimeout(400); // taps within 350 ms of an answer are ignored
    taps.push(await page.evaluate(() => {
      const b = document.querySelector(".tdnow .btn.pri, .tdnow .tdopt"), n = tdState(S.lang).answered, a = performance.now();
      b.click(); void document.body.offsetHeight;
      return { ms: performance.now() - a, used: tdState(S.lang).answered === n + 1 };
    }));
  }
  console.log(`first screen ${first} ms; taps ${taps.map(x => Math.round(x.ms)).join(", ")} ms`);
  expect(first, "first screen (ms)").toBeLessThanOrEqual(1500 * SLOW);
  expect(taps.every(x => x.used), "every tap answered an item").toBe(true);
  expect(Math.max(...taps.map(x => x.ms)), "slowest tap (ms)").toBeLessThanOrEqual(100 * SLOW);
});
