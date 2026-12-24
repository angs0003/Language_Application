"use strict";
/* Language Steps: today.js. The daily list: what it contains, the answers, and the review schedule. No screen code.
   Files load in the order listed in js/loader.js (APP_FILES); they share one global scope.
   State: S[l].phr = {phraseText:{b,d,u,lp}} (review timing of travel phrases, stepped by srsStep);
   S[l].today = {d:"YYYY-MM-DD", n:number of lists built that day, items:[{k,key,type,s,rep?,x?}], ans:[true|false|null|"seen"], u}.
   items holds every list of the day, one after the other (s = the number of the list). ans[i] answers items[i]; items are answered in order.
   null means "I do not know". An item is stored by its key and looked up in S and the content each time, so a sync that replaces S is safe. */
const TD_SIZE=10,TD_OTHERS=3,TD_DUE=3;
const tdDay=d=>{const p=n=>String(n).padStart(2,"0");return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;};
function tdDate(){return tdDay(new Date());}
/* A list dated more than 1 day after the date of this device comes from a wrong clock: it is replaced, and it does not win a sync. */
function tdTooFar(date){const d=new Date(tdDate()+"T12:00:00");d.setDate(d.getDate()+1);return date>tdDay(d);}

/* ---------- Content lookup ---------- */
/* All travel phrases of one language in TRIP order: say (polite form) and hear lines, by their text. */
function tdPhrases(l){
  const say=new Map(),hear=new Map();
  TRIP[l].forEach((x,i)=>{const d=trip(l,i)._p,add=(m,s)=>{const t=sentText(s);if(!m.has(t))m.set(t,{s,sit:x.t,i});};
    d.say.forEach(y=>add(say,y.p));d.hear.forEach(s=>add(hear,s));});
  return {say,hear};
}
const tdReading=s=>s.tokens.map(t=>t[1]).filter(Boolean).join(" ");

/* ---------- Building a list ---------- */
/* A stored mistake that can be answered with one tap: grammar choice or fill the blank. Build-a-sentence mistakes cannot.
   "Choose your reply." (travel practice) is left out: the stored mistake does not hold the line that was heard. */
function tdMisOk(m){
  if(!m||!Array.isArray(m.opts)||m.opts.length<2)return false;
  if(m.k==="gram")return m.question!=="Choose your reply."&&m.opts.some(o=>o.ok);
  if(m.k==="blank"){const t=m.sent&&m.sent.tokens&&m.sent.tokens[m.idx];return !!t&&m.opts.some(o=>o.text===t[0]);}
  return false;
}
/* Words, saved words and mistakes that are due, oldest first. */
function tdOthers(l,used){
  const out=[],add=(k,key,type,due)=>{if(!used.has(k+"|"+key))out.push({k,key,type,due});};
  dueList(l).forEach(w=>add("word",w.w,"word",S[l].srs[w.w].d||0));
  savedDue(l).filter(x=>x.m).forEach(x=>add("saved",x.w,"saved",x.d||0));
  misList(l).filter(tdMisOk).forEach(m=>add("mis",m.id,"mistake",m.t||0));
  return out.sort((a,b)=>a.due-b.due).map(({k,key,type})=>({k,key,type}));
}
function tdTravel(l,used,target){
  const {say,hear}=tdPhrases(l),phr=S[l].phr,now=Date.now(),taken=new Set();
  const free=t=>!used.has("phr|"+t)&&!taken.has(t);
  const item=(t,type)=>{taken.add(t);return {k:"phr",key:t,type};};
  const due=Object.keys(phr).filter(t=>(say.has(t)||hear.has(t))&&free(t)&&phr[t].d<=now).sort((a,b)=>phr[a].d-phr[b].d||phr[a].u-phr[b].u);
  const review=due.slice(0,Math.min(TD_DUE,target)).map(t=>item(t,say.has(t)?"say":"meaning"));
  const heard=()=>[...hear.keys()].filter(t=>!phr[t]&&free(t)).concat(due.filter(t=>hear.has(t)&&free(t)));
  /* One listen item per list: a due "hear" line that is already in the list, or else one more line. */
  const fill=[];let listen=review.find(x=>hear.has(x.key));
  if(listen)listen.type="listen";
  else if(review.length<target){const t=heard()[0];if(t!==undefined)fill.push(item(t,"listen"));}
  let room=target-review.length-fill.length;
  const pairs=[...say.keys()].filter(t=>!phr[t]&&free(t)).slice(0,Math.floor(room/2));
  pairs.forEach(t=>taken.add(t));room-=pairs.length*2;
  heard().slice(0,room).forEach(t=>{fill.push(item(t,"meaning"));room--;});
  due.filter(free).slice(0,room).forEach(t=>review.push(item(t,say.has(t)?"say":"meaning")));
  /* Each new phrase: "learn" first, and "say" later in the list. */
  const out=review;
  pairs.forEach((t,i)=>{out.push({k:"phr",key:t,type:"learn"});if(i>0)out.push({k:"phr",key:pairs[i-1],type:"say"});});
  out.push(...fill);
  if(pairs.length)out.push({k:"phr",key:pairs[pairs.length-1],type:"say"});
  return out;
}
/* used: "k|key" of the items that must not be in the list. */
function tdBuild(l,used){
  const others=tdOthers(l,used),travel=tdTravel(l,used,TD_SIZE-Math.min(others.length,TD_OTHERS));
  return travel.concat(others.slice(0,TD_SIZE-travel.length));
}

/* ---------- The list of today ---------- */
/* Writes the state on this device without a new S.updatedAt and without a sync: making a list is not an action of the learner,
   and a new S.updatedAt would make the next pull ignore newer progress details from another device. */
function tdStore(){try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}}
/* Marks unanswered items that can no longer be shown (for example a saved word that was removed) as "seen", so that the list can continue. */
function tdSkipGone(l){
  const t=S[l].today;let changed=false;
  while(t.ans.length<t.items.length&&!tdResolve(l,t,t.ans.length)){t.ans.push("seen");changed=true;}
  if(changed)tdStore();
}
/* Returns S[l].today for the date of this device and makes the list when there is none or the stored list is from an earlier date.
   A list dated 1 day later (made on a device in another time zone) is kept; a list dated further ahead is replaced. Returns null when there is nothing to do. */
function tdEnsure(l){
  const date=tdDate();let t=S[l].today;
  if(!t||t.d<date||tdTooFar(t.d)){
    const items=tdBuild(l,new Set()).map(x=>Object.assign(x,{s:1}));
    if(!items.length)return null;
    t=S[l].today={d:date,n:1,items,ans:[],u:Date.now()};tdStore();
  }
  tdSkipGone(l);return t;
}
/* State of the current list: {date, list, first, total, answered, next, done}. first and next are indexes in tdItems(l); next is null when the list is finished. */
function tdState(l){
  const t=tdEnsure(l);if(!t)return null;
  let first=t.items.findIndex(x=>(x.s||1)===t.n);if(first<0)first=0;
  const next=t.ans.length<t.items.length?t.ans.length:null;
  return {date:t.d,list:t.n,first,total:t.items.length-first,answered:Math.max(0,t.ans.length-first),next,done:next===null};
}

/* ---------- Items with text and options ---------- */
/* The same seed always gives the same order, so a reload shows the same options. */
function tdShuffle(a,seed){
  let h=2166136261;for(let i=0;i<seed.length;i++)h=Math.imul(h^seed.charCodeAt(i),16777619);
  const rnd=()=>{h=(h+0x6D2B79F5)|0;let x=Math.imul(h^(h>>>15),1|h);x^=x+Math.imul(x^(x>>>7),61|x);return ((x^(x>>>14))>>>0)/4294967296;};
  const out=a.slice();for(let i=out.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;
}
/* The right option and up to 2 wrong ones, in a fixed order. pools: lists of candidates, the first list is used first. same(a,b): b must not be shown next to a. */
function tdOptions(right,pools,same,seed){
  const out=[Object.assign({},right,{ok:true})];
  for(const pool of pools)for(const c of tdShuffle(pool,seed)){if(out.length>=3)break;if(!out.some(o=>same(o,c)))out.push(Object.assign({},c,{ok:false}));}
  return tdShuffle(out,seed+"|order");
}
const tdOpt=(text,reading,meaning)=>({text,reading:reading||"",meaning:meaning||""});
/* One stored item with everything the screen shows, or null when its phrase, word or mistake no longer exists. */
function tdResolve(l,t,i){
  const x=t.items[i],seed=t.d+"|"+i+"|"+x.type+"|"+x.key;
  const r={i,date:t.d,k:x.k,key:x.key,type:x.type,list:x.s||1,rep:!!x.rep,answered:i<t.ans.length,answer:i<t.ans.length?t.ans[i]:undefined,text:"",reading:"",meaning:"",situation:"",options:[]};
  if(x.k==="phr"){
    const P=tdPhrases(l),isSay=x.type==="learn"||x.type==="say",map=isSay?P.say:P.hear,e=map.get(x.key)||(isSay?P.hear:P.say).get(x.key);
    if(!e)return null;
    const opt=p=>tdOpt(sentText(p.s),tdReading(p.s),p.s.english);
    Object.assign(r,opt(e),{situation:e.sit,tokens:e.s.tokens});
    if(x.type==="learn")return r;
    const all=[...map.values()],same=x.type==="say"?(a,b)=>a.text===b.text||a.meaning===b.meaning:(a,b)=>a.meaning===b.meaning;
    r.options=tdOptions(opt(e),[all.filter(p=>p.i===e.i).map(opt),all.filter(p=>p.i!==e.i).map(opt)],same,seed);
    return r;
  }
  if(x.k==="word"||x.k==="saved"){
    let w;
    if(x.k==="word")w=allWords(l).find(y=>y.w===x.key);
    else{const s=savedList(l).find(y=>y.w===x.key);if(s&&s.m)w={w:s.w,r:s.r,m:s.m};}
    if(!w)return null;
    const opt=y=>tdOpt(y.w,y.r,y.m);
    Object.assign(r,opt(w),{kana:w.k||""});
    r.options=tdOptions(opt(w),[allWords(l).map(opt)],(a,b)=>a.text===b.text||sameMeaning(a.meaning,b.meaning),seed);
    return r;
  }
  const m=x.x||misList(l).find(y=>y.id===x.key);
  if(!tdMisOk(m))return null;
  r.mk=m.k;
  if(m.k==="gram"){
    const opt=o=>tdOpt(o.text,o.reading,o.english),right=opt(m.opts.find(o=>o.ok));
    Object.assign(r,{question:m.question,big:m.big||"",why:m.why||"",plain:!!m.plain,text:right.text,reading:right.reading,meaning:right.meaning});
    r.options=tdOptions(right,[m.opts.filter(o=>!o.ok).map(opt)],(a,b)=>a.text===b.text,seed);
  }else{
    const right=m.sent.tokens[m.idx][0],opt=o=>tdOpt(o.text,o.reading,"");
    Object.assign(r,{sent:m.sent,idx:m.idx,tokens:m.sent.tokens,text:sentText(m.sent),reading:tdReading(m.sent),meaning:m.sent.english});
    r.options=tdOptions(opt(m.opts.find(o=>o.text===right)),[m.opts.filter(o=>o.text!==right).map(opt)],(a,b)=>a.text===b.text,seed);
  }
  return r;
}
/* Every item of today (all lists). An item that can no longer be shown has gone:true. */
function tdItems(l){
  const t=tdEnsure(l);if(!t)return [];
  return t.items.map((x,i)=>tdResolve(l,t,i)||{i,k:x.k,key:x.key,type:x.type,list:x.s||1,rep:!!x.rep,answered:i<t.ans.length,answer:t.ans[i],gone:true,options:[]});
}

/* ---------- Answers ---------- */
/* value: true (right), false (wrong) or null ("I do not know"); "seen" for a "learn" item. index must be the next unanswered item.
   shown: the item ({date,key,type}) that was on the screen at the tap. A sync can replace the list, so an answer for another item is refused. Returns true when the answer was stored. */
function tdAnswer(l,index,value,shown){
  const t=S[l].today;if(!t||index!==t.ans.length||index>=t.items.length)return false;
  const x=t.items[index];
  if(shown&&(shown.date!==t.d||shown.key!==x.key||shown.type!==x.type))return false;
  if(x.type==="learn"?value!=="seen":!(value===true||value===false||value===null))return false;
  t.ans.push(value);t.u=Date.now();
  if(x.type!=="learn"){
    const ok=value===true;
    /* Only the first answer changes the schedule; the repeat at the end does not. */
    if(!x.rep){
      if(x.k==="phr"){const e=S[l].phr[x.key]||{b:0,d:0};srsStep(e,ok);S[l].phr[x.key]=e;}
      else if(x.k==="word")srsSet(l,x.key,ok);
      else if(x.k==="saved"){const s=savedList(l).find(y=>y.w===x.key);if(s)srsStep(s,ok);}
      else if(ok){const m=misList(l).find(y=>y.id===x.key);if(m){x.x=m;misRemove(l,x.key);}}/* the copy keeps the answered item visible */
      if(!ok)t.items.push(Object.assign({},x,{rep:true}));
    }
  }
  save();tdSkipGone(l);return true;
}
/* The items that another list of today must not contain: those answered correctly. */
const tdUsed=t=>new Set(t.items.filter((x,i)=>t.ans[i]===true).map(x=>x.k+"|"+x.key));
/* True when the current list is finished and "Do 10 more" has items to add. */
function tdCanMore(l){const t=tdEnsure(l);return !!t&&t.ans.length>=t.items.length&&tdBuild(l,tdUsed(t)).length>0;}
/* "Do 10 more": adds another list, without the items that were already answered correctly today. Only when the current list is finished.
   Returns false when the list is not finished or there is nothing left. */
function tdMore(l){
  const t=tdEnsure(l);if(!t||t.ans.length<t.items.length)return false;
  const items=tdBuild(l,tdUsed(t));
  if(!items.length)return false;
  t.n++;t.items.push(...items.map(x=>Object.assign(x,{s:t.n})));t.u=Date.now();save();return true;
}
