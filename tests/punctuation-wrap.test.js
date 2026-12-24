/* Line breaks and punctuation: glossHTML (js/lessons.js) keeps closing punctuation in one group (.tkg) with the token before it and opening punctuation
   with the token after it. The speaker name and colon of a story line stay direct children of .gl. Run: node tests/punctuation-wrap.test.js */
const { makeDom, wait, ready } = require("./helpers");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };
(async () => {
  const dom = makeDom({ db: null, failures }); await ready(dom); await wait(20);
  const W = dom.window, d = W.document;
  /* The groups of a sentence: each direct child of .gl as the list of its token texts (words have a reading and a meaning, punctuation has none). */
  const groups = tokens => {
    const box = d.createElement("div");
    box.innerHTML = W.eval(`glossHTML("ja",${JSON.stringify(tokens.map(t => /^[^。、，,.!?！？：；:;「」『』“”（）()…]+$/.test(t) ? [t, "r", "m"] : [t, "", ""]))},[],true)`);
    return [...box.querySelector(".gl").children].map(c => (c.classList.contains("tkg") ? [...c.children] : [c]).map(x => x.textContent));
  };
  const is = (tokens, want, msg) => check(JSON.stringify(groups(tokens)) === JSON.stringify(want), msg + ": " + JSON.stringify(groups(tokens)));
  for (const p of ["。", "、", "，", ",", ".", "!", "?", "！", "？", "：", "；", ":", ";", "」", "』", "”", "）", ")", "…"])
    is(["です", "ね", p], [["です"], ["ね", p]], "closing " + p + " stays with the word before");
  for (const p of ["「", "『", "“", "（", "("]) is(["は", p, "はい", "ね"], [["は"], [p, "はい"], ["ね"]], "opening " + p + " stays with the word after");
  is(["「", "はい", "」", "。", "ね"], [["「", "はい", "」", "。"], ["ね"]], "quoted word with a full stop");
  is(["は", "。", "「", "はい"], [["は", "。"], ["「", "はい"]], "full stop before an opening bracket");
  is(["（", "「", "はい"], [["（", "「", "はい"]], "two opening marks");
  is(["は", "「"], [["は"], ["「"]], "opening mark at the end");
  is(["。", "は"], [["。"], ["は"]], "closing mark at the start");
  is(["Ken", "：", "おはよう", "！"], [["Ken"], ["："], ["おはよう", "！"]], "speaker name and colon are not grouped");
  is(["Ken", "：", "「", "はい", "」"], [["Ken"], ["："], ["「", "はい", "」"]], "opening mark after a speaker colon");

  /* The text of a word button without its furigana. */
  const word = el => { const c = el.querySelector(".tx").cloneNode(true); c.querySelectorAll("rt").forEach(e => e.remove()); return c.textContent; };

  /* All sentences of the content: the token order is unchanged, and no group border is before closing or after opening punctuation. */
  const r = W.eval(`(()=>{const bad=[];let n=0;const box=document.createElement("div"),CLOSE=/^[。、，,.!?！？：；:;」』”）)…]+$/,OPEN=/^[「『“（(]+$/;
    const test=(l,tokens)=>{n++;box.innerHTML=glossHTML(l,tokens,[],true);
      const got=[...box.querySelectorAll(".tk .tx")].map(x=>{const c=x.cloneNode(true);c.querySelectorAll("rt").forEach(e=>e.remove());return c.textContent;});
      if(got.join("\\u0001")!==tokens.map(t=>t[0]).join("\\u0001"))bad.push("order: "+got.join(""));
      const g=[...box.querySelector(".gl").children],skip=spkSkip({tokens});let at=0;
      g.forEach((c,i)=>{const size=c.classList.contains("tkg")?c.children.length:1,first=tokens[at][0],last=tokens[at+size-1][0];
        if(i>skip&&CLOSE.test(first))bad.push("starts with "+first+": "+got.join(""));
        if(i<g.length-1&&OPEN.test(last))bad.push("ends with "+last+": "+got.join(""));at+=size;});};
    const walk=(l,o,depth)=>{if(!o||depth>8)return;if(typeof o==="string"){if(o.includes(" / ")&&o.includes(" = "))test(l,parseLine(o).tokens);return;}
      if(typeof o!=="object")return;if(Array.isArray(o.tokens)&&o.tokens.length)test(l,o.tokens);for(const k in o)walk(l,o[k],depth+1);};
    for(const l of ["ja","zh"]){walk(l,themes(l),0);walk(l,GR[l],0);for(let i=0;chapter(l,i);i++)walk(l,chapter(l,i),0);TRIP[l].forEach((x,i)=>walk(l,trip(l,i),0));walk(l,casualList(l),0);}
    return {n,bad:bad.slice(0,5)};})()`);
  check(r.n > 1000, "sentences of the content were checked: " + r.n);
  check(!r.bad.length, "content: token order and group borders " + r.bad.join(" | "));

  /* Story reader: the hidden name and colon are the first two direct children of .gl. */
  let lines = 0; const wrong = [];
  for (const l of ["ja", "zh"]) {
    W.eval(`S.lang="${l}";S.settings.sub="both"`);
    for (let i = 0; W.eval(`!!chapter("${l}",${i})`); i++) {
      W.eval(`openChapter(${i});view.shown=chapter("${l}",${i}).lines.length;render()`);
      d.querySelectorAll('.brow[data-skip="2"]').forEach(row => {
        lines++;
        const x = W.eval(`chapter("${l}",${i}).lines[${row.dataset.line}]`), kids = [...row.querySelector(".gl").children];
        if (![0, 1].every(k => kids[k].classList.contains("tk") && word(kids[k]) === x.tokens[k][0])) wrong.push(l + " chapter " + i + " line " + row.dataset.line);
      });
    }
  }
  check(lines > 50, "story lines with a speaker were checked: " + lines);
  check(!wrong.length, "story lines: name and colon are direct children of .gl " + wrong.slice(0, 5).join(", "));
  failures.forEach(f => console.log("FAIL:", f));
  console.log(failures.length ? failures.length + " failure(s)." : "Punctuation wrap test OK.");
  process.exit(failures.length ? 1 : 0);
})().catch(e => { console.log("FAIL:", e.message); process.exit(1); });
