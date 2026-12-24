/* Line breaks and punctuation, measured on the screen: no line of a sentence starts with closing punctuation or ends with opening punctuation, and no word
   goes past the edge. Both languages, both phones (the Playwright projects) and a width of 320 px. */
const { test, expect } = require("@playwright/test");

async function openApp(page, lang) {
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => { window.LS_HOME = "tabs"; });
  await page.route("**/config.js", r => r.fulfill({ contentType: "text/javascript", body: "window.LS_CONFIG={};" }));
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.goto("/");
  await page.waitForFunction(() => document.querySelectorAll(".tabb").length === 4);
  await page.evaluate(l => { if (S.lang !== l) setLang(l); S[l].placed = true; S.settings.autoRead = false; }, lang);
  return errors;
}

/* Adds window.punct: punct.measure(where) reads the positions of the word buttons of every sentence that is visible now. */
const addMeasure = (page, width) => page.evaluate(vw => {
  const CLOSE = /^[。、，,.!?！？：；:;」』”）)…]+$/, OPEN = /^[「『“（(]+$/;
  const text = el => { const c = el.querySelector(".tx").cloneNode(true); c.querySelectorAll("rt").forEach(e => e.remove()); return c.textContent; };
  const p = window.punct = { sentences: 0, breaks: 0, bad: [] };
  /* sentencesOnly: the theme page is wider than the screen on some themes because of its word list (not a sentence), so only its sentences are measured. */
  p.measure = (where, sentencesOnly) => {
    const wide = sentencesOnly ? 0 : document.documentElement.scrollWidth - vw;
    if (wide > 1) p.bad.push(`${where}: sideways scrolling by ${wide} px`);
    document.querySelectorAll("#main .gl").forEach(gl => {
      const tks = [...gl.querySelectorAll(".tk")].filter(e => e.getClientRects().length);
      if (!tks.length) return;
      p.sentences++;
      const sentence = tks.map(text).join(""), box = gl.getBoundingClientRect();
      tks.forEach((el, i) => {
        const b = el.getBoundingClientRect();
        if (b.left < Math.max(0, box.left) - 1 || b.right > Math.min(vw, box.right) + 1) p.bad.push(`${where}: “${text(el)}” goes past the edge (${sentence})`);
        if (el.scrollWidth > el.clientWidth + 1) p.bad.push(`${where}: “${text(el)}” is wider than its button (${sentence})`);
        if (!i || b.top < tks[i - 1].getBoundingClientRect().bottom - 2) return; // same line as the word before
        p.breaks++;
        if (CLOSE.test(text(el))) p.bad.push(`${where}: a line starts with “${text(el)}” (${sentence})`);
        if (OPEN.test(text(tks[i - 1]))) p.bad.push(`${where}: a line ends with “${text(tks[i - 1])}” (${sentence})`);
      });
    });
  };
}, width);

/* Each entry opens all pages of one screen and measures them (JavaScript run in the page). */
const SCREENS = {
  "casual lesson": "casualList(S.lang).forEach((c,i)=>{openCasual(i);punct.measure('casual lesson '+i);})",
  "travel situation": "TRIP[S.lang].forEach((x,i)=>{openTrip(i);for(const tt of ['hear','say']){view.tt=tt;render();punct.measure('situation '+i+' '+tt);}})",
  "theme page and short conversation": "themes(S.lang).forEach((t,i)=>{openTheme(i);document.querySelectorAll('#main details[data-k=conv],#main details[data-k=phr]').forEach(d=>d.open=true);punct.measure('theme '+i,true);})",
  "story reader": "for(let i=0;chapter(S.lang,i);i++){openChapter(i);view.shown=chapter(S.lang,i).lines.length;render();punct.measure('chapter '+i);}",
  "story player": "for(let i=0;chapter(S.lang,i);i++){openPlayer('story',i);for(let k=0;k<view.lines.length;k++){view.idx=k;render();punct.measure('player '+i+' line '+k);}}",
  "today list": "{view={s:'today'};render();for(let k=0;k<80;k++){const s=tdState(S.lang);if(s.done){if(!tdCanMore(S.lang))break;tdMore(S.lang);render();continue;}const it=tdItems(S.lang)[s.next];tdAnswer(S.lang,s.next,it.type==='learn'?'seen':true);render();punct.measure('today item '+k);}}"
};

async function run(page, lang, width) {
  const errors = await openApp(page, lang);
  await addMeasure(page, width);
  for (const [name, open] of Object.entries(SCREENS)) {
    const r = await page.evaluate(code => {
      const before = punct.sentences; punct.bad = [];
      (0, eval)(code);
      return { sentences: punct.sentences - before, bad: punct.bad.slice(0, 8), count: punct.bad.length };
    }, open);
    if (name !== "casual lesson") expect(r.sentences, `${lang} ${name}: sentences measured`).toBeGreaterThan(0);
    expect.soft(r.bad, `${lang} ${name}, ${width} px: ${r.count} problem(s)`).toEqual([]);
  }
  expect(await page.evaluate(() => punct.breaks), "some sentences use more than one line").toBeGreaterThan(20);
  expect(errors, "script errors").toEqual([]);
}

for (const lang of ["ja", "zh"]) {
  test(`${lang} punctuation and line breaks, phone width`, async ({ page }) => {
    test.setTimeout(240000);
    await run(page, lang, page.viewportSize().width);
  });
  test(`${lang} punctuation and line breaks, 320 px`, async ({ page }) => {
    test.setTimeout(240000);
    await page.setViewportSize({ width: 320, height: 659 });
    await run(page, lang, 320);
  });
  /* A word longer than the line wraps inside its own button and its punctuation stays beside it. */
  test(`${lang} very long words at 320 px`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 659 });
    const errors = await openApp(page, lang);
    await addMeasure(page, 320);
    const bad = await page.evaluate(() => {
      const long = S.lang === "ja" ? "とうきょうとっきょきょかきょくちょうとうきょうとっきょきょかきょく" : "中华人民共和国中央人民政府中华人民共和国中央人民政府";
      const reading = "Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch";
      const tokens = [["「", "", ""], [long, reading, reading], ["」", "", ""], ["。", "", ""], [reading, reading, "x"], ["？", "", ""]];
      openChapter(0);
      punct.bad = [];
      for (const gloss of [false, true]) {
        S.settings.gloss = gloss;
        document.querySelector("#main .bt").innerHTML = glossHTML(S.lang, tokens, []);
        punct.measure("story bubble, readings under words " + gloss);
        document.querySelector("#main").innerHTML = `<div class="card"><div class="sent"><div class="sbody">${glossHTML(S.lang, tokens, [])}</div></div></div>`;
        punct.measure("sentence card, readings under words " + gloss);
        openChapter(0);
      }
      return punct.bad;
    });
    expect(bad).toEqual([]);
    expect(errors, "script errors").toEqual([]);
  });
}
