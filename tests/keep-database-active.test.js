/* Test of the scheduled job .github/workflows/keep-database-active.yml: runs its shell step against a local stand-in for the database.
   Run: node tests/keep-database-active.test.js. It needs bash, curl and jq (all are on the GitHub runner); without them it is skipped, except in GitHub Actions. */
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), yaml = require("js-yaml");
const { spawn, spawnSync } = require("child_process");
const root = path.join(__dirname, "..");

const missing = ["bash", "curl", "jq"].filter(c => spawnSync(c, ["--version"]).status !== 0);
if (missing.length && !process.env.GITHUB_ACTIONS) { console.log("skipped: " + missing.join(", ") + " not found."); process.exit(0); }

const file = fs.readFileSync(path.join(root, ".github/workflows/keep-database-active.yml"), "utf8");
const doc = yaml.load(file), on = doc.on || doc[true];
const step = doc.jobs.request.steps.find(s => s.run).run.replace("--retry-delay 20", "--retry-delay 0");
const config = fs.readFileSync(path.join(root, "config.js"), "utf8");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };

check(!!(on.schedule && on.schedule.length) && "workflow_dispatch" in on, "the job runs on a schedule and by hand");
check(!/secrets\./.test(file) && !/service_role/i.test(step), "the job uses no secret and no service key");
check(!/(-X|--request|--data|--form|--upload-file)\b/.test(step), "the request only reads");

/* Runs the step in an empty folder whose config.js points to the local server. */
function run(configText) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "keep-"));
  fs.writeFileSync(path.join(dir, "config.js"), configText);
  return new Promise(done => {
    const p = spawn("bash", ["-e", "-c", step], { cwd: dir, env: Object.assign({}, process.env, { NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1" }) });
    let out = "";
    p.stdout.on("data", d => (out += d)); p.stderr.on("data", d => (out += d));
    p.on("close", code => { fs.rmSync(dir, { recursive: true, force: true }); done({ code, out }); });
  });
}

(async () => {
  let status = 200, body = "[]", seen;
  const server = http.createServer((q, r) => { seen = q; r.statusCode = status; r.end(body); });
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  const local = config.replace(/(supabaseUrl: *")[^"]+/, "$1http://127.0.0.1:" + server.address().port);

  let r = await run(local);
  check(r.code === 0, "passes when the database answers with an empty list");
  check(seen && seen.method === "GET" && seen.url === "/rest/v1/content?select=key&limit=1" && !!seen.headers.apikey, "reads one row key from content with the public key from config.js");
  for (const [s, b, what] of [[401, '{"message":"no"}', "the key is refused"], [540, '{"message":"paused"}', "the project is paused"], [200, "<html></html>", "the answer is not JSON"], [200, "{}", "the answer is not a list"]]) {
    status = s; body = b; r = await run(local);
    check(r.code !== 0 && r.out.includes("::error::"), "fails when " + what);
  }
  server.close();
  r = await run(local);
  check(r.code !== 0 && r.out.includes("no answer"), "fails when there is no connection");
  r = await run("window.LS_CONFIG = {};");
  check(r.code !== 0 && r.out.includes("config.js"), "fails when config.js has no address or key");

  failures.forEach(f => console.log("FAIL:", f));
  console.log(failures.length ? failures.length + " failure(s)." : "Keep database active test OK.");
  process.exit(failures.length ? 1 : 0);
})();
