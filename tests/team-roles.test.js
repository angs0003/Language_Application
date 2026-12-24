/* Checks that the team roles are written down and that the agents can do their role (decision of 2026-12-24: the main session coordinates, agents do the work). It only reads files.
   Run: node tests/team-roles.test.js
   1. CLAUDE.md has the section "## 13. Who does the work".
   2. docs/claude-code-team.md has a section "3a" with a table that names every agent in .claude/agents/ (file name without .md) and has a row that starts with "| Merge".
   3. .claude/commands/ship.md names test-runner, security-reviewer and a11y-checker.
   4. The tools line of .claude/agents/test-runner.md allows Bash(npm run lint).
   5. The tools line of .claude/agents/pr-watcher.md does not allow gh.js merge (no agent merges). */
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const read = p => (fs.existsSync(path.join(root, p)) ? fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n") : "");
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); else console.log("ok:", msg); };
const toolsLine = text => (text.match(/^---\n[\s\S]*?^tools:(.*)$/m) || [])[1] || "";

check(read("CLAUDE.md").includes("## 13. Who does the work"), 'CLAUDE.md has the section "## 13. Who does the work"');

const agents = fs.readdirSync(path.join(root, ".claude", "agents")).filter(f => f.endsWith(".md")).map(f => f.replace(/\.md$/, ""));
const team = read("docs/claude-code-team.md").split("\n");
const start = team.findIndex(l => /^#+\s*3a\b/.test(l));
let section = [];
if (start >= 0) { const level = team[start].match(/^#+/)[0].length; const end = team.findIndex((l, i) => i > start && new RegExp("^#{1," + level + "}\\s").test(l)); section = team.slice(start + 1, end < 0 ? team.length : end); }
check(start >= 0, 'docs/claude-code-team.md has a section "3a"');
const table = section.filter(l => l.trim().startsWith("|")).join("\n");
check(table.length > 0, "section 3a of docs/claude-code-team.md has a table");
const absent = agents.filter(a => !new RegExp("(^|[^\\w-])" + a + "([^\\w-]|$)").test(table));
check(!absent.length, "the section 3a table names every agent (" + agents.length + ")" + (absent.length ? "; missing: " + absent.join(", ") : ""));
check(section.some(l => l.trim().startsWith("| Merge")), 'the section 3a table has a row that starts with "| Merge"');

const ship = read(".claude/commands/ship.md");
for (const a of ["test-runner", "security-reviewer", "a11y-checker"]) check(ship.includes(a), ".claude/commands/ship.md names " + a);

check(toolsLine(read(".claude/agents/test-runner.md")).includes("Bash(npm run lint)"), "the tools line of test-runner.md allows Bash(npm run lint)");
const prTools = toolsLine(read(".claude/agents/pr-watcher.md"));
check(prTools.length > 0 && !/gh\.js merge/.test(prTools), "the tools line of pr-watcher.md does not allow gh.js merge");

failures.forEach(f => console.log("FAIL:", f));
console.log(failures.length ? failures.length + " failure(s)." : "Team roles test OK.");
process.exit(failures.length ? 1 : 0);
