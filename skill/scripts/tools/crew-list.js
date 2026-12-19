#!/usr/bin/env node
// Lists the crew of this project. By default one line per member: its role, model and what it may change.
// With --details: also its skills, Team notes and study notes. Reads the files; changes nothing.
// Usage: node crew-list.js [--details] [--member NAME] [--project DIR] [--json]
"use strict";

const fs = require("fs");
const path = require("path");
const C = require("../lib/common");

function read(file) { try { return fs.readFileSync(file, "utf8"); } catch (e) { return null; } }

function frontmatter(text) {
  const m = (text || "").match(/^---\n([\s\S]*?)\n---\n/);
  const out = { skills: [] };
  if (!m) return out;
  let inSkills = false;
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (kv) {
      inSkills = kv[1] === "skills" && !kv[2];
      if (!inSkills) out[kv[1]] = kv[2].replace(/^"(.*)"$/, "$1");
      continue;
    }
    const item = line.match(/^\s+-\s+(\S+)/);
    if (inSkills && item) out.skills.push(item[1]);
  }
  return out;
}

function onDemandSkills(text) {
  const section = ((text || "").match(/## Skills\n\n([\s\S]*?)\n\n/) || [])[1] || "";
  return (section.match(/^- `([\w-]+)` \(load it with the Skill tool/gm) || []).map((l) => l.match(/`([\w-]+)`/)[1]);
}

// The main agent has its always-loaded skills written into its own file, each under a marker.
function builtInSkills(text) {
  return ((text || "").match(/<!-- skill: ([\w-]+) -->/g) || []).map((m) => m.match(/<!-- skill: ([\w-]+) -->/)[1]);
}

function teamNotes(text) {
  const m = (text || "").match(/<!-- crew:team-begin[^>]*-->\n?([\s\S]*?)<!-- crew:team-end -->/);
  if (!m) return "no section";
  const body = m[1].trim();
  if (!body || body === "None yet.") return "none yet";
  return `${body.split("\n").filter((l) => l.trim()).length} line(s)`;
}

function list(project) {
  const cfg = C.loadConfig(project);
  const guard = C.readJson(path.join(C.crewDir(project), "guard.json"), {});
  const version = (read(path.join(C.crewDir(project), "VERSION")) || "").trim() || "unknown";
  const brain = cfg.brainDir || C.DEFAULT_BRAIN_DIR;
  const names = cfg.roster && cfg.roster.length ? cfg.roster.map((r) => (typeof r === "string" ? r : r.name)) : [];
  const members = names.map((name) => {
    // A project that is not set up for Claude Code keeps each member's file in the crew's own folder.
    const file = [path.join(project, ".claude", "agents", "crew", `${name}.md`), path.join(C.crewDir(project), "agents", `${name}.md`)].find((f) => fs.existsSync(f)) || path.join(project, ".claude", "agents", "crew", `${name}.md`);
    const text = read(file);
    const fm = frontmatter(text);
    const notesFile = path.join(project, brain, "current", "crew", `${name}.md`);
    let studied = null;
    try { studied = C.today(fs.statSync(notesFile).mtime); } catch (e) { studied = null; }
    const rule = (guard.agentRules || {})[name];
    // The main agent is the person's own session: it has no model of its own and no write limits.
    const isMain = name === cfg.mainAgent || name === "crew-main";
    const builtIn = builtInSkills(text);
    return {
      name,
      found: text !== null,
      role: isMain ? "Main session" : (fm.description || "").split(/[.(]/)[0].replace(/ for .*$/, "").trim(),
      model: fm.model || (isMain ? "your session's model" : "default"),
      preloaded: fm.skills.length ? fm.skills : builtIn,
      builtIn: !fm.skills.length && builtIn.length > 0,
      onDemand: onDemandSkills(text),
      mayChange: isMain && !(rule && rule.writeOnly) ? "anything you ask it to: it is your own session" : rule && rule.writeOnly ? `only ${rule.writeOnly.map((p) => p.split("{{brainDir}}").join(brain)).slice(0, 3).join(", ")}${rule.writeOnly.length > 3 ? ` and ${rule.writeOnly.length - 3} more` : ""}` : "code in its area",
      teamNotes: teamNotes(text),
      studied,
    };
  });
  return { project: cfg.projectName || path.basename(project), version, kitVersion: installedKitVersion(), brain, profile: C.loadSettings(project).models.profile,
    // Study notes belong to a crew that has a study command. Other kinds get no hint about it.
    canStudy: !Array.isArray(cfg.crewCommands) || cfg.crewCommands.includes("study"), members };
}

// What a member may change, in a few words.
function shortChange(m) {
  if (/^anything/.test(m.mayChange)) return "anything you ask";
  const parts = m.mayChange.replace(/^only /, "").split(/, | and /);
  const more = m.mayChange.match(/and (\d+) more$/);
  const extra = (parts.length - 1 - (more ? 1 : 0)) + (more ? Number(more[1]) : 0);
  return /^only /.test(m.mayChange) ? `only ${parts[0]}${extra > 0 ? ` and ${extra} more` : ""}` : m.mayChange;
}

// One line per member: enough to see who is on the crew and what each may touch.
function renderShort(r) {
  if (!r.members.length) return "Project Crew isn't set up here yet. Run /crew-setup first.";
  const width = Math.max(...r.members.map((m) => m.name.length));
  const lines = [`The crew of ${r.project} (kit ${r.version}, brain ${r.brain}/, ${r.profile} profile)`, ""];
  for (const m of r.members) {
    if (!m.found) { lines.push(`${m.name.padEnd(width)}  agent file missing in .claude/agents/crew/`); continue; }
    lines.push(`${m.name.padEnd(width)}  ${m.role}, ${m.model}. May change: ${shortChange(m)}${/line/.test(m.teamNotes) ? `. Team notes: ${m.teamNotes}` : ""}`);
  }
  return lines.join("\n") + hints(r, true);
}

function hints(r, short) {
  const out = [];
  const unstudied = r.canStudy ? r.members.filter((m) => m.found && !m.studied).map((m) => m.name) : [];
  if (unstudied.length === r.members.length && unstudied.length > 1) out.push("Nobody has studied the project yet. Run: /crew-study");
  else if (unstudied.length) out.push(`No study notes yet for ${unstudied.join(", ")}. Run: /crew-study ${unstudied.join(" ")}`);
  if (r.kitVersion && r.version !== "unknown" && newer(r.kitVersion, r.version)) out.push(`A newer kit is installed (${r.kitVersion}). Run: /crew-setup --upgrade`);
  if (short) out.push("For each member's skills and notes: /crew-list details");
  return out.length ? "\n\n" + out.join("\n") : "";
}

function render(r) {
  if (!r.members.length) return "Project Crew isn't set up here yet. Run /crew-setup first.";
  const lines = [`The crew of ${r.project} (kit ${r.version}, brain ${r.brain}/, ${r.profile} profile)`, ""];
  for (const m of r.members) {
    if (!m.found) { lines.push(`${m.name}: agent file missing in .claude/agents/crew/`, ""); continue; }
    lines.push(`${m.name}  ${m.role}, ${m.model}`);
    lines.push(`  Skills${m.builtIn ? " (written into its instructions)" : ""}: ${m.preloaded.join(", ") || "none"}${m.onDemand.length ? `; on demand: ${m.onDemand.join(", ")}` : ""}`);
    lines.push(`  May change: ${m.mayChange}`);
    lines.push(`  Team notes: ${m.teamNotes}.${r.canStudy ? ` Study notes: ${m.studied ? `updated ${m.studied}` : "not yet"}` : ""}`);
    lines.push("");
  }
  return (lines.join("\n").trimEnd() + hints(r, false)).trimEnd();
}

function newer(a, b) {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

// The installed kit's version: next to this script when it runs from the kit, else the usual install path.
function installedKitVersion() {
  for (const f of [process.env.CREW_KIT_VERSION_FILE, path.resolve(__dirname, "..", "..", "VERSION"), path.join(process.env.HOME || "", ".claude", "skills", "crew", "VERSION")]) {
    const v = f && (read(f) || "").trim();
    if (v && /^\d+\.\d+/.test(v)) return v;
  }
  return null;
}

function main() {
  const args = process.argv.slice(2);
  const pi = args.indexOf("--project");
  const project = path.resolve(pi >= 0 ? args[pi + 1] : process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const r = list(project);
  // One member, named with or without the crew- prefix, is always shown in full.
  const mi = args.indexOf("--member");
  const want = mi >= 0 ? String(args[mi + 1] || "") : "";
  if (want) r.members = r.members.filter((m) => m.name === want || m.name === `crew-${want}`);
  if (want && !r.members.length) { console.log(`No crew member called ${want}. Run /crew-list to see the crew.`); return; }
  const details = args.includes("--details") || Boolean(want);
  console.log(args.includes("--json") ? JSON.stringify(r, null, 2) : details ? render(r) : renderShort(r));
}

if (require.main === module) main();

module.exports = { list, render, renderShort, frontmatter };
