/* Rows with a text column and a status or a button, and the kanji card, measured on the screen: a long meaning or title wraps. No screen scrolls sideways, the play button stays
   on the screen, no English word is split while it fits its column, and a short status text stays on one line while it fits. Both languages, both phones (the
   Playwright projects) and a width of 320 px. Every theme is opened: the screen registry opens only the first one. On My words the source line lies below the
   text and the buttons and uses the full row. */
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

/* Adds window.rows: rows.measure(where) checks the screen that is shown now. */
const addMeasure = (page, width) => page.evaluate(vw => {
  const out = window.rows = { bad: [], texts: 0, plays: 0, removes: 0, sources: 0, bare: 0, tallest: 0, tallestAt: "" };
  const lineCount = rects => {
    const tops = [];
    for (const r of rects) if (r.width > 0.5 && !tops.some(t => Math.abs(t - r.top) < r.height / 2)) tops.push(r.top);
    return tops.length;
  };
  const nodes = el => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentNode.closest("rt") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const list = []; let n;
    while ((n = w.nextNode())) if (n.data.trim()) list.push(n);
    return list;
  };
  const rangeOf = (n, from, to) => { const r = document.createRange(); r.setStart(n, from); r.setEnd(n, to); return [...r.getClientRects()]; };
  /* The piece the browser does not break: a word with its brackets and comma, which stay with it. A line may break after a hyphen and beside Japanese or
     Chinese characters. */
  const UNIT = /[^\s\-\u3000-\u30ff\u4e00-\u9fff]*[A-Za-zÀ-ɏ][^\s\-\u3000-\u30ff\u4e00-\u9fff]*/g;
  /* The width the text column of a row can have: the row without its other parts and the gaps. It does not use the measured width of the column itself. */
  const column = (row, holder) => {
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0, style = getComputedStyle(row);
    /* On My words the source line has its own line below, so it takes no width from the text. */
    const others = [...row.children].filter(c => c !== holder && !c.matches("#vlist li>.status"));
    return row.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - others.reduce((s, c) => s + c.getBoundingClientRect().width + gap, 0);
  };
  /* A My words row: text on the left, the buttons beside it, then the source line below both, from the left edge, with the full row to use. A row with no
     source that is not due has no third line. The DOM order is the order on the screen: text, buttons, source line. */
  const myWord = (li, holder, bad) => {
    const style = getComputedStyle(li), box = li.getBoundingClientRect();
    const left = box.left + parseFloat(style.paddingLeft), right = box.right - parseFloat(style.paddingRight);
    const text = holder.getBoundingClientRect(), buttons = [...li.querySelectorAll(".play")].map(b => b.getBoundingClientRect());
    const word = holder.querySelector(".cjk2").textContent;
    for (const b of buttons) if (b.left < text.right - 0.5 || b.top >= text.bottom || b.bottom <= text.top) bad(`${word}: a button is not beside the text`);
    const st = li.querySelector(".status");
    if (!st || !st.textContent.trim()) {
      out.bare++;
      const content = Math.max(text.height, ...buttons.map(b => b.height));
      const used = box.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - parseFloat(style.borderTopWidth) - parseFloat(style.borderBottomWidth);
      if (used > content + 1) bad(`${word}: a row without a source has an empty line (${Math.round(used)} px for ${Math.round(content)} px of content)`);
      return;
    }
    out.sources++;
    if (st.parentElement !== li || li.lastElementChild !== st) { bad(`${word}: the source line is not the last part of the row`); }
    const s = st.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(st);
    const lines = [...range.getClientRects()].filter(r => r.width > 0.5);
    if (Math.abs(Math.min(...lines.map(r => r.left)) - left) > 1) bad(`${word}: the source line does not start at the left edge of the row`);
    if (s.width < right - left - 1) bad(`${word}: the source line may use ${Math.round(s.width)} of ${Math.round(right - left)} px`);
    if (lines.some(r => r.right > right + 0.5)) bad(`${word}: the source line goes past the row`);
    if (s.top < text.bottom - 0.5 || buttons.some(b => s.top < b.bottom - 0.5)) bad(`${word}: the source line is not below the meaning and the buttons`);
    nodes(st).forEach(n => {
      for (const m of n.data.matchAll(UNIT)) {
        const rects = rangeOf(n, m.index, m.index + m[0].length), own = rects.reduce((sum, r) => sum + r.width, 0);
        out.texts++;
        if (lineCount(rects) > 1 && own <= right - left - 1) bad(`the word “${m[0]}” is split although it fits the row (${Math.round(own)} of ${Math.round(right - left)} px)`);
      }
    });
  };
  out.measure = where => {
    const bad = text => out.bad.push(`${where}: ${text}`);
    const wide = document.documentElement.scrollWidth - vw;
    if (wide > 1) bad(`sideways scrolling by ${wide} px`);
    /* The kanji card: the text column beside the stroke picture. */
    document.querySelectorAll("#main .kcard").forEach(card => {
      const text = card.lastElementChild, room = column(card, text);
      nodes(text).forEach(n => {
        for (const m of n.data.matchAll(UNIT)) {
          const rects = rangeOf(n, m.index, m.index + m[0].length);
          out.texts++;
          if (rects.some(r => r.right > card.getBoundingClientRect().right + 0.5)) bad(`the word “${m[0]}” goes past the card`);
          if (lineCount(rects) > 1 && rects.reduce((s, r) => s + r.width, 0) <= room - 1) bad(`the word “${m[0]}” is split although it fits its column (${Math.round(room)} px)`);
        }
      });
    });
    document.querySelectorAll("#main .units li").forEach(li => {
      if (!li.getClientRects().length) return; // hidden by the search
      const holder = li.firstElementChild;
      let room = column(li, holder);
      if (holder.matches(".rowbtn")) { // without the chevron and its gap
        const gap = parseFloat(getComputedStyle(holder).columnGap) || 0;
        room -= [...holder.children].slice(1).reduce((s, c) => s + c.getBoundingClientRect().width + gap, 0);
      }
      const height = li.getBoundingClientRect().height;
      if (height > out.tallest) { out.tallest = Math.round(height); out.tallestAt = where; }
      if (li.closest("#vlist")) myWord(li, holder, bad);
      /* The play button of a row, and on My words the play and Remove buttons inside .inline. */
      li.querySelectorAll(":scope>.play, :scope>.inline>.play").forEach(button => {
        const b = button.getBoundingClientRect(), name = button.textContent.trim() === "Remove" ? "Remove" : "play";
        out[name === "play" ? "plays" : "removes"]++;
        if (b.right > vw + 0.5 || b.left < 0) bad(`the ${name} button is outside the screen (${Math.round(b.left)} to ${Math.round(b.right)} of ${vw} px)`);
        if (b.width < 43.5 || b.height < 43.5) bad(`the ${name} button is ${Math.round(b.width)} x ${Math.round(b.height)} px`);
        for (const n of nodes(holder)) if (rangeOf(n, 0, n.length).some(r => r.right > b.left + 0.5)) bad(`“${n.data.trim()}” reaches the ${name} button`);
      });
      nodes(holder).forEach(n => {
        for (const m of n.data.matchAll(UNIT)) {
          const rects = rangeOf(n, m.index, m.index + m[0].length);
          out.texts++;
          if (lineCount(rects) < 2) continue;
          const own = rects.reduce((s, r) => s + r.width, 0);
          if (own <= room - 1) bad(`the word “${m[0]}” is split although it fits (${Math.round(own)} of ${Math.round(room)} px)`);
        }
      });
      li.querySelectorAll(".status").forEach(st => {
        const text = st.textContent.trim();
        if (!text || text.length > 20) return; // short status texts only
        const range = document.createRange(); range.selectNodeContents(st);
        if (lineCount([...range.getClientRects()]) < 2) return;
        const one = st.cloneNode(true);
        one.style.cssText += ";position:absolute;white-space:nowrap;max-width:none";
        li.appendChild(one);
        const own = one.getBoundingClientRect().width;
        one.remove();
        /* A status at the end of a row may use half of it; on My words the source line may use all of it. */
        const space = li.closest("#vlist") ? li.clientWidth : st.parentElement === li ? li.clientWidth / 2 : room;
        if (own <= space - 1) bad(`“${text}” is on more than one line although it fits (${Math.round(own)} of ${Math.round(space)} px)`);
      });
    });
  };
}, width);

/* Each entry opens all pages of one screen and measures them (JavaScript run in the page). The theme pages come first: the lesson summary saves progress. */
const SCREENS = {
  "Theme page": "for(let i=0;i<themes(S.lang).length;i++){if(!themes(S.lang)[i].words)continue;openTheme(i);await 0;rows.measure('theme '+(i+1));}",
  /* No content has a word this long: it checks that a row can get narrower than its longest word. The content is put back afterwards. */
  "Theme page, long unbroken word": "{const w=themes(S.lang)[0].words[0],old=[w.w,w.m],long='Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch';w.w=long;w.m=long;openTheme(0);await 0;rows.measure('theme 1 with a long word');if(document.querySelector('#main .rowbtn').textContent.split(long).length!==3)rows.bad.push('the long word is not on the page');[w.w,w.m]=old;}",
  "All themes": "{themes(S.lang).forEach(t=>(t.words||[]).slice(0,3).forEach(w=>{S[S.lang].srs[w.w]={b:1,d:Date.now()+1e9,u:Date.now()};}));openSub('themes');for(let lv=1;lv<=LEVELS[S.lang].length;lv++){view.lvl=lv;render();await 0;rows.measure('All themes, level '+lv);}}",
  "Grammar guide": "openSub('grammar');await 0;rows.measure('Grammar guide');",
  /* 30 words with the longest meanings. Their sources take turns: a long video title, a theme name, none and not due, none and due. The search then hides the
     other rows. The last row has a video title of one unbroken word. */
  "My words": "{const all=themes(S.lang).flatMap(t=>t.words||[]).sort((a,b)=>b.m.length-a.m.length).slice(0,30);const src=['Video: A very long video title about taking the night train from the city to the mountains, part two','Theme 1','',''];S[S.lang].saved=all.map((w,i)=>({w:w.w,r:w.r,m:w.m,s:'',src:src[i%4],b:0,d:i%4===2?Date.now()+1e9:0,t:Date.now(),u:Date.now(),tk:null}));S[S.lang].saved[29].src='Video: '+'Llanfairpwllgwyngyll'.repeat(4);openVocab();await 0;rows.measure('My words');const box=document.querySelector('#vsearch');for(const q of ['e',all[0].w.toLowerCase()]){box.value=q;box.dispatchEvent(new Event('input',{bubbles:true}));await 0;if([...document.querySelectorAll('#vlist li')].some(li=>!!li.getClientRects().length!==li.dataset.s.includes(q)))rows.bad.push('the search for '+q+' does not show exactly the matching words');rows.measure('My words, search '+q);}}",
  "Lesson: summary": "for(let i=0;i<themes(S.lang).length;i++){const t=themes(S.lang)[i];if(!t.words)continue;startLesson(t.words,t.title,true);view.quiz.forEach((q,j)=>{q.answered=true;q.correct=!!(j%2);});view.step=5;view.i=0;render();await 0;rows.measure('Lesson summary, theme '+(i+1));}"
};
/* Japanese only. */
const KANJI = "{for(const {c} of KJ()){openKanji(c);await 0;rows.measure('Kanji card '+c);}}";

for (const lang of ["ja", "zh"]) for (const narrow of [false, true]) {
  test(`${lang} long texts in rows wrap, ${narrow ? "320 px" : "phone width"}`, async ({ page }) => {
    test.setTimeout(120000);
    if (narrow) await page.setViewportSize({ width: 320, height: 659 });
    const width = page.viewportSize().width, errors = await openApp(page, lang);
    await addMeasure(page, width);
    const screens = lang === "ja" ? Object.assign({}, SCREENS, { "Kanji card": KANJI }) : SCREENS;
    for (const [name, open] of Object.entries(screens)) {
      const r = await page.evaluate(async code => {
        const before = rows.texts; rows.bad = []; rows.tallest = 0;
        await new (async () => {}).constructor(code)();
        return { texts: rows.texts - before, bad: rows.bad.slice(0, 8), count: rows.bad.length, tallest: rows.tallest, at: rows.tallestAt };
      }, open);
      console.log(`${lang} ${width} px, ${name}: ${r.count} problem(s), tallest row ${r.tallest} px (${r.at})`);
      expect(r.texts, `${lang} ${name}: words measured`).toBeGreaterThan(0);
      expect.soft(r.bad, `${lang} ${name}, ${width} px: ${r.count} problem(s)`).toEqual([]);
    }
    expect(await page.evaluate(() => rows.plays), "play buttons measured").toBeGreaterThan(100);
    expect(await page.evaluate(() => rows.removes), "Remove buttons of My words measured").toBeGreaterThan(0);
    expect(await page.evaluate(() => rows.sources), "source lines of My words measured").toBeGreaterThan(0);
    expect(await page.evaluate(() => rows.bare), "My words rows without a source measured").toBeGreaterThan(0);
    expect(errors, "script errors").toEqual([]);
  });
}
