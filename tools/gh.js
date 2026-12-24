#!/usr/bin/env node
/* Release helper for pull requests (no gh CLI needed). It uses the GitHub credential that git already has (git credential fill) and never prints it.
   Usage:
     node tools/gh.js create --title "..." --body-file body.md [--head branch]   open a DRAFT pull request to main
     node tools/gh.js status 31                                                    state, mergeability and checks of a pull request
     node tools/gh.js review 31 --sha <commit> --verdict approved|changes --body-file review.md   record the independent review of that commit
     node tools/gh.js gate 31                                                      list what still blocks the merge (docs/loop.md); changes nothing
     node tools/gh.js merge 31 --yes                                               wait for CI, check the gate, mark ready, merge, wait for Deploy, check the live app, delete the branch, sync main
     node tools/gh.js cleanup branch-name                                          delete a merged branch (local and remote) and sync main
   merge needs --yes. It refuses unless every condition of docs/loop.md holds: 2 successful "test" runs and no failed one on the final commit,
   the branch is not behind main, the latest recorded review of that commit is APPROVED, fewer than 3 reviews asked for changes, no test is
   skipped or removed, and no file that needs the owner is changed. --owner-approved lifts only the last three, and is used only when the owner
   said so in a message. Without a git credential (cloud sessions) it uses "gh api". Nothing here pushes to main: GitHub merges the pull request. */
const { execFileSync } = require("child_process");

function parseRemote(url) {
  const m = String(url).trim().match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/);
  if (!m) throw new Error("origin is not a GitHub repository: " + url);
  return { owner: m[1], repo: m[2] };
}
function gitToken() {
  const out = execFileSync("git", ["credential", "fill"], { input: "protocol=https\nhost=github.com\n\n", encoding: "utf8" });
  const t = (out.match(/^password=(.*)$/m) || [])[1];
  if (!t) throw new Error("no GitHub credential found (git credential fill gave no password)");
  return t.trim();
}
function createApi(token, repo, fetchImpl) {
  const f = fetchImpl || fetch;
  const call = async (method, path, body) => {
    const r = await f(path.startsWith("http") ? path : `https://api.github.com/repos/${repo.owner}/${repo.repo}${path}`, {
      method, headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text(); let j = {}; try { j = text ? JSON.parse(text) : {}; } catch (e) { j = { message: text }; }
    if (!r.ok) { const err = new Error(`${method} ${path}: ${r.status} ${j.message || ""}`); err.status = r.status; throw err; }
    return j;
  };
  return { call, graphql: query => call("POST", "https://api.github.com/graphql", { query }) };
}
/* Cloud sessions have no git credential: the gh command is signed in there and serves the REST API only. */
function createCliApi(repo, exec) {
  const run = exec || ((args, input) => execFileSync("gh", args, { encoding: "utf8", input, maxBuffer: 1 << 28 }));
  const call = async (method, path, body) => {
    const args = ["api", "-X", method, `repos/${repo.owner}/${repo.repo}${path}`];
    const text = run(body ? args.concat("--input", "-") : args, body ? JSON.stringify(body) : undefined);
    return text && text.trim() ? JSON.parse(text) : {};
  };
  return { call, ready: pr => call("POST", `/pulls/${pr.number}/ccr/ready_for_review`) };
}

async function pages(api, path, key) {
  const all = [];
  for (let page = 1; ; page++) {
    const j = await api.call("GET", `${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
    const list = key ? j[key] || [] : j;
    all.push(...list);
    if (list.length < 100) return all;
  }
}

async function checksOf(api, sha) {
  // filter=all: a failed run stays visible after a re-run of the same workflow
  const runs = await pages(api, `/commits/${sha}/check-runs?filter=all`, "check_runs");
  return runs.filter(r => r.name === "test").map(r => ({ status: r.status, conclusion: r.conclusion }));
}
async function statusPr(api, n) {
  const pr = await api.call("GET", `/pulls/${n}`);
  const checks = await checksOf(api, pr.head.sha);
  return { number: n, title: pr.title, state: pr.state, merged: !!pr.merged, draft: !!pr.draft, branch: pr.head.ref, base: pr.base.ref, sha: pr.head.sha,
    mergeable: pr.mergeable_state, checks, green: checks.length > 0 && checks.every(c => c.status === "completed" && c.conclusion === "success") };
}
/* ---------- the merge gate (docs/loop.md) ---------- */
// Files that only the owner may let through: the merge rule itself, the guards, the workflows, the test setup and the database definition.
const OWNER_FILES = [/^\.github\//, /^\.claude\/settings[^/]*\.json$/, /^\.claude\/hooks\//, /^\.claude\/agents\/code-reviewer\.md$/,
  /^\.claude\/commands\/ship\.md$/, /^docs\/loop\.md$/, /^tools\/(gh|check-live)\.js$/, /^tests\/(check-live|hooks)\.test\.js$/, /^tests\/(gh\.test|run-all)\.js$/, /^playwright\.config\.js$/, /^eslint\.config\.[cm]?js$/, /^tests\/phone\/screens\.js$/, /^supabase\.sql$/];
const isTestFile = f => /^tests\//.test(f);
// which runner picks a file up: tests/run-all.js reads tests/*.test.js (no subfolders), Playwright reads tests/phone/
const runnerOf = f => (/^tests\/[^/]+\.test\.js$/.test(f) ? "npm test" : /^tests\/phone\/.*\.(test|spec)\.js$/.test(f) ? "phone tests" : null);
const CHECK_CALL = /\b(check|expect|test|assert[.\w]*|failures\.push)\s*\(/;
/* Reasons why the changed files need the owner: protected files, and changes that make a test check less. */
function ownerReasons(files) {
  const out = [];
  for (const f of files) {
    const name = f.filename, old = f.previous_filename || name;
    if (OWNER_FILES.some(re => re.test(name) || re.test(old))) out.push(`${name} is a file that needs the owner`);
    if (name === "package.json" && (f.patch === undefined || /^[+-]\s*"(test|test:phone|test:phone:area|lint)"\s*:/m.test(f.patch))) out.push("package.json changes a test or lint command");
    if (runnerOf(old) && runnerOf(old) !== runnerOf(name)) { out.push(`${old} is renamed so that it no longer runs`); continue; }
    if (!isTestFile(name) && !isTestFile(old)) continue;
    if (f.status === "removed" || (f.status === "renamed" && !isTestFile(name))) { out.push(`${old} is a test file that was removed`); continue; }
    if (f.patch === undefined && f.changes > 0) { out.push(`${name}: GitHub gives no text of the change, so skipped tests cannot be ruled out`); continue; }
    const lines = String(f.patch || "").split("\n"), added = lines.filter(l => l.startsWith("+")), gone = lines.filter(l => l.startsWith("-"));
    const count = list => list.filter(l => CHECK_CALL.test(l)).length;
    if (count(gone) > count(added)) out.push(`${name} removes more checks than it adds`);
    const entries = list => list.filter(l => /\bname\s*:/.test(l)).length; // one entry of the screen registry = one screen that is tested
    if (/^tests\/phone\/screens\//.test(old) && entries(gone) > entries(added)) out.push(`${name} removes more screens from the phone tests than it adds`);
    if (added.some(l => /\.(skip|only|fixme)\s*\(|\bmaxPrimary\s*:/.test(l))) out.push(`${name} adds a skipped test or a weaker limit`);
    if (/-baseline\.json$/.test(name) && added.some(l => /[\w"]/.test(l.slice(1)))) out.push(`${name} adds accepted breaches`);
  }
  return out;
}
/* Review records are pull request comments whose first line is "REVIEW <commit> APPROVED" or "REVIEW <commit> CHANGES REQUESTED".
   The repository is public, so only comments of people with write access count. */
function reviewsOf(comments) {
  return comments.filter(c => ["OWNER", "MEMBER", "COLLABORATOR"].includes(c.author_association))
    .map(c => String(c.body || "").match(/^REVIEW ([0-9a-f]{40}) (APPROVED|CHANGES REQUESTED)\s*(?:\r?\n|$)/))
    .filter(Boolean).map(m => ({ sha: m[1], approved: m[2] === "APPROVED" }));
}
const MAX_CHANGE_ROUNDS = 3;
/* Everything that blocks the merge of pull request n at its current head commit. Empty list: the merge is allowed. */
async function gate(api, n, opts) {
  const s = await statusPr(api, n), block = [];
  if (s.merged || s.state !== "open") return { s, block: [`not open (${s.merged ? "already merged" : s.state})`] };
  if (s.base !== "main") block.push(`targets ${s.base}, not main`);
  const passed = s.checks.filter(c => c.conclusion === "success").length;
  const failed = s.checks.filter(c => c.status === "completed" && !["success", "skipped", "cancelled", "neutral"].includes(c.conclusion)).length;
  if (s.checks.some(c => c.status !== "completed")) block.push("the checks are not green: a test run is still running");
  if (failed) block.push(`the checks are not green: ${failed} test run(s) failed on this commit. Fix the cause in a new commit`);
  if (passed < 2) block.push(`the checks are not green: ${passed} of the 2 required test runs passed on commit ${s.sha.slice(0, 7)}${s.checks.length === 1 ? ". The merge command starts the second run" : ""}`);
  if (s.mergeable === "dirty") block.push("merge conflict with main. Merge main into the branch and resolve it");
  const cmp = await api.call("GET", `/compare/main...${s.sha}`);
  if (cmp.behind_by !== 0) block.push(`the branch is ${cmp.behind_by} commit(s) behind main. Merge main into the branch so that the tests run on the final commit`);
  const reviews = reviewsOf(await pages(api, `/issues/${n}/comments`));
  const last = reviews.filter(r => r.sha === s.sha).pop();
  if (!last) block.push(`no independent review of commit ${s.sha.slice(0, 7)}`);
  else if (!last.approved) block.push("the latest review of this commit asks for changes");
  if (!opts || !opts.ownerApproved) {
    const rounds = reviews.filter(r => !r.approved).length;
    if (rounds >= MAX_CHANGE_ROUNDS) block.push(`needs the owner: ${rounds} reviews asked for changes (limit ${MAX_CHANGE_ROUNDS})`);
    for (const r of ownerReasons(await pages(api, `/pulls/${n}/files`))) block.push("needs the owner: " + r);
  }
  return { s, block };
}
async function recordReview(api, n, o) {
  const s = await statusPr(api, n);
  if (o.sha !== s.sha) throw new Error(`the reviewed commit (${o.sha}) is not the head of #${n} (${s.sha}). Review the head commit.`);
  if (!["approved", "changes"].includes(o.verdict)) throw new Error("--verdict is approved or changes");
  if (!String(o.body || "").trim()) throw new Error("--body-file with the findings is required");
  const line = `REVIEW ${s.sha} ${o.verdict === "approved" ? "APPROVED" : "CHANGES REQUESTED"}`;
  await api.call("POST", `/issues/${n}/comments`, { body: line + "\n\n" + o.body });
  return line;
}

const fmt = s => `#${s.number} ${s.title}\n  state: ${s.merged ? "merged" : s.state}${s.draft ? " (draft)" : ""}, branch ${s.branch} -> ${s.base}\n  mergeable: ${s.mergeable}\n  test checks: ${s.checks.length ? s.checks.map(c => c.status + " " + (c.conclusion || "")).join(" | ") : "none yet"}${s.green ? "  (green)" : ""}`;

async function startSecondRun(api, sha) {
  const run = ((await api.call("GET", `/actions/runs?head_sha=${sha}`)).workflow_runs || []).find(r => r.name === "Tests");
  if (!run) throw new Error("no Tests run found for this commit");
  await api.call("POST", `/actions/runs/${run.id}/rerun`);
}

/* io = { sleep(ms), git(args) -> string, log(text), live(sha) -> problems[] }; injectable for tests */
async function mergePr(api, n, opts, io) {
  const o = Object.assign({ yes: false, ownerApproved: false, pollMs: 30000, tries: 60 }, opts), log = io.log || (() => {});
  if (!o.yes) throw new Error("merge needs --yes. It merges pull request #" + n + " when every condition of docs/loop.md holds.");
  let s = await statusPr(api, n);
  if (s.merged || s.state !== "open") throw new Error(`#${n} is not open (${s.merged ? "already merged" : s.state}).`);
  if (s.base !== "main") throw new Error(`#${n} targets ${s.base}, not main.`);
  // a pull request starts one test run; "passed twice" needs a second, separate run of the same commit, so it is started here
  let rerun = false, refused = 0;
  for (let i = 0; i < o.tries; i++) {
    const done = s.checks.length && s.checks.every(c => c.status === "completed");
    if (done && (s.checks.length >= 2 || s.checks[0].conclusion !== "success")) break;
    // GitHub can refuse a re-run for some seconds after the check shows "completed", so a refusal is tried again
    if (done && !rerun) {
      try { await startSecondRun(api, s.sha); rerun = true; log("started the second test run"); }
      catch (e) { log("could not start the second test run: " + firstLine(e)); if (++refused >= 3) break; }
    }
    log("waiting for the checks..."); await io.sleep(o.pollMs); s = await statusPr(api, n);
  }
  for (let i = 0; s.mergeable === "unknown" && i < 6; i++) { await io.sleep(Math.min(o.pollMs, 5000)); s = await statusPr(api, n); }
  const g = await gate(api, n, o);
  if (g.block.length) throw new Error(`#${n}: not merging.\n- ${g.block.join("\n- ")}`);
  s = g.s;
  log(`gate passed, mergeable: ${s.mergeable}`);
  const pr = await api.call("GET", `/pulls/${n}`);
  if (pr.draft) { await (api.ready ? api.ready(pr) : api.graphql(`mutation{markPullRequestReadyForReview(input:{pullRequestId:"${pr.node_id}"}){pullRequest{isDraft}}}`)); await io.sleep(Math.min(o.pollMs, 5000)); log("marked ready for review"); }
  const m = await api.call("PUT", `/pulls/${n}/merge`, { merge_method: "merge", sha: s.sha, commit_title: `Merge pull request #${n} from ${pr.head.repo ? pr.head.repo.owner.login : "origin"}/${pr.head.ref}` });
  if (!m.merged) throw new Error("GitHub did not merge: " + (m.message || ""));
  log("merged " + m.sha.slice(0, 7));
  let deploy = "not found";
  for (let i = 0; i < o.tries; i++) {
    const runs = (await api.call("GET", `/actions/runs?head_sha=${m.sha}`)).workflow_runs || [], d = runs.find(r => r.name === "Deploy");
    if (d && d.status === "completed") { deploy = d.conclusion; break; }
    await io.sleep(o.pollMs);
  }
  log("Deploy workflow: " + deploy);
  let live = null;
  if (deploy === "success" && io.live) {
    try { io.git(["fetch", "-q", "origin", "main"]); } catch (e) { log("could not fetch main: " + firstLine(e)); }
    for (let i = 0; i < 10; i++) {
      try { live = await io.live(m.sha); } catch (e) { live = ["the live check did not run: " + firstLine(e)]; }
      if (!live.length) break;
      await io.sleep(o.pollMs);
    }
    log(live.length ? "live app: NOT the merged version\n- " + live.join("\n- ") : "live app: serves the merged files");
  }
  cleanup(pr.head.ref, io, log);
  return { sha: m.sha, deploy, branch: pr.head.ref, live };
}
const firstLine = e => String(e.message).split("\n")[0];
/* Deletes a merged branch and updates main. A step that fails is reported and the next one still runs. */
function cleanup(branch, io, log) {
  if (!branch || branch === "main" || branch === "master") throw new Error("refusing to delete " + branch);
  const say = log || (() => {});
  const run = a => { try { io.git(a); return true; } catch (e) { say("could not run git " + a.join(" ") + ": " + firstLine(e)); return false; } };
  const main = run(["checkout", "main"]) && run(["pull", "-q", "origin", "main"]);
  const local = run(["branch", "-d", branch]), remote = run(["push", "origin", "--delete", branch]);
  say(`branch ${branch}: local ${local ? "deleted" : "NOT deleted"}, remote ${remote ? "deleted" : "NOT deleted"}; main ${main ? "is up to date" : "was NOT updated"}`);
}

async function main(argv) {
  const [cmd, ...rest] = argv, flag = k => { const i = rest.indexOf("--" + k); return i >= 0 ? rest[i + 1] : undefined; }, has = k => rest.includes("--" + k);
  const git = args => execFileSync("git", args, { encoding: "utf8" }), log = t => console.log(t);
  const repo = parseRemote(git(["remote", "get-url", "origin"]));
  let token = null;
  try { token = gitToken(); } catch (e) { log("no git credential: using gh api"); }
  const api = token ? createApi(token, repo) : createCliApi(repo);
  const io = { sleep: ms => new Promise(r => setTimeout(r, ms)), git, log, live: async sha => require("./check-live").checkLive(sha) };
  const readBody = () => (flag("body-file") ? require("fs").readFileSync(flag("body-file"), "utf8") : "");
  if (cmd === "status") { const s = await statusPr(api, +rest[0]); console.log(fmt(s)); return s.green ? 0 : 1; }
  if (cmd === "review") { console.log(await recordReview(api, +rest[0], { sha: flag("sha"), verdict: flag("verdict"), body: readBody() })); return 0; }
  if (cmd === "gate") { const g = await gate(api, +rest[0], { ownerApproved: has("owner-approved") }); console.log(g.block.length ? "BLOCKED\n- " + g.block.join("\n- ") : "MERGE ALLOWED " + g.s.sha); return g.block.length ? 1 : 0; }
  if (cmd === "merge") {
    const r = await mergePr(api, +rest[0], { yes: has("yes"), ownerApproved: has("owner-approved") }, io);
    console.log(`done: merged ${r.sha.slice(0, 7)}, Deploy ${r.deploy}, live app ${r.live ? (r.live.length ? "differs" : "current") : "not checked"}`);
    return r.deploy === "success" && r.live && !r.live.length ? 0 : 1;
  }
  if (cmd === "cleanup") { cleanup(rest[0], io, log); return 0; }
  if (cmd === "create") {
    const head = flag("head") || git(["branch", "--show-current"]).trim();
    if (!head || head === "main" || head === "master") throw new Error("open the pull request from a branch, not from " + (head || "a detached HEAD"));
    const body = readBody();
    if (!flag("title")) throw new Error("--title is required");
    const pr = await api.call("POST", "/pulls", { title: flag("title"), head, base: "main", draft: !has("ready"), body });
    console.log(`#${pr.number} ${pr.html_url}`); return 0;
  }
  console.log(fs_usage());
  return cmd ? 1 : 0;
}
const fs_usage = () => require("fs").readFileSync(__filename, "utf8").split("*/")[0].replace(/^#!.*\n/, "").replace(/^\/\* ?/, "");
if (require.main === module) main(process.argv.slice(2)).then(c => process.exit(c), e => { console.error("Error: " + e.message); process.exit(1); });
module.exports = { parseRemote, createApi, createCliApi, statusPr, gate, ownerReasons, reviewsOf, recordReview, mergePr, cleanup, fmt };
