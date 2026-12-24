"use strict";
/* Language Steps: lessons.js. View state, click handling, placement quiz, lesson flow, review session, settings.
   Files load in the order listed in js/loader.js (APP_FILES); they share one global scope. */
/* ---------- View state ---------- */
let view={s:"home"};
let acts={};
function A(fn){const k="a"+(++A.n);acts[k]=fn;return k;}A.n=0;
document.addEventListener("click",e=>{const b=e.target.closest("[data-a]");if(!b||b.disabled)return;buzz(10);const f=acts[b.dataset.a];if(f)f(e);});
document.addEventListener("change",e=>{if(e.target.id==="lvl"){LVSEL[S.lang]=+e.target.value;view.lvl=null;render();}});
document.addEventListener("input",e=>{if(e.target.id==="vsearch"){const q=e.target.value.trim().toLowerCase();document.querySelectorAll("#vlist li").forEach(li=>{li.style.display=!q||li.dataset.s.includes(q)?"":"none";});return;}if(e.target.id==="tin"&&view.q){view.q.input=e.target.value;const nb=document.getElementById("nextbtn");if(nb)nb.disabled=!canCheck(view.q);}});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(document.getElementById("callout")){const b=closeCallout();if(b&&document.contains(b))b.focus();return;}if(view.sheet){closeSheet();return;}}if(e.key==="Enter"&&e.target.id==="tin"&&view.q&&canCheck(view.q)){checkQ(view.q);render();}});

function goHome(){try{playTok++;speechSynthesis.cancel();}catch(e){}const list=typeof listHome==="function"&&listHome()&&!tdFromTabs;/* an older ui.js from the offline cache has no list */if(list)libSec=null;view=list?{s:"today"}:libSec?{s:"lib",sec:libSec}:{s:"home"};noteText="";render();if(!list)window.scrollTo(0,0);}
function setLang(l){S.lang=l;S.settings.langChosen=Date.now();save();goHome();}/* only for a tap on a language control */
/* System Back (the Android back gesture or button, the browser back button): while a screen that is not a tab screen is open, one history entry is pushed.
   Going back then fires popstate and runs the same Back as the bottom bar (or goes to the tab screen). On a tab screen there is no extra entry, so Back leaves the app. */
/* Chrome skips history entries that a page adds without a tap, so one entry pushed inside the back handler is skipped by the next swipe and the app closes.
   Therefore several entries are pushed while a tap is handled (HIST_BUF) and refilled on later taps; histDepth counts the entries behind the current one. Leaving to a tab screen goes back over the rest. */
const HIST_BUF=8;let histDepth=0,histIgnore=0,histDeep=false,lastBack=null;
function histFill(){if(histIgnore>0)return;while(histDepth<HIST_BUF){try{history.pushState({ls:1},"",location.href);histDepth++;}catch(e){break;}}}
function syncHistory(deep){
  histDeep=deep;
  if(deep){if(histDepth===0)histFill();}
  else if(histDepth>0){const n=histDepth;histDepth=0;histIgnore++;try{history.go(-n);}catch(e){histIgnore--;}}
}
document.addEventListener("click",()=>{if(histDeep&&histDepth<HIST_BUF)histFill();},true);
window.addEventListener("popstate",()=>{
  if(histIgnore>0){histIgnore--;if(histIgnore===0&&histDeep&&histDepth===0)histFill();return;}
  if(histDepth<=0)return;
  histDepth--;
  if(document.getElementById("callout")){closeCallout();}
  else if(view.confirm){view.confirm=false;render();}
  else if(view.sheet){closeSheet();}
  else if(lastBack)lastBack();else goHome();
  if(histDeep&&histDepth===0)histFill();
});

/* ---------- Screens ---------- */
async function genTheme(l,gi){
  const s=await hasAI();if(!s)return "AI is not available in this view. AI is needed to create words for this theme.";
  const known=allWords(l).map(w=>w.w);
  const level=l==="zh"?"the HSK 1 vocabulary list (use HSK 2 words only if HSK 1 has no more words for this theme)":"the JLPT N5 vocabulary list";
  const prompt=`Create a vocabulary set for a learner of ${L[l].full}.
Theme: ${AI_THEMES[gi]}.
Choose 10 common words from ${level} that fit the theme.
Do NOT use any of these words, because the learner already has them: ${known.join(", ")}.
For each word write one short example sentence that uses the word plus simple words.
Rules: literal meanings, no idioms, no metaphors.
Reply with only JSON in this shape:
{"words":[{"w":"the word as normally written","k":"${l==="ja"?"hiragana reading":""}","r":"${l==="zh"?"pinyin with tone marks":"romaji, long vowels written as ou or uu"}","m":"English meaning, 1 to 4 words","ex":["example sentence","reading of the sentence in ${L[l].rd}","literal English translation"]}]}`;
  try{
    const d=await aiJSON(prompt,{cache:false});
    if(!d||!Array.isArray(d.words))throw{code:"invalid_json"};
    const seen=new Set(known),words=[];
    for(const x of d.words){
      if(!(x&&x.w&&x.r&&x.m&&Array.isArray(x.ex)&&x.ex.length===3))continue;
      const w=String(x.w);if(seen.has(w))continue;seen.add(w);
      const o={w,r:String(x.r),m:String(x.m),ex:x.ex.map(String)};if(l==="ja")o.k=String(x.k||x.w);
      words.push(o);if(words.length===10)break;
    }
    if(words.length<5)throw{code:"invalid_json"};
    S[l].gen[gi]=words;save();return "";
  }catch(e){return aiErr(e);}
}
async function startNext(){
  const l=S.lang,n=S.settings.size;let nw=nextWords(l,n),err="";
  while(nw.words.length<n&&nw.needGen!=null){
    view.gen="loading";view.genTitle=nw.genTitle;render();
    err=await genTheme(l,nw.needGen);nw=nextWords(l,n);if(err)break;
  }
  view.gen=err||null;
  if(!nw.words.length){render();return;}
  startLesson(nw.words,nw.titles.join(" and "));
}
async function startTest(i){
  const l=S.lang;let t=themes(l)[i];
  if(!t.words){
    view.gen="loading";view.genTitle=t.title;render();
    const err=await genTheme(l,t.gi);view.gen=err||null;if(err){render();return;}t=themes(l)[i];
  }
  const sh=shuffle(t.words),ws=[];for(let k=0;k<6;k++)ws.push(sh[k%sh.length]);const types=["meaning","listen","type"];
  view={s:"test",title:t.title,words:t.words,qs:ws.map((w,k)=>mkQ(types[k%3],w,l)),i:0,finished:false};render();window.scrollTo(0,0);
}
function screenTest(){
  const v=view,l=S.lang,need=Math.ceil(v.qs.length*5/6);
  if(v.finished){
    const c=v.qs.filter(q=>q.correct).length,pass=c>=need;
    return {row:"title",title:"Test out: "+v.title,prog:`<div class="ptext">Test out: finished</div><div class="psub">Correct: ${c} of ${v.qs.length}</div><div class="bar"><i style="width:100%"></i></div>`,
      main:`<div class="card"><h2>${pass?"Passed":"Not passed"}</h2><p>Correct: ${c} of ${v.qs.length}. The pass mark is ${need}.</p><p>${pass?`${v.words.length===1?"The word":"All "+v.words.length+" words"} in “${esc(v.title)}” ${v.words.length===1?"is":"are"} marked as learned and added to your review list.`:"No words are marked as learned. This theme stays in your normal lessons."}</p></div>`,
      back:{label:"Back",dis:true},next:{label:pass?"Save and go to home":"Go to home",fn:()=>{if(pass){v.words.forEach((w,k)=>{if(!S[l].srs[w.w])S[l].srs[w.w]={b:3,d:Date.now()+(k%4)*DAY,u:Date.now()};});save();}goHome();}}};
  }
  const q=v.qs[v.i];view.q=q;
  const r={row:"title",title:"Test out: "+v.title,exit:true,prog:`<div class="ptext">Test out: question ${v.i+1} of ${v.qs.length}</div><div class="psub">Pass mark: ${need} correct</div><div class="bar"><i style="width:${Math.round(v.i/v.qs.length*100)}%"></i></div>`,
    main:`<div class="card">${qHTML(q,{noAI:true})}</div></div>`,back:{label:"Back",fn:()=>{if(v.i===0){view.confirm=true;render();window.scrollTo(0,0);}else{v.i--;render();window.scrollTo(0,0);}}}};
  if(!q.answered)r.next={label:"Check answer",fn:()=>{checkQ(q);render();},dis:!canCheck(q)};
  else r.next={label:"Continue",fn:()=>{if(v.i>=v.qs.length-1)v.finished=true;else v.i++;render();window.scrollTo(0,0);}};
  return r;
}

/* Placement */
/* Placement: an adaptive search instead of one theme after another (docs/research/placement-test.md, docs/features/placement-quiz.md). Two parts.
   The learner knows the first s themes, s from 0 to the number of themes. Part 1 (words): v.post[s] is the probability of each s. Each question is one word from the theme in the middle of
   the probability (so each answer halves the range). Part 2 (sentences): v.postS[s] is the same for sentences, over the themes 0 to (word 95th percentile + 5), starting flat.
   The answer chances for a known and an unknown theme are in PLACE.lk: words and fill the blank (a guess of 1 in 4, made by about 2 in 3 of the learners who do not know the word), and the tile types (read and build the English, listen and build, build the sentence).
   Each part stops when 90% of the probability lies within 7% of the themes (at least 10) after its minimum, or at its maximum, or when the learner chooses "Finish now".
   The starting theme is the 10th percentile of the sentence result (the word result is the upper limit), so a wrong placement errs towards easier themes. */
const PLACE={min:4,minS:4,maxW:8,maxS:6,max:14,about:12,width:n=>Math.max(10,Math.round(n*0.07)),
  lk:{w:{ok:[0.9,0.16],dk:[0.03,0.42],no:[0.07,0.42]},b:{ok:[0.85,0.16],dk:[0.03,0.42],no:[0.12,0.42]},t:{ok:[0.8,0.03],dk:[0.04,0.55],no:[0.16,0.42]}}};
const PLACE_TYPES=["blank","toEn","listen","build"];
const placeQuant=(p,x)=>{let c=0;for(let s=0;s<p.length;s++){c+=p[s];if(c>=x-1e-9)return s;}return p.length-1;};
const placeCount=(v,part)=>v.qs.filter(q=>q.part===part&&q.answered).length;
function placeUpdate(v,q){
  if(q.upd||q.unit==null||!q.answered)return;q.upd=true;
  const c=PLACE.lk[q.type==="meaning"?"w":q.type==="blank"?"b":"t"],lk=q.correct?c.ok:q.dk?c.dk:c.no;let tot=0;
  const k=q.part===2?"postS":"post";
  v[k]=v[k].map((pr,s)=>{const x=pr*(s>q.unit?lk[0]:lk[1]);tot+=x;return x;});v[k]=v[k].map(x=>x/tot);
}
/* One sentence question of the given type at theme t (or the next lower theme that has a fitting sentence). A sentence is used once per session (v.used). */
function placeSentProbe(v,type,t){
  const l=S.lang;
  for(let k=0;k<PLACE_TYPES.length;k++){
    const ty=PLACE_TYPES[(Math.max(0,PLACE_TYPES.indexOf(type))+k)%4];
    for(let u=t;u>=0;u--){
      const th=CUR[l][u],sents=(th.sents||[]).filter(s=>!v.used.has(s.english));let q=null;
      if(ty==="blank"){
        for(const s of shuffle(sents)){const n=contentToks(s).length;if(n<2||n>8)continue;const w=th.words.find(x=>s.tokens.some(z=>z[0]===x.w));if(!w)continue;q=mkBlank(l,s,w,poolFor(l,th.words));if(q)break;}
      }else{
        const s=shuffle(sents.filter(x=>{const n=contentToks(x).length;return n>=2&&n<=6;}))[0];
        if(s)q=mkBuild(l,s,ty,poolFor(l,th.words));
      }
      if(q){v.used.add(q.sent.english);q.unit=u;q.part=2;return q;}
    }
  }
  return null;
}
function placeProbe(v){
  const l=S.lang,n=CUR[l].length;
  if(v.part===2){
    const t=Math.min(placeQuant(v.postS,0.5),n-1),q=placeSentProbe(v,PLACE_TYPES[v.qs.filter(x=>x.part===2).length%4],t);
    if(q)return q;
  }
  const t=Math.min(placeQuant(v.part===2?v.postS:v.post,0.5),n-1),ws=CUR[l][t].words,seen=new Set(v.qs.map(q=>q.word&&q.word.w));
  const pool=ws.filter(w=>!seen.has(w.w)),w=shuffle(pool.length?pool:ws)[0],q=mkQ("meaning",w,l);q.unit=t;q.part=v.part;return q;
}
/* True when the quiz is over. The end of part 1 starts part 2 and returns false. */
function placeDone(v){
  const l=S.lang,wd=PLACE.width(CUR[l].length);
  if(v.part===1){
    const n=placeCount(v,1);
    if(n<PLACE.maxW&&!(n>=PLACE.min&&placeQuant(v.post,0.95)-placeQuant(v.post,0.05)<=wd))return false;
    const k=Math.min(CUR[l].length,placeQuant(v.post,0.95)+5);v.part=2;v.postS=new Array(k+1).fill(1/(k+1));return false;
  }
  const n=placeCount(v,2);if(n>=PLACE.maxS)return true;
  return n>=PLACE.minS&&placeQuant(v.postS,0.95)-placeQuant(v.postS,0.05)<=wd;
}
function placeFinish(v,q){
  placeUpdate(v,q);const nS=placeCount(v,2),p=nS?v.postS:v.post;
  v.res={start:Math.min(placeQuant(p,0.10),placeQuant(v.post,0.95)),lo:placeQuant(p,0.05),hi:placeQuant(p,0.95),wx:placeQuant(v.post,0.5),sx:nS?placeQuant(v.postS,0.5):null,nS,n:placeCount(v,1)+nS};v.finished=true;
}
function placeState(){const n=CUR[S.lang].length;return {s:"place",part:1,qs:[],i:0,streak:0,finished:false,used:new Set(),post:new Array(n+1).fill(1/(n+1)),postS:null};}
function startPlacement(){
  view=placeState();view.qs.push(placeProbe(view));
  render();window.scrollTo(0,0);
}
/* Opens a placement screen directly (tests/phone/screens.js): type is "blank", "toEn", "listen", "build" (a sentence question at Theme 1) or "result". */
function placeOpenAt(type){
  const n=CUR[S.lang].length;view=placeState();view.part=2;view.postS=new Array(n+1).fill(1/(n+1));
  if(type==="result"){view.res={start:20,lo:15,hi:30,wx:30,sx:24,nS:6,n:14};view.finished=true;}
  else view.qs.push(placeSentProbe(view,type,0));
  render();window.scrollTo(0,0);
}
function screenPlace(){
  const l=S.lang,v=view;
  if(v.finished){
    const {start,lo,hi,n,wx,sx,nS}=v.res,nt=CUR[l].length,lvn=t=>{const x=LEVELS[l][lvOfTheme(l,Math.min(t,nt-1))-1];return x?x[0]:"";};
    return {row:"title",title:"Placement quiz",prog:`<div class="ptext">Placement quiz: finished</div><div class="psub">Questions answered: ${n}</div><div class="bar"><i style="width:100%"></i></div>`,
      main:`<div class="card"><h2>Result</h2><p>Words: ${wx<1?"you do not know the words of Theme 1 yet.":`you know the words of about Themes 1 to ${wx}.`}</p>${sx==null?"":`<p>Sentences: ${sx<1?"you cannot use the sentences of Theme 1 yet.":`you can use the sentences of about Themes 1 to ${sx}.`}</p>`}<p>Your starting theme is Theme ${start+1}${start<nt?", "+esc(CUR[l][start].title):", "+esc(AI_THEMES[0])}.</p><p class="small muted">About 90% sure that your level is between Theme ${lo+1} and Theme ${hi+1}${lvn(start)?" ("+esc(lvn(start))+")":""}. ${nS<PLACE.minS?"You finished early, so this is a rough estimate.":""} You can start at any theme later from All themes.</p>${start?`<p>Themes 1 to ${start} are marked as learned. Their words are added to your review list, spread over the next 4 weeks.</p>`:"<p>No themes are marked as learned.</p>"}</div>`,
      back:{label:"Back",dis:true},next:{label:"Save and go to home",fn:()=>{const st=S[l];st.placed=true;for(let u=0;u<start;u++)CUR[l][u].words.forEach((w,wi)=>{if(!S[l].srs[w.w])S[l].srs[w.w]={b:3,d:Date.now()+((u*7+wi*3)%28)*DAY,u:Date.now()};});save();goHome();}}};
  }
  const q=v.qs[v.i];view.q=q;const est=Math.min(PLACE.max,Math.max(PLACE.about,v.i+3)),pt=q.part===2?"part 2 of 2: sentences":"part 1 of 2: words";
  const r={row:"title",title:"Placement quiz",exit:true,
    prog:`<div class="ptext">Placement quiz, ${pt}. Question ${v.i+1} of about ${est}</div><div class="psub">At most ${PLACE.max} questions. No timer.</div><div class="bar"><i style="width:${Math.round((v.i+1)/est*100)}%"></i></div>`,
    main:`<style>.plq .qarea{min-height:calc(100svh - 365px)}@media (max-height:720px){.plq .qarea{min-height:calc(100svh - 350px)}}</style><div class="plq"><p style="text-align:right;margin:-8px 0 -6px"><button class="btn link" style="min-height:44px;padding:4px 8px;width:auto" data-a="${A(()=>{placeFinish(v,q);render();window.scrollTo(0,0);})}">Finish now</button></p><div class="card">${qHTML(q,{noAI:true})}</div>`,back:{label:"Back",fn:()=>{if(v.i===0){view.confirm=true;render();window.scrollTo(0,0);}else{v.i--;render();window.scrollTo(0,0);}}}};
  if(!q.answered)r.next={label:"Check answer",fn:()=>{checkQ(q);render();},dis:!canCheck(q)};
  else r.next={label:"Continue",fn:()=>{placeUpdate(v,q);if(v.i<v.qs.length-1)v.i++;else if(placeDone(v))placeFinish(v,q);else{v.qs.push(placeProbe(v));v.i++;}render();window.scrollTo(0,0);}};
  return r;
}

/* Lesson */
function cleanTok(a){if(!Array.isArray(a))return[];return a.filter(t=>Array.isArray(t)&&t[0]!=null&&String(t[0]).length).map(t=>[String(t[0]),String(t[1]==null?"":t[1]),String(t[2]==null?"":t[2])]);}
function cleanSent(x){if(!x)return null;const tokens=cleanTok(x.tokens);if(!tokens.length)return null;return{tokens,english:String(x.english||"")};}
const sentText=s=>s.tokens.map(t=>t[0]).join("");
const PUNCT=/^[\s。、，,.!?！？：:；;「」『』“”"'（）()…·\-]+$/;
/* A line never starts with closing punctuation and never ends with opening punctuation: closing punctuation (TRAIL) stays in one group (.tkg) with the token
   before it, opening punctuation (LEAD) with the token after it. The speaker name and colon of a story line (spkSkip) are not grouped: they must stay direct
   children of .gl, because the story reader hides them with a child selector (index.html, data-skip). */
function glossHTML(l,tokens,hw,plain){
  const set=new Set((hw||[]).map(w=>w.w));
  const one=t=>{
    if(PUNCT.test(t[0])||(!t[1]&&!t[2]))return `<span class="tk pu"><span class="tx" lang="${L[l].hl}">${esc(t[0])}</span></span>`;
    return `<button class="tk${set.has(t[0])?" hw":""}" data-a="${A(e=>openWord(l,t,tokens,e))}"><span class="tx" lang="${L[l].hl}">${(()=>{const f=furiFor(l,t);return f?`<ruby>${esc(t[0])}<rt>${esc(f)}</rt></ruby>`:esc(t[0]);})()}</span>${S.settings.gloss&&!plain?`<span class="tr">${esc(t[1])}</span><span class="tm">${esc(t[2])}</span>`:""}</button>`;};
  const skip=spkSkip({tokens}),n=tokens.length;
  let h=tokens.slice(0,skip).map(one).join("");
  for(let i=skip;i<n;){
    let g="",c=0;
    const take=()=>{g+=one(tokens[i++]);c++;};
    while(i<n&&LEAD.test(tokens[i][0]))take();
    if(i<n)take();
    while(i<n&&TRAIL.test(tokens[i][0]))take();
    h+=c>1?`<span class="tkg">${g}</span>`:g;
  }
  return `<div class="gl">${h}</div>`;
}
/* Safari cannot break a word with furigana. When such a word is wider than the line, it gets a smaller font (not below 14 px), so that its mark stays
   directly after it and nothing reaches over the edge. Other browsers break the word, so nothing changes there. */
function fitWords(){
  const tx=[...document.querySelectorAll(".gl .tk:not(.pu)>.tx")];
  tx.forEach(x=>{if(x.style.fontSize)x.style.fontSize="";});
  tx.forEach(x=>{const r=x.querySelector("ruby"),b=x.parentNode,gl=x.closest(".gl");if(!r||!gl.clientWidth||!b.clientWidth)return; // b.clientWidth is 0 for a hidden speaker name
    const st=getComputedStyle(b),room=Math.min(gl.clientWidth,b.clientWidth)-parseFloat(st.paddingLeft)-parseFloat(st.paddingRight);
    for(let n=0,w;n<3&&(w=r.getBoundingClientRect().width)>room+1;n++)x.style.fontSize=Math.max(14,Math.floor(parseFloat(getComputedStyle(x).fontSize)*room/w))+"px";});
}
/* A mark goes down to the line of its character when it is not there: the closing mark of a word that uses more than one line (beside the last character),
   and in Safari a mark beside a word with furigana. CSS cannot do this when readings are shown under the word. Runs after every change of the page (before it
   is painted), when the width changes, when a font arrives and when a section is opened. */
function fitMarks(){
  if(typeof Range==="undefined"||!Range.prototype.getClientRects)return; // no layout (tests without a browser)
  fitWords();
  const marks=[...document.querySelectorAll(".tkg>.tk.pu>.tx")];
  marks.forEach(m=>{if(m.style.marginTop)m.style.marginTop="";});
  /* the box of the first or last character of el, without the furigana */
  const charRect=(el,last)=>{const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentNode.closest("rt")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
    let t=null,n;while((n=w.nextNode())){t=n;if(!last)break;}if(!t)return null;const r=document.createRange(),i=last?t.length-1:0;r.setStart(t,i);r.setEnd(t,i+1);return r.getClientRects()[0]||null;};
  const word=(el,side)=>{let w=el[side];while(w&&w.classList.contains("pu"))w=w[side];return w;};
  marks.map(m=>{const before=word(m.parentNode,"previousElementSibling"),w=before||word(m.parentNode,"nextElementSibling");
    const a=w&&charRect(w.querySelector(".tx"),!!before),b=a&&charRect(m,!before);
    return b&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)<=Math.min(a.height,b.height)/2&&a.bottom>b.bottom?[m,a.bottom-b.bottom]:null;}).forEach(x=>{if(x)x[0].style.marginTop=x[1]+"px";});
}
if(typeof MutationObserver!=="undefined")new MutationObserver(fitMarks).observe(document.documentElement,{childList:true,subtree:true});
window.addEventListener("resize",fitMarks);
document.addEventListener("toggle",fitMarks,true);
if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener("loadingdone",fitMarks);
const TRAIL=/^[。、，,.!?！？：；:;」』”）)…]+$/,LEAD=/^[「『“（(]+$/;
function sentHTML(l,s,hw){return `<div class="sent"><div class="sbody">${glossHTML(l,s.tokens,hw)}${S.settings.showEnglish&&s.english?`<p class="eng">${esc(s.english)}</p>`:""}</div><button class="play" data-a="${A(()=>say(spokenText(s),l))}" aria-label="Play audio" title="Play audio">${PLAY}</button></div>`;}
function builtinEx(l,w,hw){return `<div class="sent"><div class="sbody"><p class="ex" lang="${L[l].hl}">${hl(w.ex[0],hw||[w])}</p>${S.settings.showReading?`<p class="muted" style="margin:0 0 4px">${esc(w.ex[1])}</p>`:""}${S.settings.showEnglish?`<p class="eng">${esc(w.ex[2])}</p>`:""}</div><button class="play" data-a="${A(()=>say(w.ex[0],l))}" aria-label="Play audio" title="Play audio">${PLAY}</button></div>`;}
function voicesFor(l){const c=L[l].code.toLowerCase();let v=voices.filter(x=>x.lang.replace("_","-").toLowerCase()===c);if(!v.length)v=voices.filter(x=>x.lang.toLowerCase().startsWith(l));return v;}
/* Speaker lines: a story line starts with a name and a colon ("Ken ： good morning"). The name and colon are not spoken.
   Each speaker gets a different voice and pitch instead, in the order the speakers first appear in the text. */
function spkSkip(s){const t=s.tokens;return t&&t.length>2&&/^\s*[：:]\s*$/.test(t[1][0])&&!PUNCT.test(t[0][0])?2:0;}
function spkName(s){return spkSkip(s)?s.tokens[0][0]:(s.spk||"");}
function spokenText(s){return s.tokens.slice(spkSkip(s)).map(t=>t[0]).join("");}
function spkMap(lines){const m={};let n=0;lines.forEach(s=>{const k=spkName(s);if(k&&!(k in m))m[k]=n++;});return m;}
/* index of the speaker of line s, or undefined when the text has fewer than 2 speakers */
function spkIdx(map,s){return Object.keys(map).length>1?map[spkName(s)]:undefined;}
const FEM_RE=/female|woman|kyoko|haruka|ayumi|nanami|mizuki|sayaka|mei-?jia|ting-?ting|hanhan|huihui|yaoyao|xiaoxiao|xiaoyi|lili/i;
const SPK_PITCH=[1.1,0.85,1.3,0.7];
/* Sets the voice and pitch of utterance u for speaker number idx. pool = the voices of the language.
   Voices alternate between ones whose name looks female and the others (the name is the only hint the browser gives). */
function applySpeaker(u,pool,idx){
  if(idx==null||idx<0){if(pool[0])u.voice=pool[0];return;}
  const fem=pool.filter(v=>FEM_RE.test(v.name||"")),oth=pool.filter(v=>!FEM_RE.test(v.name||"")),order=[];
  for(let i=0;i<Math.max(fem.length,oth.length);i++){if(fem[i])order.push(fem[i]);if(oth[i])order.push(oth[i]);}
  if(order.length)u.voice=order[idx%order.length];
  u.pitch=SPK_PITCH[idx%SPK_PITCH.length];
}
/* Spoken-word highlight. hlTrack(u,tokens,rootFn,alive) marks the token being spoken by utterance u:
   by the voice's word boundary events when it sends them, otherwise by a timing estimate from the token lengths.
   rootFn returns the element that holds the .tk elements (one per token, in order); alive() says whether this playback is still current. */
const HL={t:[],msPerChar:220};
function hlDom(){document.querySelectorAll(".tk.spoken").forEach(e=>e.classList.remove("spoken"));}
function hlClear(){HL.t.forEach(clearTimeout);HL.t=[];hlDom();}
/* skip = number of leading tokens that are not spoken (a speaker name and colon). */
function hlTrack(u,tokens,rootFn,alive,skip=0){
  if(S.settings.hlWord===false||!tokens||tokens.length<=skip)return;
  const offs=[];let o=0;tokens.forEach((t,i)=>{offs.push(i<skip?-1:o);if(i>=skip)o+=t[0].length;});
  const mark=i=>{if(!alive())return;hlDom();const r=rootFn();if(!r)return;const el=r.querySelectorAll(".tk")[i];if(el)el.classList.add("spoken");};
  const at=c=>{let k=skip;for(let j=skip;j<offs.length;j++)if(offs[j]<=c)k=j;return k;};
  let gotB=false;
  u.onboundary=e=>{if(e.name&&e.name!=="word")return;if(!gotB){gotB=true;HL.t.forEach(clearTimeout);HL.t=[];}mark(at(e.charIndex||0));};
  u.onstart=()=>{
    if(!alive())return;mark(skip);HL.t.forEach(clearTimeout);HL.t=[];
    const per=HL.msPerChar/(0.9*S.settings.speed);let tm=0;
    tokens.forEach((t,i)=>{if(i<skip)return;if(i>skip)HL.t.push(setTimeout(()=>{if(!gotB)mark(i);},tm));tm+=PUNCT.test(t[0])?120:per*t[0].length;});
  };
}
function sayLines(lines,l){
  if(!("speechSynthesis" in window)){note("This browser cannot play speech audio.");return;}
  speechSynthesis.cancel();hlClear();const tok=++playTok,vs=voicesFor(l),map=spkMap(lines);
  const rootAt=k=>()=>{const r=document.querySelectorAll("#main .line");return r.length===lines.length?r[k]:null;};
  lines.forEach((x,k)=>{const u=new SpeechSynthesisUtterance(spokenText(x));u.lang=L[l].code;const si=spkIdx(map,x);
    if(si!=null)applySpeaker(u,vs,si);else{const b=x.speaker==="B";const v=vs.length>1?vs[b?1:0]:vs[0];if(v)u.voice=v;if(vs.length<2)u.pitch=b?0.75:1.25;}
    u.rate=0.9*S.settings.speed;hlTrack(u,x.tokens,rootAt(k),()=>tok===playTok,spkSkip(x));if(k===lines.length-1)u.onend=()=>{if(tok===playTok)hlClear();};speechSynthesis.speak(u);});
}
/* Word reference card */
/* Word callout: tapping a word opens a small box above it (below it when there is no room above) with the reading and the meaning, and reads the word aloud.
   It is not part of render(): render() closes it. The old bottom sheet (openWordSheet, sheetHTML) is kept for when AI is turned on. */
let calloutBtn=null;
function closeCallout(){const c=document.getElementById("callout");if(c)c.remove();if(calloutBtn){calloutBtn.classList.remove("on");calloutBtn.removeAttribute("aria-expanded");}const b=calloutBtn;calloutBtn=null;return b;}
function placeCallout(c,btn){
  const r=btn.getBoundingClientRect(),vw=document.documentElement.clientWidth,hd=document.getElementById("hd"),topLimit=Math.max(0,hd?hd.getBoundingClientRect().bottom:0);
  c.style.visibility="hidden";c.style.maxWidth=Math.min(280,vw-16)+"px";document.body.appendChild(c);
  const w=c.offsetWidth,h=c.offsetHeight,cx=r.left+r.width/2,left=Math.max(8,Math.min(cx-w/2,vw-w-8)),above=r.top-h-12>=topLimit+4;
  /* a word inside a fixed area (the quiz feedback panel) keeps the callout fixed too, so it does not drift when the page scrolls */
  let fixed=false;for(let p=btn;p&&p!==document.body;p=p.parentElement){if(getComputedStyle(p).position==="fixed"){fixed=true;break;}}
  c.style.position=fixed?"fixed":"";const ox=fixed?0:window.scrollX,oy=fixed?0:window.scrollY;
  c.style.left=(left+ox)+"px";c.style.top=((above?r.top-h-12:r.bottom+12)+oy)+"px";
  c.classList.toggle("below",!above);c.style.setProperty("--ax",Math.max(18,Math.min(w-18,cx-left))+"px");c.style.visibility="";
}
function openWord(l,t,toks,e){
  const btn=e&&e.target&&e.target.closest?e.target.closest(".tk,.wordrow"):null;
  if(!btn){openWordSheet(l,t,toks);return;}
  if(calloutBtn===btn&&document.getElementById("callout")){closeCallout();return;}
  const all=()=>[...document.querySelectorAll(".tk:not(.pu)")],idx=all().indexOf(btn);
  closeCallout();
  if(view.s==="player"&&view.playing)plStop(view);/* stopping may redraw the screen, so find the tapped word again */
  const b=document.contains(btn)?btn:all()[idx];if(!b)return;
  const k=allWords(l).find(w=>w.w===t[0]),sh={l,text:t[0],r:k?k.r:t[1],m:k?k.m:t[2],data:null,sent:toks?toks.map(x=>x[0]).join(""):"",tk:toks&&toks.length<=20?toks:null,src:srcLabel()};
  const c=document.createElement("div");c.id="callout";c.className="callout";c.setAttribute("role","status");c.setAttribute("aria-label","Word meaning");
  c.innerHTML=`<span class="cohd"><span class="tx" lang="${L[l].hl}">${esc(sh.text)}</span>${sh.r?`<span class="cor">${esc(sh.r)}</span>`:""}</span><span class="com">${esc(sh.m||"")}</span><i class="coar"></i>`;
  placeCallout(c,b);calloutBtn=b;b.classList.add("on");b.setAttribute("aria-expanded","true");
  if("speechSynthesis" in window)sayText(sh.text,l);/* the word is read aloud when you tap it; without speech the callout still opens (say() would show a note, and a note redraws the screen and closes the callout) */
}
document.addEventListener("click",e=>{if(document.getElementById("callout")&&!e.target.closest("#callout")&&!e.target.closest(".tk,.wordrow"))closeCallout();});
window.addEventListener("resize",closeCallout);
/* The star on the New word card of a lesson saves the word to My words (with its example sentence). */
function starWord(l,w,ev){
  const b=ev.target.closest("button"),sh={l,text:w.w,r:w.r,m:w.m,sent:w.ex[0],tk:w.tk&&w.tk.tokens.length<=20?w.tk.tokens:null,src:srcLabel()};
  toggleSave(sh,true);const s=isSaved(l,w.w);b.classList.toggle("on",s);b.setAttribute("aria-pressed",s);b.setAttribute("aria-label",s?"Remove from My words":"Save to My words");
}
function openWordSheet(l,t,toks){if(view.s==="player"&&view.playing)plStop(view);const k=allWords(l).find(w=>w.w===t[0]);view.sheet={l,text:t[0],r:k?k.r:t[1],m:k?k.m:t[2],state:"",data:null,sent:toks?toks.map(x=>x[0]).join(""):"",tk:toks&&toks.length<=20?toks:null,src:srcLabel()};if(!AI_OFF)loadRef(view.sheet);render();}
function closeSheet(){view.sheet=null;render();}
async function loadRef(sh){
  const c=S[sh.l].ref[sh.text];if(c){sh.data=c;return;}
  sh.state="loading";
  const s=await hasAI();if(!s){sh.state="AI is not available in this view. Only the reading and meaning are shown.";if(view.sheet===sh)render();return;}
  const l=sh.l;
  const prompt=`Give reference information about the ${L[l].full} word "${sh.text}" (reading: ${sh.r}; meaning in context: "${sh.m}") for a beginner who reads ${L[l].rd}, not characters.
Write exactly 3 short example sentences that show how people use this word in everyday life, at beginner level.
${TOKRULES(l)}
Language rules: literal, no idioms, no metaphors, no sarcasm.
Reply with only JSON in this shape:
{"type":"word type, for example noun, verb, adjective, particle, phrase","meaning":"main English meanings, short","note":"1 or 2 literal sentences about how and when people use this word","examples":[{"tokens":[["word","reading","meaning"]],"english":"literal English translation"}]}`;
  try{
    const d=await aiJSON(prompt);
    const data={type:String(d.type||""),meaning:String(d.meaning||""),note:String(d.note||""),examples:(Array.isArray(d.examples)?d.examples:[]).map(cleanSent).filter(Boolean).slice(0,3)};
    S[l].ref[sh.text]=data;const ks=Object.keys(S[l].ref);if(ks.length>150)delete S[l].ref[ks[0]];save();
    sh.data=data;sh.state="";
  }catch(e){sh.state=aiErr(e);}
  if(view.sheet===sh)render();
}
function sheetHTML(){
  const sh=view.sheet;if(!sh)return "";const l=sh.l,d=sh.data;
  return `<div class="scrim" data-a="${A(closeSheet)}"></div><div class="sheet" role="dialog" aria-label="Word reference"><div class="shead"><span class="tx big" lang="${L[l].hl}">${esc(sh.text)}</span><button class="hbtn" data-a="${A(closeSheet)}">Close</button></div>
  <p class="reading" style="text-align:left">${esc(sh.r)}</p><p><strong>${esc((d&&d.meaning)||sh.m)}</strong>${d&&d.type?` <span class="muted">(${esc(d.type)})</span>`:""}</p>
  <div class="inline" style="margin-bottom:8px"><button class="play" aria-label="Play audio" title="Play audio" data-a="${A(()=>sayText(sh.text,l))}">${PLAY}</button><button class="play" data-a="${A(()=>toggleSave(sh))}">${isSaved(l,sh.text)?STATUS.ok+" Saved (tap to remove)":ico("star",18)+" Save word"}</button></div>
  ${d?`${d.note?`<p>${esc(d.note)}</p>`:""}${d.examples.length?`<p class="q" style="margin-top:8px">Everyday examples</p>`:""}${d.examples.map(s=>`<div class="line">${sentHTML(l,s,[{w:sh.text}])}</div>`).join("")}`:`<p class="small"><strong>${sh.state==="loading"?"Loading the usage note and 3 examples. This usually takes 5 to 30 seconds.":esc(sh.state)}</strong></p>`}</div>`;
}
/* AI lesson content */
const TOKRULES=l=>`Token rules: split every sentence into words. Each token is an array of 3 strings: [the word as written, its reading in ${l==="zh"?"pinyin with tone marks":"romaji (write the particles は and を as wa and o)"}, a short literal English meaning, or the grammar function in brackets such as "(topic marker)"]. Punctuation is its own token with an empty reading and an empty meaning. Joining the token texts in order must give the full sentence exactly.`;
function knownList(l,v){return allWords(l).filter(w=>isL(l,w)&&!v.words.includes(w)).map(w=>w.w).slice(-80);}
function baseInfo(l,v){return `Learner: beginner in ${L[l].full}. The learner cannot read the characters yet and relies on ${L[l].rd}.
Lesson words: ${v.words.map(w=>`${w.w} (${w.r}) = ${w.m}`).join("; ")}.
Words the learner already knows: ${knownList(l,v).join(", ")||"none"}.
Grammar point of this lesson: ${v.g[0]}. Pattern: ${v.g[1]}. Explanation: ${v.g[2]}`;}
async function loadA(v,fresh){
  const l=v.lang;v.aState="loading";if(view===v)render();
  const s=await hasAI();if(!s){v.aState="none";if(view===v)render();return;}
  const prompt=`You create study material.
${baseInfo(l,v)}
Tasks:
1. For EACH lesson word, write one short everyday example sentence that uses that word. Use only lesson words, known words and basic grammar words.
2. Write 3 short example sentences that show the grammar point.
3. Write 2 multiple-choice questions that test the grammar point. Each question has 3 sentence options. Exactly one option is correct. The wrong options are wrong only because of the grammar point.
${TOKRULES(l)}
Language rules: literal, no idioms, no metaphors, no sarcasm.
Reply with only JSON in this shape:
{"examples":[{"word":"the lesson word","tokens":[["word","reading","meaning"]],"english":"literal English translation"}],"grammar":{"examples":[{"tokens":[["word","reading","meaning"]],"english":"literal English translation"}],"quiz":[{"question":"instruction in English","options":[{"text":"sentence","reading":"reading of the sentence"}],"answer":0,"why":"one literal sentence that explains why the answer is correct"}]}}`;
  try{
    const d=await aiJSON(prompt,fresh?{cache:false}:{});
    const exs=Array.isArray(d.examples)?d.examples:[],ex={};
    exs.forEach(x=>{const c=cleanSent(x);if(c&&x.word)ex[String(x.word)]=c;});
    v.words.forEach((w,i)=>{if(!ex[w.w]){const c=cleanSent(exs[i]);if(c)ex[w.w]=c;}});
    const gr=d.grammar||{};
    v.gex=(Array.isArray(gr.examples)?gr.examples:[]).map(cleanSent).filter(Boolean).slice(0,3);
    v.gq=(Array.isArray(gr.quiz)?gr.quiz:[]).filter(q=>q&&Array.isArray(q.options)&&q.options.length>=2&&Number.isInteger(q.answer)&&q.answer>=0&&q.answer<q.options.length).slice(0,2).map(q=>{
      const opts=q.options.map((o,i)=>({text:String(o&&o.text!=null?o.text:o),reading:String(o&&o.reading||""),ok:i===q.answer}));const sh=shuffle(opts);
      return {type:"gram",lang:l,question:String(q.question||"Choose the correct sentence."),opts:sh,ans:sh.findIndex(o=>o.ok),why:String(q.why||""),answered:false,correct:false,sel:null,input:"",explain:null,word:null};});
    v.ex=ex;v.aState="";
  }catch(e){v.aState=aiErr(e);}
  if(view===v)render();
}
async function loadB(v,fresh){
  const l=v.lang;v.bState="loading";if(view===v)render();
  const s=await hasAI();if(!s){v.bState="none";if(view===v)render();return;}
  const n=Math.min(12,Math.max(5,v.words.length));
  const prompt=`You create study material.
${baseInfo(l,v)}
Tasks:
1. Write a story of ${n} short sentences about one concrete everyday event with one or two people. Use every lesson word at least once. Use the grammar point at least twice.
2. Write a dialogue of 6 to 10 lines between Person A and Person B in an everyday situation, for example a shop, a station, a restaurant, a phone call or a home. Use lesson words and the grammar point. Use natural everyday speech at beginner level.
${TOKRULES(l)}
Language rules: literal, no idioms, no metaphors, no sarcasm.
Reply with only JSON in this shape:
{"story":{"title":"English title, 2 to 5 words","lines":[{"tokens":[["word","reading","meaning"]],"english":"literal English translation"}]},"dialogue":{"title":"English title, 2 to 5 words","situation":"one English sentence that says where the people are and who they are","lines":[{"speaker":"A","tokens":[["word","reading","meaning"]],"english":"literal English translation"}]}}`;
  try{
    const d=await aiJSON(prompt,fresh?{cache:false}:{});
    const st=d.story||{},lines=(Array.isArray(st.lines)?st.lines:[]).map(cleanSent).filter(Boolean).slice(0,14);
    if(!lines.length)throw{code:"invalid_json"};
    v.story={title:String(st.title||"Story"),lines};
    const di=d.dialogue||{},dl=(Array.isArray(di.lines)?di.lines:[]).map(x=>{const c=cleanSent(x);if(c)c.speaker=String(x.speaker||"A").toUpperCase().startsWith("B")?"B":"A";return c;}).filter(Boolean).slice(0,12);
    v.dia=dl.length?{title:String(di.title||"Dialogue"),situation:String(di.situation||""),lines:dl}:null;
    v.bState="";
  }catch(e){v.bState=aiErr(e);}
  if(view===v)render();
}
/* A lesson remembers where you stopped (S[lang].resume: theme, words, step, item). Starting the same lesson again continues there. */
/* New words step: when a word opens, the word and then its example sentence are read aloud (setting autoRead, on by default).
   Called after the screen is drawn from a tap (start, Continue, Back). Nothing is read again when the screen is redrawn for another reason. */
function readWordCard(){
  const v=view;if(!v||v.s!=="lesson"||v.step!==0||S.settings.autoRead===false||!("speechSynthesis" in window))return;
  const l=v.lang,it=v.items0[v.i],w=it&&it.k==="word"?v.words[it.wi]:null;if(!w)return;
  sayWord(w,l);
  const u=new SpeechSynthesisUtterance(w.ex[0]);u.lang=L[l].code;const vc=voiceFor(l);if(vc)u.voice=vc;u.rate=0.9*S.settings.speed;
  if(w.tk&&S.settings.hlWord!==false){const tok=++playTok;hlClear();hlTrack(u,w.tk.tokens,()=>document.querySelector("#main .sent .gl"),()=>tok===playTok);u.onend=()=>{if(tok===playTok)hlClear();};}
  speechSynthesis.speak(u);
}
/* Quiz questions: when a question opens, the word or sentence it is about is read aloud (setting autoRead): the sentence of "Build the English meaning",
   the sentence of "Listen and build", the word of "What does this word mean?" and "Listen and choose". Never the missing-word question and not the questions
   where you type or say the answer. Called after a tap (start, Continue, Back), not on every redraw. */
function readQuestion(){
  if(S.settings.autoRead===false||!("speechSynthesis" in window))return;
  const v=view;let q=null;
  if(v.s==="lesson"&&v.step===0){const it=v.items0&&v.items0[v.i];q=it&&it.k==="check"?it.q:null;}else if(v.s==="lesson"&&v.step===4)q=v.quiz&&v.quiz[v.i];else if(v.s==="review"&&!v.finished)q=v.qs&&v.qs[v.i];
  if(!q||q.answered)return;
  const l=S.lang;
  if(q.type==="build"&&(q.mode==="toEn"||q.mode==="listen"))sayAt(sentText(q.sent),l,1);
  else if((q.type==="meaning"||q.type==="listen")&&q.word)sayWord(q.word,l);
  else if(q.sound&&q.audio)sayText(q.audio,l);
}
function lessonResumeFor(l,words){const r=S[l]&&S[l].resume;if(!r||!Array.isArray(r.words)||!words||!words.length)return null;return r.ti===themeIdxOf(l,words[0])&&r.words[0]===words[0].w&&r.words.length===words.length?r:null;}
function lessonResumeText(l,r){const n=r.words.length;return r.step===0?"New words, word "+(r.i+1)+" of "+n:STEPS[r.step];}
function lessonSave(v){if(!v||v.s!=="lesson"||v.repeat)return;const l=v.lang,st=S[l];if(v.step===0&&v.i===0)st.resume=null;else st.resume={ti:themeIdxOf(l,v.words[0]),words:v.words.map(w=>w.w),title:v.title,step:v.step,i:v.step===4?0:v.step===0?(v.items0[v.i]||{wi:0}).wi:v.i,u:Date.now()};save();}
function startLesson(words,title,repeat,fresh){
  const l=S.lang,types=["meaning","listen","type","speak"];
  const quiz=buildQuiz(l,words,S[l].lc||0);
  const g=GR[l][grFor(l,themeIdxOf(l,words[0]))];
  view={s:"lesson",lang:l,words,title,repeat:!!repeat,g,sents:((CUR[l][themeIdxOf(l,words[0])]||{}).sents)||[],step:0,i:0,quiz,ex:{},gex:[],gq:[],aState:"loading",bState:"loading",story:null,dia:null,confirm:false,sheet:null};
  {const ch=chapter(l,themeIdxOf(l,words[0]));view.story=ch?{title:ch.title,lines:ch.lines}:null;view.aState="none";view.bState="";}
  view.items0=buildCheckins(l,words);
  const rs=!repeat&&!fresh?lessonResumeFor(l,words):null;
  if(rs){view.step=Math.max(0,Math.min(rs.step,5));
    if(view.step===0){const wi=Math.max(0,Math.min(rs.i,words.length-1));view.i=Math.max(0,view.items0.findIndex(it=>it.k==="word"&&it.wi===wi));}/* resume.i in step 0 is a word index */
    else view.i=view.step>=4?0:Math.max(0,Math.min(rs.i,lessonItemCount(view)-1));}
  else if(fresh&&!repeat&&S[l].resume){S[l].resume=null;save();}
  render();window.scrollTo(0,0);
  readWordCard();readQuestion();
}
/* New words step: the words are split into groups of at most 3, as equal as possible (5 words: 3+2, 10 words: 3+3+2+2). After the word cards of a group comes a check: one question per word of the group,
   in mixed order, and from the second group on one more question on a word of an earlier group. Question types rotate: recall, listen, meaning. Check answers are practice only:
   they change no review data and are not part of the Summary (the Quiz step asks every word again). Items: {k:"word",wi} and {k:"check",q,wi (last word of the group),n,m}. */
function checkinSizes(n){const g=Math.max(1,Math.ceil(n/3)),b=Math.floor(n/g),x=n%g;return Array.from({length:g},(_,i)=>b+(i<x?1:0));}
function buildCheckins(l,words){
  const items=[];let at=0,c=0;
  checkinSizes(words.length).forEach((sz,gi)=>{
    const grp=words.slice(at,at+sz);
    for(let k=0;k<sz;k++)items.push({k:"word",wi:at+k});
    const ws=grp.map(w=>({w,e:false}));
    if(gi>0)ws.push({w:shuffle(words.slice(0,at))[0],e:true});
    const qs=shuffle(ws).map(x=>{const t=["recall","listen","meaning"][c++%3],q=t==="recall"?mkRecall(x.w,l):mkQ(t,x.w,l);if(x.e)q.earlier=true;return q;});
    qs.forEach((q,k)=>items.push({k:"check",q,wi:at+sz-1,n:k+1,m:qs.length}));
    at+=sz;
  });
  return items;
}
/* the answer of a check question is counted once (q.upd), when Continue is pressed; the tally is practice only and is not shown or saved */
function checkinCount(v,q){if(q.upd||!q.answered)return;q.upd=true;v.ck=v.ck||{n:0,ok:0};v.ck.n++;if(q.correct)v.ck.ok++;}
function lessonItemCount(v){const n=v.items0.length;return [n,1+v.gq.length,1,1,v.quiz.length,1][v.step];}
/* End of the Quiz step: every question answered wrongly (also "I do not know") is asked once more, at most 5, as a new question with again=true.
   Speak questions and Match the pairs are not repeated, and a wrong repeat is not repeated again. Built once per lesson view (v.rq). */
function lessonRepeatStart(v){
  if(v.rq)return false;
  const bad=v.quiz.filter(q=>q.answered&&!q.correct&&!q.again&&q.type!=="speak"&&q.type!=="match").slice(0,5);
  v.rq={first:v.quiz.length,n:bad.length};
  bad.forEach(q=>v.quiz.push(mkAgain(q)));
  return bad.length>0;
}
function lessonMove(d){
  const v=view;const n=lessonItemCount(v);
  if(d>0&&v.step===0){const it=v.items0[v.i];if(it&&it.k==="check")checkinCount(v,it.q);}
  if(d>0){if(v.i<n-1)v.i++;else if(v.step===4&&lessonRepeatStart(v))v.i++;else{v.step++;v.i=0;}}
  else{if(v.i>0)v.i--;else if(v.step>0){v.step--;v.i=lessonItemCount(v)-1;}}
  if(v.step===2&&!v.sents.length){v.step+=d>0?1:-1;v.i=d>0?0:lessonItemCount(v)-1;}
  lessonSave(v);
  render();window.scrollTo(0,0);
  readWordCard();readQuestion();
}
function aiMsg(st,what){return st==="none"?"This version has no AI. "+what:st;}
function screenLesson(){
  const v=view,l=S.lang,ws=v.words,n=lessonItemCount(v);
  const unitLabel=(v.repeat?"Repeat: ":"Lesson: ")+v.title;
  const itemNames=["Word","Grammar item","","","Question",""];
  const it0=v.step===0?v.items0[v.i]:null;
  const inRep=!!(v.rq&&v.rq.n&&v.step===4&&v.i>=v.rq.first),nq=v.rq&&v.rq.n?v.rq.first:v.quiz.length;
  const counts=[v.items0.length,1+v.gq.length,1,1,v.quiz.length,1];let pos=0;for(let k=0;k<v.step;k++)pos+=counts[k];pos+=v.i;const total=counts.reduce((a,b)=>a+b,0);
  let pct=Math.round(pos/total*100);if(v.rq&&v.rq.n)pct=Math.max(v.shown||0,pct);v.shown=pct;/* the bar never moves backwards once the repeats have started */
  const r={row:"title",title:unitLabel,exit:true,
    prog:`<div class="ptext">Step ${v.step+1-(!v.sents.length&&v.step>2?1:0)} of ${v.sents.length?6:5}: ${STEPS[v.step]}</div><div class="psub">${v.step===0&&it0.k==="check"?"Check: question "+it0.n+" of "+it0.m:inRep?"Repeat: question "+(v.i-v.rq.first+1)+" of "+v.rq.n:itemNames[v.step]&&n>1?itemNames[v.step]+" "+(v.step===0?it0.wi+1:v.i+1)+" of "+(v.step===0?ws.length:v.step===4?nq:n):""}</div><div class="bar"><i style="width:${pct}%"></i></div>`,
    back:{label:"Back",fn:()=>{if(v.step===0&&v.i===0)goHome();else lessonMove(-1);}},next:{label:"Continue",fn:()=>lessonMove(1)}};
  let h="";
  const retry=(fn,label)=>`<p><button class="btn sec full" data-a="${A(fn)}">${label}</button></p>`;
  if(v.step===0){
    if(it0.k==="check"){
      const q=it0.q;view.q=q;
      h=`<div class="card">${qHTML(q)}</div>`;
      if(!q.answered)r.next={label:"Check answer",fn:()=>{checkQ(q);render();},dis:!canCheck(q)};
    }else{
    const w=ws[it0.wi],ex=v.ex[w.w];
    const sv=isSaved(l,w.w);
    h=`<div class="card hasstar"><button class="ibtn starbtn${sv?" on":""}" aria-label="${sv?"Remove from My words":"Save to My words"}" aria-pressed="${sv}" data-a="${A(ev=>starWord(l,w,ev))}">${ico("star",22)}</button><p class="q">New word</p>${glyph(l,w)}${readingHTML(l,w)}${wholeReadingNote(l,w)}<p class="meaning">${esc(w.m)}</p><p class="center"><button class="play" data-a="${A(()=>sayWord(w,l))}" aria-label="Play audio" title="Play audio">${PLAY}</button></p></div>
    <div class="card"><p class="q">Example</p>${ex?sentHTML(l,ex,[w]):w.tk?sentHTML(l,w.tk,[w]):builtinEx(l,w)}${!ex&&v.aState==="loading"?`<p class="small muted" style="margin-top:6px">The word-by-word version is loading.</p>`:""}</div>`;
    }
  }else if(v.step===1){
    if(v.i===0){
      const g=v.g;
      h=`<div class="card"><h2>Grammar: ${esc(g[0])}</h2><p class="pattern" lang="${L[l].hl}">${esc(g[1])}</p><p>${esc(g[2])}</p><p class="q">Example</p>${sentHTML(l,{tokens:g[3],english:g[4]},[])}</div>
      <div class="card"><p class="q">More examples</p>${v.gex.length?v.gex.map(s=>`<div class="line">${sentHTML(l,s,[])}</div>`).join(""):v.aState==="loading"?`<p class="small">3 more examples and 2 grammar questions are loading.</p>`:`<p class="small"><strong>${esc(aiMsg(v.aState,"Only the built-in example is shown."))}</strong></p>${v.aState!=="none"?retry(()=>loadA(v,true),"Try again"):""}`}</div>`;
    }else{
      const q=v.gq[v.i-1];view.q=q;
      h=`<div class="card"><p class="small muted" style="margin:0 0 4px">Grammar question ${v.i} of ${v.gq.length}</p>${qHTML(q,{noAI:true})}</div>`;
      r.back={label:"Back",fn:()=>lessonMove(-1)};
      if(!q.answered)r.next={label:"Check answer",fn:()=>{checkQ(q);render();},dis:!canCheck(q)};
    }
  }else if(v.step===2){
    h=`<div class="card"><h2>Sentences</h2><p class="small muted">These sentences use this lesson’s words. Lesson words are underlined. Tap any word to open its reference card.</p><p><button class="play" data-a="${A(()=>sayLines(v.sents,l))}">${PLAY}Play all sentences</button></p>${v.sents.map(x=>`<div class="line">${sentHTML(l,x,ws)}</div>`).join("")}</div>`;
  }else if(v.step===3){
    if(v.bState==="loading"){h=`<div class="card"><h2>Story</h2><p>Writing a story and a dialogue with this lesson’s words and grammar. This usually takes 20 to 90 seconds.</p></div>`;r.next.dis=true;}
    else if(v.story){
      h=`<div class="card"><h2>${esc(v.story.title)}</h2><p class="small muted">Lesson words are underlined. Tap any word to open its reference card.</p><p><button class="play" data-a="${A(()=>sayLines(v.story.lines,l))}">${PLAY}Play whole story</button></p>${v.story.lines.map(x=>`<div class="line">${sentHTML(l,x,ws)}</div>`).join("")}${AI_OFF?"":retry(()=>loadB(v,true),"Write a new story and dialogue")}</div>`;
    }else{
      h=`<div class="card"><h2>Practice sentences</h2><p class="small"><strong>${esc(aiMsg(v.bState,"The practice sentences below replace the story."))}</strong></p>${v.bState!=="none"?retry(()=>loadB(v,true),"Try to write the story again"):""}${ws.map(w=>`<div class="line">${builtinEx(l,w,ws)}</div>`).join("")}</div>`;
    }
  }else if(v.step===4){
    const q=v.quiz[v.i];view.q=q;
    h=`<div class="card">${inRep&&v.i===v.rq.first?`<p class="small muted" style="margin:0 0 6px">${plural(v.rq.n,"question")} to repeat. The first answer counts for your review.</p>`:""}${qHTML(q)}</div>`;
    r.back={label:"Back",fn:()=>lessonMove(-1)};
    if(!q.answered){if(q.type==="speak")r.next={label:"Continue",dis:true};else r.next={label:"Check answer",fn:()=>{checkQ(q);render();},dis:!canCheck(q)};}
  }else{
    /* Only the first answers count (questions without again); a repeat never changes the result. */
    const firsts=v.quiz.filter(q=>!q.again),own=firsts.filter(q=>!q.earlier),ear=firsts.filter(q=>q.earlier);
    const res=ws.map(w=>({w,ok:own.filter(q=>q.word===w).every(q=>q.correct)}));
    const correct=own.filter(q=>q.correct).length,gc=v.gq.filter(q=>q.correct).length,ec=ear.filter(q=>q.correct).length;
    const earMsg=!ear.length?"":ec===ear.length?(ear.length>1?"They moved":"It moved")+" to a longer review interval.":ec===0?(ear.length>1?"They are":"It is")+" due again now.":"The correct ones moved to a longer review interval. The others are due again now.";
    h=`<div class="card"><h2>Summary</h2><p>You finished ${esc(unitLabel)}.</p><p>Quiz result: ${correct} of ${own.length} correct.</p>${ear.length?`<p>Earlier words: ${ec} of ${ear.length} correct. ${earMsg}</p>`:""}${v.gq.length?`<p>Grammar questions: ${gc} of ${v.gq.length} correct.</p>`:""}<p>Grammar point: ${esc(v.g[0])}.</p></div>
    <div class="card"><h2>Words</h2><ul class="units">${res.map(x=>`<li><span>${cjk(l,x.w.w)} ${esc(x.w.r)}<br><span class="status">${esc(x.w.m)}</span></span><span class="status">${x.ok?"Correct":"Incorrect: added to today’s review"}</span></li>`).join("")}</ul></div>
    <div class="card"><p class="small muted" style="margin:0">${STATUS.ok} Progress saved in ${storeWhere}.</p></div>`;
    if(!v.saved){v.saved=true;res.forEach(x=>{const e=S[l].srs[x.w.w];if(!e||!x.ok)srsSet(l,x.w.w,x.ok);});ear.forEach(q=>srsSet(l,q.word.w,q.correct));if(!v.repeat){S[l].gi++;{const gd=S[l].grDone||(S[l].grDone=[]),gx=GR[l].indexOf(v.g);if(!gd.includes(gx))gd.push(gx);}S[l].lc=(S[l].lc||0)+1;S[l].lst=(S[l].lst||0)+1;S[l].lastLesson=ws.map(w=>w.w);histPush(l,"Lesson: "+v.title);}S[l].resume=null;save();}
    h+=recsHTML(l,{k:"lesson",ti:themeIdxOf(l,ws[0]),g:GR[l].indexOf(v.g)});
    r.back={label:"Back",fn:()=>lessonMove(-1)};
    r.next={label:"Go to home",fn:goHome};
  }
  r.main=h;return r;
}

/* Review */
function startReview(given,recap){
  const l=S.lang;const ws=given&&given.length?given:shuffle(dueList(l)).slice(0,10);
  const types=S.settings.speaking?["meaning","listen","type","speak"]:["meaning","listen","type"],nt=types.length;
  const pool=poolFor(l,ws),qs=ws.map((w,i)=>{if(i%4===1){const s2=pool.find(x=>x.tokens.some(z=>z[0]===w.w));const b=s2&&mkBlank(l,s2,w,pool);if(b)return b;}return recap?mkQ(types[i%nt],w,l):i%nt===3?mkQ("speak",w,l):reviewQ(w,l,i);});
  const c=pool.filter(x=>{const n=contentToks(x).length;return n>=2&&n<=7;});if(c.length&&!recap)qs.push(mkBuild(l,shuffle(c)[0],"build",pool));
  view={s:"review",qs,i:0,finished:false};render();window.scrollTo(0,0);readQuestion();
}
function screenReview(){
  const v=view;
  if(v.finished&&v.mis){const n=misList(S.lang).length;
    return {row:"title",title:"Mistakes",prog:`<div class="ptext">Mistakes: finished</div><div class="psub">Still in Mistakes: ${n}</div><div class="bar"><i style="width:100%"></i></div>`,
      main:`<div class="card"><h2>Mistakes session finished</h2><p>Correct: ${v.qs.filter(q=>q.correct).length} of ${v.qs.length}.</p><p>Questions you answered correctly are removed from Mistakes. Questions you answered incorrectly stay in Mistakes for your next session.</p><p>Still in Mistakes: ${n}.</p></div>`,
      back:{label:"Back",dis:true},next:{label:"Go to home",fn:goHome}};}
  if(v.finished&&v.sents){const c=v.qs.filter(q=>q.correct).length;
    return {row:"title",title:"Sentences",prog:`<div class="ptext">Sentences: finished</div><div class="psub">Correct: ${c} of ${v.qs.length}</div><div class="bar"><i style="width:100%"></i></div>`,
      main:`<div class="card"><h2>Sentences session finished</h2><p>Correct: ${c} of ${v.qs.length}.</p><p>Sentences you answered incorrectly are saved in Mistakes, where you can repeat them.</p></div>`,
      back:{label:"Back",dis:true},next:{label:"Go to home",fn:()=>{histPush(S.lang,"Sentences");save();goHome();}}};}
  if(v.finished){const c=v.qs.filter(q=>q.correct).length;
    return {row:"title",title:"Review",prog:`<div class="ptext">Review: finished</div><div class="psub">Correct: ${c} of ${v.qs.length}</div><div class="bar"><i style="width:100%"></i></div>`,
      main:`<div class="card"><h2>Review finished</h2><p>Correct: ${c} of ${v.qs.length}.</p><p>Words you answered correctly move to a longer review interval. Words you answered incorrectly are due again now.</p></div>${recsHTML(S.lang,{k:"review"})}`,
      back:{label:"Back",dis:true},next:{label:"Go to home",fn:()=>{histPush(S.lang,"Review");save();goHome();}}};}
  const q=v.qs[v.i];view.q=q;const nm=v.mis?"Mistakes":v.sents?"Sentences":"Review";
  const r={row:"title",title:nm,exit:true,prog:`<div class="ptext">${nm}: question ${v.i+1} of ${v.qs.length}</div><div class="psub">Each answer is saved when you check it.</div><div class="bar"><i style="width:${Math.round(v.i/v.qs.length*100)}%"></i></div>`,
    main:`<div class="card">${qHTML(q)}</div>`,back:{label:"Back",fn:()=>{if(v.i===0){view.confirm=true;render();window.scrollTo(0,0);}else{v.i--;render();window.scrollTo(0,0);readQuestion();}}}};
  if(!q.answered){if(q.type==="speak")r.next={label:"Continue",dis:true};else r.next={label:"Check answer",fn:()=>{checkQ(q);render();},dis:!canCheck(q)};}
  else r.next={label:"Continue",fn:()=>{if(v.mis&&!q.correct&&!q.again){const x=misList(S.lang).find(m=>m.id===q.mid),nq=x&&misRebuild(x,S.lang);q.again=true;if(nq){nq.again=true;v.qs.push(nq);}}if(v.i>=v.qs.length-1)v.finished=true;else v.i++;render();window.scrollTo(0,0);readQuestion();}};
  return r;
}

/* Settings */
/* "Start screen": the one-page list of today or the four tabs (S.settings.home). */
function startCard(){
  if(typeof TD_DEFAULT!=="string"||typeof listHome!=="function")return "";
  return uiCard(`<h2>Start screen</h2><p class="small muted">“One page” shows the list of today. “Tabs” shows Learn, Practise, Listen and Travel.</p>${uiSeg([["list","One page"],["tabs","Tabs"]],(S.settings.home||TD_DEFAULT),k=>{S.settings.home=k;if(k==="list")tdFromTabs=false;save();render();})}`);
}
/* "Colours": dark (default), light, or the setting of the phone (S.settings.colours, applied by lsColours in index.html). */
function coloursCard(){
  return uiCard(`<h2>Colours</h2><p class="small muted">“Same as the phone” uses the light or dark mode of this device.</p>${uiSeg([["dark","Dark"],["light","Light"],["phone","Same as the phone"]],S.settings.colours,k=>{S.settings.colours=k;save();render();})}`);
}
/* Device check lines about the offline copy of the lessons (window.LS_STORE is set in js/loader.js; absent when the content is bundled). */
function storageLines(){
  const s=window.LS_STORE;if(!s)return `<p>Offline copy of the lessons: not used. The lessons are part of the app files.</p>`;
  const a=s.cache==="ok"?`Offline copy of the lessons: saved on this device (${s.kb>1023?(s.kb/1024).toFixed(1)+" MB":s.kb+" KB"}).`:"Offline copy of the lessons: could not be saved on this device (storage is full or blocked). The app needs the internet to start.";
  const b=s.persisted===true?"The browser keeps this copy unless you clear the site data.":s.persisted===false?"The browser may remove this copy when the phone is low on storage or when the site is not opened for some days. Your progress stays in your account. Adding the app to the Home Screen lowers this risk.":"Checking whether the browser keeps this copy.";
  return `<p>${a}</p><p>${b}</p>`;
}
function screenSettings(){
  const st=S.settings,m=speakMode();
  const tg=(key,label,desc)=>`<label class="toggle"><input type="checkbox" ${st[key]?"checked":""} data-a="${A(()=>{st[key]=!st[key];save();render();})}"><span><strong>${label}</strong><br><span class="small muted">${desc}</span></span></label>`;
  const rd=(val,label,desc,avail)=>`<label class="toggle"><input type="radio" name="sm" ${m===val?"checked":""} ${avail?"":"disabled"} data-a="${A(()=>{st.speakMode=val;save();render();})}"><span><strong>${label}</strong>${avail?"":" (not available in this browser)"}<br><span class="small muted">${desc}</span></span></label>`;
  const vz=voiceFor("zh"),vj=voiceFor("ja");
  const reset=l=>view.reset===l?`<div class="confirm"><p><strong>Reset all ${L[l].name} progress?</strong> This deletes placement, learned words, review data and AI-created words for ${L[l].name}.</p><div class="inline"><button class="btn pri" data-a="${A(()=>{S[l]=blank();save();view.reset=null;render();})}">Reset ${L[l].name}</button><button class="btn sec" data-a="${A(()=>{view.reset=null;render();})}">Keep progress</button></div></div>`:`<button class="btn sec full" style="margin-bottom:10px" data-a="${A(()=>{view.reset=l;render();})}">Reset ${L[l].name} progress</button>`;
  return {row:"title",title:"Settings",prog:`<div class="ptext">Settings</div><div class="psub">Changes are saved immediately.</div>`,
    main:`${startCard()}${coloursCard()}<div class="card"><h2>Display and audio</h2>${tg("showReading","Show pinyin and romaji","Shows the pronunciation guide under words and answer options.")}${tg("autoRead","Read words and sentences aloud","In a lesson, each new word and then its example sentence are read aloud when the word opens. In quizzes, the word or sentence of a question is read aloud when the question opens (not the missing-word questions). You can still tap the speaker button or any word.")}${tg("hlWord","Highlight the spoken word","Marks the word being spoken in stories, podcast episodes and conversations. Some voices do not report word positions. The highlight then follows an estimate and can be slightly early or late.")}${tg("gloss","Show word-by-word reading and meaning","Shows the reading and English meaning under each word in sentences. Tap a word to open its reference card.")}${tg("showEnglish","Show full English translation","Shows the English translation under each sentence.")}</div><div class="card"><h2>Furigana (Japanese)</h2>${[["fade","Fade as I learn kanji","Readings appear above kanji you have not learned yet."],["always","Always","Readings appear above every kanji."],["never","Never","No readings above kanji."]].map(([k,t,d])=>`<label class="toggle"><input type="radio" name="furi" ${(S.settings.furi||"fade")===k?"checked":""} data-a="${A(()=>{S.settings.furi=k;save();render();})}"><span><strong>${t}</strong><br><span class="small muted">${d}</span></span></label>`).join("")}</div><div class="card"><h2>Audio speed</h2><p class="small muted">Applies to all audio in the app.</p>${speedHTML()}${tg("speaking","Speaking questions","Includes questions where you say a word aloud.")}${tg("vib","Vibration","Short vibration on every tap. One vibration for a correct answer, three for an incorrect answer.")}${view.vibMsg?`<p class="small"><strong>${esc(view.vibMsg)}</strong></p>`:""}<button class="btn sec full" data-a="${A(()=>{let ok=false;try{ok=!!(navigator.vibrate&&navigator.vibrate(300));}catch(e){}view.vibMsg=ok?"Vibration request sent. If your phone did not vibrate, this view or this phone blocks vibration.":"This browser or this view does not support vibration.";render();})}">Test vibration</button></div>
    <div class="card"><h2>Lesson size</h2>${[5,10,15].map(n=>`<label class="toggle"><input type="radio" name="ls" ${st.size===n?"checked":""} data-a="${A(()=>{st.size=n;save();render();})}"><span><strong>${plural(n,"new word")} per lesson</strong><br><span class="small muted">About ${plural(n*2,"minute")}.</span></span></label>`).join("")}</div><div class="card"><h2>Speaking method</h2>${rd("recognize","Speech recognition","The app listens and checks the word automatically.",!!SR)}${rd("record","Record and compare","You record yourself, play both recordings, and mark yourself.",canRecord)}${rd("self","Listen and self-check","You play the audio, say the word, and mark yourself. No microphone is used.",true)}</div>
    <div class="card"><h2>Microphone test</h2><p class="small muted">This test shows whether this view can use the microphone and speech recognition. It uses the language of the selected tab.</p>${view.mic?`<ul class="small">${view.mic.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}<button class="btn sec full" data-a="${A(micTest)}">Run microphone test</button></div>
        ${accountCard()}${dataCard()}<div class="card"><h2>Credits</h2><p class="small" style="margin:0">Kanji stroke order: KanjiVG, by Ulrich Apel, licensed CC BY-SA 3.0. Kanji meanings and readings: KANJIDIC2, by the Electronic Dictionary Research and Development Group, licensed CC BY-SA 4.0.</p><p class="small" style="margin:8px 0 0">Japanese pitch accent: the Kanjium database. The pitch accent notation, verb particle data, phonetics, homonyms and other additions or modifications to EDICT, KANJIDIC or KRADFILE were provided by Uros O. through his free database. Licensed CC BY-SA 4.0.</p></div><div class="card"><h2>Device check</h2><p>Chinese voice: ${vz?"found ("+esc(vz.name)+")":"not found. Audio may play in the wrong accent or not at all."}</p><p>Japanese voice: ${vj?"found ("+esc(vj.name)+")":"not found. Audio may play in the wrong accent or not at all."}</p><p>Progress is saved to your account.</p>${storageLines()}</div>
    <div class="card"><h2>Reset</h2>${reset("zh")}${reset("ja")}</div>`,
    back:{label:"Back",fn:goHome},next:{label:"Done",fn:goHome}};
}

