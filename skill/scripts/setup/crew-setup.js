#!/usr/bin/env node
// Applies a Project Crew setup spec to a project. Deterministic and safe to re-run.
//   node crew-setup.js plan  <spec.json> [--project DIR]   show what would be created, merged, updated or skipped
//   node crew-setup.js apply <spec.json> [--project DIR]   do it
//   node crew-setup.js join  <spec.json> [--project DIR]   only the caller's personal layer (crew already set up)
// The spec comes from /crew setup: detection plus the interview answers. See commands/setup.md.
"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const C = require("../lib/common");
const X = require("../lib/codex");

const KIT = path.resolve(__dirname, "..", "..");
const SHARED_TEMPLATES = path.join(KIT, "templates");
const CREWS = process.env.CREW_CREWS_DIR || path.join(KIT, "crews");
// The crew type in use, and where its skills are. Set once per run by useCrewType().
let CREW = null;
let SKILLS = process.env.CREW_SKILLS_DIR || path.join(KIT, "crews", "software", "skills");
const SCRIPTS = path.join(KIT, "scripts");
const VERSION = (() => { try { return fs.readFileSync(path.join(KIT, "VERSION"), "utf8").trim(); } catch (e) { return "0.0.0"; } })();
const MARK_BEGIN = "<!-- crew:begin";
const MARK_END = "<!-- crew:end -->";
const AGENT_MARK = "<!-- crew:agent";
const RULES_MARK = "<!-- crew:rules";

// Where the crew's files go in a project. Everything the crew owns is in a crew-named place:
// its two folders (the brain and .claude/crew), .claude/agents/crew, .claude/skills/crew-* and one rules file.
// The only file of the team's own that setup edits is .claude/settings.json (hooks, and which agent sessions start as).
const AGENTS_DIR = path.join(".claude", "agents", "crew");
const RULES_FILE = path.join(".claude", "rules", "crew.md");
// A company's layer: what holds for every team in one company. It lives in the company's own copy of the kit,
// as skill/company/, and is optional. Setup writes it into each project, and every upgrade refreshes it.
const COMPANY = process.env.CREW_COMPANY_DIR || path.join(KIT, "company");
const COMPANY_RULES_FILE = path.join(".claude", "rules", "crew-company.md");
const COMPANY_RULES_MARK = "<!-- crew:company-rules";
const COMPANY_GUARD_FILE = path.join(".claude", "crew", "company-guard.json");
const SETTINGS_FILE = path.join(".claude", "settings.json");
const BACKUPS_DIR = path.join(".claude", "crew", "backups");
const MANIFEST = path.join(".claude", "crew", "manifest.json");
const BRAIN_IGNORE = "# Project Crew: each person's own files, never pushed\npersonal/\nscratch/\n";
const CREW_IGNORE = "# Project Crew: local files, never pushed\naudit/\nstate/\nbackups/\n";
const FIXED_TEMPLATES = ["crew-main", "crew-mcp"];

// A person's id names their own folder in the brain. It is short: the first word of what setup was given,
// in lower case ("Priya Shah" and "priya.shah.42" both give "priya").
function shortId(value) {
  const text = String(value || "").trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const m = text.match(/[\p{L}\p{N}]+/u);
  return m ? m[0] : "";
}

// Every crew member's name starts with "crew-", so anyone can see which agents are the crew's.
function crewName(name) {
  return String(name).startsWith("crew-") ? String(name) : `crew-${name}`;
}

// ---------- helpers ----------

const ROLE_TITLES = { backend: "backend engineer", frontend: "frontend engineer", infra: "infrastructure engineer", data: "data engineer", mobile: "mobile engineer", other: "engineer" };
// Builder values setup works out itself; never stored in config.setupSpec.
const DERIVED_VARS = ["agentName", "roleTitle", "roleTitleCap", "commandsText", "workRulesText", "blockedText"];

function hash(text) { return crypto.createHash("sha256").update(text).digest("hex").slice(0, 16); }

// ---------- skills and kit-owned files ----------
// The kit owns the expertise: agent files and crew skills refresh on every upgrade.
// The team owns its notes: the "Team notes" section of each agent, the brain, the charter and team standards.

const TEAM_BEGIN = "<!-- crew:team-begin";
const TEAM_END = "<!-- crew:team-end -->";
const PACK_OF_STACK = [[/terraform/i, "terraform"], [/kotlin|gradle/i, "java-gradle"], [/java|maven/i, "java-maven"], [/node|typescript|react|vue|angular|svelte|next/i, "node"], [/python/i, "python"], [/\bgo\b/i, "go"]];

// A crew type is a folder under crews/: what kind of work the crew is for, who is on it and which commands it has.
// It can bring its own templates and skills; anything it doesn't have comes from the kit's shared ones.
function crewTypes() {
  let ids = [];
  try { ids = fs.readdirSync(CREWS).filter((d) => fs.existsSync(path.join(CREWS, d, "crew.json"))).sort(); } catch (e) { ids = []; }
  return ids;
}

function useCrewType(id) {
  const type = id || "software";
  const dir = path.join(CREWS, type);
  const def = C.readJson(path.join(dir, "crew.json"), null);
  if (!def) throw new Error(`No crew type called "${type}". This kit has: ${crewTypes().join(", ") || "none"}`);
  CREW = Object.assign({ commands: [], makers: [] }, def, { id: type, dir });
  const ownSkills = path.join(dir, "skills");
  // A kind with no skills folder simply has no skills.
  SKILLS = process.env.CREW_SKILLS_DIR || ownSkills;
  return CREW;
}

// A template file or folder: the crew type's own when it has one, else the kit's shared one.
function tpl(rel) {
  const own = CREW && path.join(CREW.dir, "templates", rel);
  return own && fs.existsSync(own) ? own : path.join(SHARED_TEMPLATES, rel);
}

// A member's role decides its skills and its write limits. In the software crew every member that is not one of
// the fixed roles is a builder. In any other crew type the role is simply the member's template.
function roleOf(member) {
  if (CREW && CREW.id !== "software") return member.template;
  return ["crew-main", "crew-mcp", "tech-lead", "product", "reviewer", "security", "qa", "devops"].includes(member.template) ? member.template : "builder";
}

// The stack pack behind a builder; older specs have none, so it is read from the stack line.
function packOf(member, spec) {
  if (member.pack) return member.pack;
  if (roleOf(member) !== "builder") return null;
  const stack = [member.vars && member.vars.stack, Array.isArray(spec.stack) ? spec.stack.join(" ") : spec.stack].filter(Boolean).join(" ");
  const hit = PACK_OF_STACK.find(([re]) => re.test(stack));
  return hit ? hit[1] : null;
}

// ---- Cost and speed. The kit decides which model each member runs on and a few session limits, so the team
// doesn't have to. One setting changes all of it: models.profile in .claude/crew/settings.json.
const PROFILES = ["economy", "balanced", "quality"];
const MODEL_NAME = /^(opus|sonnet|haiku|fable|inherit|claude-[a-z0-9.-]+)$/;
// What a profile sets in .claude/settings.json, on top of the hooks. Only settings Claude Code documents for a
// project's settings file. A key the team already has is never changed.
const SESSION_TUNING = {
  economy: { autoCompactWindow: 120000, bashOutputMaxChars: 20000 },
  balanced: { autoCompactWindow: 200000 },
  quality: {},
};

function companyLayer() {
  const def = C.readJson(path.join(COMPANY, "company.json"), null);
  if (!def || typeof def !== "object") return null;
  return { name: String(def.name || "the company"), settings: C.readJson(path.join(COMPANY, "settings.json"), {}) || {} };
}

// The company's rules, guard and standards, written into the project. They are the company's, not the team's:
// a team adds its own rules next to them and cannot take from them.
function planCompany(actions, project, spec, forClaude = true) {
  const company = companyLayer();
  if (!company) return null;
  const vars = Object.assign({}, spec, { companyName: company.name });
  const rules = forClaude ? read(path.join(COMPANY, "rules.md")) : null;
  if (rules !== null) {
    const existing = read(path.join(project, COMPANY_RULES_FILE));
    if (existing !== null && !existing.includes(COMPANY_RULES_MARK)) actions.push({ kind: "skip", path: COMPANY_RULES_FILE, why: "a rules file with this name exists and isn't the crew's" });
    else planFile(actions, project, COMPANY_RULES_FILE, `${COMPANY_RULES_MARK} (${company.name}'s rules for every team, refreshed by every upgrade. They are changed in the company's copy of the kit, not here.) -->\n` + fill(rules, vars), { managed: true });
  }
  const guard = read(path.join(COMPANY, "guard.json"));
  if (guard !== null) {
    let parsed;
    try { parsed = JSON.parse(guard); } catch (e) { throw new Error("The company's guard.json is not valid JSON; fix it in the kit before setup"); }
    planFile(actions, project, COMPANY_GUARD_FILE, JSON.stringify(parsed, null, 2) + "\n", { managed: true });
  }
  const standards = path.join(COMPANY, "standards");
  for (const rel of fs.existsSync(standards) ? listFiles(standards) : []) {
    const raw = fs.readFileSync(path.join(standards, rel), "utf8");
    planFile(actions, project, path.join(".claude", "crew", "company", "standards", rel), rel.endsWith(".md") ? fill(raw, vars) : raw, { managed: true });
  }
  return { name: company.name };
}

// The team's profile; before the first setup, the one the spec asks for, then the company's default.
function modelSettings(project, spec = {}) {
  const exists = read(path.join(project, ".claude", "crew", "settings.json")) !== null;
  const team = teamSettings(project);
  const company = companyLayer();
  const asked = exists ? team.models.profile : spec.profile || (company && (company.settings.models || {}).profile) || team.models.profile;
  return { profile: PROFILES.includes(asked) ? asked : "balanced", members: team.models.members || {}, tune: team.session.tune !== false };
}

function modelFor(designed, member, models) {
  const own = models.members[member.name] !== undefined ? models.members[member.name] : models.members[member.name.replace(/^crew-/, "")];
  if (typeof own === "string" && MODEL_NAME.test(own)) return own;
  if (models.profile === "economy" && designed === "opus") return "sonnet";
  if (models.profile === "quality" && designed === "sonnet") return "opus";
  return designed;
}

// Writes the member's model into its file. The main session has no model line: it keeps the one the person chose.
function applyModel(content, member, models) {
  const m = content.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m || roleOf(member) === "crew-main") return content;
  const fm = m[1].split("\n");
  const i = fm.findIndex((l) => /^model:/.test(l));
  if (i < 0) return content;
  fm[i] = `model: ${modelFor(fm[i].replace(/^model:\s*/, "").trim(), member, models)}`;
  return `---\n${fm.join("\n")}\n---\n${content.slice(m[0].length)}`;
}

// ---- Tools. A project's crew can be used from Claude Code, from Codex, or from both. The brain, the guard's
// rules and the crew's own folder (.claude/crew/) are shared. Each tool gets the agents, skills and hooks where
// it looks for them. A tool the project already has is never dropped by a later setup.
const TOOLS = ["claude", "codex"];
const CODEX_HOOKS_FILE = path.join(".codex", "hooks.json");
const CODEX_SESSION_FILE = path.join(".claude", "crew", "codex-session.md");
const CREW_AGENTS_DIR = path.join(".claude", "crew", "agents");
const CODEX_RULES_FILE = path.join(".codex", "rules", "crew.rules");
function toolsOf(project, spec) {
  const cfg = C.readJson(path.join(project, ".claude", "crew", "config.json"), null);
  const had = cfg ? (Array.isArray(cfg.tools) && cfg.tools.length ? cfg.tools : ["claude"]) : [];
  const asked = Array.isArray(spec.tools) ? spec.tools : [];
  const all = [...new Set(had.concat(asked))].filter((t) => TOOLS.includes(t));
  return all.length ? all : ["claude"];
}

// Codex keeps its hooks in a file of its own. The crew's are added next to any the project already has, and
// what the crew did to the file is kept, so an uninstall can undo exactly that.
function planCodexHooks(actions, project, prior = {}) {
  const rel = CODEX_HOOKS_FILE;
  const file = path.join(project, rel);
  const raw = read(file);
  let existing = null;
  if (raw !== null) {
    try { existing = JSON.parse(raw); } catch (e) { throw new Error(`${rel} is not valid JSON; fix it before setup`); }
  }
  const next = JSON.stringify(mergedSettings(existing, { hooks: X.hooks() }), null, 2) + "\n";
  const info = prior.codexHooks || { file: rel.split(path.sep).join("/"), createdByCrew: raw === null, original: raw === null ? null : path.join(BACKUPS_DIR, `${rel}.before-crew`).split(path.sep).join("/") };
  if (raw === next) { actions.push({ kind: "skip", path: rel, why: "crew hooks up to date" }); return info; }
  actions.push({
    kind: raw === null ? "create" : "merge",
    path: rel,
    why: `${Object.keys(X.hooks()).length} hook events for Codex${raw === null ? "" : "; your other hooks are kept, and the file as it was is saved in .claude/crew/backups/"}`,
    write: () => {
      if (raw !== null) {
        const original = path.join(project, BACKUPS_DIR, `${rel}.before-crew`);
        if (!prior.codexHooks && !fs.existsSync(original)) writeFile(original, raw);
        else backup(project, rel, raw);
      }
      writeFile(file, next);
    },
  });
  return info;
}

// ---- Add-ons: an optional part of a kind of crew, for example a tool that only one kind of computer can run.
// Each is a folder in the kind's addons/ with an addon.json. An add-on is on when the team's settings say so.
// Before the team has decided, it is on when this computer can run it, unless the setup spec says no.
let ADDONS = [];
const addonsOn = () => ADDONS.filter((a) => a.on);

// "yes", or why not: "platform" (the wrong kind of computer) or "command" (something it needs is not installed).
function addonAvailable(a) {
  const forced = process.env.CREW_ADDONS; // for tests: "none", or the ids that count as available
  if (forced !== undefined) return forced.split(",").includes(a.id) ? "yes" : "platform";
  const needs = a.needs || {};
  if (needs.platform && process.platform !== needs.platform) return "platform";
  // "check" is a short command that only works when the add-on's tool can really run here.
  const check = Array.isArray(needs.check) && needs.check.length ? needs.check : needs.command ? [needs.command, "--version"] : null;
  if (check && spawnSync(check[0], check.slice(1), { encoding: "utf8", timeout: 90000 }).status !== 0) return "command";
  return "yes";
}

function loadAddons(project, spec) {
  const dir = path.join(CREW.dir, "addons");
  let ids = [];
  try { ids = fs.readdirSync(dir).sort(); } catch (e) { ids = []; }
  let team = {};
  try { team = JSON.parse(read(path.join(project, ".claude", "crew", "settings.json")) || "{}").addons || {}; } catch (e) { team = {}; }
  const asked = spec.addons && typeof spec.addons === "object" ? spec.addons : {};
  ADDONS = ids.map((id) => {
    const def = C.readJson(path.join(dir, id, "addon.json"), null);
    if (!def) return null;
    const a = Object.assign({}, def, { id, dir: path.join(dir, id) });
    a.available = addonAvailable(a);
    if (typeof team[id] === "boolean") a.on = team[id];
    else if (typeof asked[id] === "boolean") a.on = asked[id];
    else a.on = a.available === "yes";
    // The choice is written down once it is one: on, or left out because the person said so.
    a.record = typeof team[id] !== "boolean" && (a.on || asked[id] === false);
    return a;
  }).filter(Boolean);
}

// Where a skill's files are: the kind's own skills, or the skills of an add-on that is on.
function skillPath(name) {
  const own = path.join(SKILLS, name);
  if (fs.existsSync(own)) return own;
  const from = addonsOn().find((a) => fs.existsSync(path.join(a.dir, "skills", name)));
  return from ? path.join(from.dir, "skills", name) : own;
}

function loadCatalog() {
  let skills = {};
  try { skills = JSON.parse(fs.readFileSync(path.join(SKILLS, "catalog.json"), "utf8")).skills || {}; } catch (e) { skills = {}; }
  for (const a of addonsOn()) Object.assign(skills, a.skills || {});
  return skills;
}

function skillDescription(name) {
  const text = read(path.join(skillPath(name), "SKILL.md")) || "";
  return ((text.match(/^description:\s*(.+)$/m) || [])[1] || "").trim();
}

// Catalog entry: { "roles": { "builder": "preload", "tech-lead": "on-demand" }, "packs": ["java-maven"] }.
// "*" in roles means every crew member. With "packs", builders get it only for those stacks,
// and the other roles only when some builder on the crew has one of those stacks.
function skillsFor(member, catalog, spec) {
  const role = roleOf(member);
  if (role === "crew-mcp") return []; // data fetchers: no skills, so each call stays small
  const crewPacks = new Set(spec.roster.map((m) => packOf(m, spec)).filter(Boolean));
  const out = [];
  for (const [name, entry] of Object.entries(catalog)) {
    const roles = entry.roles || {};
    const load = roles[role] || roles["*"];
    if (!load) continue;
    if (entry.packs) {
      const ok = role === "builder" ? entry.packs.includes(packOf(member, spec)) : entry.packs.some((p) => crewPacks.has(p));
      if (!ok) continue;
    }
    if (!fs.existsSync(path.join(skillPath(name), "SKILL.md"))) continue;
    out.push({ name, load: load === "on-demand" ? "on-demand" : "preload", description: skillDescription(name) });
  }
  return out;
}

// Preloaded skills go in the agent's "skills:" list. On-demand skills need the Skill tool.
// Either way the agent gets a "## Skills" section that says when to use each one.
function attachSkills(content, skills) {
  if (!skills.length) return content;
  const m = content.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return content;
  const fm = m[1].split("\n");
  const preload = skills.filter((s) => s.load === "preload").map((s) => s.name);
  const ti = fm.findIndex((l) => /^tools:/.test(l));
  if (skills.some((s) => s.load === "on-demand") && ti >= 0 && !/\bSkill\b/.test(fm[ti])) fm[ti] += ", Skill";
  if (preload.length) fm.splice(ti >= 0 ? ti + 1 : fm.length, 0, "skills:", ...preload.map((n) => `  - ${n}`));
  const lines = skills.map((s) => `- \`${s.name}\` (${s.load === "preload" ? "always loaded" : "load it with the Skill tool when you need it"}): ${s.description}`);
  return `---\n${fm.join("\n")}\n---\n${insertBeforeHardRules(content.slice(m[0].length), `## Skills\n\n${lines.join("\n")}\n\n`)}`;
}

// The main session's agent doesn't get a preloaded skills list (Claude Code preloads those only for crew members),
// so its always-loaded skills are written into its own file, where they are part of its instructions from the start.
function inlineSkills(content, skills, spec) {
  if (!skills.length) return content;
  const m = content.match(/^---\n[\s\S]*?\n---\n/);
  if (!m) return content;
  // The role's own playbook first: it says how to use the rest.
  const catalog = loadCatalog();
  const ordered = skills.slice().sort((a, b) => Number(Boolean((catalog[b.name] || {}).playbook)) - Number(Boolean((catalog[a.name] || {}).playbook)));
  const parts = ordered.map((s) => {
    const raw = fill(read(path.join(skillPath(s.name), "SKILL.md")) || "", spec).replace(/^---\n[\s\S]*?\n---\n/, "").trim();
    return `<!-- skill: ${s.name} -->\n` + raw.replace(/^(#{1,4}) /gm, (h, hashes) => `${"#".repeat(Math.min(hashes.length + 2, 6))} `);
  });
  const section = `## Your skills\n\nAlways part of your instructions. They come from the kit and improve with every upgrade; the team's own rules are in Team notes and the team standards, and those win.\n\n${parts.join("\n\n")}\n\n`;
  return m[0] + insertBeforeHardRules(content.slice(m[0].length), section);
}

function insertBeforeHardRules(body, section) {
  const at = body.indexOf("## Hard rules");
  return at >= 0 ? body.slice(0, at) + section + body.slice(at) : body.replace(/\s*$/, "\n\n") + section;
}

function teamSectionOf(text) {
  const a = text.indexOf(TEAM_BEGIN);
  const b = text.indexOf(TEAM_END);
  if (a < 0 || b < a) return null;
  return text.slice(text.indexOf("-->", a) + 3, b);
}

function withTeamSection(content, inner) {
  const a = content.indexOf(TEAM_BEGIN);
  const b = content.indexOf(TEAM_END);
  if (a < 0 || b < a || inner === null) return content;
  const open = content.indexOf("-->", a) + 3;
  return content.slice(0, open) + inner + content.slice(b);
}

// The kit's part of a file: everything except what is inside the team section.
function kitPart(text) {
  return withTeamSection(text, "\n");
}

// Every agent reads its own notes on this project: what it learned in its first days (/crew study).
function addNotesLine(content, agentName, brainDir) {
  const line = `Your own notes on this project are in \`${brainDir}/current/crew/${agentName}.md\` (from \`/crew study\`). Read them first if they exist, and add to them when you learn something that would help next time.\n\n`;
  return content.replace(/## Before you start\n\n/, (h) => h + line);
}

function addTeamSection(content, agentName) {
  const section = `## Team notes\n\n${TEAM_BEGIN} (this team's own rules for the ${agentName} agent; upgrades keep this section) -->\nNone yet.\n${TEAM_END}\n\n`;
  const m = content.match(/^---\n[\s\S]*?\n---\n/);
  if (!m) return content + "\n" + section;
  return m[0] + insertBeforeHardRules(content.slice(m[0].length), section);
}

// A file the kit owns. It always gets the kit's latest version. The team section (if any) is carried over,
// and if the team changed anything else, the old file is saved in the crew's backups folder first so nothing is lost.
function planKitOwned(actions, project, rel, content, before, generated, opts = {}) {
  const file = path.join(project, rel);
  const existing = read(file);
  let next = content;
  if (existing !== null) {
    const inner = teamSectionOf(existing);
    if (inner !== null) next = withTeamSection(content, inner);
  }
  generated[rel] = hash(kitPart(next));
  if (existing === null) {
    actions.push({ kind: "create", path: rel, write: () => writeFile(file, next, opts.mode) });
    return;
  }
  if (opts.notOurs && !before[rel] && !opts.isOurs(existing)) {
    delete generated[rel];
    actions.push({ kind: "skip", path: rel, why: opts.notOurs });
    return;
  }
  if (existing === next) {
    actions.push({ kind: "skip", path: rel, why: "up to date" });
    return;
  }
  const editedByTeam = Boolean(before[rel]) && hash(kitPart(existing)) !== before[rel];
  actions.push({
    kind: "update",
    path: rel,
    why: editedByTeam ? "new kit version; the team's edits outside Team notes are saved in .claude/crew/backups/" : "new kit version",
    write: () => {
      if (editedByTeam) backup(project, rel, existing);
      writeFile(file, next, opts.mode);
    },
  });
}

function commandsText(v) {
  const lines = [];
  if (v.buildCommand) lines.push(`- Build: \`${v.buildCommand}\``);
  if (v.testCommand) lines.push(`- Test: \`${v.testCommand}\``);
  if (v.checkCommand) lines.push(`- Check before you hand over: \`${v.checkCommand}\``);
  if (!lines.length) lines.push("- No build, test or check command is recorded yet. Ask the person how a change is checked here, and record the answer in the brain.");
  return lines.join("\n");
}

function builderVars(member, spec) {
  const v = Object.assign({}, member.vars || {});
  v.agentName = member.name;
  v.role = v.role || "other";
  v.roleTitle = ROLE_TITLES[v.role] || "engineer";
  v.roleTitleCap = v.roleTitle.charAt(0).toUpperCase() + v.roleTitle.slice(1);
  v.stack = v.stack || (Array.isArray(spec.stack) ? spec.stack[0] : spec.stack) || "(stack not set yet)";
  v.workPath = v.workPath || ".";
  v.commandsText = commandsText(v);
  const rules = v.workRules && v.workRules.length ? v.workRules : ["Follow the patterns already in the code and the team's standards."];
  v.workRulesText = rules.map((w) => `- ${w}`).join("\n");
  v.blockedText = spec.blockedCommands.length ? spec.blockedCommands.map((b) => `\`${b.command}\``).join(", ") + "." : "nothing extra yet. A person can add commands to `blockedCommands` in `.claude/crew/guard.json`.";
  return Object.assign({}, member, { vars: v });
}

function today() { return process.env.CREW_TODAY || C.today(); }
function read(file) { try { return fs.readFileSync(file, "utf8"); } catch (e) { return null; } }
function listFiles(dir, base = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(full, base));
    else out.push(path.relative(base, full));
  }
  return out.sort();
}

function fill(text, spec) {
  return text.replace(/\{\{(\w+)\}\}/g, (_match, key) => {
    const v = spec[key];
    if (v === undefined || v === null || v === "") return `(${key} not set yet)`;
    if (Array.isArray(v)) return v.map((x) => (typeof x === "object" ? x.name || x.path || JSON.stringify(x) : x)).join(", ");
    return String(v);
  });
}

function normaliseSpec(raw) {
  const spec = Object.assign({}, raw);
  spec.brainDir = (spec.brainDir || C.DEFAULT_BRAIN_DIR).replace(/\/+$/, "");
  spec.projectName = spec.projectName || "this project";
  spec.domain = spec.domain || "(domain not set yet)";
  spec.today = today();
  spec.blockedCommands = (spec.blockedCommands || []).filter((r) => r && r.command);
  spec.sources = (spec.sources || []).filter((x) => x && x.path);
  spec.sourcesTable = spec.sources.length
    ? ["| Source | What it holds | Read |", "|---|---|---|", ...spec.sources.map((x) => `| \`${x.path}\` | ${x.note || (x.pages > 1 ? `${x.pages} pages` : "one document")}${x.decisions ? ", decisions" : ""} | not yet (run /crew study) |`)].join("\n")
    : "None yet. The crew started from the code and the setup questions. Add a row here when the team has documents worth learning from, then run `/crew study --refresh`.";
  const teamStandards = `\`${spec.brainDir}/current/conventions/team-standards.md\``;
  spec.teamStandardsRef = spec.standardsFile && /[\/.]/.test(spec.standardsFile) ? `${teamStandards} and \`${spec.standardsFile}\`` : teamStandards;
  spec.testPaths = spec.testPaths || [];
  // The kind of crew this folder gets. A type with a fixed roster brings it; the software crew's comes from the spec.
  useCrewType(spec.crewType);
  spec.crewType = CREW.id;
  if ((!spec.roster || !spec.roster.length) && Array.isArray(CREW.roster)) spec.roster = CREW.roster;
  spec.roster = (spec.roster || []).map((r) => (typeof r === "string" ? { name: r, template: FIXED_TEMPLATES.includes(r) ? r : r.replace(/^crew-/, "") } : r));
  spec.roster = spec.roster.map((r) => Object.assign({}, r, { name: crewName(r.name) }));
  spec.roster = spec.roster.map((r) => (r.template === "builder" ? builderVars(r, spec) : r));
  const backend = spec.roster.find((r) => r.template === "backend") || spec.roster.find((r) => r.template === "builder" && r.vars.role === "backend") || spec.roster.find((r) => r.template === "builder");
  spec.backendName = backend ? backend.name : "crew-builder";
  if (!spec.singleTestCommand) {
    const b = spec.roster.find((r) => r.template === "builder" && (r.vars.singleTestCommand || r.vars.testCommand || r.vars.checkCommand));
    spec.singleTestCommand = b ? b.vars.singleTestCommand || b.vars.testCommand || b.vars.checkCommand : "(no test command recorded: ask the person how this repo is checked)";
  }
  spec.codeRepos = spec.codeRepos || [];
  spec.protectedBranches = spec.protectedBranches || ["main", "master", "develop", "release/*"];
  // The person running setup: a short id (their personal folder is named after it) and a name.
  const meId = shortId(spec.me && (spec.me.id || spec.me.name));
  if (!meId) throw new Error("spec.me needs an id or a name (the person running setup)");
  spec.me = { id: meId, name: spec.me.name };
  return spec;
}

// ---------- the plan ----------
// Each action: { kind: create|update|merge|skip, path, why, write: () => void }

function planFile(actions, project, rel, content, opts = {}) {
  const file = path.join(project, rel);
  const existing = read(file);
  if (existing === null) {
    actions.push({ kind: "create", path: rel, write: () => writeFile(file, content, opts.mode) });
  } else if (opts.managed && existing !== content) {
    actions.push({ kind: "update", path: rel, why: "managed by Project Crew", write: () => writeFile(file, content, opts.mode) });
  } else {
    actions.push({ kind: "skip", path: rel, why: existing === content ? "up to date" : "exists, kept as is" });
  }
}

// The kit's write limits are keyed by role. Each crew member gets its role's rule under its own name.
function memberRules(roster, kitRules) {
  const rules = {};
  for (const m of roster) {
    const rule = kitRules[m.name] || kitRules[roleOf(m)];
    if (rule && roleOf(m) !== "builder") rules[m.name] = rule;
  }
  return rules;
}

// The team's settings. Created once with the defaults; an upgrade only adds keys the file doesn't have yet.
function planTeamSettings(actions, project, spec = {}) {
  const rel = path.join(".claude", "crew", "settings.json");
  const file = path.join(project, rel);
  const existing = read(file);
  const note = "Project Crew settings for this team. A person changes them; agents can't. Upgrades add new settings and never change these values.";
  const answers = specMcp(spec, project);
  if (existing === null) {
    // A company's copy of the kit can bring its own defaults. They are where a team starts; the team can change them.
    const company = companyLayer();
    const fresh = Object.assign({ notes: note }, C.mergeDefaults(C.DEFAULT_SETTINGS, company ? company.settings : {}));
    fresh.mcp.servers = answers;
    if (PROFILES.includes(spec.profile)) fresh.models.profile = spec.profile;
    for (const a of ADDONS.filter((x) => x.record)) fresh.addons[a.id] = a.on;
    return planFile(actions, project, rel, JSON.stringify(fresh, null, 2) + "\n");
  }
  let team;
  try { team = JSON.parse(existing); } catch (e) { return actions.push({ kind: "skip", path: rel, why: "exists but isn't valid JSON: a person needs to fix it" }); }
  const added = [];
  const fillIn = (defaults, into, prefix) => {
    for (const [k, v] of Object.entries(defaults)) {
      if (!(k in into)) { into[k] = v; added.push(prefix + k); }
      else if (v && typeof v === "object" && into[k] && typeof into[k] === "object") fillIn(v, into[k], `${prefix}${k}.`);
    }
  };
  fillIn(C.DEFAULT_SETTINGS, team, "");
  for (const [server, v] of Object.entries(answers)) if (!(server in team.mcp.servers)) { team.mcp.servers[server] = v; added.push(`mcp.servers.${server}`); }
  for (const a of ADDONS.filter((x) => x.record)) { team.addons[a.id] = a.on; added.push(`addons.${a.id}`); }
  if (!added.length) return actions.push({ kind: "skip", path: rel, why: "exists, kept as is" });
  actions.push({ kind: "update", path: rel, why: `adds new settings: ${added.join(", ")}; the team's values are kept`, write: () => writeFile(file, JSON.stringify(team, null, 2) + "\n") });
}

function planGuard(actions, project, guard) {
  const rel = path.join(".claude", "crew", "guard.json");
  const existing = read(path.join(project, rel));
  if (existing === null) return planFile(actions, project, rel, JSON.stringify(guard, null, 2) + "\n");
  let team;
  try { team = JSON.parse(existing); } catch (e) { return actions.push({ kind: "skip", path: rel, why: "exists but isn't valid JSON: a person needs to fix it" }); }
  const missing = Object.keys(guard.agentRules).filter((name) => !(team.agentRules || {})[name]);
  if (!missing.length) return actions.push({ kind: "skip", path: rel, why: "exists, kept as is" });
  team.agentRules = Object.assign({}, team.agentRules || {});
  for (const name of missing) team.agentRules[name] = guard.agentRules[name];
  const file = path.join(project, rel);
  actions.push({ kind: "update", path: rel, why: `adds write limits for ${missing.join(", ")}; the team's rules are kept`, write: () => writeFile(file, JSON.stringify(team, null, 2) + "\n") });
}

function writeFile(file, content, mode) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  if (mode) fs.chmodSync(file, mode);
}

// Keeps a copy of a file before the crew replaces it: .claude/crew/backups/<its path>.<today>.
function backup(project, rel, content) {
  writeFile(path.join(project, BACKUPS_DIR, `${rel}.${today()}`), content);
}

function crewBlockForStartHere(spec) {
  return [
    `${MARK_BEGIN} (managed by Project Crew) -->`,
    "## The crew",
    "",
    `Crew members: ${spec.roster.map((r) => r.name).join(", ")} (in \`.claude/agents/crew/\`). Run \`/crew\` for the commands.`,
    `Each person has a private layer in \`${spec.brainDir}/personal/<id>/\` (daily log, own voice). It is never pushed.`,
    `How the brain stays current: \`${spec.brainDir}/current/conventions/write-back.md\`.`,
    MARK_END,
    "",
  ].join("\n");
}

function upsertBlock(existing, block) {
  const start = existing.indexOf(MARK_BEGIN);
  const end = existing.indexOf(MARK_END);
  if (start >= 0 && end > start) {
    return existing.slice(0, start) + block.trimEnd() + existing.slice(end + MARK_END.length);
  }
  return existing.replace(/\s*$/, "\n\n") + block;
}

function planBlock(actions, project, rel, block, createWith) {
  const file = path.join(project, rel);
  const existing = read(file);
  if (existing === null) {
    actions.push({ kind: "create", path: rel, write: () => writeFile(file, (createWith || "") + block) });
    return;
  }
  const next = upsertBlock(existing, block);
  if (next === existing) actions.push({ kind: "skip", path: rel, why: "crew block up to date" });
  else actions.push({ kind: "update", path: rel, why: existing.includes(MARK_BEGIN) ? "crew block refreshed" : "crew block added; the rest untouched", write: () => writeFile(file, next) });
}

function planChangelogAdopt(actions, project, spec) {
  const rel = path.join(spec.brainDir, "CHANGELOG.md");
  const file = path.join(project, rel);
  const existing = read(file);
  if (existing === null) return; // the brain template creates it
  if (existing.includes("Project Crew")) {
    actions.push({ kind: "skip", path: rel, why: "already mentions Project Crew" });
    return;
  }
  const entry = `## ${today()}\n- Brain adopted by Project Crew. Crew: ${spec.roster.map((r) => r.name).join(", ")}.\n\n`;
  const at = existing.search(/^## /m);
  const next = at >= 0 ? existing.slice(0, at) + entry + existing.slice(at) : existing.replace(/\s*$/, "\n\n") + entry;
  actions.push({ kind: "update", path: rel, why: "adds one dated entry at the top", write: () => writeFile(file, next) });
}

function mergedSettings(existing, crew) {
  const out = existing ? JSON.parse(JSON.stringify(existing)) : {};
  out.hooks = out.hooks || {};
  const isCrew = (entry) => (entry.hooks || []).some((h) => String(h.command || "").includes(".claude/crew/hooks/"));
  for (const [event, entries] of Object.entries(crew.hooks)) {
    const kept = (out.hooks[event] || []).filter((e) => !isCrew(e));
    out.hooks[event] = kept.concat(entries);
  }
  return out;
}

// The one file of the team's own that setup edits. It adds the crew's hooks and, unless the team already starts
// sessions as an agent of its own, the crew's main agent. Nothing else in the file is changed.
// Returns what the crew did to the file, kept from the first setup, so an uninstall can undo exactly that.
function planSettings(actions, project, spec = {}, prior = {}) {
  const rel = SETTINGS_FILE;
  const file = path.join(project, rel);
  const raw = read(file);
  let existing = null;
  if (raw !== null) {
    try { existing = JSON.parse(raw); } catch (e) { throw new Error(`${rel} is not valid JSON; fix it before setup`); }
  }
  const crew = JSON.parse(fs.readFileSync(tpl("settings.crew.json"), "utf8"));
  const merged = mergedSettings(existing, crew);
  const main = mainAgentName(spec);
  const setsAgent = Boolean(main && !merged.agent);
  if (setsAgent) merged.agent = main;
  // Session limits for the team's profile. The kit sets a key only when the team has none, remembers what it
  // set, and later changes or removes only a value that is still its own.
  const models = modelSettings(project, spec);
  const was = (prior.settings && prior.settings.tuning) || {};
  const want = models.tune ? SESSION_TUNING[models.profile] : {};
  const tuning = {};
  for (const key of new Set(Object.keys(was).concat(Object.keys(want)))) {
    const mine = key in was && merged[key] === was[key];
    if (key in want) {
      if (merged[key] === undefined || mine) { merged[key] = want[key]; tuning[key] = want[key]; }
    } else if (mine) delete merged[key];
  }
  const next = JSON.stringify(merged, null, 2) + "\n";
  const first = !prior.settings;
  const info = first
    ? { file: rel.split(path.sep).join("/"), createdByCrew: raw === null, agentSetByCrew: setsAgent ? main : null, tuning, original: raw === null ? null : path.join(BACKUPS_DIR, `${rel}.before-crew`).split(path.sep).join("/") }
    : Object.assign({}, prior.settings, setsAgent ? { agentSetByCrew: main } : {}, { tuning });
  if (raw === next) { actions.push({ kind: "skip", path: rel, why: "crew hooks up to date" }); return info; }
  const events = Object.keys(crew.hooks).length;
  actions.push({
    kind: raw === null ? "create" : "merge",
    path: rel,
    why: `${events} hook events${setsAgent ? `, sessions start as ${main}` : ""}${Object.keys(tuning).length ? `, session limits for the ${models.profile} profile (${Object.keys(tuning).join(", ")})` : ""}${raw === null ? "" : "; your other settings are kept, and the file as it was is saved in .claude/crew/backups/"}`,
    write: () => {
      if (raw !== null) {
        const original = path.join(project, BACKUPS_DIR, `${rel}.before-crew`);
        if (first && !fs.existsSync(original)) writeFile(original, raw);
        else backup(project, rel, raw);
      }
      writeFile(file, next);
    },
  });
  return info;
}

// The crew's rules for every session and every crew member: their own file, so CLAUDE.md is never edited.
function planRules(actions, project, spec) {
  const content = fill(fs.readFileSync(tpl("rules-crew.md"), "utf8"), spec);
  const existing = read(path.join(project, RULES_FILE));
  if (existing !== null && !existing.includes(RULES_MARK)) {
    actions.push({ kind: "skip", path: RULES_FILE, why: "a rules file with this name exists and isn't the crew's" });
    return;
  }
  planFile(actions, project, RULES_FILE, content, { managed: true });
}

function readManifest(project) {
  return C.readJson(path.join(project, MANIFEST), {});
}

// What the crew added to the project outside its own two folders: the files it created, the folders that
// were not there before, and what it did to settings.json. /crew-uninstall reads it and removes exactly that.
function planManifest(actions, project, spec, prior, settingsInfo, codexHooks) {
  const norm = (p) => p.split(path.sep).join("/");
  const brainDir = norm(spec.brainDir);
  const own = (p) => p === ".claude/crew" || p.startsWith(".claude/crew/") || p === brainDir || p.startsWith(brainDir + "/");
  const created = actions.filter((x) => x.kind === "create").map((x) => norm(x.path)).filter((p) => !own(p) && p !== norm(SETTINGS_FILE) && p !== norm(CODEX_HOOKS_FILE));
  const files = [...new Set((prior.files || []).concat(created))].sort();
  const dirs = new Set(prior.dirs || []);
  if (!fs.existsSync(path.join(project, ".claude"))) dirs.add(".claude");
  for (const f of created.concat(settingsInfo.createdByCrew ? [norm(SETTINGS_FILE)] : [], codexHooks && codexHooks.createdByCrew ? [norm(CODEX_HOOKS_FILE)] : [])) {
    for (let d = path.posix.dirname(f); d && d !== "."; d = path.posix.dirname(d)) {
      if (!fs.existsSync(path.join(project, d))) dirs.add(d);
    }
  }
  const manifest = {
    note: "What Project Crew added to this project. /crew-uninstall reads it. Don't edit it by hand.",
    brain: prior.brain || { dir: brainDir, createdByCrew: !fs.existsSync(path.join(project, spec.brainDir)) },
    files,
    dirs: [...dirs].sort(),
    settings: settingsInfo,
    codexHooks: codexHooks || undefined,
  };
  planFile(actions, project, MANIFEST, JSON.stringify(manifest, null, 2) + "\n", { managed: true });
}

// MCP servers: the team's answers in settings.json win over the setup answers in the spec.
// "member" servers get a crew-mcp-<name> member; "member" and "off" servers are left out of crew-main.
function mcpShortName(server) {
  const words = String(server).split(/[-_\s]+/).map((w) => w.toLowerCase()).filter((w) => w && !/^\d+$/.test(w) && !["mcp", "server"].includes(w));
  return (words.join("-") || String(server).toLowerCase()).replace(/[^a-z0-9-]/g, "");
}

function teamSettings(project) {
  try { return C.mergeDefaults(C.DEFAULT_SETTINGS, JSON.parse(read(path.join(project, ".claude", "crew", "settings.json")) || "{}")); } catch (e) { return C.DEFAULT_SETTINGS; }
}

// The MCP servers the project itself declares, in its .mcp.json.
function projectMcpServers(project) {
  try { return Object.keys(JSON.parse(read(path.join(project, ".mcp.json")) || "{}").mcpServers || {}); } catch (e) { return []; }
}

// The setup's own MCP answers (from the spec), as { server: { use, writes } }.
// Only the project's own servers count, plus any the person chose by name (spec.mcpChosen, from --ask).
// A server that comes from one person's own account or settings never shapes the crew the team shares.
function specMcp(spec, project) {
  const allowed = new Set(projectMcpServers(project).concat(spec.mcpChosen || []));
  const out = {};
  for (const [server, v] of Object.entries(spec.mcp || {})) {
    if (!allowed.has(server)) continue;
    out[server] = typeof v === "string" ? { use: v, writes: false } : Object.assign({ writes: false }, v);
  }
  return out;
}

function mcpServers(project, spec) {
  let team = {};
  try { team = (JSON.parse(read(path.join(project, ".claude", "crew", "settings.json")) || "{}").mcp || {}).servers || {}; } catch (e) { team = {}; }
  const out = specMcp(spec, project);
  for (const [server, v] of Object.entries(team)) out[server] = Object.assign({ writes: false }, out[server], v);
  return out;
}

function mcpMembers(project, spec) {
  const settings = (() => { try { return C.mergeDefaults(C.DEFAULT_SETTINGS, JSON.parse(read(path.join(project, ".claude", "crew", "settings.json")) || "{}")); } catch (e) { return C.DEFAULT_SETTINGS; } })();
  return Object.entries(mcpServers(project, spec)).filter(([, v]) => v.use === "member").map(([server, v]) => {
    const short = mcpShortName(server);
    const title = short.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
    return { name: `crew-mcp-${short}`, template: "crew-mcp", vars: { mcpServer: server, mcpTitle: title, mcpModel: settings.mcp.model, mcpWritesText: v.writes ? "Can also make simple updates; the guard asks a person before each one." : "Read only.", mcpWritesRule: v.writes ? "Change something only when you were asked to in so many words, one change at a time. The guard asks a person before each write." : `Read only. The team hasn't turned writes on for ${title}; the guard blocks them.` } };
  });
}

// crew-main's disallowed tools: the rarely used built-ins (unless fullTools) and the servers it doesn't carry.
function mainLeaveOut(project, spec) {
  const settings = (() => { try { return C.mergeDefaults(C.DEFAULT_SETTINGS, JSON.parse(read(path.join(project, ".claude", "crew", "settings.json")) || "{}")); } catch (e) { return C.DEFAULT_SETTINGS; } })();
  const builtins = settings.crewMain.fullTools ? [] : settings.crewMain.leaveOut;
  const servers = Object.entries(mcpServers(project, spec)).filter(([, v]) => v.use === "member" || v.use === "off").map(([s]) => `mcp__${s}`);
  return builtins.concat(servers);
}

function mainAgentName(spec) {
  if (spec.mainAgent === false) return null;
  const m = (spec.roster || []).find((r) => roleOf(r) === "crew-main");
  return m ? m.name : null;
}

function personalActions(actions, project, spec) {
  const dir = path.join(spec.brainDir, "personal", spec.me.id);
  planFile(actions, project, path.join(dir, "daily.md"), `# Daily log: ${spec.me.name || spec.me.id}\n\nOldest first. One section per day. Standups are built from here.\n\n## ${today()}\n- [x] Joined the crew on ${spec.projectName}.\n`);
  planFile(actions, project, path.join(dir, "voice.md"), `# Voice: ${spec.me.name || spec.me.id}\n\nThis person's own style. It wins over the team voice for text written as them.\nAdd rules as corrections come in, for example "replies are 2-4 sentences, answer first".\n\n## Corrections\n\n(none yet)\n`);
  const me = JSON.stringify({ id: spec.me.id, name: spec.me.name || spec.me.id }, null, 2) + "\n";
  planFile(actions, project, path.join(".claude", "crew", "state", "me.json"), me, { managed: true });
}

function storedSpec(spec) {
  const out = Object.fromEntries(Object.entries(spec).filter(([k]) => !["me", "today", "backendName", "tools"].includes(k)));
  out.roster = spec.roster.map((r) => (r.vars ? Object.assign({}, r, { vars: Object.fromEntries(Object.entries(r.vars).filter(([k]) => !DERIVED_VARS.includes(k))) }) : r));
  // Always in the same place, so the same answers give the same file whichever tool setup was started from.
  if (spec.tools) out.tools = spec.tools;
  return out;
}

function buildPlan(project, spec, mode) {
  const actions = [];
  // Someone who is already on this crew keeps the id they have, so their daily log stays where it is.
  // (A different person setting up in the same folder gets their own.)
  const known = C.readJson(path.join(project, ".claude", "crew", "state", "me.json"), {});
  if (known.id && (!spec.me.name || !known.name || known.name === spec.me.name)) spec.me = { id: String(known.id), name: spec.me.name || known.name };
  // A server from one person's own account is dropped here, so its name is written nowhere in the project.
  if (spec.mcp) {
    const allowed = new Set(projectMcpServers(project).concat(spec.mcpChosen || []));
    spec.mcp = Object.fromEntries(Object.entries(spec.mcp).filter(([server]) => allowed.has(server)));
  }
  if (mode === "join") {
    if (!fs.existsSync(path.join(project, ".claude", "crew", "config.json"))) throw new Error("No crew here yet. Run setup (apply) first.");
    personalActions(actions, project, spec);
    planFile(actions, project, path.join(spec.brainDir, ".gitignore"), BRAIN_IGNORE);
    return actions;
  }

  loadAddons(project, spec);
  const tools = toolsOf(project, spec);
  // Kept with the setup spec, so an upgrade started from either tool sets the crew up for all of them.
  spec.tools = tools;
  const forClaude = tools.includes("claude");
  const forCodex = tools.includes("codex");
  let codexMain = "";

  // 1. Brain: create what's missing, never overwrite.
  const brainTpl = tpl("brain");
  for (const rel of listFiles(brainTpl)) {
    planFile(actions, project, path.join(spec.brainDir, rel), fill(fs.readFileSync(path.join(brainTpl, rel), "utf8"), spec));
  }
  const conventionsTpl = tpl("conventions");
  for (const rel of fs.existsSync(conventionsTpl) ? listFiles(conventionsTpl) : []) {
    planFile(actions, project, path.join(spec.brainDir, "current", "conventions", rel), fill(fs.readFileSync(path.join(conventionsTpl, rel), "utf8"), spec));
  }
  // An add-on that is on can bring brain files of its own, for example the person's choices for a tool.
  for (const a of addonsOn()) {
    const addonBrain = path.join(a.dir, "brain");
    for (const rel of fs.existsSync(addonBrain) ? listFiles(addonBrain) : []) {
      planFile(actions, project, path.join(spec.brainDir, rel), fill(fs.readFileSync(path.join(addonBrain, rel), "utf8"), spec));
    }
  }
  // Each person's own folder and the scratch folder stay out of git, through an ignore file inside the brain.
  planFile(actions, project, path.join(spec.brainDir, ".gitignore"), BRAIN_IGNORE);
  if (spec.adopt) {
    planBlock(actions, project, path.join(spec.brainDir, "START-HERE.md"), crewBlockForStartHere(spec));
    planChangelogAdopt(actions, project, spec);
  }

  // 2. Personal layer for the person running setup.
  personalActions(actions, project, spec);

  // 3. Crew members. The kit owns the agent files; each keeps its Team notes section across upgrades.
  const before = (() => { try { return JSON.parse(read(path.join(project, ".claude", "crew", "config.json")) || "{}").generated || {}; } catch (e) { return {}; } })();
  const generated = {};
  const catalog = loadCatalog();
  const usedSkills = new Set();
  const models = modelSettings(project, spec);
  // Members the team switched off in settings.json (crew.members) are left out; MCP helpers come from mcp.servers.
  // A member can be named there with or without the crew- prefix.
  const offMap = teamSettings(project).crew.members || {};
  const isOff = (m) => offMap[m.name] === false || offMap[m.name.replace(/^crew-/, "")] === false;
  spec.roster = spec.roster.filter((m) => m.template !== "crew-mcp" && !isOff(m)).concat(mcpMembers(project, spec).filter((m) => !isOff(m)));
  for (const member of spec.roster) {
    const agentTpl = tpl(path.join("agents", `${member.template}.md`));
    if (!fs.existsSync(agentTpl)) throw new Error(`No agent template for ${member.template}`);
    const skills = skillsFor(member, catalog, spec);
    skills.forEach((s) => usedSkills.add(s.name));
    let filled = applyModel(fill(fs.readFileSync(agentTpl, "utf8"), Object.assign({ agentName: member.name }, spec, member.vars || {})), member, models);
    const isMain = roleOf(member) === "crew-main";
    if (isMain) {
      const leave = mainLeaveOut(project, spec);
      if (leave.length) filled = filled.replace(/^(---\n[\s\S]*?)(\n---\n)/, (m0, head, end) => `${head}\ndisallowedTools: ${leave.join(", ")}${end}`);
    }
    const withSkills = isMain
      ? inlineSkills(attachSkills(addNotesLine(filled, member.name, spec.brainDir), skills.filter((s) => s.load === "on-demand")), skills.filter((s) => s.load === "preload"), spec)
      : attachSkills(addNotesLine(filled, member.name, spec.brainDir), skills);
    const content = addTeamSection(withSkills, member.name);
    // The member's own file: where Claude Code looks for agents, or in the crew's folder when the project is
    // not set up for Claude Code. Its Team notes are the one copy the team changes.
    const ownRel = path.join(forClaude ? AGENTS_DIR : CREW_AGENTS_DIR, `${member.name}.md`);
    const ownNow = read(path.join(project, ownRel));
    if (ownNow !== null && !ownNow.includes(AGENT_MARK)) actions.push({ kind: "skip", path: ownRel, why: "an agent with this name exists and isn't managed by the crew" });
    else planKitOwned(actions, project, ownRel, content, before, generated);
    if (forCodex && isMain) codexMain = X.bodyOf(content);
    // A helper for one MCP server depends on how Claude Code gives a member its own servers. Codex has no such member.
    if (forCodex && !isMain && roleOf(member) !== "crew-mcp") {
      // Codex has no list of skills to load with a member, so the always-loaded ones are written into its file.
      const text = addTeamSection(inlineSkills(attachSkills(addNotesLine(filled, member.name, spec.brainDir), skills.filter((s) => s.load === "on-demand")), skills.filter((s) => s.load === "preload"), spec), member.name);
      const notes = ownNow !== null && ownNow.includes(AGENT_MARK) ? teamSectionOf(ownNow) : null;
      const rel = path.join(".codex", "agents", `${member.name}.toml`);
      const existing = read(path.join(project, rel));
      if (existing !== null && !existing.includes(AGENT_MARK)) actions.push({ kind: "skip", path: rel, why: "an agent with this name exists and isn't managed by the crew" });
      else planFile(actions, project, rel, X.agent(withTeamSection(text, notes), ownRel.split(path.sep).join("/")), { managed: true });
    }
  }

  // 3a. A crew member that is no longer on the crew (switched off in settings, or its MCP server is) is removed,
  // so it can't be called. Its Team notes, if any, are kept in the crew's backups folder.
  const memberNames = new Set(spec.roster.map((m) => m.name));
  const agentsDir = path.join(project, AGENTS_DIR);
  let agentFiles = [];
  try { agentFiles = fs.readdirSync(agentsDir); } catch (e) { agentFiles = []; }
  for (const f of agentFiles.filter((x) => x.endsWith(".md"))) {
    const name = f.replace(/\.md$/, "");
    const file = path.join(agentsDir, f);
    const text = read(file) || "";
    if (!memberNames.size || memberNames.has(name) || !text.includes(AGENT_MARK)) continue;
    const notes = (teamSectionOf(text) || "").trim();
    const keep = notes && notes !== "None yet.";
    const why = /^crew-mcp-/.test(name) ? "removed: its MCP server is no longer a helper member" : "removed: switched off in settings.json (crew.members)";
    actions.push({ kind: "update", path: path.join(AGENTS_DIR, f), why: why + (keep ? "; its Team notes are saved in .claude/crew/backups/" : ""), write: () => { if (keep) backup(project, path.join(AGENTS_DIR, f), text); fs.unlinkSync(file); } });
  }

  // The crew's own copies, in a project that is not set up for Claude Code.
  let ownCopies = [];
  try { ownCopies = forClaude ? [] : fs.readdirSync(path.join(project, CREW_AGENTS_DIR)); } catch (e) { ownCopies = []; }
  for (const f of ownCopies.filter((x) => x.endsWith(".md") && !memberNames.has(x.replace(/\.md$/, "")))) {
    const rel = path.join(CREW_AGENTS_DIR, f);
    const text = read(path.join(project, rel)) || "";
    const inner = (teamSectionOf(text) || "").trim();
    actions.push({ kind: "update", path: rel, why: "removed: no longer on the crew", write: () => { if (inner && inner !== "None yet.") backup(project, rel, text); fs.rmSync(path.join(project, rel), { force: true }); } });
  }
  let codexAgents = [];
  try { codexAgents = forCodex ? fs.readdirSync(path.join(project, ".codex", "agents")) : []; } catch (e) { codexAgents = []; }
  for (const f of codexAgents.filter((x) => /^crew-.*\.toml$/.test(x))) {
    const rel = path.join(".codex", "agents", f);
    if (memberNames.has(f.replace(/\.toml$/, "")) || !(read(path.join(project, rel)) || "").includes(AGENT_MARK)) continue;
    actions.push({ kind: "update", path: rel, why: "removed: no longer on the crew", write: () => fs.rmSync(path.join(project, rel), { force: true }) });
  }

  // 3b. The skills those crew members use, copied into the project (scenarios stay in the kit).
  for (const name of usedSkills) {
    for (const file of listFiles(skillPath(name)).filter((f) => f !== "evals.md")) {
      const raw = fs.readFileSync(path.join(skillPath(name), file), "utf8");
      const content = file.endsWith(".md") ? fill(raw, spec) : raw;
      const mine = { notOurs: "a skill with this name exists and isn't managed by the crew" };
      if (forClaude) planKitOwned(actions, project, path.join(".claude", "skills", name, file), content, before, generated, Object.assign({ isOurs: (text) => text === content }, mine));
      if (forCodex) {
        const forIt = file === "SKILL.md" ? X.skill(content) : content;
        planKitOwned(actions, project, path.join(".agents", "skills", name, file), forIt, before, generated, Object.assign({ isOurs: (text) => text === forIt }, mine));
      }
    }
  }

  // 3c. The commands this kind of crew has. Their shortcuts go into the project, so a folder only shows the
  // commands of its own crew. The commands every crew shares (setup, list, help ...) are linked once by install.sh.
  const shortcutsDir = path.join(CREW.dir, "shortcuts");
  for (const rel of fs.existsSync(shortcutsDir) && forClaude ? listFiles(shortcutsDir) : []) {
    planFile(actions, project, path.join(".claude", "skills", rel), fs.readFileSync(path.join(shortcutsDir, rel), "utf8"), { managed: true });
  }
  // For Codex each command is a skill the person calls by name, written from the same entry.
  for (const dir of fs.existsSync(shortcutsDir) && forCodex ? fs.readdirSync(shortcutsDir).filter((d) => d.startsWith("crew-")).sort() : []) {
    const entry = read(path.join(shortcutsDir, dir, "SKILL.md"));
    if (entry === null) continue;
    planFile(actions, project, path.join(".agents", "skills", dir, "SKILL.md"), X.shortcut(entry, `crews/${CREW.id}/commands/${dir.replace(/^crew-/, "")}.md`), { managed: true });
    planFile(actions, project, path.join(".agents", "skills", dir, "agents", "openai.yaml"), X.SHORTCUT_POLICY, { managed: true });
  }

  // 4. Crew runtime: hooks, lib, tools (copied so the project works without the kit), config, guard.
  for (const sub of ["hooks", "lib", "tools"]) {
    for (const rel of listFiles(path.join(SCRIPTS, sub))) {
      planFile(actions, project, path.join(".claude", "crew", sub, rel), fs.readFileSync(path.join(SCRIPTS, sub, rel), "utf8"), { managed: true, mode: sub === "lib" ? undefined : 0o755 });
    }
  }
  // An add-on's tools go in with the crew's own. When an add-on is off, its tool and its skills are taken out,
  // so nothing is left that could run without the guard knowing about it.
  for (const a of ADDONS) {
    const toolsDir = path.join(a.dir, "tools");
    for (const rel of fs.existsSync(toolsDir) ? listFiles(toolsDir) : []) {
      const target = path.join(".claude", "crew", "tools", rel);
      if (a.on) planFile(actions, project, target, fs.readFileSync(path.join(toolsDir, rel), "utf8"), { managed: true });
      else if (fs.existsSync(path.join(project, target))) actions.push({ kind: "update", path: target, why: `removed: ${a.name || a.id} is off`, write: () => fs.rmSync(path.join(project, target), { force: true }) });
    }
    if (a.on) continue;
    for (const name of Object.keys(a.skills || {})) {
      for (const skillDir of [path.join(".claude", "skills", name), path.join(".agents", "skills", name)]) {
        if (fs.existsSync(path.join(project, skillDir, "SKILL.md"))) actions.push({ kind: "update", path: skillDir, why: `removed: ${a.name || a.id} is off`, write: () => fs.rmSync(path.join(project, skillDir), { recursive: true, force: true }) });
      }
    }
  }
  planFile(actions, project, path.join(".claude", "crew", "VERSION"), VERSION + "\n", { managed: true });
  // The kit's files are copied into the project, so the licence they come under goes with them.
  for (const f of ["LICENSE", "NOTICE"]) {
    const text = read(path.join(KIT, "..", f));
    if (text !== null) planFile(actions, project, path.join(".claude", "crew", f), text, { managed: true });
  }
  // What this kind of crew sets for the hooks (the rules in the session brief, whether the write-back reminder
  // and the voice check run). The hooks read it from the project's config, so they work without the kit.
  const config = Object.assign({}, CREW.config || {}, {
    version: VERSION,
    projectName: spec.projectName,
    brainDir: spec.brainDir,
    crewHome: spec.crewHome || "workspace",
    codeRepos: spec.codeRepos,
    // The kind of crew, and the commands that kind has on top of the ones every crew shares.
    crewType: CREW.id,
    crewCommands: CREW.commands,
    // The tools this crew is set up for: Claude Code, Codex, or both.
    tools,
    // The add-ons that are on, and the tools among them that change something outside the folder: the guard
    // asks the person before those, and lets only the main session use them.
    addons: addonsOn().map((a) => a.id),
    toolAsk: Object.assign({}, ...addonsOn().map((a) => a.asks || {})),
    company: (companyLayer() || {}).name || null,
    roster: spec.roster.map((r) => r.name),
    // The members that change the folder's own files, so the guard can name them when it sends a blocked member their way.
    builders: spec.roster.filter((r) => (CREW.id === "software" ? roleOf(r) === "builder" : CREW.makers.includes(r.template))).map((r) => r.name),
    mainAgent: mainAgentName(spec),
    stack: spec.stack || null,
    commands: { build: spec.buildCommand || null, test: spec.testCommand || null, singleTest: spec.singleTestCommand || null, frontend: spec.frontendBuildCommand || null },
    ticketPrefix: spec.ticketPrefix || null,
    // The answers setup was built from, so an upgrade can rebuild the same files. No personal details.
    setupSpec: storedSpec(spec),
    // What setup wrote for each agent, so an upgrade can tell which ones the team changed.
    generated,
  });
  planFile(actions, project, path.join(".claude", "crew", "config.json"), JSON.stringify(config, null, 2) + "\n", { managed: true });
  const guard = JSON.parse(fill(fs.readFileSync(tpl("guard.json"), "utf8"), spec));
  guard.protectedBranches = spec.protectedBranches;
  guard.blockedCommands = spec.blockedCommands;
  if (spec.testPaths.length && guard.agentRules && guard.agentRules.qa) {
    guard.agentRules.qa.writeOnly = [...new Set(guard.agentRules.qa.writeOnly.concat(spec.testPaths))];
  }
  if (spec.extraSecretPaths) guard.secretPaths = guard.secretPaths.concat(spec.extraSecretPaths);
  guard.agentRules = memberRules(spec.roster, guard.agentRules || {});
  // The guard file belongs to people after it's created: never overwritten by a re-run.
  // The one exception: a crew member with no rule yet gets the kit's rule, so a new member never starts unlimited.
  planGuard(actions, project, guard);
  planTeamSettings(actions, project, spec);

  // 5. Wiring. The crew's rules are their own file. CLAUDE.md and .gitignore are never edited;
  // settings.json is the one file of the team's own that changes, and the manifest records how.
  const prior = readManifest(project);
  // Claude Code: its settings file gets the hooks, and the rules are a file it loads by itself.
  const settingsInfo = forClaude ? planSettings(actions, project, spec, prior) : prior.settings || {};
  if (forClaude) planRules(actions, project, spec);
  planCompany(actions, project, spec, forClaude);
  // Codex: its hooks file gets the hooks. It has no rules file of its own and no way to start a session as a
  // named agent, so the crew's rules and the main session's playbook are one file the session-start hook prints.
  let codexHooks = prior.codexHooks || null;
  if (forCodex) {
    codexHooks = planCodexHooks(actions, project, prior);
    // The rules that make Codex itself ask the person when the guard wants a yes.
    planFile(actions, project, CODEX_RULES_FILE, X.rules(), { managed: true });
    const company = companyLayer();
    const companyRules = company ? read(path.join(COMPANY, "rules.md")) : null;
    const session = [
      fill(fs.readFileSync(tpl("rules-crew.md"), "utf8"), spec).replace(/^<!--[\s\S]*?-->\n/, "").split("Agents are in `.claude/agents/crew/`").join("In Codex the members are in `.codex/agents/`").trim(),
      companyRules ? fill(companyRules, Object.assign({}, spec, { companyName: company.name })).trim() : "",
      codexMain ? "# Your part in this crew\n\nYou are the main session. What follows is your playbook.\n\n" + codexMain.replace(/<!-- crew:agent[^>]*-->\n?/, "").trim() : "",
      X.NOTES,
    ].filter(Boolean).join("\n\n");
    planFile(actions, project, CODEX_SESSION_FILE, session + "\n", { managed: true });
  }
  planFile(actions, project, path.join(".claude", "crew", ".gitignore"), CREW_IGNORE, { managed: true });
  planManifest(actions, project, spec, prior, settingsInfo, codexHooks);
  return actions;
}

function printPlan(actions) {
  const counts = {};
  for (const a of actions) {
    counts[a.kind] = (counts[a.kind] || 0) + 1;
    if (a.kind !== "skip" || process.env.CREW_SHOW_SKIPS) console.log(`${a.kind.padEnd(7)} ${a.path}${a.why ? `  (${a.why})` : ""}`);
  }
  const order = ["create", "update", "merge", "skip"].filter((k) => counts[k]).map((k) => `${counts[k]} ${k}`);
  console.log(`\n${order.join(", ")}.`);
  return counts;
}

// What the person is agreeing to, in a few plain lines. The script writes them so that every setup shows the
// same thing: where files go, the one file of theirs that changes, who is on the crew, and what this kind of
// crew says about itself (the "plan" lines in its crew.json).
function planSummary(actions, project, spec) {
  const n = (kind) => actions.filter((a) => a.kind === kind).length;
  const changes = n("create") + n("update") + n("merge");
  if (!changes) return [];
  const settings = actions.find((a) => a.path === SETTINGS_FILE && a.kind !== "skip");
  const lines = [];
  const tools = toolsOf(project, spec);
  const places = [`${spec.brainDir}/`, ".claude/crew/"].concat(tools.includes("claude") ? [".claude/agents/crew/", ".claude/skills/crew-*", ".claude/rules/"] : [], tools.includes("codex") ? [".codex/agents/crew-*", ".codex/rules/crew.rules", ".agents/skills/crew-*"] : []);
  lines.push(`Writes ${n("create")} new file${n("create") === 1 ? "" : "s"}${n("update") ? ` and refreshes ${n("update")}` : ""}, only in crew-named places: ${places.slice(0, -1).join(", ")} and ${places[places.length - 1]}.`);
  const hooksFile = actions.find((a) => a.path === CODEX_HOOKS_FILE && a.kind !== "skip");
  if (hooksFile) lines.push(hooksFile.kind === "create" ? "Creates .codex/hooks.json for the crew's hooks in Codex." : "Changes .codex/hooks.json: it gets the crew's hooks. A copy of the file as it was is kept.");
  if (tools.includes("codex")) lines.push("In Codex, trust this folder and approve the crew's hooks (type /hooks). Until you do, the guard does not run there. When the guard wants your yes, Codex asks you with its own approval prompt.");
  if (tools.includes("codex")) lines.push("Codex can only ask when it is allowed to. In Full Access it never asks, and the guard then lets these actions through. To be asked, set approval_policy = \"on-request\" (with sandbox_mode = \"danger-full-access\" to keep full access) in ~/.codex/config.toml, and in the Codex app choose the custom permissions mode.");
  if (settings) lines.push(settings.kind === "create"
    ? "Creates .claude/settings.json for the crew's hooks (you have none yet)."
    : "Changes one file of yours: .claude/settings.json gets the crew's hooks. A copy of the file as it was is kept.");
  lines.push("CLAUDE.md, .gitignore and your own agents, skills and rules are not touched.");
  lines.push(`The crew: ${spec.roster.map((r) => r.name).join(", ")}.`);
  // The kind's own lines. One that needs a value this setup doesn't have is left out.
  const vars = Object.fromEntries(Object.entries(spec).filter(([, v]) => !(Array.isArray(v) && !v.length)));
  for (const raw of Array.isArray(CREW.plan) ? CREW.plan : []) {
    const line = fill(String(raw), vars);
    if (!/\(\w+ not set yet\)/.test(line)) lines.push(line);
  }
  // What the kind's add-ons say: the ones that are on, and one that only lacks something this computer could get.
  for (const a of ADDONS) {
    if (a.on && a.plan) lines.push(fill(String(a.plan), vars));
    else if (!a.on && a.available === "command" && a.missing) lines.push(fill(String(a.missing), vars));
  }
  lines.push(`${tools.includes("claude") ? "/crew-uninstall" : "$crew-uninstall"} takes all of it out again and keeps the brain.`);
  return lines;
}

function main() {
  const [mode, specFile, ...rest] = process.argv.slice(2);
  if (!["plan", "apply", "join"].includes(mode) || !specFile) {
    console.error("Usage: crew-setup.js plan|apply|join <spec.json> [--project DIR]");
    process.exit(2);
  }
  const pi = rest.indexOf("--project");
  const project = path.resolve(pi >= 0 ? rest[pi + 1] : process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const spec = normaliseSpec(JSON.parse(fs.readFileSync(specFile, "utf8")));
  const actions = buildPlan(project, spec, mode === "join" ? "join" : "setup");
  if (mode === "plan") {
    printPlan(actions);
    const summary = planSummary(actions, project, spec);
    if (summary.length) console.log(`\nShow the person these lines as they are:\n${summary.map((l) => `- ${l}`).join("\n")}\n\nMake them the end of your message, with no question dialog (it would cover them), and finish with:\nReply **apply** to set this up, or tell me what to change.`);
    return;
  }
  X.checkWritable(project, actions.filter((a) => a.write).map((a) => a.path));
  for (const a of actions) if (a.write) a.write();
  const counts = printPlan(actions);
  const changed = (counts.create || 0) + (counts.update || 0) + (counts.merge || 0);
  const tools = toolsOf(project, spec);
  const done = [];
  if (tools.includes("claude")) done.push("Start a new session so the crew loads: quit Claude Code and open it again in this folder. /clear is not enough: it loads the guard and the rules, but the crew's main agent loads only when Claude Code starts.");
  if (tools.includes("codex")) done.push(`${tools.includes("claude") ? "For Codex: quit it" : "Quit Codex"} and open it again in this folder. Trust the folder when it asks, then type /hooks and approve the crew's hooks. Until then the guard does not run in Codex.`);
  console.log(changed ? `Done. ${done.join("\n")}` : "Nothing to change.");
}

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error(`crew setup: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { crewTypes, useCrewType, buildPlan, mergedSettings, upsertBlock, fill, normaliseSpec, hash, attachSkills, skillsFor, crewName, shortId };
