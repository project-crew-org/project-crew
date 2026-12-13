#!/usr/bin/env node
// Adds one line to the person's daily log, under today's heading, in the heading format the log already uses.
// Usage: node daily-log.js "<line>" [--todo] [--date YYYY-MM-DD] [--project DIR]
//   --todo  writes "- [ ] <line>" (a plan item) instead of "- [x] <line>" (done)
//   --date  the day as the person sees it, when the machine's date differs (time zones)
"use strict";

const fs = require("fs");
const path = require("path");
const C = require("../lib/common");

const ISO = /^##\s+(\d{4})-(\d{2})-(\d{2})/;
const US = /^##\s+(\d{2})\.(\d{2})\.(\d{4})/;

// The format of the newest dated heading: "iso" (2026-12-10) or "us" (12.10.2026). New logs use iso.
function headingFormat(text) {
  const headings = (text || "").split("\n").filter((l) => ISO.test(l) || US.test(l));
  const last = headings[headings.length - 1];
  return last && US.test(last) ? "us" : "iso";
}

function formatDay(isoDay, format) {
  const [y, m, d] = isoDay.split("-");
  return format === "us" ? `${m}.${d}.${y}` : isoDay;
}

// Returns the new file text with the line added under today's heading.
function addLine(text, line, isoDay, opts = {}) {
  const format = headingFormat(text);
  const heading = `## ${formatDay(isoDay, format)}`;
  const item = /^\s*-\s/.test(line) ? line.trim() : `- [${opts.todo ? " " : "x"}] ${line.trim()}`;
  let out = text || "";
  if (out && !out.endsWith("\n")) out += "\n";
  const headings = out.split("\n").filter((l) => /^##\s+\S/.test(l));
  const lastHeading = headings[headings.length - 1] || "";
  if (lastHeading.trim() === heading || lastHeading.startsWith(heading + " ")) {
    out += item + "\n";
  } else {
    out += `${out ? "\n" : ""}${heading}\n${item}\n`;
  }
  return { text: out, heading };
}

function parseArgs(argv) {
  const opts = { project: process.env.CLAUDE_PROJECT_DIR || process.cwd(), todo: false, date: null, line: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--todo") opts.todo = true;
    else if (a === "--date") opts.date = argv[++i];
    else if (a === "--project") opts.project = path.resolve(argv[++i]);
    else if (opts.line === null) opts.line = a;
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.line || !opts.line.trim()) {
    console.error('Usage: node daily-log.js "<line>" [--todo] [--date YYYY-MM-DD]');
    process.exit(2);
  }
  if (opts.date && !/^\d{4}-\d{2}-\d{2}$/.test(opts.date)) {
    console.error("--date must look like 2026-12-10");
    process.exit(2);
  }
  const cfg = C.loadConfig(opts.project);
  const me = C.readJson(path.join(C.crewDir(opts.project), "state", "me.json"), {});
  if (!cfg.brainDir || !me.id) {
    console.error("No crew personal layer here. Run /crew setup first.");
    process.exit(1);
  }
  const rel = path.join(cfg.brainDir, "personal", me.id, "daily.md");
  const file = path.join(opts.project, rel);
  let text = "";
  try { text = fs.readFileSync(file, "utf8"); } catch (err) {
    text = `# Daily log: ${me.name || me.id}\n\nOldest first. One section per day. Standups are built from here.\n`;
  }
  const isoDay = opts.date || process.env.CREW_TODAY || C.today();
  const result = addLine(text, opts.line, isoDay, { todo: opts.todo });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, result.text);
  console.log(`Added to ${rel} under ${result.heading}`);
}

if (require.main === module) main();

module.exports = { addLine, headingFormat, formatDay };
