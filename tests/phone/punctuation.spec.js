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
  /* The number of lines the characters of a word use (furigana left out). */
  const lines = window.lines = el => {
    const w = document.createTreeWalker(el.querySelector(".tx"), NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentNode.closest("rt") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const tops = []; let n;
    while ((n = w.nextNode())) for (let i = 0; i < n.length; i++) {
      const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1);
      const b = r.getClientRects()[0];
      if (b && !tops.some(t => Math.abs(t - b.top) < b.height / 2)) tops.push(b.top);
    }
    return tops.length;
  };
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
        /* A word whose own width fits the sentence is on one line (the group uses --hang for its mark). Not for a word with two marks: they can be wider than --hang. */
        const group = el.parentElement;
        if (!el.classList.contains("pu") && group.classList.contains("tkg") && group.querySelectorAll(":scope>.pu").length === 1 && lines(el) > 1) {
          const one = el.querySelector(".tx").cloneNode(true);
          one.style.cssText += ";position:absolute;white-space:nowrap";
          el.appendChild(one);
          const own = one.getBoundingClientRect().width + parseFloat(getComputedStyle(el).paddingLeft) + parseFloat(getComputedStyle(el).paddingRight);
          one.remove();
          if (own <= gl.clientWidth) p.bad.push(`${where}: “${text(el)}” is on ${lines(el)} lines although it fits the sentence width (${Math.round(own)} of ${gl.clientWidth} px)`);
        }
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
        /* a one-line word stays centred in its button (over its reading, or in the 44 px width): the mark is then beside the button */
        const button = tks[k].getBoundingClientRect(), style = getComputedStyle(tks[k]), one = lines(tks[k]) === 1;
        const right = Math.max(c.right, ruby ? ruby.right - 1 : 0, one ? button.right - parseFloat(style.paddingRight) : 0);
        const left = Math.min(c.left, ruby ? ruby.left + 1 : c.left, one ? button.left + parseFloat(style.paddingLeft) : c.left);
        const gap = closing ? m.left - right : left - m.right;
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

/* The mark beside a word does not take the tap: at every point across the width of the word button, the tap goes to that button. The story reader and
   Today’s list keep their 44 px width. */
for (const lang of ["ja", "zh"]) for (const narrow of [false, true]) {
  test(`${lang} the whole width of a word button can be tapped, ${narrow ? "360 px" : "phone width"}`, async ({ page }) => {
    test.setTimeout(240000);
    if (narrow) await page.setViewportSize({ width: 360, height: 740 });
    const errors = await openApp(page, lang);
    const r = await page.evaluate(async () => {
      const bad = []; let checked = 0, min = 999;
      const tap = where => {
        document.querySelectorAll("#main .tkg>button.tk").forEach(b => {
          b.scrollIntoView({ block: "center" });
          const box = b.getBoundingClientRect(), y = box.top + box.height / 2;
          let width = 0;
          for (let x = box.left + 0.5; x < box.right; x++) if (b.contains(document.elementFromPoint(x, y))) width++;
          checked++; min = Math.min(min, width);
          if (width < Math.floor(box.width) || (b.closest(".brow, .td") && width < 43.5)) bad.push(`${where}: “${b.textContent}” can be tapped on ${width} of ${Math.round(box.width)} px`);
        });
      };
      for (let i = 0; chapter(S.lang, i); i++) { openChapter(i); view.shown = chapter(S.lang, i).lines.length; render(); await 0; tap("chapter " + i); }
      view = { s: "today" }; render();
      for (let k = 0; k < 30; k++) { const s = tdState(S.lang); if (s.done) break; const it = tdItems(S.lang)[s.next]; tdAnswer(S.lang, s.next, it.type === "learn" ? "seen" : true); render(); }
      await 0; tap("today list");
      /* opening and closing marks in Today’s list and in a story bubble */
      const tokens = [["「", "", ""], ["は", "wa", "x"], ["」", "", ""], ["。", "", ""], ["（", "", ""], ["の", "no", "x"], ["）", "", ""]];
      for (const [name, html] of [["today list", g => `<div class="td"><div class="tdtx">${g}</div></div>`], ["story bubble", g => `<div class="brow"><div class="bubble"><div class="bt">${g}</div></div></div>`]]) {
        document.querySelector("#main").innerHTML = html(glossHTML(S.lang, tokens, [])); await 0; tap(name + ", opening marks");
      }
      return { checked, min, count: bad.length, bad: bad.slice(0, 8) };
    });
    console.log(`${lang} ${page.viewportSize().width} px: ${r.checked} word buttons, smallest tappable width ${r.min} px`);
    expect(r.checked).toBeGreaterThan(100);
    expect(r.bad, `${r.count} problem(s)`).toEqual([]);
    expect(errors, "script errors").toEqual([]);
  });
}

/* With readings under the words, a word on one line is centred over its reading and its meaning. */
for (const lang of ["ja", "zh"]) {
  test(`${lang} words are centred over their readings`, async ({ page }) => {
    test.setTimeout(240000);
    const errors = await openApp(page, lang);
    await addMeasure(page, page.viewportSize().width); // for window.lines
    const r = await page.evaluate(async () => {
      S.settings.gloss = true;
      const bad = []; let checked = 0, max = 0;
      const centre = e => { const b = e.getBoundingClientRect(); return b.left + b.width / 2; };
      const check = where => document.querySelectorAll("#main .gl button.tk").forEach(b => {
        if (!b.getClientRects().length || lines(b) > 1) return;
        b.querySelectorAll(":scope>.tr, :scope>.tm").forEach(under => {
          if (!under.textContent) return;
          const off = Math.abs(centre(b.querySelector(".tx")) - centre(under));
          checked++; max = Math.max(max, off);
          if (off > 3) bad.push(`${where}: “${b.querySelector(".tx").textContent}” is ${Math.round(off)} px off the centre`);
        });
      });
      for (let i = 0; i < TRIP[S.lang].length; i++) {
        openTrip(i); for (const tt of ["hear", "say"]) { view.tt = tt; render(); await 0; check("situation " + i + " " + tt); }
        openPlayer("trip", i); for (let k = 0; k < view.lines.length; k++) { view.idx = k; render(); await 0; check("travel player " + i + " line " + k); }
      }
      for (let i = 0; chapter(S.lang, i); i += 10) {
        openChapter(i); view.shown = chapter(S.lang, i).lines.length; render(); await 0; check("chapter " + i);
        openPlayer("story", i); for (let k = 0; k < view.lines.length; k++) { view.idx = k; render(); await 0; check("player " + i + " line " + k); }
      }
      return { checked, max, count: bad.length, bad: bad.slice(0, 8) };
    });
    console.log(`${lang}: ${r.checked} readings and meanings, largest offset ${r.max.toFixed(1)} px`);
    expect(r.checked).toBeGreaterThan(500);
    expect(r.bad, `${r.count} problem(s)`).toEqual([]);
    expect(errors, "script errors").toEqual([]);
  });
}
