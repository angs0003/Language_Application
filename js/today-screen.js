"use strict";
/* Language Steps: today-screen.js. The one-page start screen: today’s list. The data and the rules are in js/today.js.
   Files load in the order listed in js/loader.js (APP_FILES); they share one global scope.
   One DOM for every size: .td-list (answered items), .td-detail (tablets only) and .td-now (the current item). index.html places them.
   View fields: tdShow (index of the listen item whose text is shown), tdMenu (the menu is open), tdKey (what was drawn last, for scrolling). */
const TD_LOCK_MS=350;
let tdLock=0,tdMute=false;
const TD_NO_SOUND="This device did not play the sound. Read the text instead.";

/* ---------- Sound ---------- */
function tdSound(ok){tdMute=!ok;const n=document.getElementById("tdnote");if(n)n.hidden=ok;}
function tdSpeak(text,l){
  try{
    speechSynthesis.cancel();
    const u=new SpeechSynthesisUtterance(text);u.lang=L[l].code;const v=voiceFor(l);if(v)u.voice=v;u.rate=0.9*S.settings.speed;
    u.onstart=()=>tdSound(true);
    u.onerror=e=>{if(!["interrupted","canceled","not-allowed"].includes(e&&e.error))tdSound(false);};
    speechSynthesis.speak(u);
  }catch(e){tdSound(false);}
}
/* The text that the device voice reads for an item, or "" when there is nothing to read in the target language. Japanese words are read from kana. */
function tdSpeech(l,it){
  if(it.mk==="gram"&&it.plain)return /[\u3040-\u30ff\u3400-\u9fff]/.test(it.big||"")?it.big:"";
  if(l==="ja"&&(it.k==="word"||it.k==="saved")){const w=it.kana?null:allWords(l).find(y=>y.w===it.text);return it.kana||(w&&w.k)||it.text;}
  return it.text;
}
/* After a tap, the next item is read aloud. Not when that would give the answer (say, mistake). */
function tdAutoRead(l){
  if(!S.settings.autoRead)return;
  const s=tdState(l);if(!s||s.done)return;
  const it=tdItems(l)[s.next];
  if(["learn","meaning","listen","word","saved"].includes(it.type)){const t=tdSpeech(l,it);if(t)tdSpeak(t,l);}
}

/* ---------- Taps ---------- */
/* A second tap directly after an answer would answer the next item: taps are ignored for TD_LOCK_MS. An error shows the tabs. */
const tdTap=fn=>e=>{if(Date.now()-tdLock<TD_LOCK_MS)return;try{fn(e);}catch(x){tdFail(x);}};
function tdPick(l,it,value){
  if(!tdAnswer(l,it.i,value,it)){render();return;}
  tdLock=Date.now();
  if(value!=="seen")buzz(value===true?30:[40,60,40]);
  render();
  tdAutoRead(l);
}
function tdMoreTap(l){if(tdMore(l)){tdLock=Date.now();render();tdAutoRead(l);}else render();}
function tdMenu(open){view.tdMenu=open;render();if(open){const b=document.querySelector("#sheet .tdclose");if(b)b.focus();}else{const b=document.querySelector("#bbar .tdmenub");if(b)b.focus();}}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&view.s==="today"&&view.tdMenu&&!document.getElementById("callout"))tdMenu(false);});

/* ---------- Parts ---------- */
const tdLang=(l,t,cls)=>`<span class="${cls||""}" lang="${L[l].hl}">${esc(t)}</span>`;
const tdRead=t=>S.settings.showReading&&t?`<p class="tdr">${esc(t)}</p>`:"";
/* words: the words can be tapped (callout). Only for text that is not an open question. */
function tdText(l,it,words){
  if(words&&it.tokens)return `<div class="tdtx">${glossHTML(l,it.tokens,[],true,true)}</div>`;
  return `<p class="tdtx"><span lang="${L[l].hl}">${esc(it.text)}</span></p>`;
}
const tdReadingOf=(l,it)=>l==="ja"&&it.kana&&it.kana!==it.text?it.kana+" · "+it.reading:it.reading;
function tdPlay(l,text,label,cls){return `<button class="play ${cls||""}" aria-label="${esc(label)}" data-a="${A(tdTap(()=>tdSpeak(text,l)))}">${ico("speaker",cls==="tdbig"?32:22)}</button>`;}
function tdDone(l,it){
  const mark=it.type==="learn"?"":it.answer===true?`<span class="tdok">${STATUS.ok} Correct.</span> `:`<span class="tdno">${STATUS.no} ${it.answer===null?"You did not know.":"Not correct."}</span> `;
  let body;
  if(it.mk==="gram")body=`<p class="small muted">${esc(it.question)}</p>${it.big?`<p class="tdtx">${tdLang(l,it.big)}</p>`:""}<p class="${it.plain?"":"tdtx"}">${it.plain?esc(it.text):tdLang(l,it.text)}</p>${it.plain?"":tdRead(it.reading)}<p>${mark}${esc(it.meaning||it.why)}</p>`;
  else body=`${tdText(l,it,true)}${tdRead(tdReadingOf(l,it))}<p>${mark}${esc(it.meaning)}</p>`;
  const sp=tdSpeech(l,it);
  return `<div class="card tddone" data-i="${it.i}"><div class="tddt">${body}</div>${sp?tdPlay(l,sp,"Listen to "+sp):""}</div>`;
}
const tdKind=it=>it.type==="learn"?"You say":it.type==="say"?"Choose what you say":it.type==="meaning"?"You will hear. What does it mean?":it.type==="listen"?"Listen. What does it mean?"
  :it.type==="word"?"Word. What does it mean?":it.type==="saved"?"Your saved word. What does it mean?":it.mk==="blank"?"Choose the missing word":"A mistake from before";
function tdOpts(l,it){
  const target=it.type==="say"||it.mk==="blank"||(it.mk==="gram"&&!it.plain);
  return `<div class="stack tdopts">${it.options.map(o=>`<button class="opt tdopt" data-a="${A(tdTap(()=>tdPick(l,it,o.ok)))}">${target?tdLang(l,o.text,"cjk2")+(S.settings.showReading&&o.reading?`<span class="tr2">${esc(o.reading)}</span>`:""):esc(it.mk==="gram"?o.text:o.meaning)}</button>`).join("")}</div>${uiBtn("I do not know",tdTap(()=>tdPick(l,it,null)),"link")}`;
}
function tdNow(l,it){
  const sp=tdSpeech(l,it),note=`<p class="tdnote" id="tdnote" role="status" ${tdMute?"":"hidden"}>${TD_NO_SOUND}</p>`;
  let mid="",foot="";
  if(it.type==="learn"){
    mid=`${tdText(l,it,true)}${tdRead(it.reading)}<p class="tdmean">${esc(it.meaning)}</p>`;
    foot=`<div class="tdrow">${uiBtn("Listen",tdTap(()=>tdSpeak(sp,l)),"sec")}${uiBtn("Next",tdTap(()=>tdPick(l,it,"seen")),"pri")}</div>`;
  }else{
    if(it.type==="say")mid=`<p class="tdq">${esc(it.meaning)}</p>`;
    else if(it.type==="listen")mid=`${tdPlay(l,sp,"Listen","tdbig")}${view.tdShow===it.i?tdText(l,it,false)+tdRead(it.reading):uiBtn("Show the text",tdTap(()=>{view.tdShow=it.i;render();}),"link")}`;
    else if(it.mk==="gram")mid=`<p class="tdq">${esc(it.question)}</p>${it.big?`<p class="tdtx">${tdLang(l,it.big)}</p>`:""}`;
    else if(it.mk==="blank")mid=`<p class="tdtx" lang="${L[l].hl}">${it.tokens.map((t,i)=>i===it.idx?`<span class="blank">＿＿</span>`:esc(t[0])).join("")}</p>${tdRead(it.tokens.map((t,i)=>i===it.idx?"___":t[1]).filter(Boolean).join(" "))}${S.settings.showEnglish?`<p>${esc(it.meaning)}</p>`:""}`;
    else mid=`<div class="tdline">${tdText(l,it,false)}${tdPlay(l,sp,"Listen")}</div>${tdRead(tdReadingOf(l,it))}`;
    foot=tdOpts(l,it);
  }
  return `<section class="card tdnow" aria-label="Current item" data-i="${it.i}" data-type="${it.type}"><p class="tdkind">${it.rep?"Again. ":""}${it.situation?esc(it.situation)+" · ":""}<strong>${tdKind(it)}</strong></p><div class="tdmid">${mid}</div>${note}${foot}</section>`;
}
/* The card after the last item: “Do 10 more” and at most one other button. */
function tdFinish(l,items,s){
  const asked=s?items.slice(s.first).filter(x=>x.type!=="learn"&&!x.gone):[],right=asked.filter(x=>x.answer===true).length;
  let second="";
  if(!S[l].placed)second=uiBtn("Start placement quiz",tdTap(startPlacement),"sec");
  else{const x=planSteps(l,1,true)[0];if(x){const i=stepInfo(l,x);second=uiBtn(esc(i.title),tdTap(i.start),"sec");}}
  const more=s&&tdCanMore(l)?uiBtn("Do 10 more",tdTap(()=>tdMoreTap(l)),"pri"):"";
  return `<section class="card tdnow tdfin" aria-label="Current item"><div class="tdmid"><h2>${s?"Today’s list is finished":"There is nothing to practise now"}</h2>${asked.length?`<p>${right} of ${plural(asked.length,"answer")} correct.</p>`:""}<p class="small muted">Your progress is saved.</p></div>${more}${second}</section>`;
}
/* Tablets: the words of a phrase and the facts of its situation. Nothing here may give the answer of an open question:
   the words are those of the last answered item, and a fact with Japanese or Chinese text or with a word of the right meaning is left out. */
const TD_COMMON=new Set("this that with your have there please what will does here they them from when".split(" "));
function tdSafe(line,it){
  if(/[\u3040-\u30ff\u3400-\u9fff]/.test(line))return false;
  const words=t=>(String(t).toLowerCase().match(/[a-z]{4,}/g)||[]).filter(x=>!TD_COMMON.has(x));
  const answer=new Set(words(it.meaning));return !words(line).some(x=>answer.has(x));
}
/* A word of an earlier phrase that is the asked word, or has the asked meaning. */
const tdAsked=(t,it)=>(!!it.text&&(t[0]===it.text||t[0]===it.kana))||(!!t[2]&&!!it.meaning&&sameMeaning(t[2],it.meaning));
/* shown: the answered items that may be on the screen. */
function tdDetail(l,shown,cur){
  const open=cur&&cur.type!=="learn";
  const src=cur&&!open?cur:shown.filter(x=>x.tokens&&(!cur||x.key!==cur.key)).pop();
  let h="";
  if(src){
    const all=src.tokens.filter(t=>!PUNCT.test(t[0])&&(t[1]||t[2])),words=open?all.filter(t=>!tdAsked(t,cur)):all;
    /* While a question is open, the earlier phrase itself is left out when it contains the asked word. */
    const whole=!open||(words.length===all.length&&!(cur.text&&src.text.includes(cur.text)));
    const rows=words.map(t=>`<li><button class="tdw" data-a="${A(tdTap(()=>tdSpeak(typeof kanaOf==="function"?kanaOf(t[0],l):t[0],l)))}">${tdLang(l,t[0],"tdwt")}<span class="tdwm">${S.settings.showReading&&t[1]?`<span class="small muted">${esc(t[1])}</span><br>`:""}${esc(t[2])}</span>${ico("speaker",18)}</button></li>`).join("");
    h+=uiCard(`<h2>${src===cur?"Words of this phrase":"Words of your last answer"}</h2>${src===cur||!whole?"":`<p>${tdLang(l,src.text,"cjk2")}<br><span class="small muted">${esc(src.meaning)}</span></p>`}<ul class="tdwords">${rows}</ul>`);
  }
  if(open)h+=uiCard(`<p class="small muted">The words of this item show here after your answer.</p>`);
  const sit=cur&&cur.situation&&TRIP[l].find(x=>x.t===cur.situation);
  if(sit){
    const keep=a=>(a||[]).filter(x=>!open||tdSafe(x,cur)),list=(t,a)=>a.length?`<h2>${t}</h2><ul>${a.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:"";
    const body=list("Good to know",keep(sit.facts))+list("Etiquette",keep(sit.etiq));
    if(body)h+=uiCard(`<p class="lbl">${esc(sit.t)}</p>${body}`);
  }
  return h;
}

/* ---------- The screen ---------- */
/* While a question is open, an answered card must not give its answer: the same item (a “say” item or a repeat has an earlier card),
   the same text or the same meaning is left out. The card returns after the answer. */
const tdGives=(x,cur)=>(x.k===cur.k&&x.key===cur.key)||(!!cur.text&&x.text===cur.text)||(!!cur.meaning&&!!x.meaning&&sameMeaning(x.meaning,cur.meaning));
function tdMenuHTML(){
  const rows=TABS.map(([k,ic,t])=>uiRow(uiTileIcon(ic),t,"",()=>openFromMenu(k))).join("")+uiRow(uiTileIcon("user"),"Settings","",()=>openFromMenu("settings"));
  return `<button class="scrim" aria-label="Close menu" tabindex="-1" data-a="${A(()=>tdMenu(false))}"></button><div class="sheet tdsheet" role="dialog" aria-label="Menu"><h2>Menu</h2><div class="list">${rows}</div><button class="btn sec full tdclose" data-a="${A(()=>tdMenu(false))}">Close</button></div>`;
}
/* Draws the window at the bottom when the content changed (a new item, another language, shown text). */
function tdBottom(){const list=document.querySelector(".td-list");if(list)list.scrollTop=list.scrollHeight;window.scrollTo(0,document.documentElement.scrollHeight);}
function screenToday(){
  const l=S.lang,v=view,s=tdState(l),items=tdItems(l),cur=s&&!s.done?items[s.next]:null;
  const shown=items.filter(x=>x.answered&&!x.gone&&!(cur&&cur.type!=="learn"&&tdGives(x,cur))),done=shown.map(x=>tdDone(l,x)).join("");
  const note=noteText?uiCard(`<p><strong>${esc(noteText)}</strong></p>`):"";
  const main=`<h1 class="sr">Today’s list, ${L[l].name}</h1><div class="td"><div class="td-list">${done}</div><aside class="td-detail" aria-label="Details">${tdDetail(l,shown,cur)}</aside><div class="td-now">${note}${cur?tdNow(l,cur):tdFinish(l,items,s)}</div></div>`;
  const pos=cur?Math.min(s.answered+1,s.total):0,other=LANG_OPTS.find(o=>o[0]!==l),mine=LANG_OPTS.find(o=>o[0]===l);
  const bar=`<div class="tdbar">${uiBar(!s?0:s.answered/s.total*100)}<div class="tdbarrow"><span class="tdcount" aria-live="polite">${cur?`${pos} of ${s.total}`:"List finished"}</span><button class="langb" aria-label="Language: ${mine[2]}. Change to ${other[2]}" data-a="${A(tdTap(()=>setLang(other[0])))}"><span lang="${L[l].hl}">${mine[1]}</span></button><button class="ibtn tdmenub" aria-label="Menu" aria-haspopup="dialog" aria-expanded="${!!v.tdMenu}" data-a="${A(()=>tdMenu(true))}">${ico("menu")}</button></div></div>`;
  const key=[l,s&&s.date,s&&s.answered,s&&s.next,v.tdShow].join("|");
  const list=document.querySelector(".td-list"),keep=list?list.scrollTop:0;
  return {today:true,main,bar,sheet:v.tdMenu?tdMenuHTML():"",back:v.tdMenu?{fn:()=>tdMenu(false)}:null,
    after:()=>{if(v.tdKey!==key){v.tdKey=key;tdBottom();}else{const n=document.querySelector(".td-list");if(n)n.scrollTop=keep;}}};
}
/* An app that stays open overnight: when it is shown again, a list from an earlier date is replaced. */
function tdNewDay(){
  if(document.visibilityState==="hidden"||view.s!=="today")return;
  const t=S[S.lang].today;if(t&&t.d<tdDate()){view.tdShow=undefined;render();}
}
document.addEventListener("visibilitychange",tdNewDay);
window.addEventListener("pageshow",tdNewDay);
window.addEventListener("resize",()=>{if(view.s==="today")tdBottom();});
/* The browser must not restore an old scroll position when a history entry is removed (System Back). */
try{history.scrollRestoration="manual";}catch(e){}
