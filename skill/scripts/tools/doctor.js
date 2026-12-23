#!/usr/bin/env node
// Checks that the crew works in this project, end to end, and says what to do when it does not.
//   node .claude/crew/tools/doctor.js [--project DIR]    every check, with the likely cause and the next step
//   node .claude/crew/tools/doctor.js --ask              the live test of the approval prompt. Ask the AI tool to
//                                                        run it: the guard wants a yes for it, so the tool's own
//                                                        prompt must appear. Nothing changes either way.
// It does more than look for files. It runs this project's guard on a test command, checks that the line the
// guard hands to Codex is one Codex can read, and asks Codex's own rule checker whether that line brings up a
// prompt. The one thing it cannot do alone is see the prompt: that is what --ask is for.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const C = require("../lib/common");
const X = require("../lib/codex");

const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return null; } };
const real = (p) => { try { return fs.realpathSync(p); } catch (e) { return p; } };
const codexHome = () => process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The crew's hook events, as Codex names them in the file where it keeps what the person approved.
const EVENTS = { SessionStart: "session_start", PreToolUse: "pre_tool_use", PermissionRequest: "permission_request", PostToolUse: "post_tool_use", Stop: "stop" };

// ---------- single checks. Each returns { ok: true | false | null (could not check), say, fix } ----------

function crewVersion(project) {
  const here = (read(path.join(C.crewDir(project), "VERSION")) || "").trim();
  const kit = (read(path.join(__dirname, "..", "..", "VERSION")) || "").trim(); // set when run from the kit itself
  if (!here) return { ok: false, say: "No crew in this folder.", fix: "Run the crew's setup here first." };
  if (kit && kit !== here) return { ok: false, say: `This project's crew is ${here}; the kit that runs this check is ${kit}.`, fix: "Update the project's crew: /crew-update in Claude Code, $crew-update in Codex." };
  return { ok: true, say: `Crew ${here}.` };
}

function guardSelfTest(project) {
  const r = spawnSync("node", [path.join(C.crewDir(project), "tools", "guard-selftest.js"), "--project", project], { encoding: "utf8", env: Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: project }) });
  if (r.status === 0) return { ok: true, say: "The guard's own test passes." };
  return { ok: false, say: `The guard's own test does not pass:\n${(r.stdout + r.stderr).trim().split("\n").filter((l) => l.startsWith("!")).join("\n") || (r.stdout + r.stderr).trim().slice(-300)}`, fix: "Run node .claude/crew/tools/guard-selftest.js and read the lines marked with !." };
}

function codexVersion() {
  const r = spawnSync("codex", ["--version"], { encoding: "utf8" });
  if (r.error || r.status !== 0) return { ok: null, say: "No codex command on the PATH, so Codex's own rule checker could not be asked. (The Codex app carries its own copy.)" };
  return { ok: true, say: (r.stdout || "").trim() };
}

function projectTrusted(project) {
  const cfg = read(path.join(codexHome(), "config.toml"));
  if (cfg === null) return { ok: null, say: "Codex has no settings file yet, so it could not be checked whether this folder is trusted." };
  // Trust can be on this folder or on a folder it is inside of, written as a table or as a line.
  for (let dir of [project, real(project)]) {
    for (; ; dir = path.dirname(dir)) {
      const asTable = new RegExp(`\\[projects\\."${esc(dir)}"\\]\\s*\\n\\s*trust_level\\s*=\\s*"trusted"`);
      const asLine = new RegExp(`^\\s*"${esc(dir)}"\\s*=\\s*\\{[^}]*trust_level\\s*=\\s*"trusted"`, "m");
      if (asTable.test(cfg) || asLine.test(cfg)) return { ok: true, say: `Codex trusts this folder${dir === project || dir === real(project) ? "" : ` (through ${dir})`}.` };
      if (dir === path.dirname(dir)) break;
    }
  }
  return { ok: false, say: "Codex does not list this folder as trusted. It then ignores the crew's hooks and rules.", fix: "Open Codex in this folder and say yes when it asks whether to trust it." };
}

function hooksInPlace(project) {
  const file = path.join(project, ".codex", "hooks.json");
  let hooks;
  try { hooks = JSON.parse(read(file) || "").hooks || {}; } catch (e) { return { ok: false, say: ".codex/hooks.json is missing or not valid JSON.", fix: "Run the crew's update." }; }
  const want = Object.keys(X.hooks());
  const missing = want.filter((ev) => !(hooks[ev] || []).some((g) => (g.hooks || []).some((h) => String(h.command || "").includes(".claude/crew/hooks/"))));
  if (missing.length) return { ok: false, say: `.codex/hooks.json lacks the crew's hook for: ${missing.join(", ")}.`, fix: "Run the crew's update, then restart Codex and approve the hooks." };
  return { ok: true, say: `.codex/hooks.json has the crew's ${want.length} hooks.` };
}

// Which of the crew's hooks the person approved in Codex. Codex keeps that in its settings file, one entry per
// hook, named by the hooks file, the event and the hook's place in it.
function hooksApproved(project) {
  const cfg = read(path.join(codexHome(), "config.toml"));
  const file = path.join(project, ".codex", "hooks.json");
  let hooks;
  try { hooks = JSON.parse(read(file) || "").hooks || {}; } catch (e) { return { ok: null, say: "The hooks file could not be read, so approvals were not checked.", missing: [] }; }
  if (cfg === null) return { ok: null, say: "Codex has no settings file, so it could not be checked which hooks are approved.", missing: [] };
  const missing = [];
  for (const [ev, snake] of Object.entries(EVENTS)) {
    (hooks[ev] || []).forEach((g, i) => (g.hooks || []).forEach((h, j) => {
      if (!String(h.command || "").includes(".claude/crew/hooks/")) return;
      const found = [file, real(file)].some((f) => new RegExp(`\\[hooks\\.state\\."${esc(f)}:${snake}:${i}:${j}"\\]\\s*\\n\\s*trusted_hash\\s*=`).test(cfg));
      if (!found) missing.push(ev);
    }));
  }
  if (missing.length) return { ok: false, missing, say: `Not approved in Codex: ${missing.join(", ")}. A hook that is not approved does not run.`, fix: "Run codex once in a terminal in this folder and choose to trust the hooks (in the Codex app, /hooks is taken as a chat message). Then start a new chat." };
  return { ok: true, missing, say: "All of the crew's hooks are approved in Codex. (Codex asks again by itself when a hook changes.)" };
}

function approvalMode() {
  const cfg = read(path.join(codexHome(), "config.toml")) || "";
  const top = cfg.split(/^\[/m)[0];
  const policy = (top.match(/^approval_policy\s*=\s*"([^"]+)"/m) || [])[1] || null;
  const sandbox = (top.match(/^sandbox_mode\s*=\s*"([^"]+)"/m) || [])[1] || null;
  const note = " The Codex app can set this per chat, over what the file says: a chat in Full Access never asks.";
  if (policy === "never") return { ok: false, say: `Codex's settings file says approval_policy = "never": Codex cannot show any prompt, and the guard lets its questions through unasked.`, fix: 'Set approval_policy = "on-request" at the top of the settings file (with sandbox_mode = "danger-full-access" to keep full access), and start a new chat.' };
  return { ok: policy ? true : null, say: `Codex's settings file: approval_policy ${policy ? `"${policy}"` : "not set"}, sandbox_mode ${sandbox ? `"${sandbox}"` : "not set"}.${note}` };
}

function rulesInPlace(project) {
  const text = read(path.join(project, ".codex", "rules", "crew.rules"));
  if (text === null) return { ok: false, say: ".codex/rules/crew.rules is missing. Without it Codex does not ask before a command the guard wants a yes for.", fix: "Run the crew's update, then restart Codex: it reads rules when it starts." };
  if (text !== X.rules()) return { ok: false, say: ".codex/rules/crew.rules is not the one this version of the crew writes.", fix: "Run the crew's update, then restart Codex: it reads rules when it starts." };
  return { ok: true, say: ".codex/rules/crew.rules is in place. (Codex reads it when it starts.)" };
}

// The guard, called the way Codex calls it, on the live-test command. It must hand back a line that Codex can
// read and that its rules ask about.
function handoffWorks(project, haveCodex) {
  const G = require(path.join(C.crewDir(project), "hooks", "guard.js"));
  if (typeof G.handoff !== "function") return [{ ok: false, say: "This project's guard is older than this check: it hands commands to Codex in a way Codex cannot always read.", fix: "Run the crew's update." }];
  const out = [];
  // Commands of the kinds that went wrong before: quotes inside quotes, a command for another machine, several lines.
  const samples = ["git push origin main", "ssh -i ~/.ssh/key deploy@example.com 'cd /srv/app && ./deploy.sh' && echo \"it's done\"", "cp \"$previous/.env\" \"$release/.env\"\ncmp -s \"$previous/.env\" \"$release/.env\" || echo 'differs'"];
  const bad = samples.filter((s) => !G.isPlainLine(G.handoff(project, project, "ask", "0123456789", s) || "not plain '"));
  out.push(bad.length ? { ok: false, say: `The guard hands Codex a line it cannot read for: ${bad[0].slice(0, 60)}`, fix: "Run the crew's update." } : { ok: true, say: "The line the guard hands to Codex is one Codex can read, also for commands with quotes and several lines." });

  const payload = { session_id: "doctor", hook_event_name: "PreToolUse", cwd: project, permission_mode: "default", tool_name: "Bash", tool_input: { command: "node .claude/crew/tools/doctor.js --ask" } };
  const r = spawnSync("node", [path.join(C.crewDir(project), "hooks", "guard.js"), "--tool", "codex"], { input: JSON.stringify(payload), encoding: "utf8", env: Object.assign({}, process.env, { CREW_SELFTEST: "1", CLAUDE_PROJECT_DIR: "" }) });
  let line = null;
  try { line = JSON.parse(r.stdout).hookSpecificOutput.updatedInput.command; } catch (e) { line = null; }
  const id = line && (line.match(/ask\.js'? ([a-f0-9]{6,})/) || [])[1];
  if (id) C.removeAsk(project, id);
  if (!line) {
    out.push({ ok: false, say: `The guard did not hand the test command to Codex's prompt. It answered: ${(r.stdout + r.stderr).trim().slice(0, 200) || "nothing"}`, fix: 'If guard.json has "enabled": false, the guard is off. Otherwise run the crew\'s update.' });
    return out;
  }
  out.push({ ok: true, say: "The guard hands a command that needs a yes to the crew's ask tool." });
  if (haveCodex) {
    // Codex's own rule checker, given the words of that line: does a rule say "prompt"?
    const words = [];
    line.replace(/'([^']*)'|(\S+)/g, (m, quoted, bare) => { words.push(quoted !== undefined ? quoted : bare); return ""; });
    const c = spawnSync("codex", ["execpolicy", "check", "--rules", path.join(project, ".codex", "rules", "crew.rules")].concat(words), { encoding: "utf8" });
    let decision = null;
    try { decision = JSON.parse(c.stdout).decision || null; } catch (e) { decision = null; }
    if (decision === "prompt") out.push({ ok: true, say: "Codex's own rule checker says it asks before that line." });
    else if (c.status === 0 || c.stdout) out.push({ ok: false, say: `Codex's own rule checker does not say "prompt" for that line (it says: ${decision || (c.stdout + c.stderr).trim().slice(0, 120) || "nothing"}).`, fix: "Run the crew's update and restart Codex. If it stays, this version of Codex reads rules differently: report it." });
    else out.push({ ok: null, say: "Codex's rule checker could not be run." });
  }
  return out;
}

// Questions the guard handed to Codex that Codex then ran without asking.
function unasked(project) {
  const dir = path.join(C.crewDir(project), "state", "asks");
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")); } catch (e) { files = []; }
  // The ask tool marks a question it had to refuse because Codex had not asked.
  const open = files.map((f) => C.readJson(path.join(dir, f), null)).filter((r) => r && r.command && r.refused && Date.now() - Number(r.refused) < 24 * 3600 * 1000);
  if (!open.length) return { ok: true, say: "No question of the last day was left unasked by Codex." };
  const last = open.sort((a, b) => b.ts - a.ts)[0];
  return { ok: false, say: `${open.length} time${open.length === 1 ? "" : "s"} in the last day Codex ran a question of the guard without asking, and the ask tool refused. The last one: ${C.redact(last.command, 90)} (rule ${last.rule}, ${new Date(last.ts).toISOString().slice(0, 16).replace("T", " ")} UTC).`, fix: "Fix what is marked above. If nothing is, quit Codex, open it again, start a new chat and run the live test below: Codex reads its rules only when it starts." };
}

// ---------- why a question was not asked: used by the ask tool when it has to refuse ----------

function whyNoPrompt(project) {
  const rules = rulesInPlace(project);
  if (rules.ok === false) return `${rules.say} ${rules.fix}`;
  const approved = hooksApproved(project);
  if (approved.ok === false && approved.missing.includes("PermissionRequest")) return `The crew's PermissionRequest hook, which notes that Codex asked, is not approved in Codex. ${approved.fix}`;
  const trusted = projectTrusted(project);
  if (trusted.ok === false) return `${trusted.say} ${trusted.fix}`;
  return "The crew's hooks and rules are in place, so the likely cause is that this chat, or Codex itself, was started before the last crew update: Codex reads its rules only when it starts. Quit Codex, open it again and start a new chat. If it happens again after that, run node .claude/crew/tools/doctor.js and pass on what it prints.";
}

// ---------- the live test ----------

function liveTest(project) {
  if (process.env.CREW_ASKED === "1") {
    console.log("The approval prompt works: the guard handed this to Codex, Codex asked, the answer was yes, and it ran once.");
    console.log("Nothing was changed.");
    return 0;
  }
  // It was run directly. Was the guard asked about it at all?
  let seen = null;
  try {
    const lines = (read(C.auditFile(project)) || "").trim().split("\n").slice(-40).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
    seen = lines.reverse().find((e) => /doctor\.js/.test(String(e.target || "")) && Date.now() - Date.parse(e.ts) < 120000) || null;
  } catch (e) { seen = null; }
  if (seen && seen.event === "allowed-unasked") {
    console.log("No prompt, and that is what this chat is set to: Codex runs with every approval switched off (Full Access), so the guard has nobody to ask and lets its questions through.");
    console.log('To be asked: set approval_policy = "on-request" (with sandbox_mode = "danger-full-access" to keep full access) at the top of Codex\'s settings file, pick the custom permissions mode in the Codex app, and start a new chat.');
    return 1;
  }
  if (seen && seen.event === "run") {
    console.log("No prompt: a yes given a short while ago in this chat still counted. (This test is asked every time from this version on; if you see this, the project's guard is older than this check.)");
    return 1;
  }
  console.log("This ran without the guard seeing it, so no prompt could appear.");
  console.log("If you typed it in a terminal yourself: that is expected. Ask the AI tool to run it instead, for example: Run node .claude/crew/tools/doctor.js --ask");
  const approved = hooksApproved(project);
  if (approved.ok === false) console.log(`If the AI tool ran it: ${approved.say} ${approved.fix}`);
  else console.log("If the AI tool ran it: the crew's hooks did not run in that chat. Start a new chat in this folder. In Claude Code, quit and open it again.");
  return 1;
}

// ---------- all checks ----------

function run(project) {
  const cfg = C.loadConfig(project);
  const tools = Array.isArray(cfg.tools) && cfg.tools.length ? cfg.tools : ["claude"];
  const rows = [];
  const add = (r) => { for (const x of Array.isArray(r) ? r : [r]) rows.push(x); };
  const version = crewVersion(project);
  add(version);
  if (!fs.existsSync(C.crewDir(project))) return rows;
  add(guardSelfTest(project));
  if (tools.includes("claude")) {
    let hooks = {};
    try { hooks = JSON.parse(read(path.join(project, ".claude", "settings.json")) || "{}").hooks || {}; } catch (e) { hooks = null; }
    const on = hooks && (hooks.PreToolUse || []).some((g) => (g.hooks || []).some((h) => String(h.command || "").includes(".claude/crew/hooks/guard.js")));
    add(on ? { ok: true, say: "Claude Code: the guard is wired into .claude/settings.json. Its questions are Claude Code's own permission prompts." } : { ok: false, say: "Claude Code: the guard is not in .claude/settings.json.", fix: "Run /crew-setup --upgrade." });
  }
  if (tools.includes("codex")) {
    const codex = codexVersion();
    add(codex);
    add(projectTrusted(project));
    add(hooksInPlace(project));
    add(hooksApproved(project));
    add(rulesInPlace(project));
    add(approvalMode());
    add(handoffWorks(project, codex.ok === true));
    add(unasked(project));
  }
  return rows;
}

function main() {
  const args = process.argv.slice(2);
  const pi = args.indexOf("--project");
  // Run from a project's own copy, the project is three folders up. Run from the kit, it is where the person is.
  const own = path.resolve(__dirname, "..", "..", "..");
  const project = path.resolve(pi >= 0 ? args[pi + 1] : fs.existsSync(path.join(own, ".claude", "crew", "config.json")) ? own : C.projectDir({ cwd: process.cwd() }));
  if (args.includes("--ask")) process.exit(liveTest(project));

  const rows = run(project);
  const mark = { true: "ok ", false: "!! ", null: "-- " };
  for (const r of rows) {
    console.log(`${mark[String(r.ok)]} ${r.say}`);
    if (r.ok === false && r.fix) console.log(`    Do this: ${r.fix}`);
  }
  const bad = rows.filter((r) => r.ok === false);
  const tools = (C.loadConfig(project).tools || ["claude"]);
  console.log("");
  if (bad.length) console.log(`${bad.length} thing${bad.length === 1 ? "" : "s"} to fix, marked !!. Start with the first one.`);
  else console.log("Everything this check can see is in order. (-- marks what it could not check.)");
  if (fs.existsSync(C.crewDir(project))) {
    console.log("");
    console.log("The one thing only a person can see is the prompt itself. To test it, tell the AI tool:");
    console.log("    Run node .claude/crew/tools/doctor.js --ask");
    console.log(`Its own allow or block prompt should appear${tools.includes("codex") ? ", on a phone connected to the session too" : ""}. Yes: it prints that the prompt works. No: nothing runs. Nothing changes either way.`);
  }
  process.exit(bad.length ? 1 : 0);
}

if (require.main === module) {
  try { main(); } catch (err) { console.error(`crew doctor: ${err.message}`); process.exit(2); }
}

module.exports = { run, whyNoPrompt, hooksApproved, rulesInPlace, projectTrusted, approvalMode, hooksInPlace, handoffWorks, unasked };
