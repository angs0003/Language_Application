/* Casual speech text with the real content: no "to to", no "/" in an answer option, the reading label, and the two validator rules. Run: node tests/casual-text.test.js */
const fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process");
const { makeDom, ready, tools, root } = require("./helpers");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };

/* Runs the validator on a temporary copy of the project, after edit(text of content/parts/meta.js). */
function validate(edit) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ls-casual-"));
  try {
    for (const d of ["content", "tools", "js"]) fs.cpSync(path.join(root, d), path.join(dir, d), { recursive: true });
    const meta = path.join(dir, "content", "parts", "meta.js");
    fs.writeFileSync(meta, edit(fs.readFileSync(meta, "utf8")));
    const r = spawnSync(process.execPath, [path.join(dir, "tools", "validate-content.js")], { encoding: "utf8" });
    return { status: r.status, out: r.stdout + r.stderr };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
/* Replaces the first match; fails the test when the content has no match, so the check cannot pass on unchanged content. */
function replaceIn(text, from, to) { const out = text.replace(from, to); if (out === text) failures.push("test setup: nothing to replace for " + from); return out; }

(async () => {
  const dom = makeDom({ db: null, failures }); await ready(dom);
  const { W, M, click, lang } = tools(dom, failures);
  lang("ja"); click("Skip and start");
  for (const l of ["ja", "zh"]) {
    W.eval(`S.lang='${l}';libSec=null;view={s:'home'};render()`);
    const n = W.eval(`casualList('${l}').length`), bad = [];
    check(n > 0, l + ": there are casual lessons");
    for (let i = 0; i < n; i++) {
      const at = l + " lesson " + (i + 1);
      W.eval(`openCasual(${i})`);
      if (!M().includes("Casual (to ")) bad.push(at + ": the reading screen has no “Casual (to ” label");
      if (/\bto to\b/.test(M())) bad.push(at + ": “to to” on the reading screen");
      W.eval("startCasualQuiz(view)");
      const items = JSON.parse(W.eval("JSON.stringify(view.items.map(q=>({q:q.question,why:q.why,o:q.opts.map(o=>o.text),en:q.opts.map(o=>o.english)})))"));
      if (!items.length) bad.push(at + ": the quiz has no questions");
      items.forEach((q, k) => {
        if (/\bto to\b/.test(q.q) || /\bto to\b/.test(q.why)) bad.push(`${at} question ${k + 1}: “to to” in ${q.q} / ${q.why}`);
        q.o.forEach(o => { if (o.includes("/")) bad.push(`${at} question ${k + 1}: “/” in the option ${o}`); });
        q.en.forEach(e => { if (/\((to|from) [^)]*\)\s*$/.test(e)) bad.push(`${at} question ${k + 1}: a listener note in the choice ${e}`); });
      });
    }
    check(!bad.length, l + ": every lesson and quiz text is correct" + (bad.length ? " | " + bad.join(" | ") : ""));
  }

  W.eval("S.lang='zh';libSec=null;openCasual(11)");
  check(M().includes("(to a teacher)"), "zh lesson 12: the reading screen still shows “(to a teacher)”");

  const clean = validate(t => t);
  check(clean.status === 0 && clean.out.includes("Content OK."), "the validator accepts the unchanged copy");
  const who = validate(t => replaceIn(t, '"a friend"]', '"To a friend"]'));
  check(who.status === 1 && /ERROR:.*casual lesson.*who must not start with 'to'/.test(who.out), "the validator rejects a third field that starts with “to ”");
  const brk = validate(t => replaceIn(t, "， / ", "，/ "));
  check(brk.status === 1 && /ERROR:.*casual lesson.*word break without a space/.test(brk.out), "the validator rejects a “，/” word break");

  failures.forEach(f => console.log("FAIL:", f));
  console.log(failures.length ? failures.length + " failure(s)." : "Casual text test OK.");
  process.exit(failures.length ? 1 : 0);
})().catch(e => { console.log("FAIL:", e.message); process.exit(1); });
