#!/usr/bin/env node
// The commands every crew shares, for a person who uses Codex. Codex reads a person's own skills from
// ~/.agents/skills, so each shared command gets a small entry there that points at the kit.
//   node codex-user.js install     write the entries (only when Codex is on this computer)
//   node codex-user.js uninstall   remove the entries this kit wrote
// The installers call it. A crew's own commands are added to a project by the setup command.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const X = require("../lib/codex");

const KIT = path.resolve(__dirname, "..", "..");
const MARK = "This is the Project Crew command";
const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return null; } };
const codexHome = () => process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
const skillsDir = () => process.env.CREW_CODEX_SKILLS_DIR || path.join(os.homedir(), ".agents", "skills");
const hasCodex = () => fs.existsSync(codexHome());

function install() {
  if (!hasCodex()) return { found: false, written: 0, skipped: [] };
  const shortcuts = path.join(KIT, "shortcuts");
  const out = { found: true, written: 0, skipped: [] };
  for (const name of fs.readdirSync(shortcuts).filter((d) => d.startsWith("crew-")).sort()) {
    const entry = read(path.join(shortcuts, name, "SKILL.md"));
    if (entry === null) continue;
    const dir = path.join(skillsDir(), name);
    const existing = read(path.join(dir, "SKILL.md"));
    if (existing !== null && !existing.includes(MARK)) { out.skipped.push(dir); continue; }
    fs.mkdirSync(path.join(dir, "agents"), { recursive: true });
    fs.writeFileSync(path.join(dir, "SKILL.md"), X.shortcut(entry, `commands/${name.replace(/^crew-/, "")}.md`));
    fs.writeFileSync(path.join(dir, "agents", "openai.yaml"), X.SHORTCUT_POLICY);
    out.written++;
  }
  return out;
}

function uninstall() {
  let names = [];
  try { names = fs.readdirSync(skillsDir()); } catch (e) { names = []; }
  let removed = 0;
  for (const name of names.filter((d) => d.startsWith("crew-"))) {
    const dir = path.join(skillsDir(), name);
    if (!(read(path.join(dir, "SKILL.md")) || "").includes(MARK)) continue;
    fs.rmSync(dir, { recursive: true, force: true });
    removed++;
  }
  return { removed };
}

if (require.main === module) {
  const mode = process.argv[2];
  if (mode === "install") {
    const r = install();
    for (const d of r.skipped) console.log(`Skipped ${d}: it exists and wasn't written by this kit.`);
    if (r.written) console.log(`Codex is on this computer, so the crew's commands are there too: type $crew-setup in Codex.`);
  } else if (mode === "uninstall") {
    const r = uninstall();
    if (r.removed) console.log(`Removed the crew's ${r.removed} commands from Codex.`);
  } else {
    console.error("Usage: codex-user.js install|uninstall");
    process.exit(2);
  }
}

module.exports = { install, uninstall, hasCodex, skillsDir };
