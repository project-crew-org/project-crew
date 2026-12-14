#!/usr/bin/env node
// Read-only scan of a project for /crew setup: stack, repos, base branches, build and test commands,
// an existing brain, CLAUDE.md, skills and MCP servers. Prints JSON. Usage: node detect-stack.js [root]
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.resolve(process.argv[2] || process.cwd());
const SKIP = new Set(["node_modules", "target", "build", "dist", ".git", ".idea", ".gradle", ".venv", "venv", "archive", "scratch", "personal", ".claude"]);

function walk(dir, depth, out) {
  if (depth < 0) return out;
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (err) { return out; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === ".git") out.repos.push(dir);
      if (!SKIP.has(e.name)) walk(full, depth - 1, out);
    } else {
      out.files.push(full);
    }
  }
  return out;
}

function read(file) {
  try { return fs.readFileSync(file, "utf8"); } catch (err) { return ""; }
}

function git(dir, ...args) {
  try {
    return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", timeout: 4000, stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch (err) {
    return "";
  }
}

function baseBranch(repo) {
  const head = git(repo, "symbolic-ref", "--short", "refs/remotes/origin/HEAD").replace(/^origin\//, "");
  const branches = git(repo, "branch", "-a", "--format=%(refname:short)").split("\n").map((b) => b.replace(/^origin\//, ""));
  // The remote's default branch is the base. Without one, the usual names, integration branch first.
  if (head) return head;
  for (const b of ["develop", "main", "master"]) if (branches.includes(b)) return b;
  return git(repo, "symbolic-ref", "--short", "HEAD") || "main";
}

function rel(p) {
  return path.relative(root, p) || ".";
}

// Stack packs belong to the software kind of crew. A copy of the kit without that kind has none.
const PACKS_DIR = path.resolve(__dirname, "..", "..", "crews", "software", "packs");
const READ_LIMIT = 200 * 1024;

// Packs are the kit's own files (packs/*.js), reviewed like any other code. A broken pack is skipped, never fatal.
function loadPacks(dir = PACKS_DIR) {
  let names = [];
  try { names = fs.readdirSync(dir).filter((n) => n.endsWith(".js")).sort(); } catch (err) { return []; }
  const packs = [];
  for (const n of names) {
    try {
      const pack = require(path.join(dir, n));
      if (pack && pack.id && typeof pack.detect === "function") packs.push(pack);
    } catch (err) { /* skip a pack that doesn't load */ }
  }
  return packs;
}

function makeContext(files) {
  const cache = new Map();
  const readCapped = (file) => {
    if (!cache.has(file)) {
      let text = "";
      try {
        const fd = fs.openSync(file, "r");
        const buf = Buffer.alloc(READ_LIMIT);
        const n = fs.readSync(fd, buf, 0, READ_LIMIT, 0);
        fs.closeSync(fd);
        text = buf.slice(0, n).toString("utf8");
      } catch (err) { text = ""; }
      cache.set(file, text);
    }
    return cache.get(file);
  };
  return {
    root,
    byName: (re) => files.filter((f) => re.test(path.basename(f))),
    has: (re) => files.some((f) => re.test(path.basename(f))),
    read: readCapped,
    rel,
    dirOf: (file) => path.dirname(file),
  };
}

function runPacks(files, packs = loadPacks()) {
  const ctx = makeContext(files);
  const results = [];
  for (const pack of packs) {
    let out = null;
    try { out = pack.detect(ctx); } catch (err) { out = null; }
    for (const r of [].concat(out || [])) {
      if (r && r.stack) results.push(Object.assign({ pack: pack.id, role: "other", commands: {}, testPaths: [], workRules: [], blockedCommands: [], notes: [] }, r));
    }
  }
  return results;
}

// One builder per pack result. Names stay unique when two results share one (two frontends: frontend-web, frontend-admin).
// Infra code inside an app repo (deployment YAML next to the service) is the app builder's job:
// its rules go to that builder. A separate infra agent only exists when the project is infra-only.
function builderRoster(results) {
  const apps = results.filter((r) => r.role !== "infra");
  if (apps.length) {
    const host = apps.find((r) => r.role === "backend") || apps[0];
    for (const infra of results.filter((r) => r.role === "infra")) {
      host.workRules = host.workRules.concat(infra.workRules.map((w) => `${infra.stack.split(" (")[0]}: ${w}`));
    }
    results = apps;
  }
  const seen = new Map();
  for (const r of results) seen.set(r.agentName, (seen.get(r.agentName) || 0) + 1);
  return results.map((r) => {
    // Every crew member's name starts with "crew-", so anyone can see which agents are the crew's.
    const base = seen.get(r.agentName) > 1 && r.path && r.path !== "." ? `${r.agentName}-${path.basename(r.path)}` : r.agentName || `${r.role}-builder`;
    const name = `crew-${base}`;
    return {
      name,
      template: "builder",
      pack: r.pack,
      vars: {
        agentName: name,
        role: r.role,
        stack: r.stack,
        workPath: r.path || ".",
        buildCommand: r.commands.build || null,
        testCommand: r.commands.test || null,
        singleTestCommand: r.commands.singleTest || null,
        checkCommand: r.commands.check || null,
        workRules: r.workRules,
      },
    };
  });
}

// A crew brain is a folder with both START-HERE.md and CURRENT-STATE.md. It is used as it is.
// Any other documents are the team's own: they stay where they are, and can feed the crew's brain.
function findCrewBrain() {
  const isBrain = (d) => fs.existsSync(path.join(root, d, "START-HERE.md")) && fs.existsSync(path.join(root, d, "CURRENT-STATE.md"));
  const named = ["crew-knowledge", "knowledge", "brain", "docs/brain"].find(isBrain);
  if (named) return named;
  let tops = [];
  try { tops = fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && !SKIP.has(e.name) && !e.name.startsWith(".")).map((e) => e.name); } catch (err) { tops = []; }
  return tops.sort().find(isBrain) || null;
}

const DOC_DIR = /^(docs?|documentation|wiki|adrs?|decisions|runbooks?|playbooks?|architecture|design|handbook|guides?|knowledge)$/i;
const DOC_FILE = /^(architecture|contributing|runbook|design|onboarding|glossary|decisions|operations)[\w.-]*\.(md|adoc)$/i;

// The team's existing documents: doc folders (with page counts and a few titles) and well-known doc files.
function findDocSources(files, brainDir) {
  const brainAbs = brainDir ? path.join(root, brainDir) + path.sep : null;
  const docs = files.filter((f) => /\.(md|adoc)$/i.test(f) && !(brainAbs && f.startsWith(brainAbs)) && !f.includes(`${path.sep}.claude${path.sep}`) && !/(^|\/)(CHANGELOG|LICENSE)[^/]*$/i.test(rel(f)));
  const folders = new Map();
  const loose = [];
  for (const f of docs) {
    const parts = rel(f).split("/");
    const at = parts.slice(0, -1).findIndex((p, i) => i < 4 && DOC_DIR.test(p));
    if (at >= 0) {
      const key = parts.slice(0, at + 1).join("/");
      if (!folders.has(key)) folders.set(key, []);
      folders.get(key).push(f);
    } else if (DOC_FILE.test(path.basename(f))) {
      loose.push(f);
    }
  }
  const title = (f) => (read(f).match(/^#\s+(.+)$/m) || [])[1] || path.basename(f);
  const out = [...folders].map(([dir, list]) => ({
    path: dir,
    kind: "folder",
    pages: list.length,
    decisions: list.some((f) => /(^|\/)(adrs?|decisions)(\/|$)/i.test(rel(f)) || /^\d{3,4}-/.test(path.basename(f))),
    titles: list.slice(0, 4).map(title),
  }));
  for (const f of loose) out.push({ path: rel(f), kind: "file", pages: 1, decisions: false, titles: [title(f)] });
  return out.sort((a, b) => b.pages - a.pages).slice(0, 10);
}

function detect() {
  const { files, repos } = walk(root, 9, { files: [], repos: [] });
  const result = { root, projectName: path.basename(root), stack: [], frontend: null, repos: [], build: {}, signals: {} };

  const found = runPacks(files);
  result.packs = found.map((r) => ({ pack: r.pack, role: r.role, stack: r.stack, path: r.path, commands: r.commands, notes: r.notes }));
  result.unknownStack = found.length === 0;
  result.blockedCommands = found.flatMap((r) => r.blockedCommands);
  result.testPaths = [...new Set(found.flatMap((r) => r.testPaths))];
  result.notes = found.flatMap((r) => r.notes);

  // Fields older setups read: the first non-UI result is "the" stack and build.
  const main = found.find((r) => r.role === "backend") || found.find((r) => r.role !== "frontend");
  const ui = found.find((r) => r.role === "frontend");
  result.stack = found.filter((r) => r.role !== "frontend").map((r) => r.stack);
  if (main) result.build = { buildCommand: main.commands.build || null, testCommand: main.commands.test || null, singleTestCommand: main.commands.singleTest || null, checkCommand: main.commands.check || null };
  if (ui) {
    result.frontend = { path: ui.path, framework: ui.stack };
    result.build.frontendBuildCommand = [ui.commands.build, ui.commands.test, ui.commands.check].filter(Boolean).join(", ") || null;
  }

  result.signals = {
    openapi: files.filter((f) => /openapi|swagger/i.test(f) && /\.(ya?ml|json)$/.test(f)).slice(0, 5).map(rel),
    cucumber: files.some((f) => f.endsWith(".feature")),
    pact: files.some((f) => /pact/i.test(path.basename(f))),
    jenkins: files.some((f) => path.basename(f) === "Jenkinsfile"),
    docker: files.some((f) => path.basename(f) === "Dockerfile"),
  };

  for (const repo of [...new Set(repos)]) {
    if (repo === root && repos.length > 1) continue; // a workspace repo that holds other repos
    result.repos.push({ path: rel(repo), baseBranch: baseBranch(repo) });
  }

  const crewBrain = findCrewBrain();
  result.brain = crewBrain ? { dir: crewBrain, adopt: true } : { dir: "crew-knowledge", adopt: false };
  result.docSources = findDocSources(files, crewBrain);
  result.claudeMd = fs.existsSync(path.join(root, "CLAUDE.md"));
  result.crewInstalled = fs.existsSync(path.join(root, ".claude", "crew", "config.json"));
  try {
    result.skills = fs.readdirSync(path.join(root, ".claude", "skills")).filter((d) => !d.startsWith("."));
  } catch (err) {
    result.skills = [];
  }
  try {
    result.mcpServers = Object.keys(JSON.parse(read(path.join(root, ".mcp.json")) || "{}").mcpServers || {});
  } catch (err) {
    result.mcpServers = [];
  }
  const readme = read(path.join(root, "README.md")) || (result.repos[0] ? read(path.join(root, result.repos[0].path, "README.md")) : "");
  result.readmeTitle = (readme.match(/^#\s+(.+)$/m) || [])[1] || null;

  const builders = builderRoster(found);
  if (!builders.length) {
    // No pack knows this repo: a builder anyway, filled in from the interview.
    builders.push({ name: "crew-builder", template: "builder", pack: null, needsInterview: true, vars: { agentName: "crew-builder", role: "other", stack: null, workPath: ".", workRules: [] } });
  }
  // Every crew gets the same core around its builders. Anything that judges someone else's work is its own member.
  const roster = [{ name: "crew-main", template: "crew-main" }, { name: "crew-tech-lead", template: "tech-lead" }, { name: "crew-product", template: "product" }, ...builders, { name: "crew-reviewer", template: "reviewer" }, { name: "crew-security", template: "security" }, { name: "crew-qa", template: "qa" }, { name: "crew-devops", template: "devops" }];
  result.suggestedRoster = roster;

  // The kinds of crew this kit can set up, and the one that fits this folder. A folder with code gets the
  // software crew. Anything else is asked about, when the kit has more than one kind.
  const crewsDir = process.env.CREW_CREWS_DIR || path.resolve(__dirname, "..", "..", "crews");
  let types = [];
  try { types = fs.readdirSync(crewsDir).sort(); } catch (err) { types = []; }
  result.crewTypes = types.map((id) => { try { const d = JSON.parse(read(path.join(crewsDir, id, "crew.json"))); return { id, name: d.name || id, for: d.for || "" }; } catch (err) { return null; } }).filter(Boolean);
  const hasCode = found.length > 0 || files.some((f) => /\.(js|jsx|ts|tsx|py|java|kt|go|rb|rs|cs|php|swift|c|cc|cpp|h|scala|sql|sh|tf)$/i.test(f));
  const hasSoftware = result.crewTypes.some((k) => k.id === "software");
  result.suggestedCrewType = hasCode && hasSoftware ? "software" : result.crewTypes.length === 1 ? result.crewTypes[0].id : null;
  return result;
}

if (require.main === module) console.log(JSON.stringify(detect(), null, 2));

module.exports = { detect, loadPacks, runPacks, makeContext, builderRoster };
