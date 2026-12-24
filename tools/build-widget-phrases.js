/* Writes the phrases of the Android widget from the travel situations of the content (TRIP_JA, TRIP_ZH): per situation the "say" lines (polite form)
   and then the "hear" lines (what people say to you).
   Run: node tools/build-widget-phrases.js [output file]. The Android build runs it; the output is not committed, so it cannot differ from the content. */
const fs = require("fs"), path = require("path"), loadContent = require("./load-content");
const PUNCT = { "。": ".", "、": ",", "，": ",", "？": "?", "！": "!" };

function phrase(sentence, hear) {
  const i = sentence.lastIndexOf(" = ");
  const tokens = sentence.slice(0, i).split(" / ").map(t => t.split("|"));
  const text = tokens.map(t => t[0]).join("");
  let reading = "";
  for (const [word, r] of tokens) {
    if (r) reading += (reading ? " " : "") + r;
    else reading += PUNCT[word] || word;
  }
  reading = reading.charAt(0).toUpperCase() + reading.slice(1);
  return { t: text, r: reading, e: sentence.slice(i + 3), h: hear };
}

function build() {
  const c = loadContent(), out = {};
  for (const [lang, trips] of [["zh", c.TRIP_ZH], ["ja", c.TRIP_JA]])
    out[lang] = trips.map(d => ({ name: d.t, lines: d.say.map(x => phrase(x[0], false)).concat(d.hear.map(x => phrase(x, true))) }));
  return out;
}

if (require.main === module) {
  const file = process.argv[2] || path.join(__dirname, "..", "android", "app", "src", "main", "assets", "phrases.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const data = build();
  fs.writeFileSync(file, JSON.stringify(data));
  const count = l => data[l].reduce((n, s) => n + s.lines.length, 0);
  console.log("Wrote " + count("zh") + " Chinese and " + count("ja") + " Japanese lines to " + file);
}
module.exports = { build, phrase };
