/* The phrases of the Android widget (tools/build-widget-phrases.js) and the Android build rules that can be checked without the Android SDK.
   Run: node tests/widget.test.js */
const fs = require("fs"), path = require("path");
const { build } = require("../tools/build-widget-phrases");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const failures = [];
const check = (ok, msg) => { if (ok) console.log("ok:", msg); else failures.push(msg); };

const data = build(), content = require("../tools/load-content")();
for (const [lang, trips] of [["ja", content.TRIP_JA], ["zh", content.TRIP_ZH]]) {
  const list = data[lang];
  check(list.length === trips.reduce((n, d) => n + d.say.length, 0) && list.length > 50, lang + ": one widget phrase for every “You say” phrase (" + list.length + ")");
  const bad = list.filter(p => !p.s || !p.t || !p.r || !p.e || /[|/=]/.test(p.t + p.r));
  check(!bad.length, lang + ": every phrase has a situation, text, reading and English meaning, without content marks " + JSON.stringify(bad.slice(0, 2)));
  const long = list.filter(p => p.t.length > 30 || p.r.length > 90 || p.e.length > 90);
  check(!long.length, lang + ": every phrase is short enough for the widget " + JSON.stringify(long.slice(0, 2)));
}
check(data.zh.every(p => !/[\u3040-\u30ff]/.test(p.t)), "zh: no Japanese kana in the Chinese phrases");
const manifest = read("android/app/src/main/AndroidManifest.xml");
check(!manifest.includes("uses-permission"), "the Android app asks for no permission, so it works without internet and sends nothing");
check(read(".gitignore").includes("*.jks"), "signing key files are ignored by git");
const deploy = read(".github/workflows/deploy.yml");
check(!/android/i.test(deploy), "the web app deploy does not use the Android folder");

failures.forEach(f => console.log("FAIL:", f));
console.log(failures.length ? failures.length + " failure(s)." : "Widget test OK.");
process.exit(failures.length ? 1 : 0);
