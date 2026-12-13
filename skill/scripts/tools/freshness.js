#!/usr/bin/env node
// How fresh the project brain is: each section, what code it covers, when it was last verified, and what changed since.
// Reads files and git; changes nothing. Used by /crew-verify and the session brief.
// Usage: node freshness.js [--project DIR] [--json] [--all]
//   --all  also list fresh sections (by default only the ones to check)
"use strict";

const path = require("path");
const F = require("../lib/freshness");

function render(r, all) {
  if (!r) return "Project Crew isn't set up here yet. Run /crew-setup first.";
  const order = { drifted: 0, expired: 1, unmarked: 2, fresh: 3 };
  const rows = r.sections.filter((s) => all || s.status !== "fresh").sort((a, b) => order[a.status] - order[b.status] || b.changed.length - a.changed.length);
  const counts = ["drifted", "expired", "unmarked", "fresh"].map((k) => `${r.sections.filter((s) => s.status === k).length} ${k}`).join(", ");
  const lines = [`Brain freshness (${r.brainDir}/, ${r.today}, verify every ${r.settings.verifyDays} days): ${counts}`, ""];
  if (!rows.length) return lines.concat(["Every marked section is fresh."]).join("\n");
  // Unmarked sections are shown per file: a file is marked once, under its title.
  const unmarked = new Map();
  for (const s of rows.filter((x) => x.status === "unmarked")) unmarked.set(s.file, (unmarked.get(s.file) || 0) + 1);
  for (const s of rows.filter((x) => x.status !== "unmarked")) {
    lines.push(`${s.status.toUpperCase()}  ${s.file}:${s.line} "${s.heading}"`);
    if (s.verified) lines.push(`  Verified ${s.verified}${s.ref ? ` against ${s.ref}` : ""} (${s.age} days ago). Covers: ${s.covers.length ? s.covers.join(", ") : "nothing named"}`);
    else lines.push("  No Covers or Verified line yet.");
    if (s.changed.length) lines.push(`  Changed since: ${s.changed.slice(0, 5).join(", ")}${s.changed.length > 5 ? ` and ${s.changed.length - 5} more` : ""}`);
  }
  for (const [file, n] of unmarked) lines.push(`UNMARKED  ${file}: ${n} section${n === 1 ? "" : "s"} with no Covers or Verified line`);
  return lines.join("\n");
}

function main() {
  const args = process.argv.slice(2);
  const pi = args.indexOf("--project");
  const project = path.resolve(pi >= 0 ? args[pi + 1] : process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const r = F.report(project);
  console.log(args.includes("--json") ? JSON.stringify(r, null, 2) : render(r, args.includes("--all")));
}

if (require.main === module) main();

module.exports = { render };
