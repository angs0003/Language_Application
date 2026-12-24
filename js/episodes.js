"use strict";
/* Language Steps: episodes.js. Episode lines (docs/features/episode-lines.md), Japanese only.
   Capture a line heard in an episode (speech recognition or typing), then a session of 5 lines: Hear it, Say it, See it, Choose.
   Lines live in S.ja.eplines ({id: line}) and sync with the user_lines table (js/sync.js: epPull, epPush).
   The anime-lines runner on renhome (angs0003/life-automation, anime-lines/) fills line, tag and new words and sets state "done".
   Files load in the order listed in js/loader.js (APP_FILES); they share one global scope. */
const EP_N=5,EP_SPK=["Anya","Loid","Yor","Bond","Other adult","Other child"];
const EP_TAG={child:"Child speech",keigo:"Keigo",polite:"Polite",casual:"Casual"};
const EP_STATE={"to do":"Waiting for renhome","waiting":"Being prepared","done":"Ready"};
const epDb={off:false,msg:""};/* set by js/sync.js when the user_lines table is missing or cannot be read */
function epLines(l){const s=S[l];if(!s.eplines||typeof s.eplines!=="object"||Array.isArray(s.eplines))s.eplines={};return s.eplines;}
function epList(l){return Object.values(epLines(l)).filter(x=>x&&x.op!=="del").sort((a,b)=>(b.at||0)-(a.at||0));}
function epId(){return Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,8);}
/* Words at review box 2 or higher count as known (the same rule as the runner). */
function epKnown(l){const k=new Set();allWords(l).forEach(w=>{const e=S[l].srs[w.w];if(e&&(e.b||0)>=2){k.add(w.w);if(w.k)k.add(w.k);}});return k;}
function epNew(l,x,known){known=known||epKnown(l);return (Array.isArray(x.nw)?x.nw:[]).filter(w=>!known.has(w));}
const EP_PC=new Map();/* parsed lines by text, kept out of S so nothing extra is saved */
function epParsed(x){if(!x.line)return null;if(!EP_PC.has(x.line))EP_PC.set(x.line,parseLine(x.line));return EP_PC.get(x.line);}
/* Lines ready for a session: processed by renhome and due (new lines have no due time). */
function epReady(l){const now=Date.now();return epList(l).filter(x=>x.state==="done"&&x.line&&(!x.d||x.d<=now));}
/* The same order as pick_lines in anime-lines/lib/lines.py: 1 or 2 new words first (shorter lines first), then 3 or more new words (fewest first), then none.
   At most one child-speech line. */
function epPick(l,n){
  const known=epKnown(l);
  const rank=x=>{const k=epNew(l,x,known).length,g=k>=1&&k<=2?0:(k>=3?1:2);return [g,g===1?k:0,(x.heard||"").length];};
  const cmp=(a,b)=>{const p=rank(a),q=rank(b);for(let i=0;i<3;i++)if(p[i]!==q[i])return p[i]-q[i];return 0;};
  const out=[];let child=0;
  for(const x of epReady(l).sort(cmp)){if(x.tag==="child"){if(child>=1)continue;child++;}out.push(x);if(out.length>=(n||EP_N))break;}
  return out;
}
function epCounts(l){const all=epList(l);return {ready:epReady(l).length,prep:all.filter(x=>x.state!=="done"&&!x.note).length,needs:all.filter(x=>x.state!=="done"&&x.note).length,all:all.length};}
function epSay(text,slow){
  if(!("speechSynthesis" in window)){note("This browser cannot play speech audio.");return;}
  speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=L.ja.code;const v=voiceFor("ja");if(v)u.voice=v;u.rate=0.9*S.settings.speed*(slow?0.75:1);speechSynthesis.speak(u);
}
/* Review: "I understood it" is a correct answer; "Show it again tomorrow" is a wrong answer that comes back tomorrow, not in the same session. */
function epGrade(x,ok){srsStep(x,ok);x.u=Date.now();if(!ok)x.d=Date.now()+DAY;if(x.op!=="new"&&x.op!=="heard")x.op="rev";save();}
function epMark(x,op){x.u=Date.now();if(x.op!=="new")x.op=op;}

/* ---------- Capture ---------- */
function openEpCapture(id){
  const l="ja",x=id?epLines(l)[id]:null,last=S.ja.epLast||{};
  stopAudio();view={s:"epcap",id:x?id:null,show:x?x.show||"":last.show||"",ep:x?x.ep||"":last.ep||"",spk:x?x.spk||"":"",text:x?x.heard||"":"",msg:"",listening:false};render();window.scrollTo(0,0);
}
function epListen(v){
  if(!SR){v.msg="Speech recognition is not available in this browser. Type the line instead.";render();return;}
  const r=new SR();r.lang=L.ja.code;r.interimResults=false;r.maxAlternatives=1;let fin=false;v.listening=true;v.msg="";render();
  const done=()=>{fin=true;v.listening=false;};
  r.onresult=e=>{if(fin)return;done();v.text=String(e.results[0][0].transcript||"");v.msg="Check the text. Change it if a word is wrong.";render();};
  r.onerror=e=>{if(fin)return;done();v.msg=e.error==="no-speech"?"No speech was heard. Tap “Say the line” and say it again.":"Speech recognition stopped (“"+e.error+"”). Type the line instead.";render();};
  r.onend=()=>{if(fin)return;done();v.msg="No speech was heard. Tap “Say the line” and say it again.";render();};
  try{r.start();}catch(e){done();v.msg="Speech recognition could not start. Type the line instead.";render();}
}
function epSave(v){
  const l="ja",text=String(v.text||"").trim();if(!text)return;
  const now=Date.now(),lines=epLines(l);
  if(v.id&&lines[v.id]){const x=lines[v.id];x.heard=text;x.show=v.show.trim();x.ep=v.ep.trim();x.spk=v.spk;x.state="to do";x.note=null;x.line=null;x.nw=[];x.tag="";x.tnote="";epMark(x,"heard");}
  else{const id=epId();lines[id]={id,show:v.show.trim(),ep:v.ep.trim(),spk:v.spk,heard:text,state:"to do",note:null,line:null,nw:[],tag:"",tnote:"",b:0,d:0,lp:0,at:now,u:now,op:"new"};}
  S.ja.epLast={show:v.show.trim(),ep:v.ep.trim()};save();
  v.id=null;v.text="";v.msg="Line saved. renhome prepares it while the server is on (9 AM to 11 PM), usually within 15 minutes.";render();
}
function screenEpCapture(){
  const v=view;
  const r={row:"title",title:v.id?"Retype the line":"Capture a line",prog:"",back:{label:"Back",fn:openEpList},main:""};
  const spk=EP_SPK.map(s=>`<button class="chip" aria-pressed="${v.spk===s}" data-a="${A(()=>{v.spk=v.spk===s?"":s;render();})}">${esc(s)}</button>`).join(" ");
  r.main=uiCard(`<p style="margin:0 0 8px">Pause the episode, then say the line you just heard. Saying it out loud is already practice.</p>
    <label class="small muted" for="epshow">Show</label><input id="epshow" type="text" value="${esc(v.show)}" placeholder="For example: Spy x Family">
    <label class="small muted" for="epep">Episode</label><input id="epep" type="text" value="${esc(v.ep)}" placeholder="For example: S1 E3">
    <p class="small muted" style="margin:10px 0 4px">Who says it</p><div class="inline">${spk}</div>`)
    +uiCard(`<button class="btn sec full" ${v.listening?"disabled":""} data-a="${A(()=>epListen(v))}">${ico("mic",18)} ${v.listening?"Listening…":"Say the line"}</button>
    <label class="small muted" for="eptext" style="display:block;margin-top:10px">The line in Japanese</label><textarea id="eptext" rows="3" lang="ja">${esc(v.text)}</textarea>
    ${v.msg?`<p class="small" role="status"><strong>${esc(v.msg)}</strong></p>`:""}`);
  r.next={label:"Save line",fn:()=>epSave(v),dis:!String(v.text||"").trim()};
  return r;
}
document.addEventListener("input",e=>{
  if(typeof view==="undefined"||view.s!=="epcap")return;
  const id=e.target.id,v=view;
  if(id==="epshow")v.show=e.target.value;else if(id==="epep")v.ep=e.target.value;
  else if(id==="eptext"){v.text=e.target.value;const nb=document.getElementById("nextbtn");if(nb)nb.disabled=!v.text.trim();}
});

/* ---------- Your lines ---------- */
function openEpList(){stopAudio();view={s:"eplist",del:null,busy:false};render();window.scrollTo(0,0);}
/* Always a tombstone (op "del"), also for a line not sent yet, so a push already on its way cannot bring the line back. */
function epDelete(id){const x=epLines("ja")[id];if(!x)return;x.op="del";x.u=Date.now();save();}
function screenEpList(){
  const v=view,l="ja",c=epCounts(l),list=epList(l);
  const r={row:"title",title:"Episode lines",prog:`<div class="psub">${plural(c.ready,"line")} ready · ${c.prep} being prepared${c.needs?` · ${plural(c.needs,"line")} ${c.needs===1?"needs":"need"} you`:""}</div>`,back:{label:"Back",fn:()=>setTab("listen")},main:""};
  let h=uiCard(`<p style="margin:0">After an episode, capture the lines you want to learn. renhome is your home server, the computer that prepares your lines. It splits each line into words and adds the meanings. A session is 5 lines: hear it, say it, see what it means.</p>`);
  if(epDb.msg)h+=uiCard(`<p class="small" style="margin:0"><strong>${esc(epDb.msg)}</strong></p>`);
  h+=uiCard(uiRow(uiTileIcon("mic"),"Capture a line","Say or type a line from an episode",()=>openEpCapture())+(DB&&dbUser?uiRow(uiTileIcon("review"),v.busy?"Checking…":"Check for ready lines","Lines that renhome prepared since you opened the app",async()=>{v.busy=true;render();await dbPullLines();v.busy=false;if(view===v)render();}):""),"list");
  if(list.length){
    h+=`<div class="sechd"><h2>Your lines</h2></div>`+uiCard(list.map(x=>{
      const st=x.state==="done"&&x.line?(x.d&&x.d>Date.now()?"Comes back "+fmtDate(x.d):"Ready"):x.state==="done"?"Being prepared":(x.note?"Needs you: "+x.note:EP_STATE[x.state]||"Waiting for renhome");
      const meta=[x.show,x.ep,x.spk,x.tag?EP_TAG[x.tag]:""].filter(Boolean).join(" · ");
      const ask=v.del===x.id;
      return `<div class="line"><p class="q" style="margin:0" lang="ja">${esc(x.heard)}</p><p class="small muted" style="margin:2px 0">${esc(meta)}</p><p class="small" style="margin:0 0 6px">${esc(st)}</p>
        <div class="inline">${x.note?`<button class="btn sec" data-a="${A(()=>openEpCapture(x.id))}">Retype</button>`:""}${ask?`<button class="btn sec" data-a="${A(()=>{epDelete(x.id);v.del=null;render();})}">Yes, delete this line</button><button class="btn link" data-a="${A(()=>{v.del=null;render();})}">Keep it</button>`:`<button class="btn link" data-a="${A(()=>{v.del=x.id;render();})}">Delete</button>`}</div></div>`;}).join(""),"list");
  }
  r.main=h;
  const k=c.ready?epPick(l,EP_N).length:0;/* the number the session really has (epPick allows one child-speech line) */
  r.next=k?{label:"Start "+plural(k,"line"),fn:epStart}:{label:"Capture a line",fn:()=>openEpCapture()};
  return r;
}

/* ---------- Session ---------- */
function epStart(){
  const items=epPick("ja",EP_N).map(x=>x.id);
  stopAudio();view={s:"eps",items,k:0,phase:"hear",rec:null,heardTry:"",msg:"",again:0,okN:0};render();window.scrollTo(0,0);
  const x=epCur(view);if(x&&S.settings.autoRead!==false)epSay(x.heard);
}
function epCur(v){return v.items[v.k]?epLines("ja")[v.items[v.k]]:null;}
async function epRecord(v){
  if(v.rec&&v.rec.mr&&v.rec.recording){v.rec.mr.stop();return;}
  if(!canRecord){v.msg="This browser cannot record. Say the line out loud and compare it by ear.";render();return;}
  if(v.recBusy)return;
  epStopRec(v);const tok=v.recTok;v.recBusy=true;
  try{
    const st=await navigator.mediaDevices.getUserMedia({audio:true});v.recBusy=false;
    /* The permission prompt can stay open while the learner leaves the Say step: then the microphone is closed at once. */
    if(!epRecLive(v,tok)){st.getTracks().forEach(t=>t.stop());return;}
    const mr=new MediaRecorder(st),ch=[];
    v.rec={mr,recording:true,url:null,gone:false};
    mr.ondataavailable=e=>{if(e.data.size)ch.push(e.data);};
    const rec=v.rec;
    mr.onstop=()=>{st.getTracks().forEach(t=>t.stop());rec.recording=false;if(rec.gone||v.rec!==rec)return;rec.url=URL.createObjectURL(new Blob(ch,{type:mr.mimeType||"audio/webm"}));if(view===v)render();};
    mr.start();render();
  }catch(e){v.recBusy=false;v.rec=null;if(!epRecLive(v,tok))return;v.msg="The microphone is not available. Say the line out loud and compare it by ear.";render();}
}
/* Speech recognition belongs to one line on the Say step: a result that arrives after the learner left that step is ignored. */
function epCheck(v){
  if(!SR){v.msg="Speech recognition is not available in this browser.";render();return;}
  epStopCheck(v);const tok=v.srTok,live=()=>view===v&&v.phase==="say"&&v.srTok===tok;
  const r=new SR();v.sr=r;r.lang=L.ja.code;r.interimResults=false;r.maxAlternatives=1;let fin=false;v.msg="Listening…";render();
  const end=()=>{fin=true;if(v.sr===r)v.sr=null;return live();};
  r.onresult=e=>{if(fin||!end())return;v.heardTry=String(e.results[0][0].transcript||"");v.msg="";render();};
  r.onerror=e=>{if(fin||!end())return;v.msg=e.error==="no-speech"?"No speech was heard.":"Speech recognition stopped (“"+e.error+"”).";render();};
  r.onend=()=>{if(fin||!end())return;v.msg="No speech was heard.";render();};
  try{r.start();}catch(e){if(!end())return;v.msg="Speech recognition could not start.";render();}
}
function epStopCheck(v){if(!v)return;v.srTok=(v.srTok||0)+1;const r=v.sr;v.sr=null;if(r){try{r.abort();}catch{/* already stopped */}}}
/* Stops a running recording and frees the last one, so the microphone is never left on after the Say step. */
function epRecLive(v,tok){return view===v&&v.phase==="say"&&v.recTok===tok;}
function epStopRec(v){if(!v)return;v.recTok=(v.recTok||0)+1;const r=v.rec;if(!r)return;r.gone=true;if(r.recording){try{r.mr.stop();}catch(e){}}if(r.url)URL.revokeObjectURL(r.url);v.rec=null;}
function epLeave(v,fn){epStopRec(v);epStopCheck(v);fn();}
function epGo(v,phase){if(phase!=="say"){epStopRec(v);epStopCheck(v);}v.phase=phase;v.msg="";render();window.scrollTo(0,0);}
function epNext(v,ok){
  const x=epCur(v);if(x){epGrade(x,ok);if(ok)v.okN++;else v.again++;}
  epStopRec(v);epStopCheck(v);
  v.k++;v.phase="hear";v.heardTry="";v.msg="";render();window.scrollTo(0,0);
  const n=epCur(v);if(n&&S.settings.autoRead!==false)epSay(n.heard);
}
/* The lines not marked for tomorrow come back later; the text names them exactly (none when every line comes back tomorrow). */
function epLaterText(n,again){const k=n-again;if(k<=0)return "";return (again?(k===1?"The other line comes":"The other lines come"):(k===1?"The line comes":"The lines come"))+" back later, at longer gaps.";}
function screenEpSession(){
  const v=view,n=v.items.length,x=epCur(v);
  const r={row:"title",title:"Episode lines",back:{label:"Back",fn:()=>epLeave(v,openEpList)},main:""};
  if(!n){r.prog="";r.main=uiCard(`<h2>No lines are ready</h2><p style="margin:0">Capture lines from an episode first. renhome prepares them, then they appear here.</p>`);r.next={label:"Capture a line",fn:()=>openEpCapture()};return r;}
  /* A session shows the close button; "Exit now" stops the recording and speech recognition and opens the list. */
  r.exit=true;r.exitFn=()=>epLeave(v,openEpList);
  if(v.k>=n||!x){
    r.exitText="Every line you graded is saved.";
    r.prog=`<div class="ptext">Session finished</div><div class="bar"><i style="width:100%"></i></div>`;r.back={label:"Back",dis:true};
    r.main=uiCard(`<h2>Session finished</h2><p>${plural(n,"line")} practised. ${v.okN} understood.</p><p class="muted" style="margin:0">${v.again?plural(v.again,"line")+(v.again===1?" comes":" come")+" back tomorrow. ":""}${epLaterText(n,v.again)}</p>`,"tint");
    r.next={label:"Back to Listen",fn:()=>setTab("listen")};return r;
  }
  r.exitText="Lines you already graded are saved. The other lines stay ready for your next session.";
  const step=v.phase==="hear"?1:v.phase==="say"?2:3;
  r.prog=`<div class="ptext">Line ${v.k+1} of ${n} · Step ${step} of 3</div><div class="bar"><i style="width:${Math.round((v.k*3+step-1)/(n*3)*100)}%"></i></div>`;
  const meta=[x.show,x.ep,x.spk].filter(Boolean).join(" · ");
  const play=`<div class="inline pair"><button class="btn sec" data-a="${A(()=>epSay(x.heard))}">${ico("speaker",18)} Play the line</button><button class="btn sec" data-a="${A(()=>epSay(x.heard,true))}">${ico("speaker",18)} Play slowly</button></div>`;
  const child=x.tag==="child";
  if(v.phase==="hear"){
    r.main=uiCard(`${uiLabel("STEP 1: HEAR IT")}<p style="margin:6px 0">${meta?esc(meta)+". ":""}Listen to the line. The text appears in step 3.</p>${play}`);
    r.back={label:"Back",fn:()=>{view.confirm=true;render();window.scrollTo(0,0);}};
    r.next={label:"Continue",fn:()=>epGo(v,child?"see":"say")};
    return r;
  }
  if(v.phase==="say"){
    const rec=v.rec,recBtn=`<button class="btn sec full" data-a="${A(()=>epRecord(v))}">${ico(rec&&rec.recording?"stop":"mic",18)} ${rec&&rec.recording?"Stop recording":rec&&rec.url?"Record again":"Record your try"}</button>`;
    r.main=uiCard(`${uiLabel("STEP 2: SAY IT")}<p style="margin:6px 0">Say the line out loud, the way you heard it. Record your try to compare it with the line. The recording stays on this phone.</p>${play}<div style="margin-top:8px">${recBtn}</div>
      ${rec&&rec.url?`<audio controls src="${esc(rec.url)}" style="width:100%;margin-top:8px" aria-label="Your try"></audio>`:""}
      <p class="center" style="margin:8px 0 0"><button class="btn link" data-a="${A(()=>epCheck(v))}">Check: show what the phone heard</button></p>
      ${v.heardTry?`<p class="small" style="margin:6px 0 0">The phone heard: <span lang="ja">${esc(v.heardTry)}</span></p>`:""}${v.msg?`<p class="small" role="status" style="margin:6px 0 0">${esc(v.msg)}</p>`:""}`);
    r.back={label:"Back",fn:()=>epGo(v,"hear")};
    r.next={label:"Continue",fn:()=>epGo(v,"see")};
    return r;
  }
  const s=epParsed(x),nw=epNew("ja",x);
  r.main=uiCard(`${uiLabel("STEP 3: SEE IT")}${s?`<div class="sent epsee"><div class="sbody">${glossHTML("ja",s.tokens,[],false,true)}${s.english?`<p class="eng">${esc(s.english)}</p>`:""}</div><button class="play" data-a="${A(()=>epSay(x.heard))}" aria-label="Play audio" title="Play audio">${PLAY}</button></div>`:`<p lang="ja">${esc(x.heard)}</p>`}
    ${x.tag?`<p style="margin:8px 0 0"><strong>${esc(EP_TAG[x.tag]||x.tag)}</strong>${x.tnote?": "+esc(x.tnote):""}</p>`:""}
    ${child?`<p class="small muted" style="margin:4px 0 0">This line is for listening only, so step 2 was skipped.</p>`:""}
    ${nw.length?`<p class="small" style="margin:8px 0 0">New words: <span lang="ja">${nw.map(esc).join("、")}</span>. Tap a word to see its reading and meaning.</p>`:""}
    ${s&&!s.english?`<p class="small muted" style="margin:4px 0 0">This line has no English sentence yet. Each word has its meaning.</p>`:""}
    <p class="center" style="margin:12px 0 0"><button class="btn sec" data-a="${A(()=>epNext(v,false))}">Show it again tomorrow</button></p>`);
  r.back={label:"Back",fn:()=>epGo(v,child?"hear":"say")};
  r.next={label:"I understood it",fn:()=>epNext(v,true)};
  return r;
}
