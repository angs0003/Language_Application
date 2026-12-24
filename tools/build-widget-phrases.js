/* Writes the phrases of the Android widget from the travel situations of the content (TRIP_JA, TRIP_ZH: the "say" lists, polite form).
   Run: node tools/build-widget-phrases.js [output file]. The Android build runs it; the output is not committed, so it cannot differ from the content. */
const fs = require("fs"), path = require("path"), loadContent = require("./load-content");
const PUNCT = { "。": ".", "、": ",", "，": ",", "？": "?", "！": "!" };

function phrase(situation, sentence) {
  const i = sentence.lastIndexOf(" = ");
  const tokens = sentence.slice(0, i).split(" / ").map(t => t.split("|"));
  const text = tokens.map(t => t[0]).join("");
  let reading = "";
  for (const [word, r] of tokens) {
    if (r) reading += (reading ? " " : "") + r;
    else reading += PUNCT[word] || word;
  }
  reading = reading.charAt(0).toUpperCase() + reading.slice(1);
  return { s: situation, t: text, r: reading, e: sentence.slice(i + 3) };
}

function build() {
  const c = loadContent(), out = {};
  for (const [lang, trips] of [["ja", c.TRIP_JA], ["zh", c.TRIP_ZH]])
    out[lang] = trips.flatMap(d => d.say.map(x => phrase(d.t, x[0])));
  return out;
}

if (require.main === module) {
  const file = process.argv[2] || path.join(__dirname, "..", "android", "app", "src", "main", "assets", "phrases.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const data = build();
  fs.writeFileSync(file, JSON.stringify(data));
  console.log("Wrote " + data.ja.length + " Japanese and " + data.zh.length + " Chinese phrases to " + file);
}
module.exports = { build, phrase };
