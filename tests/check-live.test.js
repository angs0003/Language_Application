/* Tests for tools/check-live.js against a fake site: no network. Run: node tests/check-live.test.js */
const { checkLive } = require("../tools/check-live.js");
let bad = 0;
const check = (ok, msg) => { if (ok) console.log("ok:", msg); else { bad++; console.log("FAIL:", msg); } };
const sha = "1234567890abcdef", files = { "index.html": "<html>", "js/ui.js": "a" };
const site = (live, list) => ({ show: p => files[p], list: () => list || Object.keys(files), get: p => { if (live[p] === undefined) throw new Error("404"); return live[p]; } });
const good = Object.assign({ "sw.js": 'const CACHE = "ls-12345678";' }, files);
check(checkLive(sha, site(good)).length === 0, "the same files and cache version pass");
check(/cache version/.test(checkLive(sha, site(Object.assign({}, good, { "sw.js": 'const CACHE = "ls-old";' }))).join()), "an old cache version is reported");
check(/js\/ui.js: differs/.test(checkLive(sha, site(Object.assign({}, good, { "js/ui.js": "b" }))).join()), "a different file is reported");
check(/index.html: not served/.test(checkLive(sha, site({ "sw.js": good["sw.js"], "js/ui.js": "a" })).join()), "a missing file is reported");
check(checkLive(sha, site(good, [])).length === 1, "an empty file list is not a pass");
process.exit(bad ? 1 : 0);
