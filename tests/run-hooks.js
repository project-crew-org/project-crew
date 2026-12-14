#!/usr/bin/env node
// Runs the guard against every case in guard-cases.json inside a throwaway git project.
// Usage: node tests/run-hooks.js [path/to/guard.js]
"use strict";

require("./lib/needs")("software"); // this suite uses the software crew as its fixture
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync, spawnSync } = require("child_process");

const kit = path.resolve(__dirname, "..");
const guardScript = path.resolve(process.argv[2] || path.join(kit, "skill/scripts/hooks/guard.js"));
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, "guard-cases.json"), "utf8"));

function git(dir, ...args) {
  execFileSync("git", ["-C", dir, ...args], { stdio: "ignore" });
}

function makeProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "crew-guard-test-"));
  const write = (rel, content) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), content);
  };
  write(".env", "TOKEN=abc\n");
  write(".env.example", "TOKEN=\n");
  write("README.md", "# test\n");
  write("src/main/Foo.java", "class Foo {}\n");
  write("src/test/FooTest.java", "class FooTest {}\n");
  write("knowledge/START-HERE.md", "# start\n");
  write("secrets/key.txt", "k\n");
  fs.symlinkSync(".env", path.join(dir, "link.txt"));
  const guard = JSON.parse(fs.readFileSync(path.join(kit, "skill/crews/software/templates/guard.json"), "utf8").split("{{brainDir}}").join("knowledge"));
  // The kit's limits are keyed by role; setup writes each one under the member's own name, which starts with crew-.
  guard.agentRules = Object.fromEntries(Object.entries(guard.agentRules).map(([role, rule]) => [`crew-${role}`, rule]));
  write(".claude/crew/guard.json", JSON.stringify(guard, null, 2));
  write(".claude/crew/config.json", JSON.stringify({ brainDir: "knowledge", mainAgent: "crew-main" }));
  write(".claude/crew/settings.json", JSON.stringify({ mcp: { servers: { "tracker-server": { use: "member", writes: false }, "codehost-server": { use: "member", writes: true } } } }));
  for (const repo of [dir, path.join(dir, "repo")]) {
    fs.mkdirSync(repo, { recursive: true });
    git(repo, "init", "-q", "-b", "develop");
    git(repo, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "init");
  }
  return dir;
}

function run(project, c) {
  const payload = { session_id: "test", hook_event_name: "PreToolUse", cwd: project, tool_name: c.tool, tool_input: c.input };
  if (c.agent) Object.assign(payload, c.mainSession ? { agent_type: c.agent } : { agent_id: "a-test", agent_type: c.agent });
  const res = spawnSync("node", [guardScript], {
    input: c.raw !== undefined ? c.raw : JSON.stringify(payload),
    encoding: "utf8",
    env: Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: project }),
    timeout: 10000,
  });
  if (res.status !== 0) return { got: "crash", detail: res.stderr };
  if (!res.stdout.trim()) return { got: "allow", detail: "" };
  const out = JSON.parse(res.stdout).hookSpecificOutput;
  return { got: out.permissionDecision, detail: out.permissionDecisionReason };
}

const project = makeProject();
const all = cases.concat([{ name: "malformed payload", raw: "{not json", expect: "deny" }]);
let failed = 0;
for (const c of all) {
  const r = run(project, c);
  const ok = r.got === c.expect;
  if (!ok) failed++;
  const mark = ok ? "PASS" : "FAIL";
  console.log(`${mark}  ${c.expect.padEnd(5)} ${r.got.padEnd(5)} ${c.name}${ok ? "" : "  -> " + r.detail}`);
}
const audit = path.join(project, ".claude/crew/audit");
const logged = fs.existsSync(audit) ? fs.readdirSync(audit).map((f) => fs.readFileSync(path.join(audit, f), "utf8").trim().split("\n").length).reduce((a, b) => a + b, 0) : 0;
console.log(`\n${all.length - failed}/${all.length} passed. Blocked or asked calls logged to the audit: ${logged}.`);
fs.rmSync(project, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
