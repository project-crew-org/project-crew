#!/usr/bin/env node
// Checks for a newer Project Crew kit and updates it.
//   node kit-update.js check [--project DIR]   installed, latest and project versions, and what's new
//   node kit-update.js pull                    update the kit (fast-forward only; refuses local changes)
// A kit installed with npm (npx project-crew) is checked against the npm registry and updated from it.
// A clone of the repository is checked and updated with git.
// The kit is found through ~/.claude/skills/crew (set CREW_KIT_DIR to point elsewhere).
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

function kitDir() {
  if (process.env.CREW_KIT_DIR) return path.resolve(process.env.CREW_KIT_DIR);
  const skill = fs.realpathSync(path.join(os.homedir(), ".claude", "skills", "crew"));
  return path.dirname(skill);
}

const PACKAGE = "project-crew";
// The installer leaves this file in a kit it copied from the npm package.
function viaNpm(kit) { return fs.existsSync(path.join(kit, "install.json")); }
function run(cmd, args, env) {
  const r = spawnSync(cmd, args, { encoding: "utf8", env: env || process.env, timeout: 300000 });
  return { ok: r.status === 0, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}

function git(dir, args) {
  const r = spawnSync("git", ["-C", dir, ...args], { encoding: "utf8", env: process.env, timeout: 120000 });
  return { ok: r.status === 0, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}

function newer(a, b) {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return false;
}

// The "## x.y.z" sections of a changelog that are newer than a version, newest first.
function changesSince(changelog, version) {
  const sections = [];
  let current = null;
  for (const line of changelog.split("\n")) {
    const m = line.match(/^##\s+(\d+\.\d+\.\d+)\s*$/);
    if (m) { current = { version: m[1], lines: [] }; sections.push(current); continue; }
    if (/^##\s/.test(line)) { current = null; continue; }
    if (current && /^- /.test(line)) current.lines.push(line.slice(2));
  }
  return sections.filter((s) => newer(s.version, version));
}

function read(file) { try { return fs.readFileSync(file, "utf8"); } catch (e) { return null; } }

function check(projectDir) {
  const kit = kitDir();
  const installed = (read(path.join(kit, "skill", "VERSION")) || "").trim() || "unknown";
  const report = { kit, installed, latest: null, branch: null, project: null, changes: [], localChanges: false, error: null };
  const project = projectDir ? (read(path.join(projectDir, ".claude", "crew", "VERSION")) || "").trim() : "";
  if (project) report.project = project;
  if (viaNpm(kit)) {
    report.via = "npm";
    const r = run(process.env.CREW_NPM || "npm", ["view", PACKAGE, "version"]);
    if (!r.ok) { report.error = `Couldn't reach the npm registry: ${(r.err || "no answer").split("\n").pop()}`; return report; }
    report.latest = r.out.split("\n").pop().trim() || null;
    return report;
  }
  const head = git(kit, ["rev-parse", "--abbrev-ref", "HEAD"]);
  if (!head.ok) { report.error = "The kit folder isn't a git clone, so it can't be updated with this command."; return report; }
  report.branch = head.out;
  report.localChanges = git(kit, ["status", "--porcelain"]).out !== "";
  const upstream = git(kit, ["rev-parse", "--abbrev-ref", "@{upstream}"]);
  const remoteRef = upstream.ok ? upstream.out : "origin/HEAD";
  const fetched = git(kit, ["fetch", "--quiet", "origin"]);
  if (!fetched.ok) { report.error = `Couldn't reach the kit's repository: ${fetched.err.split("\n").pop()}`; return report; }
  report.latest = (git(kit, ["show", `${remoteRef}:skill/VERSION`]).out || "").trim() || null;
  const changelog = git(kit, ["show", `${remoteRef}:CHANGELOG.md`]);
  if (changelog.ok && report.latest) report.changes = changesSince(changelog.out, installed);
  report.behind = Number(git(kit, ["rev-list", "--count", `HEAD..${remoteRef}`]).out || 0);
  return report;
}

function printCheck(r) {
  if (r.error) { console.log(r.error); return; }
  console.log(`Kit installed: ${r.installed} (${r.kit}, ${r.via === "npm" ? "installed with npm" : `branch ${r.branch}`})`);
  console.log(`Latest in the repository: ${r.latest || "unknown"}`);
  if (r.project) console.log(`This project's crew: ${r.project}`);
  if (r.latest && newer(r.latest, r.installed)) {
    console.log(`\nA newer kit is available: ${r.latest}.`);
    for (const s of r.changes) {
      console.log(`\n${s.version}`);
      for (const l of s.lines) console.log(`- ${l}`);
    }
    if (r.via === "npm") console.log("What's new is listed after the update.");
    if (r.localChanges) console.log("\nThe kit folder has local changes. Commit or remove them before updating.");
  } else if (r.behind > 0) {
    console.log(`\nNewer changes are available: ${r.behind} commit${r.behind === 1 ? "" : "s"} since this kit was installed, with no new version number yet.`);
    if (r.localChanges) console.log("The kit folder has local changes. Commit or remove them before updating.");
    if (r.project) console.log("After updating, run the upgrade here so this project's crew gets them.");
  } else {
    console.log("\nThe kit is up to date.");
  }
  if (r.project && newer(r.latest && newer(r.latest, r.installed) ? r.latest : r.installed, r.project)) {
    console.log("This project's crew is behind the kit. After updating, run /crew-setup --upgrade here.");
  }
}

function pull() {
  const kit = kitDir();
  if (viaNpm(kit)) {
    const before = (read(path.join(kit, "skill", "VERSION")) || "").trim();
    // The package's own installer copies the new kit over this one and renews the links.
    const r = run(process.env.CREW_NPX || "npx", ["--yes", `${PACKAGE}@latest`, "install"], Object.assign({}, process.env, { PROJECT_CREW_HOME: kit }));
    if (!r.ok) { console.log(`Not updated: ${(r.err || r.out || "the installer failed").split("\n").pop()}`); process.exit(1); }
    const after = (read(path.join(kit, "skill", "VERSION")) || "").trim();
    if (before === after) { console.log(`The kit is up to date (${after}).`); return; }
    console.log(`Kit updated from ${before} to ${after}.`);
    for (const s of changesSince(read(path.join(kit, "CHANGELOG.md")) || "", before)) {
      console.log(`\n${s.version}`);
      for (const l of s.lines) console.log(`- ${l}`);
    }
    return;
  }
  if (git(kit, ["status", "--porcelain"]).out !== "") {
    console.log("Not updated: the kit folder has local changes. Commit or remove them first.");
    process.exit(1);
  }
  const before = (read(path.join(kit, "skill", "VERSION")) || "").trim();
  const headBefore = git(kit, ["rev-parse", "HEAD"]).out;
  const r = git(kit, ["pull", "--ff-only", "--quiet"]);
  if (!r.ok) {
    console.log(`Not updated: ${r.err.split("\n").pop()}`);
    process.exit(1);
  }
  const after = (read(path.join(kit, "skill", "VERSION")) || "").trim();
  // Re-run the installer, so commands added in the new version are linked too.
  const install = path.join(kit, "install.sh");
  if (fs.existsSync(install)) spawnSync("bash", [install], { encoding: "utf8", env: process.env, timeout: 60000 });
  const moved = git(kit, ["rev-parse", "HEAD"]).out !== headBefore;
  if (before !== after) console.log(`Kit updated from ${before} to ${after}.`);
  else if (moved) console.log(`Kit updated to the latest changes (still version ${after}). Run the upgrade in each project to get them.`);
  else console.log(`The kit is up to date (${after}).`);
}

function main() {
  const [mode, ...rest] = process.argv.slice(2);
  const pi = rest.indexOf("--project");
  const project = pi >= 0 ? path.resolve(rest[pi + 1]) : process.env.CLAUDE_PROJECT_DIR || null;
  if (mode === "check") printCheck(check(project));
  else if (mode === "pull") pull();
  else {
    console.error("Usage: kit-update.js check [--project DIR] | pull");
    process.exit(2);
  }
}

if (require.main === module) main();

module.exports = { changesSince, newer, check };
