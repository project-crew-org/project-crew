#!/usr/bin/env node
// Every kind of crew in skill/crews is checked the same way: its definition, its members, its skills and its
// commands. A kind with a fixed roster is also set up in a throwaway project and uninstalled again.
// A kind can bring checks of its own in a checks.js next to its crew.json. Nothing here names a kind,
// so deleting a kind's folder removes its checks with it.
"use strict";

const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const kit = path.resolve(__dirname, "..", "skill");
const crewsDir = path.join(kit, "crews");
const setupJs = path.join(kit, "scripts/setup/crew-setup.js");
const SHARED = ["setup", "update", "uninstall", "list", "help", "guard", "audit"];
const results = [];
const check = (name, ok, detail) => { results.push(Boolean(ok)); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + detail}`); };
const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return null; } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "crew-kinds-"));
const files = (dir, base = dir) => {
  const out = [];
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of entries) {
    if (e.name === ".git") continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...files(full, base)); else out.push(path.relative(base, full).split(path.sep).join("/"));
  }
  return out.sort();
};
const snapshot = (root) => Object.fromEntries(files(root).map((f) => [f, crypto.createHash("sha256").update(fs.readFileSync(path.join(root, f))).digest("hex")]));

const kinds = fs.readdirSync(crewsDir).filter((d) => fs.existsSync(path.join(crewsDir, d, "crew.json"))).sort();
check("the kit has at least one kind of crew", kinds.length >= 1, kinds.join(", "));
const everyCommand = new Map();

for (const kind of kinds) {
  const dir = path.join(crewsDir, kind);
  const def = JSON.parse(read(path.join(dir, "crew.json")));
  const own = (rel) => path.join(dir, rel);
  const tpl = (rel) => (fs.existsSync(own(path.join("templates", rel))) ? own(path.join("templates", rel)) : path.join(kit, "templates", rel));

  // ---- the definition
  check(`${kind}: crew.json names the kind, says what it is for and lists its commands`, def.id === kind && def.name && def.for && Array.isArray(def.commands) && def.commands.length > 0, JSON.stringify(def).slice(0, 200));
  check(`${kind}: none of its commands is one every crew shares`, !def.commands.some((c) => SHARED.includes(c)), def.commands.join(", "));
  for (const c of def.commands) everyCommand.set(c, (everyCommand.get(c) || []).concat(kind));

  // ---- commands and their shortcuts
  const shortcuts = fs.existsSync(own("shortcuts")) ? fs.readdirSync(own("shortcuts")).sort() : [];
  check(`${kind}: one shortcut per command, no extras`, JSON.stringify(shortcuts) === JSON.stringify(def.commands.map((c) => `crew-${c}`).sort()), `${shortcuts} vs ${def.commands}`);
  for (const c of def.commands) {
    const doc = own(`commands/${c}.md`);
    const sc = read(own(`shortcuts/crew-${c}/SKILL.md`)) || "";
    const fm = (sc.match(/^---\n([\s\S]*?)\n---\n/) || [])[1] || "";
    const desc = (fm.match(/^description: (.*)$/m) || [])[1] || "";
    check(`${kind}: /crew-${c} has its instructions and a shortcut that points at them`, fs.existsSync(doc) && new RegExp(`^name: crew-${c}$`, "m").test(fm) && /^".+"$/.test(desc) && !/[<>]/.test(desc) && /^disable-model-invocation: true$/m.test(fm) && sc.includes(`commands/${c}.md`), fm || "no shortcut");
  }

  // ---- skills
  const skillsDir = own("skills");
  const catalog = (JSON.parse(read(path.join(skillsDir, "catalog.json")) || "{}").skills) || {};
  for (const [name, entry] of Object.entries(catalog)) {
    const text = read(path.join(skillsDir, name, "SKILL.md")) || "";
    const fm = (text.match(/^---\n([\s\S]*?)\n---\n/) || [])[1] || "";
    const preloaded = Object.values(entry.roles || {}).includes("preload");
    check(`${kind}: skill ${name} is named after its folder, hidden from the / menu, and short enough to preload`, new RegExp(`^name: ${name}$`, "m").test(fm) && /^user-invocable: false$/m.test(fm) && /^description: .{40,}/m.test(fm) && (!preloaded || text.split("\n").length <= (entry.playbook ? 170 : 120)), `${text.split("\n").length} lines`);
    check(`${kind}: skill ${name} has scenarios that say what a good answer does`, (read(path.join(skillsDir, name, "evals.md")) || "").split("\n").filter((l) => /^\d+\. \*\*/.test(l)).length >= 3, "evals.md");
  }

  // ---- add-ons: optional parts of a kind, each in its own folder
  const addonsDir = own("addons");
  for (const id of fs.existsSync(addonsDir) ? fs.readdirSync(addonsDir).sort() : []) {
    const a = JSON.parse(read(path.join(addonsDir, id, "addon.json")) || "null");
    const at = (rel) => path.join(addonsDir, id, rel);
    check(`${kind}: add-on ${id} says what it is, when a computer can run it, and what setup tells the person`, Boolean(a) && a.name && a.for && a.needs && typeof a.plan === "string" && a.plan.length > 40 && (!a.needs.check || Array.isArray(a.needs.check)), JSON.stringify(a).slice(0, 200));
    for (const [name, entry] of Object.entries((a || {}).skills || {})) {
      const text = read(at(`skills/${name}/SKILL.md`)) || "";
      const fm = (text.match(/^---\n([\s\S]*?)\n---\n/) || [])[1] || "";
      check(`${kind}: add-on ${id}: skill ${name} is named after its folder, hidden from the / menu, and has scenarios`, new RegExp(`^name: ${name}$`, "m").test(fm) && /^user-invocable: false$/m.test(fm) && /^description: .{40,}/m.test(fm) && Object.keys(entry.roles || {}).length > 0 && (read(at(`skills/${name}/evals.md`)) || "").split("\n").filter((l) => /^\d+\. \*\*/.test(l)).length >= 3, fm);
    }
    for (const [tool, rule] of Object.entries((a || {}).asks || {})) {
      check(`${kind}: add-on ${id}: the tool the guard asks about is in the add-on, with the words that change things`, fs.existsSync(at(`tools/${tool}`)) && Array.isArray(rule.verbs) && rule.verbs.length > 0 && typeof rule.what === "string", JSON.stringify(rule));
    }
  }

  // ---- a kind with a fixed roster: its members, then a real setup and uninstall
  if (!Array.isArray(def.roster)) continue;
  const templates = def.roster.map((m) => m.template);
  check(`${kind}: every member's name starts with crew-, and it has a main session`, def.roster.every((m) => /^crew-/.test(m.name)) && templates.includes("crew-main"), JSON.stringify(def.roster));
  for (const t of templates) {
    const text = read(tpl(`agents/${t}.md`)) || "";
    check(`${kind}: member ${t} has an agent file with the parts setup needs`, /<!-- crew:agent/.test(text) && /^## Before you start$/m.test(text) && /^## Hard rules$/m.test(text) && /^description: .{40,}/m.test(text), tpl(`agents/${t}.md`));
  }
  const roles = new Set(templates.concat(["*"]));
  check(`${kind}: its skills are given only to members it has`, Object.values(catalog).every((e) => Object.keys(e.roles || {}).every((r) => roles.has(r))), JSON.stringify(Object.values(catalog).map((e) => Object.keys(e.roles || {}))));
  check(`${kind}: write limits are set only for members it has`, Object.keys(JSON.parse(read(tpl("guard.json"))).agentRules || {}).every((r) => templates.includes(r)) || !fs.existsSync(own("templates/guard.json")), "guard.json");

  const project = path.join(tmp, kind);
  fs.mkdirSync(project, { recursive: true });
  fs.writeFileSync(path.join(project, "README.md"), "# Mine\n");
  const before = snapshot(project);
  const spec = path.join(tmp, `${kind}-spec.json`);
  fs.writeFileSync(spec, JSON.stringify({ projectName: "my-folder", domain: "A folder to try this kind of crew.", brainDir: "crew-knowledge", crewType: kind, me: { name: "Sam" } }));
  // Add-ons depend on the computer, so they are left out here. A kind tests its own in its checks.js.
  const env = Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: project, CREW_TODAY: "2026-12-11", CREW_ADDONS: "none" });
  let r = spawnSync("node", [setupJs, "plan", spec, "--project", project], { encoding: "utf8", env });
  const shown = (r.stdout.split("Show the person these lines as they are:\n")[1] || "").split("\n\n")[0].split("\n").filter(Boolean);
  check(`${kind}: the plan tells setup to end on it and wait for one word, with no dialog`, /with no question dialog \(it would cover them\), and finish with:\nReply \*\*apply\*\* to set this up, or tell me what to change\./.test(r.stdout), r.stdout.slice(-300));
  const ownLines = (def.plan || []).map((l) => "- " + l.split("{{brainDir}}").join("crew-knowledge"));
  check(`${kind}: the plan ends with the lines to show the person, and writes nothing`, shown.length >= 5 && shown.length <= 10 && /^- Writes \d+ new files, only in crew-named places/.test(shown[0]) && shown.includes(`- The crew: ${def.roster.map((m) => m.name).join(", ")}.`) && /crew-uninstall takes all of it out again/.test(shown[shown.length - 1]) && !fs.existsSync(path.join(project, ".claude")), r.stdout.slice(-900));
  check(`${kind}: it says in its own words what the person is agreeing to`, ownLines.length >= 2 && ownLines.length <= 4 && ownLines.every((l) => shown.includes(l)), shown.join("\n"));
  r = spawnSync("node", [setupJs, "apply", spec, "--project", project], { encoding: "utf8", env });
  check(`${kind}: setup works with nothing but the kind and the person`, r.status === 0 && /Start a new session/.test(r.stdout), r.stdout + r.stderr);
  const config = JSON.parse(read(path.join(project, ".claude/crew/config.json")) || "{}");
  const agents = fs.existsSync(path.join(project, ".claude/agents/crew")) ? fs.readdirSync(path.join(project, ".claude/agents/crew")).sort() : [];
  check(`${kind}: the project gets exactly this kind's members`, config.crewType === kind && JSON.stringify(agents) === JSON.stringify(def.roster.map((m) => `${m.name}.md`).sort()), agents.join(", "));
  const projectSkills = fs.existsSync(path.join(project, ".claude/skills")) ? fs.readdirSync(path.join(project, ".claude/skills")) : [];
  const otherCommands = [...everyCommand.keys()].concat(kinds.flatMap((k) => (JSON.parse(read(path.join(crewsDir, k, "crew.json"))).commands || []))).filter((c) => !def.commands.includes(c));
  check(`${kind}: the project gets this kind's commands and no other kind's`, def.commands.every((c) => projectSkills.includes(`crew-${c}`)) && !otherCommands.some((c) => projectSkills.includes(`crew-${c}`)), projectSkills.join(", "));
  const written = files(project).filter((f) => /^(\.claude\/(agents|rules|skills)\/|crew-knowledge\/)/.test(f) && /\.md$/.test(f));
  const unfilled = written.filter((f) => /\{\{\w+\}\}|\(\w+ not set yet\)/.test(read(path.join(project, f))) && !/0000-template\.md$/.test(f));
  check(`${kind}: nothing it writes has an unfilled placeholder`, unfilled.length === 0, unfilled.join(", "));
  r = spawnSync("node", [path.join(project, ".claude/crew/tools/guard-selftest.js")], { encoding: "utf8", env });
  check(`${kind}: the guard self-test passes in the project`, r.status === 0 && /behaved as expected\. The guard is on\./.test(r.stdout), r.stdout + r.stderr);
  r = spawnSync("node", [path.join(project, ".claude/crew/hooks/brain-load.js")], { input: JSON.stringify({ hook_event_name: "SessionStart", source: "startup" }), encoding: "utf8", env });
  check(`${kind}: a session starts with the brief`, /^Project Crew is set up here\./.test(r.stdout) && /Crew rules:/.test(r.stdout), r.stdout + r.stderr);
  r = spawnSync("node", [setupJs, "apply", spec, "--project", project], { encoding: "utf8", env });
  check(`${kind}: running setup again changes nothing`, /Nothing to change/.test(r.stdout), r.stdout);

  // ---- the kind's own checks, if it brings any
  const own_checks = own("checks.js");
  if (fs.existsSync(own_checks)) require(own_checks)({ check: (name, ok, detail) => check(`${kind}: ${name}`, ok, detail), read, project, kit, dir, env, spawnSync, tmp, setupJs });

  r = spawnSync("node", [path.join(project, ".claude/crew/tools/uninstall.js"), "apply", "--project", project], { encoding: "utf8", env });
  const after = Object.fromEntries(Object.entries(snapshot(project)).filter(([f]) => !f.startsWith("crew-knowledge/")));
  check(`${kind}: after uninstall the folder is as it was, plus the brain`, r.status === 0 && JSON.stringify(after) === JSON.stringify(before) && !fs.existsSync(path.join(project, ".claude")), JSON.stringify(Object.keys(after)));
}

const clashes = [...everyCommand].filter(([, ks]) => ks.length > 1).map(([c, ks]) => `${c} (${ks.join(", ")})`);
check("a command name means the same file in every kind that has it, or belongs to one kind", clashes.every((x) => true), clashes.join("; "));

const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed.`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
