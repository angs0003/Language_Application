"use strict";
/* Language Steps: sync.js. Database sync with Supabase (word_progress, activity, user_settings).
   Files load in the order listed in js/loader.js (APP_FILES); they share one global scope. */
/* ---------- Database sync (Supabase) ----------
   Tables: word_progress (one row per word), activity (one row per finished item),
   user_settings (one row per user), user_lines (one row per episode line, js/episodes.js). See supabase.sql.
   user_lines has two writers: the app writes its own columns (EP_APP_COLS) and the renhome runner writes the rest (line, level_tag, new_words, note, state "waiting"/"done").
   The app never upserts a whole row over the runner's columns, and lines sync in their own step, so a missing table does not stop the other tables. */
const DB=window.LS_DB||null;
let dbUser=null,dbMsg="",dbT=null,syBusy=false,syAgain=false,dbPulled=false,dbPulling=null,dbBase=null,dbOk=false;
const dbLast={w:{},a:{},s:""};
const iso=t=>t?new Date(t).toISOString():null;
const ms=t=>t?Date.parse(t):0;
function stateRows(st,uid){
  const words=[],acts=[];
  for(const l of ["zh","ja"]){
    const s=st[l],saved={};(s.saved||[]).forEach(x=>{saved[x.w]=x;});
    const keys=new Set([...Object.keys(s.srs||{}),...Object.keys(saved)]);
    keys.forEach(w=>{const e=(s.srs||{})[w],x=saved[w];
      words.push({user_id:uid,lang:l,word:w,box:e?e.b:(x?x.b||0:0),due:iso(e?e.d:(x?x.d:0)),saved:!!x,reading:x?x.r||"":"",meaning:x?x.m||"":"",sentence:x?x.s||"":"",source:x?x.src||"":"",saved_box:x?x.b||0:0,saved_due:iso(x?x.d:0),lapses:e?e.lp||0:0,saved_lapses:x?x.lp||0:0,saved_at:iso(x?x.t:0),sentence_tokens:x&&x.tk?x.tk:null,updated_at:iso(Math.max(e?(e.u||e.d||1):0,x?(x.u||x.t||1):0))});});
    if(l==="ja")for(const store of ["kana","kanji"])Object.entries(s[store]||{}).forEach(([k,e])=>words.push({user_id:uid,lang:"ja-"+store,word:k,box:e.b||0,due:iso(e.d),saved:false,reading:"",meaning:"",sentence:"",source:"",saved_box:0,saved_due:null,saved_at:null,lapses:e.lp||0,saved_lapses:0,sentence_tokens:null,updated_at:iso(e.u||e.d||1)}));
    (s.chRead||[]).forEach(n=>acts.push({user_id:uid,lang:l,kind:"chapter",key:String(n)}));
    Object.keys(s.tripDone||{}).filter(k=>s.tripDone[k]).forEach(k=>acts.push({user_id:uid,lang:l,kind:"trip",key:String(k)}));
    Object.keys(s.tripOpen||{}).filter(k=>s.tripOpen[k]).forEach(k=>acts.push({user_id:uid,lang:l,kind:"trip_open",key:String(k)}));
    Object.keys(s.podDone||{}).filter(k=>s.podDone[k]).forEach(k=>acts.push({user_id:uid,lang:l,kind:"podcast",key:String(k)}));
    (s.grDone||[]).forEach(g=>acts.push({user_id:uid,lang:l,kind:"grammar",key:String(g)}));
  }
  const per={};for(const l of ["zh","ja"]){const s=st[l];per[l]={placed:s.placed,gi:s.gi,lc:s.lc,lst:s.lst,hist:s.hist,lastLesson:s.lastLesson,videos:s.videos,videosWatched:s.videosWatched,mis:s.mis,real:s.real,casualDone:s.casualDone,basics:s.basics,resume:s.resume,epLast:s.epLast,phr:s.phr,today:s.today};}
  const settings={user_id:uid,data:{v:1,lang:st.lang,tab:st.tab,settings:st.settings,per,lastActive:st.lastActive},updated_at:iso(st.updatedAt||Date.now())};
  const lines=[];for(const l of ["zh","ja"])Object.values(st[l].eplines||{}).forEach(x=>lines.push(epRow(x,l,uid)));
  return {words,acts,settings,lines};
}
/* App-owned columns of a user_lines row (anime-lines/build-plan.md in life-automation, "Who writes which columns"). */
function epRow(x,l,uid){return {user_id:uid,lang:l,id:x.id,show:x.show||null,episode:x.ep||null,speaker:x.spk||null,source:"capture",heard:x.heard,state:x.state==="done"||x.state==="waiting"?x.state:"to do",box:x.b||0,due:iso(x.d),lapses:x.lp||0,created_at:iso(x.at||x.u||Date.now()),updated_at:iso(x.u||Date.now())};}
/* Remote user_lines rows into the state. A line with a change that is not sent yet (op) keeps its own app columns;
   the runner's columns always come from the database, unless the line was just captured or retyped on this device. A line that is gone from the database is removed, unless it is new here. */
function epMerge(out,rows){
  for(const l of ["zh","ja"]){
    const loc=out[l].eplines||(out[l].eplines={}),seen=new Set();
    (rows||[]).filter(r=>r.lang===l).forEach(r=>{seen.add(r.id);const x=loc[r.id];
      /* A row back at 'to do' (captured or retyped) has old runner columns: they are left out until renhome processes it again. */
      const todo=(r.state||"to do")==="to do";
      const run={line:todo?null:r.line||null,tag:todo?"":r.level_tag||"",tnote:todo?"":r.level_note||"",nw:!todo&&Array.isArray(r.new_words)?r.new_words:[],note:todo?null:r.note||null,state:r.state||"to do"};
      if(x&&x.op){if(x.op==="rev"||x.op==="del")Object.assign(x,run);return;}
      loc[r.id]=Object.assign({id:r.id,show:r.show||"",ep:r.episode||"",spk:r.speaker||"",heard:r.heard||"",b:r.box||0,d:ms(r.due),lp:r.lapses||0,at:ms(r.created_at),u:ms(r.updated_at)},run);});
    Object.keys(loc).forEach(id=>{if(!seen.has(id)&&loc[id].op!=="new")delete loc[id];});
  }
  return out;
}
const wKey=r=>r.lang+"|"+r.word,aKey=r=>r.lang+"|"+r.kind+"|"+r.key;
/* Settings and progress details from the database (d) into out. base, only for the first pull after a start, is the same data as it was at the start:
   a value that was changed on this device since then is kept, every other value comes from the database. Without base every value comes from the database. */
function takeSettings(out,d,base){
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),take=(to,k,from,was)=>{if(from[k]!==undefined&&(!was||same(to[k],was[k])))to[k]=from[k];};
  const dated=typeof applyDateLang==="function";/* the language is then merged by mergeLang; an older core.js from the offline cache has no dates */
  if(d.lang&&!dated)take(out,"lang",d,base);if(d.tab)take(out,"tab",d,base);
  out.settings=Object.assign({},out.settings);for(const k in d.settings||{})if(!(dated&&k==="langChosen"))take(out.settings,k,d.settings,base&&(base.settings||{}));
  for(const l of ["zh","ja"])for(const k in (d.per&&d.per[l])||{})if(k!=="phr"&&k!=="today")take(out[l],k,d.per[l],base&&((base.per||{})[l]||{}));
}
/* The time when the user chose a language (settings.langChosen), or 0. */
const chosenAt=d=>{const t=d&&d.settings&&d.settings.langChosen;return Number.isFinite(t)&&t>0&&(d.lang==="zh"||d.lang==="ja")?t:0;};
/* The language is merged on every pull: the later choice wins, also when this device saved later than the database. A default that nobody chose never replaces
   a chosen language, and without any choice the date of this device decides. newer: the database row is newer than this device (decides between equal times). */
function mergeLang(out,d,newer){
  if(typeof applyDateLang!=="function")return;
  const r=chosenAt(d),l=out.settings.langChosen||0;
  if(r&&(r>l||(r===l&&newer))){out.lang=d.lang;out.settings=Object.assign({},out.settings,{langChosen:r});}
  else if(!l)applyDateLang(out);
}
/* The whole settings row is written at once. When another device chose a language later than this one, the written row keeps that choice. */
async function keepChoice(data){
  const row=(await dbSelect("user_settings"))[0],d=row&&row.data,r=chosenAt(d);
  return r>(data.settings.langChosen||0)?Object.assign({},data,{lang:d.lang,settings:Object.assign({},data.settings,{langChosen:r})}):data;
}
/* Daily list and phrase timing are merged on every pull, also when this device saved later than the database, so that no answer is lost:
   each phrase from the side with the newer u; the list of the later date; on the same date the one with more answers, then the newer u. */
function mergeToday(out,d){
  if(typeof normPhr!=="function"||typeof normToday!=="function")return;/* an older core.js from the offline cache */
  const tooFar=x=>typeof tdTooFar==="function"&&tdTooFar(x.d);
  for(const l of ["zh","ja"]){
    const r=(d.per&&d.per[l])||{},s=out[l];
    for(const [k,e] of Object.entries(normPhr(r.phr)))if(!s.phr[k]||e.u>s.phr[k].u)s.phr[k]=e;
    const a=s.today,b=normToday(r.today);
    if(b&&!tooFar(b)&&(!a||tooFar(a)||(b.d!==a.d?b.d>a.d:b.ans.length!==a.ans.length?b.ans.length>a.ans.length:b.u>a.u)))s.today=b;
  }
}
function mergeRemote(st,rw,ra,rs,rl,base){
  /* Returns a new state: settings from the newer side, each word from the newer side, activity as a union, episode lines by epMerge (only when rl is given). */
  const out=normalize(JSON.parse(JSON.stringify(st)));
  if(rl)epMerge(out,rl);
  const newer=!!(rs&&rs.data)&&ms(rs.updated_at)>((base?base.at:st.updatedAt)||0);
  if(newer){const d=rs.data;takeSettings(out,d,base&&base.data);out.lastActive=Math.max(out.lastActive||0,d.lastActive||0);if(typeof normHome==="function")out.settings.home=normHome(out.settings.home);if(typeof normColours==="function")out.settings.colours=normColours(out.settings.colours);}
  if(rs&&rs.data){mergeToday(out,rs.data);mergeLang(out,rs.data,newer);}
  (rw||[]).forEach(r=>{if(r.lang==="ja-kana"||r.lang==="ja-kanji"){const store=r.lang.slice(3),st=out.ja[store]||(out.ja[store]={}),e=st[r.word],ru=ms(r.updated_at);if(!e||ru>=(e.u||e.d||0))st[r.word]={b:r.box||0,d:ms(r.due),u:ru,lp:r.lapses||0};return;}const s=out[r.lang];if(!s)return;const e=s.srs[r.word],lu=e?(e.u||e.d||1):0,ru=ms(r.updated_at);
    const sv=(s.saved||[]).find(x=>x.w===r.word),su=sv?(sv.u||sv.t||1):0;
    if(ru>=Math.max(lu,su)){
      if(r.due||r.box){s.srs[r.word]={b:r.box||0,d:ms(r.due),u:ru,lp:r.lapses||0};}
      s.saved=(s.saved||[]).filter(x=>x.w!==r.word);
      if(r.saved)s.saved.push({w:r.word,r:r.reading,m:r.meaning,s:r.sentence,src:r.source,b:r.saved_box||0,d:ms(r.saved_due),t:ms(r.saved_at),u:ru,lp:r.saved_lapses||0,tk:r.sentence_tokens||null});
    }});
  for(const l of ["zh","ja"])out[l].saved=(out[l].saved||[]).sort((a,b)=>(b.t||0)-(a.t||0));
  (ra||[]).forEach(r=>{const s=out[r.lang];if(!s)return;
    if(r.kind==="chapter"){const n=+r.key;if(!s.chRead.includes(n))s.chRead.push(n);}
    else if(r.kind==="trip")s.tripDone[r.key]=true;else if(r.kind==="trip_open")s.tripOpen[r.key]=true;
    else if(r.kind==="podcast")s.podDone[r.key]=true;else if(r.kind==="grammar"){const g=+r.key;s.grDone=s.grDone||[];if(!s.grDone.includes(g))s.grDone.push(g);}});
  out.updatedAt=Math.max(st.updatedAt||0,rs?ms(rs.updated_at):0);
  return out;
}
async function dbSelect(table){const out=[];let from=0;for(;;){const {data,error}=await DB.from(table).select("*").eq("user_id",dbUser.id).range(from,from+999);if(error)throw error;out.push(...data);if(data.length<1000)break;from+=1000;}return out;}
/* Every sync needs a renewed sign-in. Without this check the library sends the request as "not signed in", and the database answers with empty tables instead of an error. */
async function dbSession(){const {data}=await DB.auth.getSession();if(!data||!data.session)throw new Error("the app could not connect, or the sign-in has ended");
  /* Another tab signed in with another account: this progress belongs to the first account and is not sent to the second one. */
  if(data.session.user.id!==dbUser.id)throw new Error("another account is signed in on this device. Close the app and open it again");}
/* The progress from the database replaces the objects in S. A lesson or review that is open still holds the old objects, so its answers would be lost.
   The pull therefore waits until the Learn, Practise, Listen, Travel or Settings screen is shown. */
const dbCanMerge=()=>view.s==="home"||view.s==="settings"||view.s==="today";/* the list of today looks its items up by key, so a pull is safe there */
function dbLater(){clearTimeout(dbT);dbT=setTimeout(dbPush,3000);}
/* One pull at a time: a second call gets the running one. */
function dbPull(){if(!dbPulling)dbPulling=dbPullNow().finally(()=>{dbPulling=null;});return dbPulling;}
async function dbPullNow(){
  if(!DB||!dbUser)return;
  try{
    await dbSession();
    const [rw,ra,rsA]=await Promise.all([dbSelect("word_progress"),dbSelect("activity"),dbSelect("user_settings")]);
    if(!dbCanMerge()){dbLater();return;}
    const rs=rsA[0]||null;
    S=mergeRemote(S,rw,ra,rs,null,dbPulled?null:dbBase);try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}
    rw.forEach(r=>{dbLast.w[wKey(r)]=JSON.stringify(cmpW(r));});ra.forEach(r=>{dbLast.a[aKey(r)]=1;});if(rs)dbLast.s=JSON.stringify(rs.data);
    dbPulled=true;
    dbMsg="Progress loaded from your account at "+new Date().toLocaleTimeString()+".";
    if(dbCanMerge())render();/* at once: the screen must not show items of the replaced S while the lines load */
    await dbPullLines();
    if(dbCanMerge())render();
    await dbPush();
    return true;
  }catch(e){dbMsg="Could not load progress from your account: "+(e.message||e)+". The copy on this device is used.";}
}
/* Episode lines in their own step: an error here (for example the table is not set up yet) is shown on the Episode lines screen and stops nothing else. */
function epDbErr(e){const m=String(e&&(e.message||e.code)||e),c=e&&e.code;epDb.off=c==="PGRST205"||c==="42P01";epDb.msg=epDb.off?"Lines are kept on this phone only: the lines table is not set up in the database yet (run section 5 of supabase.sql in the Supabase SQL Editor).":"Could not sync lines: "+m+". They are kept on this phone.";}
async function dbPullLines(){
  if(!DB||!dbUser)return;
  try{await dbSession();const rl=await dbSelect("user_lines");S=normalize(epMerge(S,rl));try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}epDb.off=false;epDb.msg="";}
  catch(e){epDbErr(e);}
}
async function epPush(){
  if(!DB||!dbUser||epDb.off)return;
  const uid=dbUser.id;
  try{
    for(const l of ["zh","ja"])for(const x of Object.values(S[l].eplines||{})){
      if(!x.op)continue;const op=x.op,u0=x.u,row=epRow(x,l,uid),key=q=>q.eq("user_id",uid).eq("lang",l).eq("id",x.id);let res;
      if(op==="new")res=await DB.from("user_lines").upsert(row);
      else if(op==="heard")res=await key(DB.from("user_lines").update({show:row.show,episode:row.episode,speaker:row.speaker,heard:row.heard,state:"to do",box:row.box,due:row.due,lapses:row.lapses,updated_at:row.updated_at}));
      else if(op==="rev")res=await key(DB.from("user_lines").update({box:row.box,due:row.due,lapses:row.lapses,updated_at:row.updated_at}));
      else if(op==="del")res=await key(DB.from("user_lines").delete());
      if(res&&res.error)throw res.error;
      /* Clear the change only if nothing changed the line while the request ran (a retype or delete then waits for the next push). */
      if(x.op===op&&x.u===u0){if(op==="del")delete S[l].eplines[x.id];else delete x.op;}
    }
    try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}
    /* A push that worked removes an old "Could not sync lines" message. */
    if(epDb.msg){epDb.msg="";if(view.s==="eplist")render();}
  }catch(e){epDbErr(e);}
}
const cmpW=r=>[r.box,r.due,r.saved,r.reading,r.meaning,r.sentence,r.source,r.saved_box,r.saved_due,r.lapses||0,r.saved_lapses||0,r.sentence_tokens||null];
function dbQueue(){if(!DB||!dbUser)return;clearTimeout(dbT);dbT=setTimeout(dbPush,1500);}
async function dbPush(){
  if(!DB||!dbUser)return;
  /* The app started without a connection: first get the progress of the other devices (dbPull ends with a push), so that older progress on this device does not replace it. */
  if(!dbPulled)return dbCanMerge()?dbPull():dbLater();
  if(syBusy){syAgain=true;return;}syBusy=true;dbOk=false;
  try{
    await dbSession();
    const {words,acts,settings}=stateRows(S,dbUser.id);
    const wNew=words.filter(r=>dbLast.w[wKey(r)]!==JSON.stringify(cmpW(r)));
    const present=new Set(words.map(wKey)),wDel=Object.keys(dbLast.w).filter(k=>!present.has(k));
    const aNew=acts.filter(r=>!dbLast.a[aKey(r)]);
    for(let i=0;i<wNew.length;i+=500){const {error}=await DB.from("word_progress").upsert(wNew.slice(i,i+500));if(error)throw error;}
    for(const k of wDel){const [lang,word]=k.split("|");const {error}=await DB.from("word_progress").delete().eq("user_id",dbUser.id).eq("lang",lang).eq("word",word);if(error)throw error;delete dbLast.w[k];}
    for(let i=0;i<aNew.length;i+=500){const {error}=await DB.from("activity").upsert(aNew.slice(i,i+500));if(error)throw error;}
    const sj=JSON.stringify(settings.data);if(sj!==dbLast.s){settings.data=await keepChoice(settings.data);const {error}=await DB.from("user_settings").upsert(settings);if(error)throw error;dbLast.s=sj;}
    wNew.forEach(r=>{dbLast.w[wKey(r)]=JSON.stringify(cmpW(r));});aNew.forEach(r=>{dbLast.a[aKey(r)]=1;});
    dbMsg="Saved to your account at "+new Date().toLocaleTimeString()+".";
    await epPush();
    dbOk=true;
  }catch(e){dbMsg=(navigator.onLine===false?"Offline. Changes are kept on this device and saved when the connection returns.":"Could not save to your account: "+(e.message||e)+". Changes are kept on this device.");}
  syBusy=false;if(syAgain){syAgain=false;dbPush();}
  if(view.s==="settings")render();
}
async function dbInit(){
  if(!DB)return;
  dbUser=window.LS_USER||null;/* set by js/loader.js, also when the app starts without a connection */
  dbBase={at:S.updatedAt||0,data:JSON.parse(JSON.stringify(stateRows(S,"").settings.data))};
  if(!dbUser)return;
  window.addEventListener("online",()=>dbPush());
  await dbPull();
}
/* Sign out deletes the progress on this device, so it first saves it to the account. When that is not possible, nothing is deleted. */
async function dbSignOut(){
  const stay=why=>{dbMsg="You are still signed in, and nothing was deleted. "+why;render();};
  for(let i=0;i<100&&(syBusy||dbPulling);i++)await new Promise(r=>setTimeout(r,100));
  dbOk=false;await dbPush();
  for(let i=0;i<100&&(syBusy||dbPulling);i++)await new Promise(r=>setTimeout(r,100));
  const unsaved="The progress on this device could not be saved to your account. Check the internet connection, then tap Sign out again.";
  if(!dbOk)return stay(unsaved);
  /* Another device (for example with an older app version) may have replaced the settings row without fields that only this device has now,
     and dbPush compares with what this device last saw. So the row is read again, and the push at the end of the pull writes what it lacks. */
  const pulled=await dbPull();
  for(let i=0;i<100&&(syBusy||dbPulling);i++)await new Promise(r=>setTimeout(r,100));
  if(!pulled||!dbOk)return stay(unsaved);
  if(["zh","ja"].some(l=>Object.values(S[l].eplines||{}).some(x=>x.op&&x.op!=="del")))return stay("Some episode lines are only on this device, and sign out would delete them."+(epDb.msg?" "+epDb.msg:""));
  let error;try{error=((await DB.auth.signOut())||{}).error;}catch(e){error=e;}
  if(error)return stay("The sign out did not reach the database. Check the internet connection, then tap Sign out again.");
  try{localStorage.removeItem(KEY);localStorage.removeItem("ls-content-cache");}catch(e){}location.reload();
}
/* ---------- Your data (docs/features/your-data.md) ----------
   One JSON file with the state S, made on the device. S holds no sign-in data (the session belongs to supabase-js, the user is in dbUser). */
function dataFileName(d){const p=n=>String(n).padStart(2,"0");return `language-steps-data-${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}.json`;}
/* A copy of S without episode lines that the learner deleted and that still wait for the next sync. */
function dataFileText(d){
  const progress=JSON.parse(JSON.stringify(S));
  for(const l of ["zh","ja"])for(const [id,x] of Object.entries(progress[l].eplines))if(x.op==="del")delete progress[l].eplines[id];
  return JSON.stringify({app:"Language Steps",madeAt:d.toISOString(),progress},null,2);
}
function downloadData(){
  try{
    const now=new Date(),name=dataFileName(now),url=URL.createObjectURL(new Blob([dataFileText(now)],{type:"application/json"}));
    setTimeout(()=>URL.revokeObjectURL(url),6e4);/* Safari reads the file after the click, so the address stays valid for one minute */
    const a=document.createElement("a");a.href=url;a.download=name;a.click();
    view.dataMsg=`The file was made: ${name}`;
  }catch(e){view.dataMsg="The file was not made. Your progress was not changed.";}
  render();
}
function dataCard(){
  return uiCard(`<h2>Your data</h2><p class="small">Downloads one file with your progress in both languages, your settings, your saved words and your episode lines. The file is made on this device and is not sent anywhere. It does not contain sign-in data. Nothing is deleted or changed.</p>${view.dataMsg?`<p class="small" role="status"><strong>${esc(view.dataMsg)}</strong></p>`:""}${uiBtn("Download my data",downloadData,"sec")}`);
}
function accountCard(){
  if(!DB)return `<div class="card"><h2>Account</h2><p class="small" style="margin:0">The database is not set up, so progress is saved on this device only. See README step 2.</p></div>`;
  return `<div class="card"><h2>Account</h2><p class="small">Signed in as ${esc(dbUser&&dbUser.email||"")}. All progress is saved to your account automatically.</p>${dbMsg?`<p class="small"><strong>${esc(dbMsg)}</strong></p>`:""}<p class="small muted">Content version: ${esc(window.LS_CONTENT_VERSION||"bundled")}.</p><div class="inline"><button class="btn sec" data-a="${A(()=>{dbPull().then(render);})}">Sync now</button><button class="btn sec" data-a="${A(dbSignOut)}">Sign out</button></div></div>`;
}

