#!/usr/bin/env node
// Adds one line to the brain's CHANGELOG.md, under today's heading. The file is newest first:
// today's heading goes above the older ones, in the date format the file already uses.
// Usage: node changelog.js "<line>" [--date YYYY-MM-DD] [--project DIR]
"use strict";

const fs = require("fs");
const path = require("path");
const C = require("../lib/common");
const { formatDay } = require("./daily-log");

const DATED = /^##\s+(\d{4}-\d{2}-\d{2}|\d{2}\.\d{2}\.\d{4})\b/;

// Returns the new file text with the line under today's heading, which is kept at the top.
function addLine(text, line, isoDay) {
  const lines = (text || "# Changelog\n\nWhat changed each day in the project and the brain. Newest first. One short line per change.\n").replace(/\s*$/, "\n").split("\n");
  const first = lines.findIndex((l) => DATED.test(l));
  const format = first >= 0 && /^##\s+\d{2}\.\d{2}\.\d{4}/.test(lines[first]) ? "us" : "iso";
  const heading = `## ${formatDay(isoDay, format)}`;
  const item = `- ${line.trim().replace(/^-\s+/, "")}`;
  if (first >= 0 && (lines[first].trim() === heading || lines[first].startsWith(heading + " "))) {
    let end = first + 1;
    while (end < lines.length && /^\s*[-*]\s/.test(lines[end])) end++;
    lines.splice(end, 0, item);
  } else {
    const at = first >= 0 ? first : lines.length - 1;
    lines.splice(at, 0, heading, item, "");
  }
  return { text: lines.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\s*$/, "\n"), heading };
}

function main() {
  const args = process.argv.slice(2);
  const opts = { project: process.env.CLAUDE_PROJECT_DIR || process.cwd(), date: null, line: null };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--date") opts.date = args[++i];
    else if (args[i] === "--project") opts.project = path.resolve(args[++i]);
    else if (opts.line === null) opts.line = args[i];
  }
  if (!opts.line || !opts.line.trim()) { console.error('Usage: node changelog.js "<line>" [--date YYYY-MM-DD]'); process.exit(2); }
  if (opts.date && !/^\d{4}-\d{2}-\d{2}$/.test(opts.date)) { console.error("--date must look like 2026-12-10"); process.exit(2); }
  const cfg = C.loadConfig(opts.project);
  if (!cfg.brainDir) { console.error("Project Crew isn't set up here. Run /crew-setup first."); process.exit(1); }
  const rel = path.join(cfg.brainDir, "CHANGELOG.md");
  const file = path.join(opts.project, rel);
  let text = null;
  try { text = fs.readFileSync(file, "utf8"); } catch (e) { text = null; }
  const result = addLine(text, opts.line, opts.date || process.env.CREW_TODAY || C.today());
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, result.text);
  console.log(`Added to ${rel} under ${result.heading}`);
}

if (require.main === module) main();

module.exports = { addLine };
