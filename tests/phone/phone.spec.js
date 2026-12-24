/* Phone tests: each tab screen in both languages, and the first lesson screen.
   Checks (CLAUDE.md section 3): no script errors, no sideways scrolling, at most one visible primary button,
   touch targets of at least 44 x 44 px. The app runs with bundled content (no database, no network).
   Touch targets that were already too small when this test was added are listed in touch-baseline.json:
   they are reported, not failed. Any new too-small target fails the test.
   After fixing old ones, refresh the list with: UPDATE_BASELINE=1 npx playwright test --workers=1 (one worker: the list is the union of both phones) */
const { test, expect } = require("@playwright/test");
const fs = require("fs"), path = require("path");
const BASE_FILE = path.join(__dirname, "touch-baseline.json");
const BASELINE = new Set(fs.existsSync(BASE_FILE) ? JSON.parse(fs.readFileSync(BASE_FILE, "utf8")) : []);
const found = new Set();

async function openApp(page, lang) {
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => { window.LS_HOME = "tabs"; }); // the list of today has its own tests (today.spec.js)
  await page.route("**/config.js", r => r.fulfill({ contentType: "text/javascript", body: "window.LS_CONFIG={};" }));
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort()); // fonts, CDN, YouTube: offline for stable results
  await page.goto("/");
  await page.waitForFunction(() => document.querySelectorAll(".tabb").length === 4);
  if (lang) await page.evaluate(l => { if (S.lang !== l) setLang(l); }, lang);
  return errors;
}

async function checkScreen(page, name, opts = {}) {
  const r = await page.evaluate(vw => {
    const vis = el => { const b = el.getBoundingClientRect(), s = getComputedStyle(el); return b.width > 0 && b.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
    const label = el => (el.getAttribute("aria-label") || el.textContent || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 40);
    const small = [...document.querySelectorAll("button, a[href], input, select, summary, [role=button]")]
      .filter(vis)
      .filter(el => { const b = el.getBoundingClientRect(); return b.width < 43.5 || b.height < 43.5; })
      .map(el => { const b = el.getBoundingClientRect(); return { key: el.classList.contains("tk") ? "button.tk" : `${el.tagName.toLowerCase()}.${[...el.classList].filter(c => !["on", "now", "spoken"].includes(c)).sort().join(".")}`, /* word buttons are one kind; temporary classes (a word being spoken, an open callout) are ignored */ label: el.classList.contains("tk") ? "(any word in a sentence)" : label(el), w: Math.round(b.width), h: Math.round(b.height) }; });
    return {
      overflow: document.documentElement.scrollWidth - vw,
      primaries: [...document.querySelectorAll(".btn.pri")].filter(vis).length,
      small
    };
  }, page.viewportSize().width); // the configured screen width: in phone emulation window.innerWidth grows with wide content, which hides sideways overflow
  expect(r.overflow, `${name}: the page scrolls sideways by ${r.overflow} px`).toBeLessThanOrEqual(1);
  expect(r.primaries, `${name}: more than ${opts.maxPrimary || 1} visible primary button(s)`).toBeLessThanOrEqual(opts.maxPrimary || 1);
  const fresh = [];
  for (const s of r.small) {
    const id = `${name} | ${s.key} | ${s.label}`; found.add(id);
    if (!BASELINE.has(id)) fresh.push(`${id} (${s.w} x ${s.h} px)`);
  }
  const known = r.small.length - fresh.length;
  if (known) console.log(`${name}: ${known} known touch target(s) under 44 px (see touch-baseline.json)`);
  if (!process.env.UPDATE_BASELINE) expect(fresh, `${name}: new touch targets under 44 x 44 px`).toEqual([]);
}

for (const lang of ["ja", "zh"]) {
  for (const tab of ["Learn", "Practise", "Listen", "Travel"]) {
    test(`${lang} ${tab} tab`, async ({ page }) => {
      const errors = await openApp(page, lang);
      await page.locator(".tabb", { hasText: tab }).click();
      await expect(page.locator("h1")).toBeVisible();
      await checkScreen(page, `${lang} ${tab}`);
      expect(errors, "script errors").toEqual([]);
    });
  }
  test(`${lang} Travel: Phrases to review and You say`, async ({ page }) => {
    const errors = await openApp(page, lang);
    await page.evaluate(() => realSet(S.lang, sentText(trip(S.lang, 0)._p.say[0].p), "repeat"));
    await page.locator(".tabb", { hasText: "Travel" }).click();
    await page.locator(".lrow", { hasText: "Phrases to review" }).click();
    await expect(page.locator("#main")).toContainText("Used in real life");
    await page.locator(".realit .lrow").first().click();
    await expect(page.locator(".realit .btn.sec")).toHaveCount(3);
    await checkScreen(page, `${lang} Phrases to review`);
    await page.evaluate(() => { openTrip(0); view.tt = "say"; render(); });
    await page.locator(".realb .btn.link").first().click();
    // The word tokens (button.tk) on this screen were already below 44 px before this feature: only the new controls are measured.
    const sizes = await page.evaluate(() => [...document.querySelectorAll(".realb button")].map(b => { const r = b.getBoundingClientRect(); return [r.width, r.height]; }));
    expect(sizes.length).toBeGreaterThanOrEqual(3);
    for (const [w, h] of sizes) { expect(w).toBeGreaterThanOrEqual(44); expect(h).toBeGreaterThanOrEqual(44); }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => [...document.querySelectorAll(".btn.pri")].length), "primary buttons").toBeLessThanOrEqual(1);
    expect(errors, "script errors").toEqual([]);
  });
  test(`${lang} Practise: Casual speech list, lesson and quiz`, async ({ page }) => {
    const errors = await openApp(page, lang);
    await page.evaluate(() => { CASUAL[S.lang].length = 0; CASUAL[S.lang].push({ t: "Fixture lesson", e: "Explanation.", p: [["私|watashi|I / 。 = I.", "俺|ore|I / 。 = I.", "a friend"], ["私|watashi|I / 。 = I.", "僕|boku|I / 。 = I.", "a friend"]] }); });
    await page.locator(".tabb", { hasText: "Practise" }).click();
    await page.locator(".lrow", { hasText: "Casual speech" }).click();
    await checkScreen(page, `${lang} Casual speech list`);
    await page.locator(".lrow", { hasText: "Fixture lesson" }).click();
    await expect(page.locator("#main")).toContainText("Casual (to a friend)");
    // Word tokens (button.tk) are already below 44 px on other screens (see touch-baseline.json): only the new controls are measured.
    const sizes = await page.evaluate(() => [...document.querySelectorAll("#main button:not(.tk), #bbar button")].map(b => { const r = b.getBoundingClientRect(); return [r.width, r.height]; }));
    expect(sizes.length).toBeGreaterThanOrEqual(5);
    for (const [w, h] of sizes) { expect(w).toBeGreaterThanOrEqual(44); expect(h).toBeGreaterThanOrEqual(44); }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.querySelectorAll(".btn.pri").length), "primary buttons").toBeLessThanOrEqual(1);
    await page.locator("#nextbtn").click();
    await expect(page.locator("#hd")).toContainText("Question 1 of 4");
    await checkScreen(page, `${lang} Casual speech quiz`);
    expect(errors, "script errors").toEqual([]);
  });
  // Word callout on every screen where words can be tapped (CLAUDE.md rule 10). Each screen is opened by an app function.
  const CALLOUT_SCREENS = {
    "lesson grammar": () => { const l = S.lang, t = themes(l)[0]; startLesson(t.words.slice(0, 5), t.title); view.step = 1; view.i = 0; render(); },
    "lesson sentences": () => { const l = S.lang, t = themes(l)[0]; startLesson(t.words.slice(0, 5), t.title); view.step = 2; view.i = 0; render(); },
    "lesson story": () => { const l = S.lang, t = themes(l)[0]; startLesson(t.words.slice(0, 5), t.title); view.step = 3; view.i = 0; render(); },
    "quiz feedback panel": () => { const l = S.lang, t = themes(l)[0]; startLesson(t.words.slice(0, 5), t.title); view.step = 4; const i = view.quiz.findIndex(q => ["build", "blank", "lbuild", "buildEn", "gram"].includes(q.type)); view.i = Math.max(i, 0); const q = view.quiz[view.i]; q.answered = true; q.correct = false; q.dk = false; render(); },
    "lesson new word example": () => { const l = S.lang, t = themes(l)[0]; startLesson(t.words.slice(0, 5), t.title); },
    "theme page": () => openTheme(0),
    "theme page word list": () => openTheme(0),
    "story reader": () => openChapter(0),
    "story player": () => openPlayer("story", 0),
    "podcast player": () => openPlayer("pod", 0),
    "travel conversation": () => openTrip(0)
  };
  for (const [name, open] of Object.entries(CALLOUT_SCREENS)) {
    test(`${lang} word callout: ${name}`, async ({ page }) => {
      const errors = await openApp(page, lang);
      await page.evaluate(l => { S[l].placed = true; }, lang);
      await page.evaluate("(" + open.toString() + ")()");
      const words = page.locator(name === "theme page word list" ? ".wordrow" : name === "lesson new word example" ? "#main .tk:not(.pu):visible" : ".tk:not(.pu):visible");
      expect(await words.count(), "tappable words on this screen").toBeGreaterThan(0);
      for (const pos of ["first", "last"]) {
        const w = words[pos]();
        await w.scrollIntoViewIfNeeded();
        await w.click();
        await expect(page.locator("#callout")).toBeVisible();
        const r = await page.evaluate(() => {
          const c = document.getElementById("callout"), b = c.getBoundingClientRect(), vw = innerWidth;
          const inPanel = !!document.querySelector(".tk.on, .wordrow.on").closest("#fbp");
          const bars = [...document.querySelectorAll(inPanel ? "#bbarw, #tabs" : "#bbarw, #tabs, #fbp")].filter(e => !e.hidden && e.getBoundingClientRect().height > 0).map(e => e.getBoundingClientRect().top);
          const mid = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2), onTop = !!mid && c.contains(mid);
          return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, vw, barTop: bars.length ? Math.min(...bars) : innerHeight, onTop, buttons: c.querySelectorAll("button").length, inPanel, position: getComputedStyle(c).position, overflow: document.documentElement.scrollWidth - vw };
        });
        expect(r.left, pos + ": left edge inside the screen").toBeGreaterThanOrEqual(0);
        expect(r.right, pos + ": right edge inside the screen").toBeLessThanOrEqual(r.vw);
        expect(r.top, pos + ": top inside the page").toBeGreaterThanOrEqual(0);
        expect(r.bottom, pos + ": not under the bottom bar").toBeLessThanOrEqual(r.barTop);
        expect(r.onTop, pos + ": the callout is not covered").toBe(true);
        expect(r.buttons, pos + ": the callout has no buttons").toBe(0);
        expect(r.overflow, pos + ": page scrolls sideways").toBeLessThanOrEqual(1);
        if (r.inPanel) expect(r.position, "a callout for a word in the fixed panel is fixed too").toBe("fixed");
        await page.keyboard.press("Escape");
        await expect(page.locator("#callout")).toHaveCount(0);
      }
      expect(errors, "script errors").toEqual([]);
    });
  }
  // Listen tab: the kind label (Podcast, Story, Video) must not overlap the character or icon of its tile
  test(`${lang} Listen tab tile labels`, async ({ page }) => {
    const errors = await openApp(page, lang);
    await page.evaluate(l => { S[l].placed = true; setTab("listen"); }, lang);
    const hits = await page.evaluate(() => [...document.querySelectorAll(".tart")].map(a => {
      const k = a.querySelector(".tkind").getBoundingClientRect(), g = document.createRange();
      g.selectNodeContents(a.querySelector("svg") || a.firstChild);
      const c = g.getBoundingClientRect(), ov = !(k.right <= c.left || c.right <= k.left || k.bottom <= c.top || c.bottom <= k.top);
      return ov ? a.textContent : null;
    }).filter(Boolean));
    expect(hits, "tiles whose label overlaps the character").toEqual([]);
    expect(errors, "script errors").toEqual([]);
  });
  // Podcast episode: compact controls, one box per item, Previous and Next
  test(`${lang} podcast episode`, async ({ page }) => {
    const errors = await openApp(page, lang);
    await page.evaluate(l => { S[l].placed = true; openPod(0); }, lang);
    await expect(page.locator(".podit").first()).toBeVisible();
    const vh = page.viewportSize().height, first = await page.locator(".podit").first().boundingBox();
    expect(first.y, "the first item starts in the upper half of the screen").toBeLessThan(vh * 0.5);
    await checkScreen(page, `${lang} podcast episode`);
    const status = () => page.locator("#podpart").textContent();
    expect(await status()).toMatch(/^Words · 1 of /);
    await page.locator("summary", { hasText: "Options" }).click(); // with the options open the page must still fit
    await checkScreen(page, `${lang} podcast episode with options`);
    await page.locator("summary", { hasText: "Options" }).click();
    await page.locator(".podnav button", { hasText: "Next" }).click();
    expect(await status()).toMatch(/^Words · 2 of /);
    await page.locator(".podit").nth(2).click();
    expect(await status()).toMatch(/^Words · 3 of /);
    expect(errors, "script errors").toEqual([]);
  });
  // Every screen of the registry (tests/phone/screens.js) passes the generic checks
  for (const sc of require("./screens.js").selected) {
    if (sc.langs && !sc.langs.includes(lang)) continue;
    test(`${lang} screen: ${sc.name}`, async ({ page }) => {
      const errors = await openApp(page, lang);
      await page.evaluate(l => { S[l].placed = true; save(); render(); }, lang);
      if (sc.setup) await page.evaluate(sc.setup);
      await page.evaluate(sc.open); await page.waitForTimeout(150);
      await expect(page.locator("#main")).not.toBeEmpty();
      await checkScreen(page, `${lang} ${sc.name}`, { maxPrimary: sc.maxPrimary });
      // Wide-font stress: the machine that runs the tests in GitHub has other fonts than a phone or a developer's computer, and text that cannot wrap then pushes the page sideways.
      // A monospace font is wider than any font the app uses, so a screen that fits with it fits everywhere.
      await page.addStyleTag({ content: "*{font-family:'Courier New',monospace !important}" });
      await page.waitForTimeout(100);
      const wide = await page.evaluate(vw => document.documentElement.scrollWidth - vw, page.viewportSize().width);
      expect(wide, `${lang} ${sc.name}: with a wide font the page scrolls sideways by ${wide} px (text that cannot wrap)`).toBeLessThanOrEqual(1);
      expect(errors, "script errors").toEqual([]);
    });
  }
  if (lang === "ja") test("ja new word card: whole-word reading note, and the full stop stays with the last word", async ({ page }) => {
    const errors = await openApp(page, lang);
    await page.evaluate(() => {
      S.ja.placed = true;
      const t = themes("ja").find(x => x.title === "Months and dates"); startLesson(t.words, t.title);
      const k = view.words.findIndex(w => w.w === "一日"); view.i = view.items0.findIndex(it => it.k === "word" && it.wi === k); render();
    });
    await expect(page.locator("#main")).toContainText("This reading belongs to the whole word, not to each kanji.");
    const cells = await page.locator(".glyph .cell").allTextContents();
    expect(cells, "one character per cell").toEqual(["一", "日"]);
    const r = await page.evaluate(() => {
      const stop = [...document.querySelectorAll(".sent .tk.pu")].pop(), prev = stop.previousElementSibling, a = stop.getBoundingClientRect(), b = prev.getBoundingClientRect();
      return { sameLine: Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) < b.height, grouped: stop.parentElement.classList.contains("tkg") };
    });
    expect(r.grouped, "the full stop is grouped with the last word").toBe(true);
    expect(r.sameLine, "the full stop is on the line of the last word").toBe(true);
    expect(errors, "script errors").toEqual([]);
  });
  // Answer choices low on the screen (thumb reach): tiles (.bank) or options (.opts) at the bottom, prompt and answer row at the top
  for (const mode of ["toEn", "listen", "build", "blank"]) {
    test(`${lang} question choices low on screen: ${mode}`, async ({ page }) => {
      const errors = await openApp(page, lang);
      await page.evaluate(([l, m]) => {
        S[l].placed = true;
        const th = themes(l)[0], s = CUR[l][0].sents[0], pool = poolFor(l, th.words);
        let q;
        if (m === "blank") { const t = contentToks(s)[0]; q = mkBlank(l, s, { w: t[0], r: t[1], m: t[2] }, pool); }
        else q = mkBuild(l, s, m, pool);
        view = { s: "review", qs: [q], i: 0, finished: false, sents: true };
        render();
      }, [lang, mode]);
      const sel = mode === "blank" ? ".opts" : ".bank";
      await expect(page.locator(sel)).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); // a long sentence can make the question taller than a short screen: scroll to the end, as a learner does
      const r = await page.evaluate(sel => {
        const b = document.querySelector(sel).getBoundingClientRect(), a = document.querySelector(".ansrow"), bar = document.getElementById("bbarw").getBoundingClientRect();
        const prompt = document.querySelector(".qarea .q").getBoundingClientRect();
        return { vh: innerHeight, bottom: b.bottom, top: b.top, barTop: bar.top, ansBottom: a ? a.getBoundingClientRect().bottom : null, promptTop: prompt.top, scrollW: document.documentElement.scrollWidth - innerWidth };
      }, sel);
      console.log(`${lang} ${mode} ${r.vh}px: choices ${Math.round(r.top)}-${Math.round(r.bottom)}, bar top ${Math.round(r.barTop)}, answer row bottom ${r.ansBottom && Math.round(r.ansBottom)}`);
      expect(r.bottom, "choices end above the bottom bar").toBeLessThanOrEqual(r.barTop);
      expect(r.barTop - r.bottom, "choices end within 130 px above the bottom bar (thumb reach; \"I do not know\" is under them)").toBeLessThanOrEqual(130);
      expect(r.promptTop, "the prompt stays at the top").toBeLessThan(r.vh * 0.4);
      if (r.ansBottom !== null) expect(r.ansBottom, "the answer row is above the tiles").toBeLessThan(r.top);
      await checkScreen(page, `${lang} question ${mode}`);
      expect(errors, "script errors").toEqual([]);
    });
  }
  // Sentences session from the Practise tab: every question screen of the session fits the phone
  test(`${lang} sentences session`, async ({ page }) => {
    const errors = await openApp(page, lang);
    await page.evaluate(l => { S[l].placed = true; themes(l)[0].words.forEach(w => { S[l].srs[w.w] = { b: 3, d: Date.now() + 1e9, u: Date.now() }; }); render(); }, lang);
    await page.locator(".tabb", { hasText: "Practise" }).click();
    await page.locator(".lrow", { hasText: "Sentences" }).click();
    await expect(page.locator("#hd")).toContainText("Sentences");
    const n = await page.evaluate(() => view.qs.length);
    expect(n).toBeGreaterThanOrEqual(4);
    for (let k = 0; k < n; k++) {
      await page.evaluate(i => { view.i = i; render(); window.scrollTo(0, 0); }, k);
      await expect(page.locator(".qarea")).toBeVisible();
      await checkScreen(page, `${lang} sentences question ${k + 1}`);
    }
    expect(errors, "script errors").toEqual([]);
  });
  // Story reader: bubbles, Continue shows the next line, every step fits the phone
  test(`${lang} story bubbles`, async ({ page }) => {
    const errors = await openApp(page, lang);
    await page.evaluate(l => { S[l].placed = true; save(); render(); openChapter(1); }, lang);
    const n = await page.evaluate(() => chapter(S.lang, 1).lines.length);
    await expect(page.locator(".brow")).toHaveCount(1);
    for (let k = 1; k <= n; k++) {
      await checkScreen(page, `${lang} story line ${k}`);
      await page.addStyleTag({ content: "*{font-family:'Courier New',monospace !important}" });
      const wide = await page.evaluate(vw => document.documentElement.scrollWidth - vw, page.viewportSize().width);
      expect(wide, `story line ${k} with a wide font: sideways scroll`).toBeLessThanOrEqual(1);
      if (k < n) { await page.reload(); await page.waitForFunction(() => document.querySelectorAll(".tabb").length === 4); await page.evaluate(([l, shown]) => { S[l].placed = true; openChapter(1); view.shown = shown; render(); }, [lang, k + 1]); }
    }
    await expect(page.locator("#nextbtn")).toHaveText(/Answer \d+ questions|Finish chapter/);
    await expect(page.locator(".brow")).toHaveCount(n);
    expect(errors, "script errors").toEqual([]);
  });
  // System Back (Android back gesture or button) = the app's Back; on a tab screen it leaves the app. page.goBack() fires the same popstate.
  test(`${lang} system back`, async ({ page }) => {
    const errors = await openApp(page, lang);
    await page.evaluate(l => { S[l].placed = true; save(); render(); }, lang);
    const where = () => page.evaluate(() => view.s + (view.s === "lesson" ? ":" + view.step + ":" + view.i : ""));
    await page.evaluate(() => { const t = themes(S.lang)[0]; startLesson(t.words.slice(0, 5), t.title); });
    await page.locator("#nextbtn").click(); await page.locator("#nextbtn").click();
    expect(await where(), "third word").toBe("lesson:0:2");
    await page.goBack(); await expect.poll(where).toBe("lesson:0:1");
    await page.goBack(); await expect.poll(where).toBe("lesson:0:0");
    await page.goBack(); await expect.poll(where, "Back on the first word leaves the lesson").toBe("home");
    await expect(page.locator(".tabb[aria-current=page]")).toHaveText(/Learn/);
    // a word callout is closed first, then the screen goes back
    await page.evaluate(() => { openChapter(0); });
    await page.locator(".tk:not(.pu):visible").first().click(); await expect(page.locator("#callout")).toBeVisible();
    await page.goBack(); await expect(page.locator("#callout")).toHaveCount(0); expect(await where(), "still on the chapter").toBe("story");
    await page.goBack(); await expect.poll(where).toBe("home");
    // the Exit panel is closed first
    await page.evaluate(() => { const t = themes(S.lang)[0]; startLesson(t.words.slice(0, 5), t.title); });
    await page.locator("[aria-label=Exit]").click(); await expect(page.locator(".confirm")).toBeVisible();
    await page.goBack(); await expect(page.locator(".confirm")).toHaveCount(0); expect(await where()).toBe("lesson:0:0");
    await page.goBack(); await expect.poll(where).toBe("home");
    // using the app's own Back and Exit buttons does not pile up history entries (at most the 8 spare entries)
    const len0 = await page.evaluate(() => history.length);
    for (let n = 0; n < 4; n++) {
      await page.evaluate(() => { const t = themes(S.lang)[0]; startLesson(t.words.slice(0, 5), t.title); });
      await page.locator("#bbar button", { hasText: "Back" }).click(); await expect.poll(where).toBe("home");
    }
    expect(await page.evaluate(() => history.length), "history length after 4 lessons opened and left with Back").toBeLessThanOrEqual(len0 + 8);
    // a sub-screen (Settings) goes back to the tab, and Back on the tab screen leaves the app
    await page.locator("[aria-label='Profile and settings']").click(); await expect.poll(where).toBe("settings");
    await page.goBack(); await expect.poll(where).toBe("home");
    await page.goBack(); await expect.poll(() => page.url(), "Back on a tab screen leaves the app").toBe("about:blank");
    expect(errors, "script errors").toEqual([]);
  });
  // Chrome skips history entries added without a tap, so spare entries are added during taps: a long walk back through a lesson must not close the app early.
  test(`${lang} system back through a whole lesson`, async ({ page }) => {
    const errors = await openApp(page, lang);
    await page.evaluate(l => { S[l].placed = true; save(); render(); }, lang);
    const len0 = await page.evaluate(() => history.length);
    await page.evaluate(() => { const t = themes(S.lang)[0]; startLesson(t.words.slice(0, 5), t.title); });
    for (let k = 0; k < 40 && await page.evaluate(() => view.step < 4); k++) { await page.evaluate(() => { if (view.step === 0 && view.items0[view.i].k === "check" && !view.q.answered) { dontKnow(view.q); render(); } }); await page.locator("#nextbtn:not([disabled])").click(); }
    expect(await page.evaluate(() => history.length), "spare entries were added during taps").toBeGreaterThan(len0);
    let steps = 0;
    while (await page.evaluate(() => view.s === "lesson") && steps < 30) { await page.goBack(); steps++; await page.waitForTimeout(60); expect(page.url(), "the app is still open after back " + steps).toContain("localhost"); }
    expect(steps, "one back per step").toBeGreaterThanOrEqual(9);
    expect(await page.evaluate(() => view.s)).toBe("home");
    await page.goBack(); await expect.poll(() => page.url()).toBe("about:blank");
    expect(errors, "script errors").toEqual([]);
  });
  // Settings > Your data: a real download, made on the device
  test(`${lang} Settings: Download my data`, async ({ page }) => {
    const errors = await openApp(page, lang);
    await page.evaluate(l => { S[l].placed = true; save(); render(); }, lang);
    await page.locator("[aria-label='Profile and settings']").click();
    const button = page.locator("#main button", { hasText: "Download my data" });
    const before = await page.evaluate(() => JSON.stringify(S)), sent = [];
    page.on("request", r => { if (!r.url().startsWith("blob:")) sent.push(r.url()); });
    const [file, name] = await Promise.all([page.waitForEvent("download"), page.evaluate(() => dataFileName(new Date())), button.click()]);
    expect(file.suggestedFilename()).toBe(name);
    const data = JSON.parse(fs.readFileSync(await file.path(), "utf8"));
    expect(data.progress).toEqual(JSON.parse(before));
    await expect(page.locator("#main [role=status]")).toHaveText(`The file was made: ${name}`);
    await expect(page.locator("#main [role=status]")).toBeInViewport();
    expect(await page.evaluate(() => JSON.stringify(S)), "progress is not changed").toBe(before);
    expect(sent, "requests sent by the tap").toEqual([]);
    await checkScreen(page, `${lang} Settings`); // the same screen as in the registry, now with the line of text
    await page.addStyleTag({ content: "*{font-family:'Courier New',monospace !important}" });
    expect(await page.evaluate(vw => document.documentElement.scrollWidth - vw, page.viewportSize().width), "with a wide font the file name does not push the page sideways").toBeLessThanOrEqual(1);
    expect(errors, "script errors").toEqual([]);
  });
  test(`${lang} first lesson screen`, async ({ page }) => {
    const errors = await openApp(page, lang);
    await page.evaluate(l => { S[l].placed = true; save(); render(); }, lang);/* without a placement the first card opens the placement quiz, not a lesson */
    await page.locator(".tabb", { hasText: "Learn" }).click();
    const start = page.locator(".card.hero .btn.pri").first();
    await expect(start).toBeVisible();
    await start.click();
    await expect(page.locator("#main")).not.toBeEmpty();
    const star = page.locator(".starbtn");
    await expect(star, "star on the New word card").toBeVisible();
    const sb = await star.boundingBox(), card = await page.locator(".card.hasstar").boundingBox();
    expect(sb.width).toBeGreaterThanOrEqual(44); expect(sb.height).toBeGreaterThanOrEqual(44);
    expect(sb.x + sb.width, "star at the right edge of the card").toBeGreaterThan(card.x + card.width - 24); expect(sb.y, "star at the top of the card").toBeLessThan(card.y + 24);
    const back = page.locator("#bbar button", { hasText: "Back" });
    await expect(back, "Back is active on the first word").toBeEnabled();
    const bb = await back.boundingBox(); expect(bb.width).toBeGreaterThanOrEqual(44); expect(bb.height).toBeGreaterThanOrEqual(44);
    await checkScreen(page, `${lang} lesson`);
    expect(errors, "script errors").toEqual([]);
  });
}

test.afterAll(async ({}, info) => {
  if (process.env.UPDATE_BASELINE && require("./screens.js").filtered) console.log("touch-baseline.json NOT updated: PHONE_AREA or PHONE_SCREEN is set (the list would lose the other screens)");
  else if (process.env.UPDATE_BASELINE && info.project.name === "Pixel 9 Pro") {
    const all = new Set([...found]);
    fs.writeFileSync(BASE_FILE, JSON.stringify([...all].sort(), null, 2) + "\n");
    console.log(`Wrote ${all.size} entries to touch-baseline.json`);
  }
});
