#!/usr/bin/env node
// Removes Project Crew from a project: exactly what setup added, and nothing else.
//   node .claude/crew/tools/uninstall.js plan  [--project DIR]   show what would be removed (writes nothing)
//   node .claude/crew/tools/uninstall.js apply [--project DIR]   remove it
// It reads .claude/crew/manifest.json, the list setup keeps of every file it created outside the crew's own folders.
// The brain is left in place: it holds the team's own notes. Delete that folder by hand if you don't want it.
"use strict";

const fs = require("fs");
const path = require("path");
const C = require("../lib/common");

const HOOK_MARK = ".claude/crew/hooks/";
const AGENT_MARK = "<!-- crew:agent";
const RULES_MARK = "<!-- crew:rules";
const AGENTS_DIR = ".claude/agents/crew";
const RULES_FILE = ".claude/rules/crew.md";
const COMPANY_RULES_FILE = ".claude/rules/crew-company.md";
const COMPANY_RULES_MARK = "<!-- crew:company-rules";
const SETTINGS_FILE = ".claude/settings.json";
// A crew that is also set up for Codex has files where Codex looks for them.
const CODEX_HOOKS_FILE = ".codex/hooks.json";
const CODEX_AGENTS_DIR = ".codex/agents";
const CODEX_RULES_FILE = ".codex/rules/crew.rules";
const CODEX_SKILLS_DIR = ".agents/skills";

function read(file) { try { return fs.readFileSync(file, "utf8"); } catch (e) { return null; } }
function listFiles(dir, base = dir) {
  const out = [];
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(full, base));
    else out.push(path.relative(base, full).split(path.sep).join("/"));
  }
  return out.sort();
}

// Only these places can hold crew files outside the crew's own folders. Anything else in a manifest is ignored,
// so a damaged or edited manifest can never make this script delete the team's own files.
function isCrewPlace(rel) {
  return rel === RULES_FILE || rel === COMPANY_RULES_FILE || rel.startsWith(AGENTS_DIR + "/") || /^\.claude\/skills\/crew-[^/]+\//.test(rel)
    || /^\.codex\/agents\/crew-[^/]+\.toml$/.test(rel) || rel === CODEX_RULES_FILE || /^\.agents\/skills\/crew-[^/]+\//.test(rel);
}

// A project whose manifest is missing: find the crew's files by where they are and how they are marked.
function discover(project, cfg) {
  const files = [];
  for (const f of listFiles(path.join(project, AGENTS_DIR))) {
    if ((read(path.join(project, AGENTS_DIR, f)) || "").includes(AGENT_MARK)) files.push(`${AGENTS_DIR}/${f}`);
  }
  if ((read(path.join(project, RULES_FILE)) || "").includes(RULES_MARK)) files.push(RULES_FILE);
  if ((read(path.join(project, COMPANY_RULES_FILE)) || "").includes(COMPANY_RULES_MARK)) files.push(COMPANY_RULES_FILE);
  let skills = [];
  try { skills = fs.readdirSync(path.join(project, ".claude", "skills")).filter((d) => d.startsWith("crew-")); } catch (e) { skills = []; }
  for (const d of skills) for (const f of listFiles(path.join(project, ".claude", "skills", d))) files.push(`.claude/skills/${d}/${f}`);
  for (const f of listFiles(path.join(project, CODEX_AGENTS_DIR)).filter((x) => /^crew-[^/]+\.toml$/.test(x))) {
    if ((read(path.join(project, CODEX_AGENTS_DIR, f)) || "").includes(AGENT_MARK)) files.push(`${CODEX_AGENTS_DIR}/${f}`);
  }
  if ((read(path.join(project, CODEX_RULES_FILE)) || "").startsWith("# Project Crew")) files.push(CODEX_RULES_FILE);
  let codexSkills = [];
  try { codexSkills = fs.readdirSync(path.join(project, CODEX_SKILLS_DIR)).filter((d) => d.startsWith("crew-")); } catch (e) { codexSkills = []; }
  for (const d of codexSkills) for (const f of listFiles(path.join(project, CODEX_SKILLS_DIR, d))) files.push(`${CODEX_SKILLS_DIR}/${d}/${f}`);
  return {
    brain: { dir: cfg.brainDir || null, createdByCrew: false },
    files,
    dirs: [],
    settings: { file: SETTINGS_FILE, createdByCrew: false, agentSetByCrew: cfg.mainAgent || null, original: null },
    codexHooks: { file: CODEX_HOOKS_FILE, createdByCrew: false, original: null },
    discovered: true,
  };
}

// JSON with object keys in a fixed order, to compare two settings files by what they say and not how they are laid out.
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value);
}

// What to do with .claude/settings.json: take out the crew's hooks and, if the crew set it, the session agent.
// Everything else the team has in the file stays exactly as it is.
function settingsStep(project, info) {
  const rel = (info && info.file) || SETTINGS_FILE;
  const file = path.join(project, rel);
  const raw = read(file);
  if (raw === null) return null;
  let s;
  try { s = JSON.parse(raw); } catch (e) { return { kind: "keep", path: rel, why: "not valid JSON, so it was left alone: take out the hooks that run .claude/crew/hooks/ by hand" }; }
  let hooksOut = 0;
  for (const [event, entries] of Object.entries(s.hooks || {})) {
    if (!Array.isArray(entries)) continue;
    const kept = [];
    for (const entry of entries) {
      const own = (entry.hooks || []).filter((h) => String(h.command || "").includes(HOOK_MARK));
      if (!own.length) { kept.push(entry); continue; }
      hooksOut += own.length;
      const rest = (entry.hooks || []).filter((h) => !String(h.command || "").includes(HOOK_MARK));
      if (rest.length) kept.push(Object.assign({}, entry, { hooks: rest }));
    }
    if (kept.length) s.hooks[event] = kept; else delete s.hooks[event];
  }
  if (s.hooks && !Object.keys(s.hooks).length) delete s.hooks;
  const agentOut = Boolean(info && info.agentSetByCrew && s.agent === info.agentSetByCrew);
  if (agentOut) delete s.agent;
  // Session limits the crew set, when the value is still the one it set.
  const tuned = Object.entries((info && info.tuning) || {}).filter(([k, v]) => s[k] === v).map(([k]) => k);
  for (const k of tuned) delete s[k];
  if (!hooksOut && !agentOut && !tuned.length) return null;
  const what = [hooksOut ? `the crew's ${hooksOut} hook${hooksOut === 1 ? "" : "s"}` : null, agentOut ? `"agent": "${info.agentSetByCrew}"` : null, tuned.length ? `the session limits it set (${tuned.join(", ")})` : null].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " and $1");
  const originalRaw = info && info.original ? read(path.join(project, info.original)) : null;
  let original = null;
  try { original = originalRaw === null ? null : JSON.parse(originalRaw); } catch (e) { original = null; }
  if (original !== null && canonical(original) === canonical(s)) {
    return { kind: "restore", path: rel, why: `takes out ${what}; the file goes back to exactly how it was before the crew`, run: () => fs.writeFileSync(file, originalRaw) };
  }
  if (!Object.keys(s).length && info && info.createdByCrew) {
    return { kind: "remove", path: rel, why: "the crew created it and nothing else is in it", run: () => fs.unlinkSync(file) };
  }
  return { kind: "edit", path: rel, why: `takes out ${what}; everything else in the file is kept`, run: () => fs.writeFileSync(file, JSON.stringify(s, null, 2) + "\n") };
}

function teamNotes(text) {
  const a = text.indexOf("<!-- crew:team-begin");
  const b = text.indexOf("<!-- crew:team-end -->");
  if (a < 0 || b < a) return "";
  const notes = text.slice(text.indexOf("-->", a) + 3, b).trim();
  return notes === "None yet." ? "" : notes;
}

function buildPlan(project) {
  const crewDir = C.crewDir(project);
  if (!fs.existsSync(crewDir)) return null;
  const cfg = C.loadConfig(project);
  const manifest = C.readJson(path.join(crewDir, "manifest.json"), null) || discover(project, cfg);
  const steps = [];

  // 1. Files the crew created in its named places.
  const listed = new Set((manifest.files || []).filter(isCrewPlace));
  for (const rel of [...listed].sort()) {
    const file = path.join(project, rel);
    const text = read(file);
    if (text === null) continue;
    const notes = rel.startsWith(AGENTS_DIR + "/") && teamNotes(text);
    steps.push({ kind: "remove", path: rel, why: notes ? "has your team's notes: copy them first if you want to keep them" : "", run: () => fs.unlinkSync(file) });
  }
  // Anything else sitting in the crew's agents folder was put there by someone else: it stays, and the plan says so.
  for (const f of listFiles(path.join(project, AGENTS_DIR))) {
    const rel = `${AGENTS_DIR}/${f}`;
    if (!listed.has(rel)) steps.push({ kind: "keep", path: rel, why: "not created by the crew" });
  }

  // 2. The one file of the team's own that setup edited.
  const settings = settingsStep(project, manifest.settings);
  if (settings) steps.push(settings);
  // The same for Codex's hooks file, when the crew is set up for Codex.
  const codexHooks = settingsStep(project, manifest.codexHooks || { file: CODEX_HOOKS_FILE, createdByCrew: false, original: null });
  if (codexHooks) steps.push(codexHooks);

  // 3. The crew's own folder.
  const inside = listFiles(crewDir).length;
  steps.push({ kind: "remove", path: ".claude/crew/", why: `the guard, hooks, tools, settings, audit log and backups: ${inside} file${inside === 1 ? "" : "s"}`, run: () => fs.rmSync(crewDir, { recursive: true, force: true }) });

  // 4. The brain stays.
  const brain = (manifest.brain && manifest.brain.dir) || cfg.brainDir;
  if (brain && fs.existsSync(path.join(project, brain))) {
    steps.push({ kind: "keep", path: `${brain}/`, why: "the brain: your team's decisions, meetings and notes, and each person's daily log. Delete the folder yourself if you don't want it" });
  }

  // Folders that are empty once the files are gone: the ones setup created, and the crew-named ones.
  const dirs = new Set((manifest.dirs || []).filter((d) => [".claude", ".codex", ".agents"].some((top) => d === top || d.startsWith(top + "/"))));
  dirs.add(AGENTS_DIR);
  // With no manifest there is no record of which folders setup created, so the usual ones are tried: only an empty folder is ever removed.
  if (manifest.discovered) for (const d of [".claude/agents", ".claude/skills", ".claude/rules", ".claude", CODEX_AGENTS_DIR, ".codex/rules", ".codex", CODEX_SKILLS_DIR, ".agents"]) dirs.add(d);
  for (const rel of listed) {
    for (let d = path.posix.dirname(rel); /^\.(claude|agents)\/skills\/crew-/.test(d); d = path.posix.dirname(d)) dirs.add(d);
  }
  return { steps, dirs: [...dirs].sort((x, y) => y.length - x.length), discovered: Boolean(manifest.discovered) };
}

function removeEmptyDirs(project, dirs) {
  let removed = 0;
  for (const d of dirs) {
    const full = path.join(project, d);
    try {
      if (fs.statSync(full).isDirectory() && fs.readdirSync(full).length === 0) { fs.rmdirSync(full); removed++; }
    } catch (e) { /* not there, or not empty: leave it */ }
  }
  return removed;
}

function printPlan(plan) {
  const counts = {};
  for (const s of plan.steps) {
    counts[s.kind] = (counts[s.kind] || 0) + 1;
    console.log(`${s.kind.padEnd(7)} ${s.path}${s.why ? `  (${s.why})` : ""}`);
  }
  const order = ["remove", "edit", "restore", "keep"].filter((k) => counts[k]).map((k) => `${counts[k]} ${k}`);
  console.log(`\n${order.join(", ")}.`);
  if (plan.discovered) console.log("No manifest was found, so the crew's files were found by their names and marks.");
}

function main() {
  const [mode, ...rest] = process.argv.slice(2);
  if (!["plan", "apply"].includes(mode)) {
    console.error("Usage: uninstall.js plan|apply [--project DIR]");
    process.exit(2);
  }
  const pi = rest.indexOf("--project");
  const project = path.resolve(pi >= 0 ? rest[pi + 1] : process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const tools = (C.readJson(path.join(C.crewDir(project), "config.json"), {}) || {}).tools || ["claude"];
  const plan = buildPlan(project);
  if (!plan) { console.log("Project Crew isn't set up in this project. Nothing to remove."); return; }
  if (mode === "plan") {
    printPlan(plan);
    console.log("Nothing was removed. Run this again with \"apply\" to remove it.");
    return;
  }
  require("../lib/codex").checkWritable(project, plan.steps.filter((s) => s.run).map((s) => s.path));
  for (const s of plan.steps) if (s.run) s.run();
  removeEmptyDirs(project, plan.dirs);
  printPlan(plan);
  const apps = [tools.includes("claude") ? "Claude Code" : null, tools.includes("codex") ? "Codex" : null].filter(Boolean).join(" and ") || "Claude Code";
  console.log(`Done. Project Crew is out of this project. Quit ${apps} and open it again: the session that is open still has the crew loaded.`);
  console.log("The kit is still installed for you. To remove it too, run: npx project-crew uninstall (or ./install.sh --uninstall in the kit's folder, if you installed from a clone).");
}

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error(`crew uninstall: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { buildPlan, settingsStep, isCrewPlace, canonical };
