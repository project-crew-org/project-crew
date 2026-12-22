#!/usr/bin/env node
// Changes one thing in this project's guard, when the person asked for it.
//   node .claude/crew/tools/guard-set.js list                         every rule and what it does now
//   node .claude/crew/tools/guard-set.js <rule> ask|block|allow       what one rule does
//   node .claude/crew/tools/guard-set.js protect <branch>             add a protected branch
//   node .claude/crew/tools/guard-set.js unprotect <branch>           take one off the list
//   node .claude/crew/tools/guard-set.js remember <minutes>           how long a yes is remembered (0: ask every time)
// The guard asks the person before any of these but "list" runs, and only the main session may run them.
// It writes .claude/crew/guard.json (and settings.json for "remember"). A company's layer is not changed by it.
"use strict";

const fs = require("fs");
const path = require("path");
const C = require("../lib/common");
const { DEFAULT_DECISIONS } = require("../hooks/guard");

const project = path.resolve(__dirname, "..", "..", "..");
const guardFile = path.join(C.crewDir(project), "guard.json");
const settingsFile = path.join(C.crewDir(project), "settings.json");
const LEVELS = ["ask", "block", "allow"];
const stop = (msg) => { console.error(msg); process.exit(2); };
const save = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");

const [what, value] = process.argv.slice(2);
const guard = C.readJson(guardFile, null);
if (!guard) stop("No guard.json in this project. Run the crew's setup first.");
const softwareCrew = (C.loadConfig(project).crewType || "software") === "software";
const levelOf = (rule) => (guard.decisions || {})[rule] || (rule === "secret-file" && !softwareCrew ? "block" : DEFAULT_DECISIONS[rule]);

if (!what || what === "list") {
  for (const rule of Object.keys(DEFAULT_DECISIONS)) console.log(`${rule.padEnd(22)} ${levelOf(rule)}${(guard.decisions || {})[rule] ? "  (set by the team)" : ""}`);
  console.log(`\nProtected branches: ${(guard.protectedBranches || []).join(", ") || "none"}`);
  console.log(`A yes is remembered for ${(C.loadSettings(project).guard || {}).rememberMinutes} minutes in a session.`);
  process.exit(0);
}

if (what === "protect" || what === "unprotect") {
  if (!value) stop(`Usage: guard-set.js ${what} <branch>`);
  const now = Array.isArray(guard.protectedBranches) ? guard.protectedBranches : ["main", "master", "develop", "release/*"];
  guard.protectedBranches = what === "protect" ? [...new Set(now.concat([value]))] : now.filter((b) => b !== value);
  save(guardFile, guard);
  console.log(`Protected branches are now: ${guard.protectedBranches.join(", ") || "none"}.`);
  process.exit(0);
}

if (what === "remember") {
  const minutes = Number(value);
  if (!Number.isFinite(minutes) || minutes < 0) stop("Usage: guard-set.js remember <minutes>");
  const settings = C.readJson(settingsFile, {}) || {};
  settings.guard = Object.assign({}, settings.guard, { rememberMinutes: minutes });
  save(settingsFile, settings);
  console.log(minutes ? `A yes is now remembered for ${minutes} minutes in a session.` : "The guard now asks every time.");
  process.exit(0);
}

if (!Object.prototype.hasOwnProperty.call(DEFAULT_DECISIONS, what)) stop(`"${what}" is not one of the guard's rules. Run "guard-set.js list" to see them.`);
if (!LEVELS.includes(value)) stop(`Usage: guard-set.js ${what} ask|block|allow`);
guard.decisions = Object.assign({}, guard.decisions, { [what]: value });
save(guardFile, guard);
const says = { ask: "asks the person first", block: "blocks", allow: "lets it through without a question" }[value];
console.log(`Done: for "${what}" the guard now ${says}. It applies right away.`);
if (fs.existsSync(path.join(C.crewDir(project), "company-guard.json"))) console.log("Note: this project has a company's layer. What the company names stays blocked whatever is set here.");
