#!/usr/bin/env node
/* Checks that the published app (GitHub Pages) serves the files of one commit: the cache version in sw.js, and index.html, config.js,
   manifest.json, js/ and content/ (all text files; the 2 icons are not compared). It only reads. It does not sign in, so it does not test the database or the screens after sign-in.
   Usage: node tools/check-live.js <commit>     exit 0: the live app is that commit; exit 1: a list of the differences.
   It uses curl (which follows the proxy settings of the computer) and git. */
const { execFileSync } = require("child_process"), path = require("path");
const root = path.join(__dirname, "..");
const SITE = "https://angs0003.github.io/Language_Application/";
const git = args => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const curl = url => execFileSync("curl", ["-sSfL", "--max-time", "60", url], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });

/* io = { show(path) -> text of the file in the commit, list() -> served paths, get(path) -> live text }; injectable for tests */
function checkLive(sha, io) {
  const x = io || {
    show: p => git(["show", `${sha}:${p}`]),
    list: () => git(["ls-tree", "-r", "--name-only", sha, "--", "index.html", "config.js", "manifest.json", "js", "content"]).split("\n").filter(Boolean),
    // the query keeps the cache of the web server out of the answer
    get: p => curl(SITE + p + "?v=" + sha.slice(0, 8))
  };
  const problems = [], version = "ls-" + sha.slice(0, 8);
  const read = p => { try { return x.get(p); } catch (e) { problems.push(p + ": not served"); return null; } };
  const sw = read("sw.js");
  if (sw !== null && !sw.includes(`const CACHE = "${version}";`)) problems.push(`sw.js: the live cache version is not ${version}`);
  const files = x.list();
  if (!files.includes("index.html")) problems.push("the commit has no index.html");
  for (const p of files) { const live = read(p); if (live !== null && live !== x.show(p)) problems.push(p + ": differs from the commit"); }
  return problems;
}
if (require.main === module) {
  const sha = process.argv[2];
  if (!sha) { console.log("Usage: node tools/check-live.js <commit>"); process.exit(1); }
  const full = git(["rev-parse", "--verify", "--end-of-options", sha + "^{commit}"]).trim(), problems = checkLive(full);
  console.log(problems.length ? "Live app differs:\n- " + problems.join("\n- ") : "Live app serves commit " + full);
  process.exit(problems.length ? 1 : 0);
}
module.exports = { checkLive };
