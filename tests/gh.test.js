/* Tests for tools/gh.js (the release helper) against a fake GitHub: no network, no real git. Run: node tests/gh.test.js */
const gh = require("../tools/gh.js");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };

const SHA = "a".repeat(40), OLD = "b".repeat(40);
/* A fake API: responds to the calls gh.js makes, from a mutable scenario, and records them. */
function fakeApi(sc) {
  const calls = [];
  const api = {
    calls,
    async call(method, path, body) {
      calls.push(method + " " + path.replace(/\?.*/, ""));
      if (method === "GET" && /^\/pulls\/\d+$/.test(path)) return { title: sc.title || "Test PR", state: sc.state || "open", merged: !!sc.merged, draft: sc.draft !== false, mergeable_state: sc.mergeable || "clean", node_id: "NODE", head: { sha: SHA, ref: sc.branch || "feature/x", repo: { owner: { login: "owner" } } }, base: { ref: sc.base || "main" } };
      if (method === "GET" && /^\/compare\//.test(path)) return { behind_by: sc.behind || 0 };
      if (method === "GET" && /\/comments\?/.test(path)) return sc.comments || [{ author_association: "OWNER", body: `REVIEW ${SHA} APPROVED\n\nNo findings.` }];
      if (method === "GET" && /\/files\?/.test(path)) return sc.files || [{ filename: "js/ui.js", status: "modified", changes: 1, patch: "+x" }];
      if (method === "POST" && /\/comments$/.test(path)) { sc.posted = body; return {}; }
      if (method === "GET" && /check-runs\?/.test(path)) return { check_runs: (sc.checks || [{ status: "completed", conclusion: "success" }, { status: "completed", conclusion: "success" }]).map(c => Object.assign({ name: "test" }, c)).concat([{ name: "review", status: "completed", conclusion: "skipped" }]) };
      if (method === "PUT" && /\/merge$/.test(path)) { sc.putBody = body; return sc.mergeFails ? { merged: false, message: "not mergeable" } : { merged: true, sha: "deadbeef00" }; }
      if (method === "GET" && /actions\/runs/.test(path)) return { workflow_runs: [{ name: "Deploy", status: "completed", conclusion: sc.deploy || "success" }] };
      throw new Error("unexpected call " + method + " " + path);
    },
    async graphql(q) { calls.push("GRAPHQL " + (/markPullRequestReadyForReview/.test(q) ? "ready" : "other")); return {}; }
  };
  return api;
}
const mkIo = () => { const git = []; return { git: a => { git.push(a.join(" ")); return ""; }, sleep: async () => {}, log: () => {}, gitCalls: git }; };
const fast = { pollMs: 1, tries: 3 };
const rejects = async (p, re) => { try { await p; return false; } catch (e) { return re.test(e.message); } };

(async () => {
  check(JSON.stringify(gh.parseRemote("https://github.com/angs0003/Language_Application.git")) === '{"owner":"angs0003","repo":"Language_Application"}', "an https remote is parsed");
  check(gh.parseRemote("git@github.com:angs0003/Language_Application.git").repo === "Language_Application", "an ssh remote is parsed");
  check(await rejects((async () => gh.parseRemote("https://example.com/x/y"))(), /not a GitHub/), "a remote that is not GitHub is rejected");

  // status
  let s = await gh.statusPr(fakeApi({}), 5);
  check(s.green && s.draft && s.branch === "feature/x" && s.checks.length === 2, "status reads the pull request and only the 'test' checks");
  s = await gh.statusPr(fakeApi({ checks: [{ status: "completed", conclusion: "failure" }] }), 5);
  check(!s.green, "a failed check is not green");
  s = await gh.statusPr(fakeApi({ checks: [{ status: "in_progress", conclusion: null }] }), 5);
  check(!s.green && /in_progress/.test(gh.fmt(s)), "a running check is not green and is shown");

  // merge: refusals
  let api = fakeApi({}), io = mkIo();
  check(await rejects(gh.mergePr(api, 5, {}, io), /needs --yes/) && !api.calls.some(c => c.startsWith("PUT")), "merge without --yes is refused and nothing is merged");
  api = fakeApi({ checks: [{ status: "completed", conclusion: "failure" }] }); io = mkIo();
  check(await rejects(gh.mergePr(api, 5, Object.assign({ yes: true }, fast), io), /not green/) && !api.calls.some(c => c.startsWith("PUT")) && !io.gitCalls.length, "merge with a failed check is refused");
  api = fakeApi({ checks: [{ status: "in_progress", conclusion: null }] }); io = mkIo();
  check(await rejects(gh.mergePr(api, 5, Object.assign({ yes: true }, fast), io), /not green/) && !api.calls.some(c => c.startsWith("PUT")), "merge while the checks still run times out and is refused");
  api = fakeApi({ mergeable: "dirty" }); io = mkIo();
  check(await rejects(gh.mergePr(api, 5, Object.assign({ yes: true }, fast), io), /merge conflict/) && !api.calls.some(c => c.startsWith("PUT")), "merge with a conflict is refused");
  api = fakeApi({ state: "closed" }); io = mkIo();
  check(await rejects(gh.mergePr(api, 5, Object.assign({ yes: true }, fast), io), /not open/), "a closed pull request is refused");
  api = fakeApi({ base: "develop" }); io = mkIo();
  check(await rejects(gh.mergePr(api, 5, Object.assign({ yes: true }, fast), io), /not main/), "a pull request that does not target main is refused");
  api = fakeApi({ mergeFails: true }); io = mkIo();
  check(await rejects(gh.mergePr(api, 5, Object.assign({ yes: true }, fast), io), /did not merge/) && !io.gitCalls.length, "when GitHub refuses to merge, nothing is deleted");

  // merge: success path and its order
  const sc = {}; api = fakeApi(sc); io = mkIo();
  const r = await gh.mergePr(api, 5, Object.assign({ yes: true }, fast), io);
  const order = api.calls.filter(c => /^(GRAPHQL|PUT)/.test(c));
  check(r.sha === "deadbeef00" && r.deploy === "success" && order[0] === "GRAPHQL ready" && order[1].startsWith("PUT"), "a draft is marked ready and then merged");
  check(sc.putBody.merge_method === "merge" && sc.putBody.commit_title === "Merge pull request #5 from owner/feature/x", "the merge uses a merge commit whose title names the pull request");
  check(JSON.stringify(io.gitCalls) === JSON.stringify(["checkout main", "pull -q origin main", "branch -d feature/x", "push origin --delete feature/x"]), "after the merge the branch is deleted and main is updated, in this order");
  api = fakeApi({ draft: false }); io = mkIo(); await gh.mergePr(api, 5, Object.assign({ yes: true }, fast), io);
  check(!api.calls.some(c => c === "GRAPHQL ready"), "a pull request that is already ready is not marked again");
  api = fakeApi({ deploy: "failure" }); io = mkIo();
  check((await gh.mergePr(api, 5, Object.assign({ yes: true }, fast), io)).deploy === "failure", "a failed Deploy is reported");

  // the gate (docs/loop.md)
  const blocks = async (sc, re, o) => (await gh.gate(fakeApi(sc), 5, o)).block.some(b => re.test(b));
  const ok = { status: "completed", conclusion: "success" }, bad = { status: "completed", conclusion: "failure" };
  check(!(await gh.gate(fakeApi({}), 5)).block.length, "gate: 2 passed runs, up to date and approved is allowed");
  check(await blocks({ checks: [ok] }, /1 of the 2 required/), "gate: one passed run is not enough");
  check(await blocks({ checks: [] }, /0 of the 2 required/), "gate: no run is not enough");
  check(await blocks({ checks: [ok, ok, bad] }, /1 test run\(s\) failed/), "gate: a failed run blocks even when 2 runs passed");
  check(await blocks({ checks: [ok, { status: "completed", conclusion: "cancelled" }] }, /1 of the 2 required/), "gate: a cancelled run does not count as passed");
  check(await blocks({ behind: 2 }, /behind main/), "gate: a branch behind main is blocked");
  const review = (sha, verdict, who) => ({ author_association: who || "OWNER", body: `REVIEW ${sha} ${verdict}\n\ntext` });
  check(await blocks({ comments: [] }, /no independent review/), "gate: no review is blocked");
  check(await blocks({ comments: [review(OLD, "APPROVED")] }, /no independent review/), "gate: a review of an earlier commit does not count");
  check(await blocks({ comments: [review(SHA, "APPROVED", "NONE")] }, /no independent review/), "gate: a review comment of a stranger does not count");
  check(await blocks({ comments: [review(SHA, "APPROVED"), review(SHA, "CHANGES REQUESTED")] }, /asks for changes/), "gate: the latest review decides");
  const rounds = [review(OLD, "CHANGES REQUESTED"), review(OLD, "CHANGES REQUESTED"), review(OLD, "CHANGES REQUESTED"), review(SHA, "APPROVED")];
  check(await blocks({ comments: rounds }, /limit 3/) && !(await blocks({ comments: rounds }, /limit 3/, { ownerApproved: true })), "gate: after 3 rounds of changes only the owner can let it through");
  const file = (filename, patch, extra) => Object.assign({ filename, patch, status: "modified", changes: 1 }, extra || {});
  for (const f of [file(".github/workflows/test.yml", "+x"), file("tools/gh.js", "+x"), file("docs/loop.md", "+x"), file("supabase.sql", "+x"), file(".claude/agents/code-reviewer.md", "+x"),
    file("tests/a.test.js", "+  test.skip(true);"), file("tests/phone/x.spec.js", "+test.only('a', f)"), file("tests/phone/screens/tabs.js", "+ maxPrimary: 2,"),
    file("tests/phone/touch-baseline.json", '+  "button.x",'), file("tests/a.test.js", "", { status: "removed" }), file("tests/big.test.js", undefined),
    file("old/a.js", "", { status: "renamed", previous_filename: "tests/a.test.js" })])
    check(gh.ownerReasons([f]).length === 1, "gate: needs the owner: " + (f.previous_filename || f.filename) + " " + (f.patch === undefined ? "(no patch)" : f.patch));
  check(!gh.ownerReasons([file("js/ui.js", "+ x.skip()"), file("tests/a.test.js", "+check(true)"), file("docs/features/a.md", "+x"), file("tests/a.test.js", "-  test.skip(true);")]).length, "gate: ordinary changes and new tests do not need the owner");
  api = fakeApi({ files: [file("tools/gh.js", "+x")] }); io = mkIo();
  check(await rejects(gh.mergePr(api, 5, Object.assign({ yes: true }, fast), io), /needs the owner/) && !api.calls.some(c => c.startsWith("PUT")), "merge of a file that needs the owner is refused");
  check((await gh.mergePr(fakeApi({ files: [file("tools/gh.js", "+x")] }), 5, Object.assign({ yes: true, ownerApproved: true }, fast), mkIo())).sha === "deadbeef00", "--owner-approved lets it through");
  check(await rejects(gh.mergePr(fakeApi({ checks: [bad, bad] }), 5, Object.assign({ yes: true, ownerApproved: true }, fast), mkIo()), /not green/), "--owner-approved never lifts the test condition");
  const sc2 = {}; io = mkIo(); io.live = async () => [];
  const r2 = await gh.mergePr(fakeApi(sc2), 5, Object.assign({ yes: true }, fast), io);
  check(sc2.putBody.sha === SHA && r2.live.length === 0, "the merge is pinned to the checked commit and the live app is checked");
  io = mkIo(); io.live = async () => ["sw.js differs"];
  check((await gh.mergePr(fakeApi({}), 5, Object.assign({ yes: true }, fast), io)).live.length === 1, "a live app that differs is reported");

  for (const [f, what] of [[file("package.json", '-    "test": "node tests/run-all.js",\n+    "test": "true",'), "a changed test command"],
    [file("eslint.config.js", "+ ignores"), "a lint setting"], [file("tests/phone/screens.js", '+    screenX: "no"'), "a skipped screen"],
    [file("tests/a.test.js", "-check(a, \"b\");"), "a removed check"], [file("tests/phone/x.spec.js", "-  expect(a).toBe(1);"), "a removed expect"],
    [file("tests/a.js", "", { status: "renamed", previous_filename: "tests/a.test.js", changes: 0 }), "a test renamed so that it does not run"]])
    check(gh.ownerReasons([f]).length >= 1, "gate: needs the owner: " + what);
  check(!gh.ownerReasons([file("tests/a.test.js", "-check(a === 1, \"x\");\n+check(a === 2, \"x\");"), file("package.json", '+    "shot": "x"')]).length, "gate: a changed expectation and another script do not need the owner");

  const moved = (from, to) => file(to, "", { status: "renamed", previous_filename: from, changes: 0 });
  for (const f of [moved("tests/a.test.js", "tests/old/a.test.js"), moved("tests/a.test.js", "tests/a.spec.js"), moved("tests/phone/phone.spec.js", "tests/phone.spec.js"),
    file("tests/phone/screens/lessons.js", '-  { name: "Lesson: quiz", open: "x" },'), file("tests/smoke.js", '-  if (!x) failures.push("y");')])
    check(gh.ownerReasons([f]).length === 1, "gate: needs the owner: " + (f.previous_filename || f.filename));
  check(!gh.ownerReasons([file("tests/phone/screens/lessons.js", '+  { name: "New", open: "x" },'), file("tests/phone/screens/tabs.js", '-  { name: "A", open: "x" },\n+  { name: "A", open: "y" },'),
    moved("tests/a.test.js", "tests/b.test.js"), moved("tests/phone/a.spec.js", "tests/phone/b.spec.js")]).length, "gate: a new or changed screen and a renamed test that still runs do not need the owner");

  // after the merge: a failing git step or live check does not hide the result
  const logs = [], broken = { git: a => { if (a[0] === "checkout" || a.includes("--delete")) throw new Error("refused"); return ""; }, sleep: async () => {}, log: t => logs.push(t), live: async () => { throw new Error("no network"); } };
  const r4 = await gh.mergePr(fakeApi({}), 5, Object.assign({ yes: true }, fast), broken);
  check(r4.sha === "deadbeef00" && /did not run/.test(r4.live.join()), "a failed cleanup or live check still reports the merge");
  check(logs.some(l => /remote NOT deleted; main was NOT updated/.test(l)), "a refused delete is not reported as done");
  const order2 = [], io5 = mkIo(); io5.git = a => { order2.push(a[0]); return ""; }; io5.live = async () => { order2.push("live"); return []; };
  await gh.mergePr(fakeApi({}), 5, Object.assign({ yes: true }, fast), io5);
  check(order2.indexOf("live") < order2.indexOf("checkout"), "the live check runs before the cleanup");

  for (const f of ["tools/check-live.js", ".claude/hooks/validate-content.js", ".github/CODEOWNERS"]) check(gh.ownerReasons([file(f, "+x")]).length === 1, "gate: needs the owner: " + f);
  const run1 = { checks: [ok] }, one = fakeApi(run1), io6 = mkIo(), posted = [];
  const plain = one.call;
  one.call = async (m, p, body) => {
    if (m === "GET" && /actions\/runs/.test(p)) return { workflow_runs: [{ id: 7, name: "Tests" }, { name: "Deploy", status: "completed", conclusion: "success" }] };
    if (m === "POST" && /rerun$/.test(p)) { posted.push(p); run1.checks = [ok, ok]; return {}; }
    return plain(m, p, body);
  };
  check((await gh.mergePr(one, 5, Object.assign({ yes: true }, fast), io6)).sha === "deadbeef00" && posted.join() === "/actions/runs/7/rerun", "with only 1 run the merge starts the second run once, then merges");
  check(await rejects(gh.mergePr(fakeApi({ checks: [ok] }), 5, Object.assign({ yes: true }, fast), mkIo()), /1 of the 2 required/), "when the second run cannot be started, nothing is merged");

  const run2 = { checks: [ok] }, late = fakeApi(run2), plain2 = late.call; let tries = 0;
  late.call = async (m, p, body) => {
    if (m === "GET" && /actions\/runs/.test(p)) return { workflow_runs: [{ id: 7, name: "Tests" }, { name: "Deploy", status: "completed", conclusion: "success" }] };
    if (m === "POST" && /rerun$/.test(p)) { if (++tries < 2) throw new Error("403"); run2.checks = [ok, ok]; return {}; }
    return plain2(m, p, body);
  };
  check((await gh.mergePr(late, 5, Object.assign({ yes: true }, fast, { tries: 5 }), mkIo())).sha === "deadbeef00" && tries === 2, "a refused re-run is tried again");

  // recording a review
  const sc3 = {};
  await gh.recordReview(fakeApi(sc3), 5, { sha: SHA, verdict: "approved", body: "No findings." });
  check(gh.reviewsOf([{ author_association: "OWNER", body: sc3.posted.body }])[0].approved, "a recorded review is read back by the gate");
  check(await rejects(gh.recordReview(fakeApi({}), 5, { sha: OLD, verdict: "approved", body: "x" }), /not the head/), "a review of another commit is not recorded");

  // the gh command transport (cloud sessions)
  const seen = [], cli = gh.createCliApi({ owner: "o", repo: "r" }, (args, input) => { seen.push([args.join(" "), input]); return '{"a":1}'; });
  await cli.call("GET", "/pulls/5"); await cli.call("PUT", "/pulls/5/merge", { sha: "x" }); await cli.ready({ number: 5 });
  check(seen[0][0] === "api -X GET repos/o/r/pulls/5" && seen[1][0].endsWith("--input -") && seen[1][1] === '{"sha":"x"}' && seen[2][0] === "api -X POST repos/o/r/pulls/5/ccr/ready_for_review", "gh api is called with the right method, path and body");

  // cleanup never touches main
  check(await rejects((async () => gh.cleanup("main", mkIo()))(), /refusing/) && await rejects((async () => gh.cleanup("master", mkIo()))(), /refusing/), "cleanup refuses to delete main or master");

  failures.forEach(f => console.log("FAIL:", f));
  console.log(failures.length ? failures.length + " failure(s)." : "gh helper test OK.");
  process.exit(failures.length ? 1 : 0);
})().catch(e => { console.log("FAIL:", e.stack); process.exit(1); });
