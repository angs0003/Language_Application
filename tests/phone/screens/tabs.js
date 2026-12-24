/* Screens of the area "tabs" (fields: see tests/phone/screens.js). Add a new screen of this area at the end of the list. */
module.exports = [
    { name: "Learn tab", covers: ["homeLearn", "screenHome"], open: "setTab('learn')" },
    { name: "Practise tab", covers: ["homePractise"], open: "setTab('practise')" },
    { name: "Listen tab", covers: ["homeListen"], open: "setTab('listen')" },
    { name: "Travel tab", covers: ["homeTravel"], open: "setTab('travel')" },
    { name: "Settings", covers: ["screenSettings"], open: "view={s:'settings'};render()" },
    { name: "Today list", covers: ["screenToday"], open: "view={s:'today'};render()" },
    { name: "Today list: answered items", covers: ["screenToday"], setup: "for(let k=0;k<6;k++){const s=tdState(S.lang),it=tdItems(S.lang)[s.next];tdAnswer(S.lang,s.next,it.type==='learn'?'seen':k%2===0)}", open: "view={s:'today'};render()" },
    { name: "Today list: finished", covers: ["screenToday"], setup: "for(let k=0;k<60;k++){const s=tdState(S.lang);if(s.done)break;const it=tdItems(S.lang)[s.next];tdAnswer(S.lang,s.next,it.type==='learn'?'seen':true)}", open: "view={s:'today'};render()" },
    { name: "Today list: menu", covers: ["screenToday"], open: "view={s:'today',tdMenu:true};render()" },
];
