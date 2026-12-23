#!/usr/bin/env node
// The crew in Codex.
// Sets a crew up for Codex only, for Claude Code and Codex together, and checks what each tool gets: the members,
// the skills, the commands, the hooks, one brain, one guard. Then uninstalls and checks the project is as it was.
"use strict";

require("./lib/needs")("business"); // this suite uses the business crew as its fixture
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const kit = path.resolve(__dirname, "..", "skill");
const setupJs = path.join(kit, "scripts/setup/crew-setup.js");
const def = JSON.parse(fs.readFileSync(path.join(kit, "crews/business/crew.json"), "utf8"));
const members = def.roster.map((m) => m.name).filter((n) => n !== "crew-main");
const results = [];
const check = (name, ok, detail) => { results.push(Boolean(ok)); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + String(detail).slice(0, 900)}`); };
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "crew-codex-")));
const read = (root, rel) => { try { return fs.readFileSync(path.join(root, rel), "utf8"); } catch (e) { return null; } };
const write = (root, rel, content) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), content); };
const has = (root, rel) => fs.existsSync(path.join(root, rel));
const list = (root, rel) => { try { return fs.readdirSync(path.join(root, rel)).sort(); } catch (e) { return []; } };

function snapshot(root) {
  const files = {};
  const dirs = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      const rel = path.relative(root, full).split(path.sep).join("/");
      if (e.isDirectory()) { dirs.push(rel); walk(full); }
      else files[rel] = crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex");
    }
  };
  walk(root);
  return { files, dirs: dirs.sort() };
}
const without = (snap, keep) => ({ files: Object.fromEntries(Object.entries(snap.files).filter(([f]) => keep(f))), dirs: snap.dirs.filter((d) => keep(d)) });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const diff = (a, b) => {
  const out = [];
  for (const f of new Set(Object.keys(a.files).concat(Object.keys(b.files)))) if (a.files[f] !== b.files[f]) out.push(`${!(f in a.files) ? "extra" : !(f in b.files) ? "missing" : "changed"} ${f}`);
  for (const d of new Set(a.dirs.concat(b.dirs))) if (a.dirs.includes(d) !== b.dirs.includes(d)) out.push(`${a.dirs.includes(d) ? "missing folder" : "extra folder"} ${d}`);
  return out.join(", ");
};

const env = Object.assign({}, process.env, { CREW_TODAY: "2026-12-11", CREW_ADDONS: "none", CLAUDE_PROJECT_DIR: "" });
function specFor(name, extra) {
  const file = path.join(tmp, `${name}-spec.json`);
  fs.writeFileSync(file, JSON.stringify(Object.assign({ projectName: "shop", domain: "A small shop.", brainDir: "crew-knowledge", crewType: "business", me: { name: "Sam" } }, extra || {})));
  return file;
}
const setup = (root, spec, mode = "apply") => { const r = spawnSync("node", [setupJs, mode, spec, "--project", root], { encoding: "utf8", env }); return { code: r.status, out: r.stdout + r.stderr }; };
const uninstall = (root, mode) => { const r = spawnSync("node", [path.join(root, ".claude/crew/tools/uninstall.js"), mode, "--project", root], { encoding: "utf8", env }); return { code: r.status, out: r.stdout + r.stderr }; };
// The guard, called the way Codex calls it: the payload names the folder, and no project variable is set.
function guard(root, payload, tool = "codex") {
  const r = spawnSync("node", [path.join(root, ".claude/crew/hooks/guard.js")].concat(tool ? ["--tool", tool] : []), { encoding: "utf8", env, input: JSON.stringify(Object.assign({ cwd: root }, payload)) });
  let decision = "allow";
  let reason = "";
  let runs = null;
  try { const o = JSON.parse(r.stdout).hookSpecificOutput; decision = o.permissionDecision; reason = o.permissionDecisionReason; runs = o.updatedInput ? o.updatedInput.command : null; } catch (e) { /* no output: allowed */ }
  // `runs`: the command the guard handed to Codex in place of the one it was shown, when it wants the person's yes.
  return { decision, reason, runs };
}
const patch = (lines) => ({ tool_name: "apply_patch", tool_input: { command: ["*** Begin Patch"].concat(lines, ["*** End Patch"]).join("\n") } });

// ---------- 1. A project set up for Codex only ----------
const shop = path.join(tmp, "shop");
write(shop, "README.md", "# Shop\n");
write(shop, "prices.csv", "item,price\n");
write(shop, ".env", "KEY=not-a-real-key\n");
const before = snapshot(shop);
const codexSpec = specFor("codex", { tools: ["codex"] });

let r = setup(shop, codexSpec, "plan");
const shown = (r.out.split("Show the person these lines as they are:\n")[1] || "").split("\n\n")[0];
check("the plan names the places it writes for Codex, and writes nothing", /only in crew-named places: crew-knowledge\/, \.claude\/crew\/, \.codex\/agents\/crew-\*, \.codex\/rules\/crew\.rules and \.agents\/skills\/crew-\*\./.test(shown) && !/\.claude\/agents/.test(shown) && same(snapshot(shop), before), shown);
check("the plan says the folder must be trusted and the hooks approved, and that Codex itself asks for the guard", /Creates \.codex\/hooks\.json/.test(shown) && /trust this folder and approve the crew's hooks \(type \/hooks\)\. Until you do, the guard does not run there\. When the guard wants your yes, Codex asks you with its own approval prompt\./.test(shown), shown);
check("the plan names the uninstall command the way Codex calls it", /^- \$crew-uninstall takes all of it out again/m.test(shown), shown);

r = setup(shop, codexSpec);
check("setup for Codex ends by saying what to do in Codex, not in Claude Code", r.code === 0 && /Done\. Quit Codex and open it again in this folder\. Trust the folder when it asks, then type \/hooks and approve the crew's hooks\./.test(r.out) && !/Claude Code/.test(r.out.split("Done.")[1] || ""), r.out.slice(-500));
check("every member except the main session is a Codex agent", same(list(shop, ".codex/agents"), members.map((n) => `${n}.toml`).sort()), list(shop, ".codex/agents").join(", "));
check("nothing is written where only Claude Code looks", !has(shop, ".claude/agents") && !has(shop, ".claude/skills") && !has(shop, ".claude/rules") && !has(shop, ".claude/settings.json"), list(shop, ".claude").join(", "));

const toml = read(shop, ".codex/agents/crew-writer.toml") || "";
check("a Codex agent is one TOML file: name, description, and its instructions in one literal string", /^# crew:agent\. /.test(toml) && /^name = "crew-writer"$/m.test(toml) && /^description = ".+"$/m.test(toml) && /^developer_instructions = '''$/m.test(toml) && toml.split("'''").length === 3 && toml.endsWith("'''\n") && !/^---$/m.test(toml.split("developer_instructions")[0]), toml.slice(0, 400));
check("its always-loaded skills are written into the file, because Codex preloads none", /<!-- skill: crew-/.test(toml) && !/^skills:/m.test(toml) && !/\{\{\w+\}\}/.test(toml), toml.slice(0, 300));
check("it says where the Team notes are changed", /written from \.claude\/crew\/agents\/crew-writer\.md/.test(toml) && /crew:team-begin/.test(toml), toml.slice(0, 300));
check("the member's own file is kept in the crew's folder", members.every((n) => (read(shop, `.claude/crew/agents/${n}.md`) || "").includes("<!-- crew:agent")) && has(shop, ".claude/crew/agents/crew-main.md"), list(shop, ".claude/crew/agents").join(", "));

const codexSkills = list(shop, ".agents/skills");
check("each of the crew's commands is a Codex skill only a person calls", def.commands.every((c) => /^name: crew-/m.test(read(shop, `.agents/skills/crew-${c}/SKILL.md`) || "") && /allow_implicit_invocation: false/.test(read(shop, `.agents/skills/crew-${c}/agents/openai.yaml`) || "")), codexSkills.join(", "));
const command = read(shop, `.agents/skills/crew-${def.commands[0]}/SKILL.md`) || "";
check("a command points at the kit's own instructions and says what the Claude Code words mean in Codex", command.includes(`~/.claude/skills/crew/crews/business/commands/${def.commands[0]}.md`) && /In Codex they mean:/.test(command) && /\$crew-name/.test(command) && !/disable-model-invocation|argument-hint|\$ARGUMENTS/.test(command), command);
const expertise = codexSkills.filter((s) => !def.commands.includes(s.replace(/^crew-/, "")));
const oneSkill = read(shop, `.agents/skills/${expertise[0]}/SKILL.md`) || "";
check("the members' skills are Codex skills with only a name and a description in the header", expertise.length > 0 && expertise.every((s) => !has(shop, `.agents/skills/${s}/agents/openai.yaml`)) && /^---\nname: crew-[\w-]+\ndescription: ".+"\n---\n/.test(oneSkill), expertise.join(", ") + "\n" + oneSkill.slice(0, 200));

const hooks = JSON.parse(read(shop, ".codex/hooks.json") || "{}").hooks || {};
check("Codex's hooks file gets the briefing, the guard, the note that the person was asked, and the audit", same(Object.keys(hooks).sort(), ["PermissionRequest", "PostToolUse", "PreToolUse", "SessionStart", "Stop"]) && /writeback\.js"$/.test(hooks.Stop[0].hooks[0].command) && /guard\.js" --tool codex$/.test(hooks.PermissionRequest[0].hooks[0].command) && /guard\.js" --tool codex$/.test(hooks.PreToolUse[0].hooks[0].command) && /brain-load\.js" --tool codex$/.test(hooks.SessionStart[0].hooks[0].command), JSON.stringify(hooks).slice(0, 400));
fs.mkdirSync(path.join(shop, "docs", "deep"), { recursive: true });
const start = spawnSync("sh", ["-c", hooks.SessionStart[0].hooks[0].command], { encoding: "utf8", env, cwd: path.join(shop, "docs", "deep"), input: JSON.stringify({ cwd: path.join(shop, "docs", "deep"), source: "startup" }) });
check("a session started in a subfolder still gets the briefing, the crew's rules and the main session's playbook", start.status === 0 && /^# Project Crew/m.test(start.stdout) && /# Your part in this crew/.test(start.stdout) && /In Codex the members are in `\.codex\/agents\/`/.test(start.stdout) && /In Codex they mean:/.test(start.stdout) && !/\{\{\w+\}\}/.test(start.stdout), (start.stdout + start.stderr).slice(0, 600));
fs.rmSync(path.join(shop, "docs"), { recursive: true, force: true });

const config = JSON.parse(read(shop, ".claude/crew/config.json") || "{}");
const manifest = JSON.parse(read(shop, ".claude/crew/manifest.json") || "{}");
check("the crew remembers which tools it is set up for, and what it did to Codex's hooks file", same(config.tools, ["codex"]) && manifest.codexHooks && manifest.codexHooks.createdByCrew === true && manifest.files.includes(".codex/agents/crew-writer.toml") && !manifest.files.includes(".codex/hooks.json"), JSON.stringify(manifest.codexHooks));
r = spawnSync("node", [path.join(shop, ".claude/crew/tools/crew-list.js"), "--project", shop], { encoding: "utf8", env: Object.assign({}, env, { CLAUDE_PROJECT_DIR: shop }) });
check("the crew list finds the members in a Codex-only project", r.status === 0 && members.every((n) => r.stdout.includes(n)) && !/agent file missing/.test(r.stdout), (r.stdout + r.stderr).slice(0, 500));
r = setup(shop, codexSpec);
check("a second setup changes nothing", r.code === 0 && /Nothing to change\./.test(r.out), r.out.slice(-300));

// ---------- 2. The guard, called by Codex ----------
let g = guard(shop, { tool_name: "Bash", tool_input: { command: "cat .env" } });
check("guard in Codex: in a crew that is not for code, a secret stays shut", g.decision === "deny" && /secret/.test(g.reason), g.reason);
g = guard(shop, Object.assign({ agent_type: "crew-writer", agent_id: "a1" }, patch(["*** Add File: prices-new.csv", "+item,price"])));
check("guard in Codex: a member's patch outside its area is blocked", g.decision === "deny" && /crew-writer agent can only write to crew-knowledge/.test(g.reason), g.reason);
g = guard(shop, Object.assign({ agent_type: "crew-writer", agent_id: "a1" }, patch(["*** Add File: crew-knowledge/scratch/draft.md", "+Dear Priya"])));
check("guard in Codex: a member's patch inside its area goes through", g.decision === "allow", g.reason);
g = guard(shop, Object.assign({ agent_type: "crew-writer", agent_id: "a1" }, patch(["*** Update File: crew-knowledge/scratch/draft.md", "*** Move to: letters/draft.md", "@@", "-a", "+b"])));
check("guard in Codex: every file a patch names is checked, the place it moves a file to as well", g.decision === "deny", g.reason);
g = guard(shop, patch(["*** Add File: notes.txt", "+hello"]));
check("guard in Codex: the main session's own patch goes through", g.decision === "allow", g.reason);
g = guard(shop, { tool_name: "apply_patch", tool_input: { command: "not a patch" } });
check("guard in Codex: a patch it cannot read is blocked, not waved through", g.decision === "deny", g.reason);
g = guard(shop, { tool_name: "Bash", tool_input: { command: "ssh -i ~/.ssh/id_ed25519 deploy@example.com 'cd /srv/app && cat .env'" } });
check("guard in Codex: ssh with a key file, running a command on another machine, is not its business", g.decision === "allow" && !g.runs, g.reason);
g = guard(shop, { tool_name: "Bash", tool_input: { command: "curl -s https://example.com/health | python3 -m json.tool" } });
check("guard in Codex: a health check is not its business", g.decision === "allow" && !g.runs, g.reason);
g = guard(shop, patch(["*** Add File: .agents/skills/our-own/SKILL.md", "+ours"]));
check("guard in Codex: the team's own skills are theirs to write", g.decision === "allow", g.reason);

// ---- A question for the person: Codex shows its own approval prompt, and the command runs after a yes.
const rulesText = read(shop, ".codex/rules/crew.rules") || "";
check("setup writes the rules that make Codex ask, one for each kind of question", /^# Project Crew/.test(rulesText) && /pattern = \["node", "--title=crew-guard-deploy-command"\],\n    decision = "prompt",\n    justification = "Crew guard: this changes a real environment\. Say yes only if you asked for it\."/.test(rulesText) && /--title=crew-guard-ask"/.test(rulesText) && !/decision = "(allow|forbidden)"/.test(rulesText), rulesText.slice(0, 400));
const marker = path.join(shop, "deployed.txt");
const deploy = `npm publish --tag next && echo done > ${marker}`;
const session = { session_id: "s1", permission_mode: "default" };
g = guard(shop, Object.assign({ tool_name: "Bash", tool_input: { command: deploy } }, session));
const handed = (g.runs || "").match(/^node --title=crew-guard-deploy-command \.claude\/crew\/tools\/ask\.js ([a-f0-9]+) '(.*)'$/);
check("guard in Codex: a deploy is not blocked. It is handed to the crew's ask tool, with the command there to read", g.decision === "allow" && handed && handed[2].includes("npm publish") && /npm publish changes a real environment/.test(g.reason), JSON.stringify(g));
const askTool = (id) => spawnSync("node", ["--title=crew-guard-deploy-command", path.join(shop, ".claude/crew/tools/ask.js"), id, "shown"], { encoding: "utf8", env: Object.assign({}, env, { SHELL: "/bin/sh", PATH: `${path.join(tmp, "bin")}:${process.env.PATH}` }), cwd: shop });
// A stand-in for npm, so nothing is published for real.
write(tmp, "bin/npm", "#!/bin/sh\necho \"npm $*\"\n");
fs.chmodSync(path.join(tmp, "bin/npm"), 0o755);
let ran = askTool(handed ? handed[1] : "none");
check("the ask tool runs nothing when Codex did not ask the person", ran.status !== 0 && /Codex ran this without showing its approval prompt, so nothing was run/.test(ran.stderr) && !fs.existsSync(marker), ran.stdout + ran.stderr);
// Codex is about to show its prompt: it tells the guard, which notes it and answers nothing, so the prompt is shown.
let noted = spawnSync("node", [path.join(shop, ".claude/crew/hooks/guard.js"), "--tool", "codex"], { encoding: "utf8", env, input: JSON.stringify(Object.assign({ cwd: shop, hook_event_name: "PermissionRequest", tool_name: "Bash", tool_input: { command: g.runs } }, session)) });
check("when Codex is about to ask, the guard notes it and leaves the answer to the person", noted.status === 0 && noted.stdout.trim() === "", noted.stdout + noted.stderr);
ran = askTool(handed ? handed[1] : "none");
check("after the person's yes the command runs, as it was written", ran.status === 0 && /npm publish --tag next/.test(ran.stdout) && (read(shop, "deployed.txt") || "").trim() === "done", ran.stdout + ran.stderr);
ran = askTool(handed ? handed[1] : "none");
check("one yes runs the command once", ran.status !== 0 && /no question is open/.test(ran.stderr), ran.stdout + ran.stderr);
g = guard(shop, Object.assign({ tool_name: "Bash", tool_input: { command: "npm publish" } }, session));
check("the yes is remembered: the same kind of command is not asked again in this session for a while", g.decision === "allow" && !g.runs, JSON.stringify(g));
g = guard(shop, Object.assign({ tool_name: "Bash", tool_input: { command: "npm publish" } }, { session_id: "s2", permission_mode: "default" }));
check("another session is asked again", g.decision === "allow" && /crew-guard-deploy-command/.test(g.runs || ""), JSON.stringify(g));
g = guard(shop, Object.assign({ tool_name: "Bash", tool_input: { command: "docker push registry.example.com/shop:1" } }, session));
check("so is a different deploy command in the same session", /crew-guard-deploy-command/.test(g.runs || ""), JSON.stringify(g));
g = guard(shop, Object.assign({ tool_name: "Bash", tool_input: { command: "git push origin main" } }, session));
check("guard in Codex: a push to a protected branch is a question too", g.decision === "allow" && /--title=crew-guard-protected-branch .* 'git push origin main'$/.test(g.runs || ""), JSON.stringify(g));
g = guard(shop, { session_id: "s3", permission_mode: "bypassPermissions", tool_name: "Bash", tool_input: { command: "git push origin main" } });
check("guard in Codex: with every approval switched off by the person, there is nobody to ask and it goes through", g.decision === "allow" && !g.runs, JSON.stringify(g));
g = guard(shop, Object.assign({ tool_name: "Bash", tool_input: { command: "echo '{}' > .claude/crew/guard.json" } }, session));
check("guard in Codex: the main session can change the guard's own file, with the person's yes", g.decision === "allow" && /--title=crew-guard-self-protect/.test(g.runs || ""), JSON.stringify(g));
g = guard(shop, Object.assign({ agent_type: "crew-writer", agent_id: "a1", tool_name: "Bash", tool_input: { command: "echo '{}' > .claude/crew/guard.json" } }, session));
check("guard in Codex: a crew member cannot", g.decision === "deny" && !g.runs, JSON.stringify(g));
g = guard(shop, Object.assign(patch(["*** Update File: .claude/crew/guard.json", "@@", "-{", "+{ "]), session));
check("guard in Codex: a file change that needs a yes is sent back to be made as a shell command, which Codex can ask about", g.decision === "deny" && /this is not blocked\. It needs the person's yes, and Codex can only ask them about a shell command/.test(g.reason) && /To change what a guard rule does, run this now: node \.claude\/crew\/tools\/guard-set\.js <rule> ask\|block\|allow/.test(g.reason) && !/Don't try another way/.test(g.reason), g.reason);
// The guard's own tool changes one rule. The person is asked first; then it is done, and it holds from the next call on.
const setTool = "node .claude/crew/tools/guard-set.js";
g = guard(shop, Object.assign({ tool_name: "Bash", tool_input: { command: `${setTool} list` } }, session));
check("looking at the guard's rules is free", g.decision === "allow" && !g.runs, JSON.stringify(g));
g = guard(shop, Object.assign({ tool_name: "Bash", tool_input: { command: `${setTool} protected-branch allow` } }, { session_id: "s5", permission_mode: "default" }));
check("changing a guard rule is a question for the person, in Codex's own prompt", g.decision === "allow" && /--title=crew-guard-self-protect .* 'node \.claude\/crew\/tools\/guard-set\.js protected-branch allow'$/.test(g.runs || ""), JSON.stringify(g));
g = guard(shop, Object.assign({ agent_type: "crew-writer", agent_id: "a1", tool_name: "Bash", tool_input: { command: `${setTool} protected-branch allow` } }, session));
check("a crew member cannot change a guard rule", g.decision === "deny" && !g.runs, JSON.stringify(g));
const guardBefore = fs.readFileSync(path.join(shop, ".claude/crew/guard.json"), "utf8");
let setRun = spawnSync("node", [path.join(shop, ".claude/crew/tools/guard-set.js"), "list"], { encoding: "utf8", env });
check("the tool lists every rule and what it does now", setRun.status === 0 && /^protected-branch\s+ask$/m.test(setRun.stdout) && /^secret-file\s+block$/m.test(setRun.stdout) && /^team-blocked-command\s+block$/m.test(setRun.stdout) && /A yes is remembered for 30 minutes/.test(setRun.stdout), setRun.stdout + setRun.stderr);
setRun = spawnSync("node", [path.join(shop, ".claude/crew/tools/guard-set.js"), "protected-branch", "allow"], { encoding: "utf8", env });
g = guard(shop, { session_id: "s6", permission_mode: "default", tool_name: "Bash", tool_input: { command: "git push origin main" } });
check("after the change, the guard no longer asks about that", setRun.status === 0 && /for "protected-branch" the guard now lets it through without a question/.test(setRun.stdout) && g.decision === "allow" && !g.runs, setRun.stdout + JSON.stringify(g));
setRun = spawnSync("node", [path.join(shop, ".claude/crew/tools/guard-set.js"), "nonsense", "allow"], { encoding: "utf8", env });
check("it refuses a rule it does not know, and a value that is not one of the three", setRun.status !== 0 && /is not one of the guard's rules/.test(setRun.stderr) && spawnSync("node", [path.join(shop, ".claude/crew/tools/guard-set.js"), "deploy-command", "maybe"], { encoding: "utf8", env }).status !== 0, setRun.stdout + setRun.stderr);
fs.writeFileSync(path.join(shop, ".claude/crew/guard.json"), guardBefore);
const inClaude = guard(shop, { session_id: "c1", tool_name: "Bash", tool_input: { command: "git push origin main" } }, null);
check("the same question in Claude Code is its own approval prompt", inClaude.decision === "ask" && !inClaude.runs && /this pushes to main, a protected branch\. Approve only if you asked for it\./.test(inClaude.reason), JSON.stringify(inClaude));
// In Claude Code the call runs after the person's yes, and the hook that runs after it remembers the yes.
spawnSync("node", [path.join(shop, ".claude/crew/hooks/audit.js")], { encoding: "utf8", env, input: JSON.stringify({ cwd: shop, session_id: "c1", hook_event_name: "PostToolUse", tool_name: "Bash", tool_input: { command: "git push origin main" }, tool_response: {} }) });
g = guard(shop, { session_id: "c1", tool_name: "Bash", tool_input: { command: "git push origin main" } }, null);
check("and there too a yes is remembered for a while", g.decision === "allow", JSON.stringify(g));
// A team that wants a rule to block, or to be off, says so in guard.json.
const guardFile = path.join(shop, ".claude/crew/guard.json");
const teamGuard = JSON.parse(fs.readFileSync(guardFile, "utf8"));
fs.writeFileSync(guardFile, JSON.stringify(Object.assign({}, teamGuard, { decisions: { "protected-branch": "block", "deploy-command": "allow" } }), null, 2));
g = guard(shop, { session_id: "s4", permission_mode: "default", tool_name: "Bash", tool_input: { command: "git push origin main" } });
const g3 = guard(shop, { session_id: "s4", permission_mode: "default", tool_name: "Bash", tool_input: { command: "docker push registry.example.com/shop:2" } });
check("a team can make a rule block, or switch it off, in guard.json", g.decision === "deny" && /If they want it allowed, they can tell you to change the rule: node \.claude\/crew\/tools\/guard-set\.js/.test(g.reason) && g3.decision === "allow" && !g3.runs, JSON.stringify([g, g3]));
fs.writeFileSync(guardFile, JSON.stringify(teamGuard, null, 2));
fs.rmSync(marker, { force: true });

// ---- The line handed to Codex must be one Codex can read, whatever is in the command. Codex reads a plain line
// only: bare words and single-quoted text. A quote written inside single quotes the usual way made it run the
// line without asking, so the guard never writes one.
const nasty = [
  "ssh -i ~/.ssh/key deploy@example.com 'cd /srv/app && ./deploy.sh' && git push origin main",
  `git push origin main && echo "it's done"`,
  "git push origin main; printf '%s\\n' \"$HOME\" `date` $(whoami) 'a b' \; echo !done #note",
  "git push origin main\ncat <<'END' > notes.txt\nPriya's order\nEND",
  `git push origin main && echo '${"x".repeat(6000)}'`,
  "git push origin main && echo 'Zəhmət olmasa'",
];
const handedOver = nasty.map((command, i) => guard(shop, { session_id: `n${i}`, permission_mode: "default", tool_name: "Bash", tool_input: { command } }));
const plainLine = /^node --title=crew-guard-[a-z-]+ \.claude\/crew\/tools\/ask\.js [a-f0-9]+ '[^']*'$/;
check("whatever is in a command, the line handed to Codex is plain: bare words and one single-quoted text", handedOver.every((h) => h.decision === "allow" && plainLine.test(h.runs || "") && !h.runs.includes("'\\''")), handedOver.map((h) => (h.runs || h.reason).slice(0, 160)).join("\n"));
check("a very long command is cut in what is shown, not in what is run", handedOver[4].runs.length < 4300 && /more characters\)'$/.test(handedOver[4].runs), handedOver[4].runs.slice(-80));
// What runs after the yes is the command as it was written, quotes and all.
const quoted = `git push origin main >/dev/null 2>&1; printf '%s' "it's \\"quoted\\"" > ${path.join(shop, "said.txt")}`;
g = guard(shop, { session_id: "n9", permission_mode: "default", tool_name: "Bash", tool_input: { command: quoted } });
const quotedId = ((g.runs || "").match(/ask\.js ([a-f0-9]+) /) || [])[1];
spawnSync("node", [path.join(shop, ".claude/crew/hooks/guard.js"), "--tool", "codex"], { encoding: "utf8", env, input: JSON.stringify({ cwd: shop, session_id: "n9", permission_mode: "default", hook_event_name: "PermissionRequest", tool_name: "Bash", tool_input: { command: g.runs } }) });
ran = askTool(quotedId || "none");
check("what runs after the yes is the command as it was written, with its own quotes", /\u02bc/.test(g.runs || "") && read(shop, "said.txt") === `it's "quoted"`, `${g.runs}\n${ran.stdout}${ran.stderr}\n${read(shop, "said.txt")}`);
fs.rmSync(path.join(shop, "said.txt"), { force: true });

// ---- A yes runs out. And the test of the prompt itself is asked every time.
const approvalsFile = path.join(shop, ".claude/crew/state/approvals.json");
fs.writeFileSync(approvalsFile, JSON.stringify({ e1: { "protected-branch:main": Date.now() + 60000 }, e2: { "protected-branch:main": Date.now() - 1000 } }));
check("a yes that is still fresh counts, and one that ran out does not", guard(shop, { session_id: "e1", permission_mode: "default", tool_name: "Bash", tool_input: { command: "git push origin main" } }).runs === null && /crew-guard-protected-branch/.test(guard(shop, { session_id: "e2", permission_mode: "default", tool_name: "Bash", tool_input: { command: "git push origin main" } }).runs || ""), read(shop, ".claude/crew/state/approvals.json"));
const liveCmd = "node .claude/crew/tools/doctor.js --ask";
g = guard(shop, { session_id: "t1", permission_mode: "default", tool_name: "Bash", tool_input: { command: liveCmd } });
let testId = ((g.runs || "").match(/ask\.js ([a-f0-9]+) /) || [])[1];
spawnSync("node", [path.join(shop, ".claude/crew/hooks/guard.js"), "--tool", "codex"], { encoding: "utf8", env, input: JSON.stringify({ cwd: shop, session_id: "t1", permission_mode: "default", hook_event_name: "PermissionRequest", tool_name: "Bash", tool_input: { command: g.runs } }) });
ran = spawnSync("node", ["--title=crew-guard-ask", path.join(shop, ".claude/crew/tools/ask.js"), testId || "none", "shown"], { encoding: "utf8", env: Object.assign({}, env, { SHELL: "/bin/sh" }), cwd: shop });
const again = guard(shop, { session_id: "t1", permission_mode: "default", tool_name: "Bash", tool_input: { command: liveCmd } });
check("the live test of the prompt goes through the same path, says it works, and is asked again every time", /--title=crew-guard-ask /.test(g.runs || "") && ran.status === 0 && /The approval prompt works/.test(ran.stdout) && /--title=crew-guard-ask /.test(again.runs || ""), `${g.runs}\n${ran.stdout}${ran.stderr}\n${JSON.stringify(again)}`);
ran = spawnSync("node", [path.join(shop, ".claude/crew/tools/doctor.js"), "--ask"], { encoding: "utf8", env, cwd: shop });
check("run without the guard, the live test says so and does not claim that the prompt works", ran.status !== 0 && /ran without the guard seeing it/.test(ran.stdout) && !/The approval prompt works/.test(ran.stdout), ran.stdout + ran.stderr);

// ---- When Codex did not ask, the ask tool says what is actually wrong.
const codexHomeDir = path.join(tmp, "codex-settings");
fs.mkdirSync(codexHomeDir, { recursive: true });
const withHome = Object.assign({}, env, { CODEX_HOME: codexHomeDir, SHELL: "/bin/sh", PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin` });
const refuse = () => {
  const h = guard(shop, { session_id: `d${Date.now()}`, permission_mode: "default", tool_name: "Bash", tool_input: { command: "git push origin main" } });
  const id = ((h.runs || "").match(/ask\.js ([a-f0-9]+) /) || [])[1];
  const x = spawnSync("node", ["--title=crew-guard-protected-branch", path.join(shop, ".claude/crew/tools/ask.js"), id || "none", "shown"], { encoding: "utf8", env: withHome, cwd: shop });
  return x.stdout + x.stderr;
};
const trustBlock = (events) => `[projects.${JSON.stringify(shop)}]\ntrust_level = "trusted"\n\n` + events.map((e) => `[hooks.state.${JSON.stringify(`${path.join(shop, ".codex/hooks.json")}:${e}:0:0`)}]\ntrusted_hash = "sha256:test"\n`).join("\n");
const rulesFile = path.join(shop, ".codex/rules/crew.rules");
const rulesKept = fs.readFileSync(rulesFile, "utf8");
fs.writeFileSync(path.join(codexHomeDir, "config.toml"), trustBlock(["session_start", "pre_tool_use", "permission_request", "post_tool_use", "stop"]));
fs.rmSync(rulesFile);
let said = refuse();
check("no prompt because the rules file is gone: it says that", /Codex ran this without showing its approval prompt, so nothing was run\./.test(said) && /crew\.rules is missing/.test(said) && !/approve the crew's hooks with \/hooks/.test(said), said);
fs.writeFileSync(rulesFile, rulesKept);
fs.writeFileSync(path.join(codexHomeDir, "config.toml"), trustBlock(["session_start", "pre_tool_use", "post_tool_use"]));
said = refuse();
check("no prompt because the hook that notes the question is not approved: it says that, and how to approve it", /PermissionRequest hook, which notes that Codex asked, is not approved/.test(said) && /Run codex once in a terminal in this folder/.test(said), said);
fs.writeFileSync(path.join(codexHomeDir, "config.toml"), trustBlock(["session_start", "pre_tool_use", "permission_request", "post_tool_use", "stop"]));
said = refuse();
check("no prompt although everything is in place: it says a restart is the likely cure and names the check to run", /started before the last crew update/.test(said) && /doctor\.js/.test(said), said);

// ---- The doctor: every check, with what to do.
for (const f of fs.readdirSync(path.join(shop, ".claude/crew/state/asks"))) fs.rmSync(path.join(shop, ".claude/crew/state/asks", f));
const doctor = (envExtra, args) => { const x = spawnSync("node", [path.join(shop, ".claude/crew/tools/doctor.js")].concat(args || []), { encoding: "utf8", env: Object.assign({}, withHome, envExtra || {}), cwd: shop }); return { code: x.status, out: x.stdout + x.stderr }; };
r = doctor();
check("doctor: with everything in place it says so, and names what it could not check", r.code === 0 && /^ok +Codex trusts this folder\./m.test(r.out) && /^ok +All of the crew's hooks are approved in Codex/m.test(r.out) && /^ok +\.codex\/rules\/crew\.rules is in place/m.test(r.out) && /^ok +The line the guard hands to Codex is one Codex can read/m.test(r.out) && /^ok +The guard hands a command that needs a yes to the crew's ask tool\./m.test(r.out) && /^-- +No codex command on the PATH/m.test(r.out) && /Run node \.claude\/crew\/tools\/doctor\.js --ask/.test(r.out), r.out);
refuse();
r = doctor();
check("doctor: it reports when Codex ran one of the guard's questions without asking", r.code === 1 && /^!! +1 time in the last day Codex ran a question of the guard without asking, and the ask tool refused\. The last one: git push origin main/m.test(r.out), r.out);
fs.writeFileSync(path.join(codexHomeDir, "config.toml"), 'approval_policy = "never"\n\n' + trustBlock(["session_start", "pre_tool_use"]));
fs.rmSync(rulesFile);
r = doctor();
check("doctor: it tells apart unapproved hooks, a missing rules file and a mode that never asks, each with what to do", r.code === 1 && /^!! +Not approved in Codex: PermissionRequest, PostToolUse, Stop\./m.test(r.out) && /^!! +\.codex\/rules\/crew\.rules is missing/m.test(r.out) && /^!! +Codex's settings file says approval_policy = "never"/m.test(r.out) && (r.out.match(/Do this:/g) || []).length >= 3, r.out);
fs.writeFileSync(rulesFile, rulesKept);
fs.writeFileSync(path.join(codexHomeDir, "config.toml"), "");
r = doctor();
check("doctor: a folder Codex does not trust is named as the first thing to fix", /^!! +Codex does not list this folder as trusted/m.test(r.out), r.out);
const viaNpx = spawnSync("node", [path.resolve(__dirname, "..", "bin", "project-crew.js"), "doctor"], { encoding: "utf8", env: withHome, cwd: path.join(shop, "crew-knowledge") });
check("npx project-crew doctor runs the same check for the project you are in, from any folder inside it", /The guard's own test passes\./.test(viaNpx.stdout) && /Codex does not list this folder as trusted/.test(viaNpx.stdout), viaNpx.stdout + viaNpx.stderr);
for (const f of fs.readdirSync(path.join(shop, ".claude/crew/state/asks"))) fs.rmSync(path.join(shop, ".claude/crew/state/asks", f));
fs.rmSync(approvalsFile, { force: true });

// ---- What was changed is written down: the crew asks once, when a turn ends, for work the brain has no line for.
const hook = (name, payload) => spawnSync("node", [path.join(shop, ".claude/crew/hooks", name)], { encoding: "utf8", env, input: JSON.stringify(Object.assign({ cwd: shop, session_id: "w1" }, payload)) });
hook("audit.js", Object.assign({ hook_event_name: "PostToolUse", tool_response: {} }, patch(["*** Update File: prices.csv", "@@", "-item,price", "+item,price,tax", "*** Add File: notes/tax.md", "+Tax is 8 percent."])));
const auditLines = fs.readdirSync(path.join(shop, ".claude/crew/audit")).map((f) => read(shop, `.claude/crew/audit/${f}`)).join("");
check("a Codex patch is recorded as a change, with the file it changed", /"event":"change","tool":"apply_patch","target":"prices\.csv \(\+1 more\)"/.test(auditLines), auditLines.slice(-400));
// The business crew keeps its own record and has this reminder off, so it is switched on for this check.
const configFile = path.join(shop, ".claude/crew/config.json");
const configText = fs.readFileSync(configFile, "utf8");
fs.writeFileSync(configFile, JSON.stringify(Object.assign(JSON.parse(configText), { writeBack: true })));
let stop = hook("writeback.js", { hook_event_name: "Stop", stop_hook_active: false });
check("in Claude Code, a turn that ends with a change the brain has no line for is asked for one", /"decision":"block"/.test(stop.stdout) && /this session changed prices\.csv/.test(stop.stdout) && /changelog\.js/.test(stop.stdout), stop.stdout + stop.stderr);
// Codex shows the last message of a turn as the reply. A reminder there would take the place of the answer.
hook("audit.js", Object.assign({ hook_event_name: "PostToolUse", tool_response: {}, session_id: "w2" }, patch(["*** Update File: prices.csv", "@@", "-a", "+b"])));
stop = hook("writeback.js", { hook_event_name: "Stop", stop_hook_active: false, session_id: "w2", turn_id: "t1" });
check("in Codex the end of a turn is never held up: the person's answer stays the last message", stop.stdout.trim() === "" && (read(shop, ".claude/crew/state/pending-writeback.json") || "").includes("prices.csv"), stop.stdout + stop.stderr);
fs.writeFileSync(configFile, configText);

// ---------- 3. Team notes live in one file ----------
const own = read(shop, ".claude/crew/agents/crew-writer.md");
write(shop, ".claude/crew/agents/crew-writer.md", own.replace(/(<!-- crew:team-begin[^>]*-->\n)None yet\.\n/, "$1- Letters to suppliers are signed by Priya.\n"));
r = setup(shop, codexSpec);
check("a Team note written in the member's own file reaches its Codex agent at the next setup, and stays", r.code === 0 && /Letters to suppliers are signed by Priya\./.test(read(shop, ".codex/agents/crew-writer.toml") || "") && /Letters to suppliers are signed by Priya\./.test(read(shop, ".claude/crew/agents/crew-writer.md") || ""), r.out.slice(-400));

// ---------- 4. Uninstall ----------
r = uninstall(shop, "apply");
const after = snapshot(shop);
const notBrain = (f) => !(f === "crew-knowledge" || f.startsWith("crew-knowledge/"));
check("uninstall leaves the project as it was, plus the brain", r.code === 0 && same(without(after, notBrain), before) && has(shop, "crew-knowledge/START-HERE.md"), diff(without(after, notBrain), before) + "\n" + r.out.slice(-300));
check("uninstall says which app to restart", /Quit Codex and open it again/.test(r.out), r.out.slice(-300));

// ---------- 5. A project that already has Codex hooks and agents of its own ----------
const mine = path.join(tmp, "mine");
const myHooks = JSON.stringify({ hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "echo mine" }] }] } }, null, 2) + "\n";
write(mine, ".codex/hooks.json", myHooks);
write(mine, ".codex/agents/helper.toml", "name = \"helper\"\n");
write(mine, ".codex/agents/crew-writer.toml", "name = \"crew-writer\"\n# ours, not the kit's\n");
write(mine, ".agents/skills/our-own/SKILL.md", "---\nname: our-own\ndescription: Ours.\n---\nOurs.\n");
const mineBefore = snapshot(mine);
r = setup(mine, codexSpec, "plan");
check("the plan says the hooks file changes and a copy is kept", /Changes \.codex\/hooks\.json: it gets the crew's hooks\. A copy of the file as it was is kept\./.test(r.out), r.out.slice(-700));
r = setup(mine, codexSpec);
const skips = spawnSync("node", [setupJs, "plan", codexSpec, "--project", mine], { encoding: "utf8", env: Object.assign({}, env, { CREW_SHOW_SKIPS: "1" }) }).stdout;
const merged = JSON.parse(read(mine, ".codex/hooks.json") || "{}").hooks || {};
check("the project's own Codex hooks are kept next to the crew's", r.code === 0 && merged.PreToolUse.length === 2 && merged.PreToolUse[0].hooks[0].command === "echo mine" && read(mine, ".claude/crew/backups/.codex/hooks.json.before-crew") === myHooks, JSON.stringify(merged.PreToolUse));
check("an agent of the project's own with a crew member's name is left alone", /ours, not the kit's/.test(read(mine, ".codex/agents/crew-writer.toml") || "") && /crew-writer\.toml\s+\(an agent with this name exists and isn't managed by the crew\)/.test(skips), skips.slice(0, 600));
r = uninstall(mine, "apply");
check("uninstall puts the hooks file back exactly and keeps the project's own agents and skills", r.code === 0 && same(without(snapshot(mine), notBrain), mineBefore), diff(without(snapshot(mine), notBrain), mineBefore) + "\n" + r.out.slice(-300));

// ---------- 6. Codex's sandbox does not let a command write into .codex/ ----------
if (process.getuid && process.getuid() !== 0) {
  const boxed = path.join(tmp, "boxed");
  write(boxed, "README.md", "# Boxed\n");
  fs.mkdirSync(path.join(boxed, ".codex"));
  fs.chmodSync(path.join(boxed, ".codex"), 0o555);
  r = setup(boxed, codexSpec);
  fs.chmodSync(path.join(boxed, ".codex"), 0o755);
  check("a setup that may not write into .codex/ stops before it writes anything, and says what to do", r.code !== 0 && /not allowed to write into \.codex\/ \(\w+\), so nothing was changed\..*approve running it outside the sandbox/.test(r.out) && !has(boxed, ".claude") && !has(boxed, "crew-knowledge"), r.out.slice(-500));
}

// ---------- 7. One project, both tools, one brain ----------
const both = path.join(tmp, "both");
write(both, "README.md", "# Both\n");
const bothBefore = snapshot(both);
const claudeSpec = specFor("claude");
r = setup(both, claudeSpec);
const claudeOnly = JSON.parse(read(both, ".claude/crew/config.json") || "{}");
check("a setup that names no tool is for Claude Code only, as before", r.code === 0 && same(claudeOnly.tools, ["claude"]) && !has(both, ".codex") && !has(both, ".agents") && has(both, ".claude/agents/crew/crew-writer.md"), r.out.slice(-300));
write(both, ".claude/agents/crew/crew-writer.md", read(both, ".claude/agents/crew/crew-writer.md").replace(/(<!-- crew:team-begin[^>]*-->\n)None yet\.\n/, "$1- Prices are quoted without tax.\n"));
r = setup(both, codexSpec, "plan");
const bothShown = (r.out.split("Show the person these lines as they are:\n")[1] || "").split("\n\n")[0];
check("adding Codex to a Claude Code project: the plan names both tools' places", /\.claude\/agents\/crew\/, \.claude\/skills\/crew-\*, \.claude\/rules\/, \.codex\/agents\/crew-\*, \.codex\/rules\/crew\.rules and \.agents\/skills\/crew-\*\./.test(bothShown) && /^- \/crew-uninstall takes/m.test(bothShown), bothShown);
r = setup(both, codexSpec);
const bothConfig = JSON.parse(read(both, ".claude/crew/config.json") || "{}");
check("the project is then set up for both, and says what to do in each", r.code === 0 && same(bothConfig.tools, ["claude", "codex"]) && /quit Claude Code and open it again/.test(r.out) && /For Codex: quit it and open it again/.test(r.out), r.out.slice(-500));
const bothToml = read(both, ".codex/agents/crew-writer.toml") || "";
check("both tools get the same members, and Codex's copy carries the Team notes from the one file the team changes", same(list(both, ".claude/agents/crew").filter((f) => f !== "crew-main.md").map((f) => f.replace(".md", "")), list(both, ".codex/agents").map((f) => f.replace(".toml", ""))) && /written from \.claude\/agents\/crew\/crew-writer\.md/.test(bothToml) && /Prices are quoted without tax\./.test(bothToml) && !has(both, ".claude/crew/agents"), bothToml.slice(0, 300));
check("there is one brain, one guard and one audit log for both", list(both, ".").filter((d) => /knowledge/.test(d)).length === 1 && has(both, ".claude/crew/guard.json") && JSON.parse(read(both, ".claude/settings.json")).hooks.PreToolUse.some((e) => /crew\/hooks\/guard\.js/.test(JSON.stringify(e))) && /crew\/hooks\/guard\.js/.test(read(both, ".codex/hooks.json")), list(both, ".").join(", "));
check("the same command exists for each tool", def.commands.every((c) => has(both, `.claude/skills/crew-${c}/SKILL.md`) && has(both, `.agents/skills/crew-${c}/SKILL.md`)), list(both, ".agents/skills").join(", "));
g = guard(both, { tool_name: "Bash", tool_input: { command: "cat .env" } }, null);
const g2 = guard(both, { tool_name: "Bash", tool_input: { command: "cat .env" } });
check("the guard gives both tools the same answer", g.decision === "deny" && g2.decision === "deny", `${g.decision} / ${g2.decision}`);
check("both tools' question rules and tools are in place", has(both, ".codex/rules/crew.rules") && has(both, ".claude/crew/tools/ask.js"), list(both, ".codex/rules").join(", "));
r = setup(both, claudeSpec);
check("a later setup from Claude Code, which names no tool, keeps Codex", r.code === 0 && same(JSON.parse(read(both, ".claude/crew/config.json")).tools, ["claude", "codex"]) && has(both, ".codex/agents/crew-writer.toml") && /Nothing to change\./.test(r.out), r.out.slice(-300));
r = uninstall(both, "apply");
check("uninstall takes the crew out of both tools", r.code === 0 && same(without(snapshot(both), notBrain), bothBefore) && /Quit Claude Code and Codex and open it again/.test(r.out), diff(without(snapshot(both), notBrain), bothBefore) + "\n" + r.out.slice(-300));

// ---------- 8. The installer: the shared commands for a person who uses Codex ----------
const bin = path.resolve(__dirname, "..", "bin", "project-crew.js");
const shared = fs.readdirSync(path.join(kit, "shortcuts")).filter((d) => d.startsWith("crew-")).sort();
const install = (home, ...args) => { const x = spawnSync("node", [bin, ...args], { encoding: "utf8", env: Object.assign({}, process.env, { HOME: home, CLAUDE_CONFIG_DIR: "", PROJECT_CREW_HOME: "", CODEX_HOME: "", CREW_CODEX_SKILLS_DIR: "" }) }); return { code: x.status, out: x.stdout + x.stderr }; };
const plainHome = path.join(tmp, "home-plain");
fs.mkdirSync(plainHome);
r = install(plainHome);
check("on a computer without Codex the installer writes nothing for it", r.code === 0 && !has(plainHome, ".agents") && !/Codex/.test(r.out), r.out);
const codexHome = path.join(tmp, "home-codex");
fs.mkdirSync(path.join(codexHome, ".codex"), { recursive: true });
write(codexHome, ".agents/skills/crew-list/SKILL.md", "---\nname: crew-list\ndescription: Mine.\n---\nMine.\n");
r = install(codexHome);
const userSetup = read(codexHome, ".agents/skills/crew-setup/SKILL.md") || "";
check("on a computer with Codex the shared commands are added for it", r.code === 0 && shared.filter((s) => s !== "crew-list").every((s) => has(codexHome, `.agents/skills/${s}/SKILL.md`) && has(codexHome, `.agents/skills/${s}/agents/openai.yaml`)) && /there the command is \$crew-setup/.test(r.out), r.out + list(codexHome, ".agents/skills").join(", "));
check("the setup command says what to do in a project that was set up from the other tool", /does not list `codex`, it was set up from another tool: this is an upgrade that adds Codex, then a join/.test(userSetup) && /It exists, but not for the tool you are running in/.test(fs.readFileSync(path.join(kit, "commands/setup.md"), "utf8")), userSetup);
check("the setup command tells Codex to set the crew up for Codex", /"tools": \["codex"\]/.test(userSetup) && userSetup.includes("~/.claude/skills/crew/commands/setup.md") && /outside the sandbox/.test(userSetup), userSetup);
check("a skill of the person's own with the same name is left alone", read(codexHome, ".agents/skills/crew-list/SKILL.md").includes("Mine.") && /Skipped .*crew-list/.test(r.out), r.out);
r = install(codexHome, "uninstall");
check("uninstalling the kit removes its Codex commands and nothing else", r.code === 0 && same(list(codexHome, ".agents/skills"), ["crew-list"]), list(codexHome, ".agents/skills").join(", "));

const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed.`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
