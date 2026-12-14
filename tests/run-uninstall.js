#!/usr/bin/env node
// The crew keeps to itself, and leaves cleanly.
// Sets the crew up in a project that already has its own Claude files, checks that nothing of the project's
// was touched apart from settings.json, then uninstalls and checks the project is exactly as it was, plus the brain.
"use strict";

require("./lib/needs")("software"); // this suite uses the software crew as its fixture
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync, execFileSync } = require("child_process");

const kit = path.resolve(__dirname, "..", "skill");
const setupJs = path.join(kit, "scripts/setup/crew-setup.js");
const results = [];
const check = (name, ok, detail) => { results.push(Boolean(ok)); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + detail}`); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "crew-uninstall-"));
const read = (root, rel) => { try { return fs.readFileSync(path.join(root, rel), "utf8"); } catch (e) { return null; } };
const write = (root, rel, content) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), content); };

// Every file (with a hash of its content) and every folder under a project, leaving out .git.
function snapshot(root) {
  const files = {};
  const dirs = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === ".git") continue;
      const full = path.join(dir, e.name);
      const rel = path.relative(root, full).split(path.sep).join("/");
      if (e.isDirectory()) { dirs.push(rel); walk(full); }
      else files[rel] = crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex");
    }
  };
  walk(root);
  return { files, dirs: dirs.sort() };
}
const without = (snap, keep) => ({
  files: Object.fromEntries(Object.entries(snap.files).filter(([f]) => keep(f))),
  dirs: snap.dirs.filter((d) => keep(d)),
});
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const diff = (a, b) => {
  const out = [];
  for (const f of new Set(Object.keys(a.files).concat(Object.keys(b.files)))) if (a.files[f] !== b.files[f]) out.push(`${!(f in a.files) ? "extra" : !(f in b.files) ? "missing" : "changed"} ${f}`);
  for (const d of new Set(a.dirs.concat(b.dirs))) if (a.dirs.includes(d) !== b.dirs.includes(d)) out.push(`${a.dirs.includes(d) ? "missing folder" : "extra folder"} ${d}`);
  return out.join(", ");
};

const ROSTER = [
  { name: "crew-main", template: "crew-main" }, { name: "tech-lead", template: "tech-lead" }, { name: "product", template: "product" },
  { name: "node-backend", template: "builder", pack: "node", vars: { role: "backend", stack: "Node.js", workPath: "." } },
  { name: "reviewer", template: "reviewer" }, { name: "security", template: "security" }, { name: "qa", template: "qa" }, { name: "devops", template: "devops" },
];
function specFor(name, extra) {
  const file = path.join(tmp, `${name}-spec.json`);
  fs.writeFileSync(file, JSON.stringify(Object.assign({ projectName: "shop-api", domain: "Takes and tracks orders.", brainDir: "crew-knowledge", adopt: false, crewHome: "repo", codeRepos: [], stack: ["Node.js"], roster: ROSTER, me: { id: "sam", name: "Sam" } }, extra || {})));
  return file;
}
const setup = (root, spec, mode = "apply") => spawnSync("node", [setupJs, mode, spec, "--project", root], { encoding: "utf8" });
const uninstall = (root, mode) => spawnSync("node", [path.join(root, ".claude/crew/tools/uninstall.js"), mode, "--project", root], { encoding: "utf8" });
const isCrewPlace = (f) => /^(crew-knowledge(\/|$)|\.claude\/crew(\/|$)|\.claude\/agents\/crew(\/|$)|\.claude\/skills\/crew-|\.claude\/rules\/crew\.md$)/.test(f);

// ---------- a project that already has its own Claude files
const shop = path.join(tmp, "shop");
const ownSettings = JSON.stringify({ model: "opus", hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "our-own-check.sh" }] }] }, permissions: { allow: ["Bash(npm test:*)"], deny: ["Read(./prod.yml)"] } }, null, 4) + "\n";
write(shop, "README.md", "# Shop API\n");
write(shop, "src/app.js", "module.exports = () => 1;\n");
write(shop, "CLAUDE.md", "# Shop API\n\nOur own rules for Claude.\n");
write(shop, ".gitignore", "node_modules/\n");
write(shop, ".claude/settings.json", ownSettings);
write(shop, ".claude/agents/our-reviewer.md", "---\nname: our-reviewer\n---\nOur own reviewer.\n");
write(shop, ".claude/agents/qa.md", "---\nname: qa\n---\nOur own qa agent.\n");
write(shop, ".claude/skills/our-skill/SKILL.md", "---\nname: our-skill\n---\nOurs.\n");
write(shop, ".claude/rules/team.md", "# Team rules\n\nOurs.\n");
execFileSync("git", ["-C", shop, "init", "-q", "-b", "main"]);
const before = snapshot(shop);
const spec = specFor("shop");

let r = setup(shop, spec, "plan");
check("the setup plan writes nothing", same(snapshot(shop), before), diff(snapshot(shop), before));
r = setup(shop, spec);
const after = snapshot(shop);
check("setup succeeds", r.status === 0 && /Start a new session/.test(r.stdout), r.stdout + r.stderr);

// ---------- what setup touched
const added = Object.keys(after.files).filter((f) => !(f in before.files));
const changed = Object.keys(before.files).filter((f) => after.files[f] !== before.files[f]);
check("every file setup adds is in a crew-named place", added.length > 50 && added.every(isCrewPlace), added.filter((f) => !isCrewPlace(f)).join(", "));
check("the only file of the project's own that setup changes is .claude/settings.json", same(changed, [".claude/settings.json"]), changed.join(", "));
check("CLAUDE.md and .gitignore are not touched", after.files["CLAUDE.md"] === before.files["CLAUDE.md"] && after.files[".gitignore"] === before.files[".gitignore"], "changed");
check("the project's own agents, skills and rules are not touched", [".claude/agents/our-reviewer.md", ".claude/agents/qa.md", ".claude/skills/our-skill/SKILL.md", ".claude/rules/team.md"].every((f) => after.files[f] === before.files[f]), "changed");
const agentFiles = fs.readdirSync(path.join(shop, ".claude/agents/crew"));
check("every crew agent is named crew-* in its file name and its own name line", agentFiles.length === ROSTER.length && agentFiles.every((f) => /^crew-/.test(f) && new RegExp(`^name: ${f.replace(/\.md$/, "")}$`, "m").test(read(shop, `.claude/agents/crew/${f}`))), agentFiles.join(", "));
check("the project's own qa agent and the crew's crew-qa sit side by side", /Our own qa agent/.test(read(shop, ".claude/agents/qa.md")) && /^name: crew-qa$/m.test(read(shop, ".claude/agents/crew/crew-qa.md")), "clash");
const merged = JSON.parse(read(shop, ".claude/settings.json"));
check("settings.json keeps everything of the project's, and gains only hooks, the session agent and one session limit", merged.model === "opus" && same(merged.permissions, { allow: ["Bash(npm test:*)"], deny: ["Read(./prod.yml)"] }) && merged.hooks.PreToolUse[0].hooks[0].command === "our-own-check.sh" && merged.agent === "crew-main" && same(Object.keys(merged).sort(), ["agent", "autoCompactWindow", "hooks", "model", "permissions"]), JSON.stringify(Object.keys(merged)));
check("the settings file as it was is saved inside the crew's own folder", read(shop, ".claude/crew/backups/.claude/settings.json.before-crew") === ownSettings, "no copy");
const ignored = (rel) => spawnSync("git", ["-C", shop, "check-ignore", "-q", rel]).status === 0;
check("git ignores each person's files and the crew's local files, with no line added to the project's .gitignore", ignored("crew-knowledge/personal/sam/daily.md") && ignored(".claude/crew/state/me.json") && ignored(".claude/crew/backups/.claude/settings.json.before-crew") && !ignored(".claude/crew/guard.json") && !ignored("crew-knowledge/START-HERE.md") && !ignored(".claude/agents/crew/crew-qa.md"), "ignore rules");
r = setup(shop, spec);
check("running setup again changes nothing", /Nothing to change/.test(r.stdout) && same(snapshot(shop), after), r.stdout);

// ---------- the crew gets used for a while
write(shop, ".claude/crew/audit/2026-12-13.jsonl", "{}\n");
write(shop, ".claude/agents/crew/crew-qa.md", read(shop, ".claude/agents/crew/crew-qa.md").replace("None yet.", "We test on Node 22."));
write(shop, ".claude/agents/crew/our-helper.md", "---\nname: our-helper\n---\nSomeone on the team put this here.\n");
write(shop, "crew-knowledge/current/meetings/2026-12-13-sync.md", "# Sync\n\nWe decided things.\n");
spawnSync("node", [path.join(shop, ".claude/crew/tools/daily-log.js"), "Tried the crew"], { encoding: "utf8", env: Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: shop }) });
const used = snapshot(shop);

// ---------- uninstall
r = uninstall(shop, "plan");
check("the uninstall plan removes nothing", same(snapshot(shop), used) && /Nothing was removed/.test(r.stdout), diff(snapshot(shop), used));
check("the plan says what goes, what is restored and what stays", /^remove  \.claude\/agents\/crew\/crew-qa\.md  \(has your team's notes/m.test(r.stdout) && /^restore \.claude\/settings\.json/m.test(r.stdout) && /^remove  \.claude\/crew\//m.test(r.stdout) && /^keep    crew-knowledge\//m.test(r.stdout) && /^keep    \.claude\/agents\/crew\/our-helper\.md  \(not created by the crew\)/m.test(r.stdout), r.stdout);
r = uninstall(shop, "apply");
const gone = snapshot(shop);
check("uninstall succeeds", r.status === 0 && /Project Crew is out of this project/.test(r.stdout), r.stdout + r.stderr);
const outsideBrain = without(gone, (f) => !/^crew-knowledge(\/|$)/.test(f) && f !== ".claude/agents/crew" && f !== ".claude/agents/crew/our-helper.md");
check("after uninstall the project is exactly as it was before the crew, apart from the brain", same(outsideBrain, before), diff(outsideBrain, before));
check("settings.json is byte for byte what it was", read(shop, ".claude/settings.json") === ownSettings, read(shop, ".claude/settings.json"));
check("the brain stays, with the team's notes and each person's log", /We decided things/.test(read(shop, "crew-knowledge/current/meetings/2026-12-13-sync.md") || "") && /Tried the crew/.test(read(shop, "crew-knowledge/personal/sam/daily.md") || "") && Boolean(read(shop, "crew-knowledge/START-HERE.md")), "brain gone");
check("a file someone else put in the crew's agents folder stays", /Someone on the team put this here/.test(read(shop, ".claude/agents/crew/our-helper.md") || "") && same(fs.readdirSync(path.join(shop, ".claude/agents/crew")), ["our-helper.md"]), "removed");
check("no crew folder, skill, rule or hook is left", !fs.existsSync(path.join(shop, ".claude/crew")) && !fs.readdirSync(path.join(shop, ".claude/skills")).some((d) => d.startsWith("crew-")) && !fs.existsSync(path.join(shop, ".claude/rules/crew.md")) && !/\.claude\/crew\/hooks\//.test(read(shop, ".claude/settings.json")), "leftovers");

// ---------- coming back after an uninstall: the brain is still there
r = setup(shop, spec);
check("setting up again after an uninstall keeps the brain as it is", r.status === 0 && /We decided things/.test(read(shop, "crew-knowledge/current/meetings/2026-12-13-sync.md") || "") && /Tried the crew/.test(read(shop, "crew-knowledge/personal/sam/daily.md") || "") && fs.existsSync(path.join(shop, ".claude/agents/crew/crew-qa.md")), r.stdout + r.stderr);

// ---------- a project with no Claude files at all
const bare = path.join(tmp, "bare");
write(bare, "README.md", "# Bare\n");
const bareBefore = snapshot(bare);
setup(bare, specFor("bare"));
check("in a project with no .claude folder, settings.json is created by the crew", fs.existsSync(path.join(bare, ".claude/settings.json")) && JSON.parse(read(bare, ".claude/crew/manifest.json")).settings.createdByCrew === true, "settings");
r = uninstall(bare, "apply");
const bareAfter = without(snapshot(bare), (f) => !/^crew-knowledge(\/|$)/.test(f));
check("after uninstall a project that had no .claude folder has none again", same(bareAfter, bareBefore) && !fs.existsSync(path.join(bare, ".claude")), diff(bareAfter, bareBefore));
r = spawnSync("node", [path.join(kit, "scripts/tools/uninstall.js"), "apply", "--project", bare], { encoding: "utf8" });
check("uninstalling where there is no crew says so and changes nothing", /isn't set up in this project/.test(r.stdout) && same(without(snapshot(bare), (f) => !/^crew-knowledge(\/|$)/.test(f)), bareBefore), r.stdout);

// ---------- the team changed settings.json after setup: only the crew's part is taken out
const later = path.join(tmp, "later");
write(later, ".claude/settings.json", JSON.stringify({ model: "sonnet" }, null, 2) + "\n");
setup(later, specFor("later"));
const laterSettings = JSON.parse(read(later, ".claude/settings.json"));
laterSettings.permissions = { allow: ["Bash(make:*)"] };
laterSettings.hooks.Stop.push({ hooks: [{ type: "command", command: "our-stop.sh" }] });
write(later, ".claude/settings.json", JSON.stringify(laterSettings, null, 2) + "\n");
r = uninstall(later, "apply");
const laterAfter = JSON.parse(read(later, ".claude/settings.json"));
check("settings the team changed after setup keep the team's changes and lose only the crew's part", /^edit    \.claude\/settings\.json/m.test(r.stdout) && same(laterAfter, { model: "sonnet", hooks: { Stop: [{ hooks: [{ type: "command", command: "our-stop.sh" }] }] }, permissions: { allow: ["Bash(make:*)"] } }), JSON.stringify(laterAfter));

// ---------- a team that starts sessions as its own agent keeps it
const ownAgent = path.join(tmp, "own-agent");
write(ownAgent, ".claude/settings.json", JSON.stringify({ agent: "our-lead" }) + "\n");
setup(ownAgent, specFor("own-agent"));
uninstall(ownAgent, "apply");
check("a session agent the team set itself is still there after uninstall", read(ownAgent, ".claude/settings.json") === JSON.stringify({ agent: "our-lead" }) + "\n", read(ownAgent, ".claude/settings.json"));

// ---------- a lost or damaged manifest never makes uninstall remove the project's own files
const lost = path.join(tmp, "lost");
write(lost, "README.md", "# Lost\n");
write(lost, ".claude/agents/our-reviewer.md", "---\nname: our-reviewer\n---\nOurs.\n");
setup(lost, specFor("lost"));
fs.unlinkSync(path.join(lost, ".claude/crew/manifest.json"));
r = uninstall(lost, "apply");
check("with no manifest, the crew's files are found by name and mark, and the project's own stay", /No manifest was found/.test(r.stdout) && !fs.existsSync(path.join(lost, ".claude/crew")) && !fs.existsSync(path.join(lost, ".claude/agents/crew")) && !fs.existsSync(path.join(lost, ".claude/rules")) && !fs.existsSync(path.join(lost, ".claude/skills")) && /Ours\./.test(read(lost, ".claude/agents/our-reviewer.md") || "") && read(lost, "README.md") === "# Lost\n" && !/\.claude\/crew\/hooks\//.test(read(lost, ".claude/settings.json") || ""), r.stdout + r.stderr + JSON.stringify(snapshot(lost).dirs));
const tampered = path.join(tmp, "tampered");
write(tampered, "README.md", "# Keep me\n");
write(tampered, "src/app.js", "1;\n");
setup(tampered, specFor("tampered"));
const manifestFile = path.join(tampered, ".claude/crew/manifest.json");
const m = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
m.files.push("README.md", "src/app.js", "../outside.txt", ".claude/settings.local.json");
m.dirs.push("src", "..");
fs.writeFileSync(manifestFile, JSON.stringify(m));
r = uninstall(tampered, "apply");
check("a manifest that names the project's own files does not get them removed", read(tampered, "README.md") === "# Keep me\n" && read(tampered, "src/app.js") === "1;\n" && !fs.existsSync(path.join(tampered, ".claude")), r.stdout + r.stderr);

const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed.`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
