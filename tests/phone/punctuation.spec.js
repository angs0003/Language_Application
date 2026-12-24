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
      const hang = parseFloat(getComputedStyle(gl).getPropertyValue("--hang")) || 22; // a word and its mark may reach this far into the free space beside the sentence
      tks.forEach((el, i) => {
        const b = el.getBoundingClientRect();
        if (b.left < Math.max(0, box.left - hang) - 1 || b.right > Math.min(vw, box.right + hang) + 1) p.bad.push(`${where}: “${text(el)}” goes past the edge (${sentence})`);
        if (el.scrollWidth > el.clientWidth + 1) p.bad.push(`${where}: “${text(el)}” is wider than its button (${sentence})`);
        if (!i || b.top < tks[i - 1].getBoundingClientRect().bottom - 2) return; // same line as the word before
        p.breaks++;
        if (CLOSE.test(text(el))) p.bad.push(`${where}: a line starts with “${text(el)}” (${sentence})`);
        if (OPEN.test(text(tks[i - 1]))) p.bad.push(`${where}: a line ends with “${text(tks[i - 1])}” (${sentence})`);
      });
    });
  };
}, width);

/* Adds punct.marks(where): every closing mark is on the line of the LAST character of its word and directly to its right, every opening mark is on the line of
   the FIRST character and directly to its left (positions of the characters themselves, from Range.getClientRects). No mark reaches over the frame of its
   sentence or over the play button. No word button is narrower than 26 px. */
const addMarks = page => page.evaluate(() => {
  const CLOSE = /^[。、，,.!?！？：；:;」』”）)…]+$/, OPEN = /^[「『“（(]+$/;
  const p = window.punct;
  const chars = el => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentNode.closest("rt") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const out = []; let n;
    while ((n = w.nextNode())) for (let i = 0; i < n.length; i++) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); out.push(r.getClientRects()[0]); }
    return out.filter(Boolean);
  };
  const sameLine = (a, b) => Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height, b.height) / 2;
  p.checked = 0; p.marks = where => {
    document.querySelectorAll("#main .gl").forEach(gl => {
      const tks = [...gl.querySelectorAll(".tk")].filter(e => e.getClientRects().length);
      /* how far the drawn part of a full-width mark reaches inside its box: 。、， use the left half only */
      const INK = t => /^[。、，,.]$/.test(t) ? 0.45 : 0.75;
      const frame = gl.closest(".bubble, .card"), play = gl.closest(".sent, .bubble")?.querySelector(".play");
      tks.forEach((el, i) => {
        const tx = el.querySelector(".tx"), mark = tx.textContent;
        if (!el.classList.contains("pu")) {
          if (el.getBoundingClientRect().width < 25.5) p.bad.push(`${where}: the button “${mark}” is narrower than 26 px`);
          const f = frame && frame.getBoundingClientRect();
          if (f && chars(tx).some(r => r.right > f.right - 1 || r.left < f.left + 1)) p.bad.push(`${where}: the word “${mark}” reaches over the frame`);
          return;
        }
        const closing = CLOSE.test(mark), step = closing ? -1 : 1;
        if ((!closing && !OPEN.test(mark)) || (i === 1 && /^[：:]$/.test(mark))) return; // a speaker name and colon are not grouped
        let k = i + step; while (tks[k] && tks[k].classList.contains("pu")) k += step;
        if (!tks[k]) return;
        const own = chars(tx), word = chars(tks[k].querySelector(".tx")), m = closing ? own[0] : own[own.length - 1], c = closing ? word[word.length - 1] : word[0];
        const neighbour = tks[i + step] === tks[k]; // the first mark beside the word
        const ruby = tks[k].querySelector("ruby")?.getBoundingClientRect(); // furigana wider than its character keeps the mark that far away
        const name = `${where}: “${mark}” and “${word.length ? tks[k].querySelector(".tx").textContent : ""}”`;
        p.checked++;
        if (!sameLine(m, c)) p.bad.push(`${name} are not on the same line`);
        const gap = closing ? m.left - Math.max(c.right, ruby ? ruby.right - 1 : 0) : Math.min(c.left, ruby ? ruby.left + 1 : c.left) - m.right;
        if (gap < -6 || (neighbour && gap > 8 && !(!closing && S.settings.gloss))) p.bad.push(`${name}: the gap is ${Math.round(gap)} px`);
        if (frame) { const f = frame.getBoundingClientRect(), ink = m.left + m.width * INK(mark); if (ink > f.right - 0.5 || m.left + m.width * (1 - INK(mark)) < f.left + 0.5) p.bad.push(`${name}: the mark reaches over the frame`); }
        if (play) { const b = play.getBoundingClientRect(); if (m.left + m.width * INK(mark) > b.left + 2 && m.left < b.right && m.top < b.bottom && m.bottom > b.top) p.bad.push(`${name}: the mark is over the play button`); }
      });
    });
  };
});

/* All story lines and travel lines. "await 0" lets the page run fitMarks (js/lessons.js) after each redraw, as before a real paint. */
const LINES = {
  "story reader": "for(let i=0;chapter(S.lang,i);i++){openChapter(i);view.shown=chapter(S.lang,i).lines.length;render();await 0;check('chapter '+i);}",
  "story player": "for(let i=0;chapter(S.lang,i);i++){openPlayer('story',i);for(let k=0;k<view.lines.length;k++){view.idx=k;render();await 0;check('player '+i+' line '+k);}}",
  "travel situation": "for(let i=0;i<TRIP[S.lang].length;i++){openTrip(i);for(const tt of ['hear','say']){view.tt=tt;render();await 0;check('situation '+i+' '+tt);}}",
  "travel player": "for(let i=0;i<TRIP[S.lang].length;i++){openPlayer('trip',i);for(let k=0;k<view.lines.length;k++){view.idx=k;render();await 0;check('travel player '+i+' line '+k);}}"
};

/* Each entry opens all pages of one screen and measures them (JavaScript run in the page). */
const SCREENS = {
  "casual lesson": "for(let i=0;i<casualList(S.lang).length;i++){openCasual(i);await 0;punct.measure('casual lesson '+i);}",
  "travel situation": "for(let i=0;i<TRIP[S.lang].length;i++){openTrip(i);for(const tt of ['hear','say']){view.tt=tt;render();await 0;punct.measure('situation '+i+' '+tt);}}",
  "theme page and short conversation": "for(let i=0;i<themes(S.lang).length;i++){openTheme(i);document.querySelectorAll('#main details[data-k=conv],#main details[data-k=phr]').forEach(d=>d.open=true);await 0;punct.measure('theme '+i,true);}",
  "story reader": "for(let i=0;chapter(S.lang,i);i++){openChapter(i);view.shown=chapter(S.lang,i).lines.length;render();await 0;punct.measure('chapter '+i);}",
  "story player": "for(let i=0;chapter(S.lang,i);i++){openPlayer('story',i);for(let k=0;k<view.lines.length;k++){view.idx=k;render();await 0;punct.measure('player '+i+' line '+k);}}",
  "today list": "{view={s:'today'};render();for(let k=0;k<80;k++){const s=tdState(S.lang);if(s.done){if(!tdCanMore(S.lang))break;tdMore(S.lang);render();continue;}const it=tdItems(S.lang)[s.next];tdAnswer(S.lang,s.next,it.type==='learn'?'seen':true);render();await 0;punct.measure('today item '+k);}}"
};

async function run(page, lang, width) {
  const errors = await openApp(page, lang);
  await addMeasure(page, width);
  for (const [name, open] of Object.entries(SCREENS)) {
    const r = await page.evaluate(async code => {
      const before = punct.sentences; punct.bad = [];
      await new (async () => {}).constructor(code)();
      return { sentences: punct.sentences - before, bad: punct.bad.slice(0, 8), count: punct.bad.length };
    }, open);
    if (name !== "casual lesson") expect(r.sentences, `${lang} ${name}: sentences measured`).toBeGreaterThan(0);
    expect.soft(r.bad, `${lang} ${name}, ${width} px: ${r.count} problem(s)`).toEqual([]);
  }
  expect(await page.evaluate(() => punct.breaks), "some sentences use more than one line").toBeGreaterThan(20);
  expect(errors, "script errors").toEqual([]);
}

for (const lang of ["ja", "zh"]) for (const narrow of [false, true]) {
  test(`${lang} marks beside their words, all story and travel lines, ${narrow ? "320 px" : "phone width"}`, async ({ page }) => {
    test.setTimeout(240000);
    if (narrow) await page.setViewportSize({ width: 320, height: 659 });
    const width = page.viewportSize().width, errors = await openApp(page, lang);
    await addMeasure(page, width);
    await addMarks(page);
    for (const gloss of [false, true]) for (const [name, open] of Object.entries(LINES)) {
      const r = await page.evaluate(async ([code, on]) => {
        S.settings.gloss = on; punct.bad = []; const before = punct.checked;
        const check = where => punct.marks(where);
        await new (async () => {}).constructor("check", code)(check);
        return { checked: punct.checked - before, bad: punct.bad.slice(0, 8), count: punct.bad.length };
      }, [open, gloss]);
      expect(r.checked, `${lang} ${name}: marks checked`).toBeGreaterThan(0);
      expect.soft(r.bad, `${lang} ${name}, ${width} px, readings under words ${gloss}: ${r.count} problem(s)`).toEqual([]);
    }
    expect(errors, "script errors").toEqual([]);
  });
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
  /* A long Latin word with no mark beside it stays inside the screen, and a one-letter word keeps its button width. */
  test(`${lang} long Latin word and one-letter word at 320 px`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 659 });
    const errors = await openApp(page, lang);
    await addMeasure(page, 320);
    const r = await page.evaluate(() => {
      const reading = "Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch";
      openTrip(0);
      punct.bad = [];
      document.querySelector("#main").innerHTML = `<div class="card"><div class="sent"><div class="sbody">${glossHTML(S.lang, [[reading, reading, "x"], ["は", "wa", "x"]], [])}</div></div></div>`;
      punct.measure("long word without a mark");
      document.querySelector("#main").innerHTML = `<div class="card">${glossHTML(S.lang, [["i", "i", "x"], [".", "", ""]], [])}</div>`;
      return { bad: punct.bad, narrow: document.querySelector("#main button.tk").getBoundingClientRect().width };
    });
    expect.soft(r.bad).toEqual([]);
    expect.soft(r.narrow, "width of a one-letter word button").toBeGreaterThanOrEqual(25.5);
    expect(errors, "script errors").toEqual([]);
  });
  /* A word longer than the line wraps inside its own button and its punctuation stays beside it. */
  test(`${lang} very long words at 320 px`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 659 });
    const errors = await openApp(page, lang);
    await addMeasure(page, 320);
    await addMarks(page);
    const bad = await page.evaluate(async () => {
      const long = S.lang === "ja" ? "とうきょうとっきょきょかきょくちょうとうきょうとっきょきょかきょく" : "中华人民共和国中央人民政府中华人民共和国中央人民政府";
      const reading = "Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch";
      const tokens = [["「", "", ""], [long, reading, reading], ["」", "", ""], ["。", "", ""], [reading, reading, "x"], ["？", "", ""]];
      openChapter(0);
      punct.bad = [];
      for (const gloss of [false, true]) {
        S.settings.gloss = gloss;
        document.querySelector("#main .bt").innerHTML = glossHTML(S.lang, tokens, []);
        await 0;
        punct.measure("story bubble, readings under words " + gloss);
        punct.marks("story bubble, readings under words " + gloss);
        document.querySelector("#main").innerHTML = `<div class="card"><div class="sent"><div class="sbody">${glossHTML(S.lang, tokens, [])}</div></div></div>`;
        await 0;
        punct.measure("sentence card, readings under words " + gloss);
        punct.marks("sentence card, readings under words " + gloss);
        openChapter(0);
      }
      return punct.bad;
    });
    expect(bad).toEqual([]);
    expect(errors, "script errors").toEqual([]);
  });
}
