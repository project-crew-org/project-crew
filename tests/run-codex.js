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
  try { const o = JSON.parse(r.stdout).hookSpecificOutput; decision = o.permissionDecision; reason = o.permissionDecisionReason; } catch (e) { /* no output: allowed */ }
  return { decision, reason };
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
check("the plan names the places it writes for Codex, and writes nothing", /only in crew-named places: crew-knowledge\/, \.claude\/crew\/, \.codex\/agents\/crew-\* and \.agents\/skills\/crew-\*\./.test(shown) && !/\.claude\/agents/.test(shown) && same(snapshot(shop), before), shown);
check("the plan says the folder must be trusted and the hooks approved, and that the guard blocks where it would ask", /Creates \.codex\/hooks\.json/.test(shown) && /trust this folder and approve the crew's hooks \(type \/hooks\)\. Until you do, the guard does not run there\. Where the guard would ask you in Claude Code, in Codex it blocks\./.test(shown), shown);
check("the plan names the uninstall command the way Codex calls it", /^- \$crew-uninstall takes all of it out again/m.test(shown), shown);

r = setup(shop, codexSpec);
check("setup for Codex ends by saying what to do in Codex, not in Claude Code", r.code === 0 && /Done\. Quit Codex and open it again in this folder\. Trust the folder when it asks, then type \/hooks and approve the crew's three hooks\./.test(r.out) && !/Claude Code/.test(r.out.split("Done.")[1] || ""), r.out.slice(-500));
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
check("Codex's hooks file gets three events: the briefing, the guard and the audit", same(Object.keys(hooks).sort(), ["PostToolUse", "PreToolUse", "SessionStart"]) && /guard\.js" --tool codex$/.test(hooks.PreToolUse[0].hooks[0].command) && /brain-load\.js" --tool codex$/.test(hooks.SessionStart[0].hooks[0].command), JSON.stringify(hooks).slice(0, 400));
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
check("guard in Codex: reading a secret is blocked", g.decision === "deny" && /secret/.test(g.reason), g.reason);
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
g = guard(shop, patch(["*** Update File: .codex/hooks.json", "@@", "-{", "+{ "]));
check("guard in Codex: the hooks file is a person's to change", g.decision === "deny" && /crew or Codex settings/.test(g.reason), g.reason);
g = guard(shop, { tool_name: "Bash", tool_input: { command: "echo x >> .claude/crew/guard.json" } });
check("guard in Codex: so is the guard's own file", g.decision === "deny", g.reason);
const asked = patch(["*** Update File: .agents/skills/crew-" + def.commands[0] + "/SKILL.md", "@@", "-a", "+b"]);
const inClaude = guard(shop, asked, null);
g = guard(shop, asked);
check("guard in Codex: where it would ask a person, it blocks and says why", inClaude.decision === "ask" && g.decision === "deny" && /Codex cannot stop to ask you here/.test(g.reason), `${inClaude.decision} / ${g.decision}: ${g.reason}`);
g = guard(shop, patch(["*** Add File: .agents/skills/our-own/SKILL.md", "+ours"]));
check("guard in Codex: the team's own skills are theirs to write", g.decision === "allow", g.reason);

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
check("adding Codex to a Claude Code project: the plan names both tools' places", /\.claude\/agents\/crew\/, \.claude\/skills\/crew-\*, \.claude\/rules\/, \.codex\/agents\/crew-\* and \.agents\/skills\/crew-\*\./.test(bothShown) && /^- \/crew-uninstall takes/m.test(bothShown), bothShown);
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
