#!/usr/bin/env node
// Installs Project Crew for this user, without a clone of the repository.
//   npx project-crew              install, or update to this version
//   npx project-crew check        show what is installed
//   npx project-crew uninstall    remove the kit from this computer
//   npx project-crew doctor       check that the crew works in the project you are in, end to end
// It copies the kit to ~/.project-crew (set PROJECT_CREW_HOME to change that) and links it into
// Claude Code's skills folder, the same links ./install.sh makes for a clone. When Codex is on the computer, the
// crew's commands are added for it too.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

const SOURCE = path.resolve(__dirname, "..");
const HOME = path.resolve(process.env.PROJECT_CREW_HOME || path.join(os.homedir(), ".project-crew"));
const SKILLS = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "skills");
const TARGET = path.join(SKILLS, "crew");
const MARK = path.join(HOME, "install.json");

const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return null; } };
const linkOf = (f) => { try { return fs.readlinkSync(f); } catch (e) { return null; } };
const exists = (f) => { try { fs.lstatSync(f); return true; } catch (e) { return false; } };
const versionOf = (dir) => (read(path.join(dir, "skill", "VERSION")) || "").trim() || "unknown";
const fail = (msg) => { console.error(msg); process.exit(1); };

function listFiles(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(full, out); else out.push(full);
  }
  return out;
}

function install() {
  const major = Number(process.versions.node.split(".")[0]);
  if (major < 18) fail(`Project Crew needs Node.js 18 or newer (found ${process.version}).`);
  if (!fs.existsSync(path.join(SOURCE, "skill", "SKILL.md"))) fail("This copy of the package has no kit in it. Install it again.");

  // 1. The kit's own folder. Only ever a folder this installer made.
  const fromHome = SOURCE === HOME;
  if (!fromHome) {
    if (exists(HOME) && !exists(MARK) && fs.readdirSync(HOME).length) fail(`${HOME} already exists and wasn't made by this installer. Move it away, or set PROJECT_CREW_HOME to another folder.`);
    fs.mkdirSync(HOME, { recursive: true });
    fs.rmSync(path.join(HOME, "skill"), { recursive: true, force: true });
    fs.cpSync(path.join(SOURCE, "skill"), path.join(HOME, "skill"), { recursive: true });
    for (const f of ["CHANGELOG.md", "README.md", "LICENSE", "NOTICE"]) if (fs.existsSync(path.join(SOURCE, f))) fs.copyFileSync(path.join(SOURCE, f), path.join(HOME, f));
    fs.writeFileSync(MARK, JSON.stringify({ via: "npm", package: "project-crew", version: versionOf(SOURCE) }, null, 2) + "\n");
  }
  const skill = path.join(HOME, "skill");
  for (const sub of ["hooks", "tools", "setup"]) {
    for (const f of listFiles(path.join(skill, "scripts", sub)).filter((x) => x.endsWith(".js"))) fs.chmodSync(f, 0o755);
  }

  // 2. The link Claude Code reads the kit through.
  fs.mkdirSync(SKILLS, { recursive: true });
  const was = linkOf(TARGET);
  if (exists(TARGET) && was === null) fail(`${TARGET} already exists and isn't a link to this kit. Move it away first, then run this again.`);
  if (was !== null && was !== skill) console.log(`${TARGET} pointed to ${was}. It now points to this kit.`);
  if (was !== null) fs.unlinkSync(TARGET);
  fs.symlinkSync(skill, TARGET);

  // 3. The commands every crew shares. A crew's own commands are added to a project by /crew-setup.
  const shortcuts = path.join(skill, "shortcuts");
  for (const name of fs.readdirSync(shortcuts).filter((d) => d.startsWith("crew-"))) {
    const link = path.join(SKILLS, name);
    if (exists(link) && linkOf(link) === null) { console.log(`Skipped ${link}: it exists and isn't a link to this kit.`); continue; }
    if (exists(link)) fs.unlinkSync(link);
    fs.symlinkSync(path.join(shortcuts, name), link);
  }
  // A link an older install left behind, to a command that is no longer there.
  for (const name of fs.readdirSync(SKILLS).filter((d) => d.startsWith("crew-"))) {
    const link = path.join(SKILLS, name);
    if (linkOf(link) !== null && !fs.existsSync(link)) fs.unlinkSync(link);
  }

  console.log(`Project Crew ${versionOf(HOME)} installed in ${HOME}.`);
  // 4. The same commands for Codex, when Codex is on this computer.
  const codex = require(path.join(skill, "scripts", "tools", "codex-user.js")).install();
  for (const d of codex.skipped) console.log(`Skipped ${d}: it exists and wasn't written by this kit.`);
  console.log("Next: open Claude Code in a project or a folder and run /crew-setup.");
  if (codex.written) console.log("Codex is on this computer too: there the command is $crew-setup.");
}

function uninstall() {
  let removed = 0;
  const skill = path.join(HOME, "skill");
  let names = [];
  try { names = fs.readdirSync(SKILLS); } catch (e) { names = []; }
  for (const name of names.filter((d) => d === "crew" || d.startsWith("crew-"))) {
    const link = path.join(SKILLS, name);
    const to = linkOf(link);
    if (to !== null && (to === skill || to.startsWith(skill + path.sep))) { fs.unlinkSync(link); removed++; }
  }
  if (removed && fs.existsSync(path.join(skill, "scripts", "tools", "codex-user.js"))) require(path.join(skill, "scripts", "tools", "codex-user.js")).uninstall();
  if (exists(MARK)) fs.rmSync(HOME, { recursive: true, force: true });
  console.log(removed ? `Removed Project Crew from this computer (${removed} links and ${HOME}). Projects keep their own copy of the crew in .claude/crew/.` : "Nothing to remove: Project Crew isn't installed from this package here.");
}

function check() {
  const to = linkOf(TARGET);
  if (to === null) return console.log("Not installed.");
  const kit = path.dirname(to);
  const via = exists(path.join(kit, "install.json")) ? "installed with npm" : "a clone of the repository";
  console.log(`Project Crew ${versionOf(kit)} (${via}): ${TARGET} -> ${to}`);
}

// Runs the newest check this package has, on the project the person is in. A project whose crew is older
// still gets today's diagnosis, and is told to update.
function doctor() {
  const { spawnSync } = require("child_process");
  let project = process.cwd();
  for (let dir = project; ; dir = path.dirname(dir)) {
    if (exists(path.join(dir, ".claude", "crew", "config.json"))) { project = dir; break; }
    if (dir === path.dirname(dir)) break;
  }
  const r = spawnSync(process.execPath, [path.join(SOURCE, "skill", "scripts", "tools", "doctor.js"), "--project", project].concat(process.argv.slice(3)), { stdio: "inherit" });
  process.exit(r.status === null ? 2 : r.status);
}

function main() {
  const cmd = process.argv[2] || "install";
  if (cmd === "install" || cmd === "update") return install();
  if (cmd === "uninstall" || cmd === "--uninstall") return uninstall();
  if (cmd === "check" || cmd === "--check") return check();
  if (cmd === "doctor") return doctor();
  if (cmd === "--version" || cmd === "-v") return console.log(versionOf(SOURCE));
  console.log("Usage: npx project-crew [install | check | doctor | uninstall]");
  process.exit(cmd === "--help" || cmd === "-h" ? 0 : 2);
}

try { main(); } catch (err) { fail(`project-crew: ${err.message}`); }
