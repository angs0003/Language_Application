/* The phrases of the Android widget (tools/build-widget-phrases.js) and the Android build rules that can be checked without the Android SDK.
   Run: node tests/widget.test.js */
const fs = require("fs"), path = require("path");
const { build } = require("../tools/build-widget-phrases");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const failures = [];
const check = (ok, msg) => { if (ok) console.log("ok:", msg); else failures.push(msg); };

const data = build(), content = require("../tools/load-content")();
for (const [lang, trips] of [["zh", content.TRIP_ZH], ["ja", content.TRIP_JA]]) {
  const situations = data[lang];
  check(situations.length === trips.length && situations.every((s, i) => s.name === trips[i].t), lang + ": one widget situation for every travel situation (" + situations.length + ")");
  check(situations.every((s, i) => s.lines.filter(l => !l.h).length === trips[i].say.length && s.lines.filter(l => l.h).length === trips[i].hear.length), lang + ": every “You say” and “You will hear” line is in its situation, “You say” first");
  check(situations.every(s => s.lines.every((l, i) => i === 0 || l.h || !s.lines[i - 1].h)), lang + ": no “You say” line comes after a “You will hear” line");
  const all = situations.flatMap(s => s.lines);
  const bad = all.filter(p => !p.t || !p.r || !p.e || /[|/=]/.test(p.t + p.r));
  check(!bad.length, lang + ": every line has text, reading and English meaning, without content marks " + JSON.stringify(bad.slice(0, 2)));
  const long = all.filter(p => p.t.length > 30 || p.r.length > 100 || p.e.length > 100);
  check(!long.length, lang + ": every line is short enough for the widget " + JSON.stringify(long.slice(0, 2)));
  check(situations.every(s => s.lines.length <= 32), lang + ": a situation has at most 32 lines (the widget remembers opened lines in 32 bits)");
}
check(data.zh.every(s => s.lines.every(p => !/[\u3040-\u30ff]/.test(p.t))), "zh: no Japanese kana in the Chinese lines");
const manifest = read("android/app/src/main/AndroidManifest.xml");
check(!manifest.includes("uses-permission"), "the Android app asks for no permission, so it works without internet and sends nothing");
check(read(".gitignore").includes("*.jks"), "signing key files are ignored by git");
const deploy = read(".github/workflows/deploy.yml");
check(!/android/i.test(deploy), "the web app deploy does not use the Android folder");

failures.forEach(f => console.log("FAIL:", f));
console.log(failures.length ? failures.length + " failure(s)." : "Widget test OK.");
process.exit(failures.length ? 1 : 0);
