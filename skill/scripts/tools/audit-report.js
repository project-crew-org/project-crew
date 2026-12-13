#!/usr/bin/env node
// Turns the crew audit log into a short report: per crew member, what it read, changed and ran, and what was blocked.
// Usage: node audit-report.js [today|YYYY-MM-DD] [--session ID] [--agent NAME] [--project DIR] [--md]
"use strict";

const fs = require("fs");
const path = require("path");
const C = require("../lib/common");

function parseArgs(argv) {
  const opts = { date: C.today(), project: process.env.CLAUDE_PROJECT_DIR || process.cwd(), md: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--session") opts.session = argv[++i];
    else if (a === "--agent") opts.agent = argv[++i];
    else if (a === "--project") opts.project = path.resolve(argv[++i]);
    else if (a === "--md") opts.md = true;
    else if (/^\d{4}-\d{2}-\d{2}$/.test(a)) opts.date = a;
    else if (a === "today") opts.date = C.today();
  }
  return opts;
}

function load(opts) {
  const file = path.join(C.crewDir(opts.project), "audit", opts.date + ".jsonl");
  if (!fs.existsSync(file)) return { file, events: [] };
  const events = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => {
    try { return JSON.parse(l); } catch (err) { return null; }
  }).filter(Boolean);
  return {
    file,
    events: events.filter((e) => (!opts.session || e.session === opts.session) && (!opts.agent || e.agent === opts.agent || e.agent === `crew-${opts.agent}`)),
  };
}

// One readable line per item: the first line of a command or path, at most 80 characters.
function short(x, max = 80) {
  const first = String(x == null ? "" : x).split("\n")[0].trim();
  return first.length > max ? first.slice(0, max - 3) + "..." : first;
}

function top(list, n = 3) {
  const counts = new Map();
  for (const x of list.map((v) => short(v))) counts.set(x, (counts.get(x) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => (v > 1 ? `${k} (${v})` : k));
}

function summarise(events) {
  const agents = new Map();
  const get = (name) => {
    if (!agents.has(name)) agents.set(name, { read: [], change: [], run: [], skill: [], mcp: [], external: [], delegate: [], blocked: [], ask: [], untrusted: [], runs: 0 });
    return agents.get(name);
  };
  const commands = [];
  for (const e of events) {
    const a = get(e.agent || "main");
    if (e.event === "command") commands.push(e.target);
    else if (e.event === "agent_start") a.runs++;
    else if (e.event === "blocked") a.blocked.push(`${e.target} (${e.rule})`);
    else if (e.event === "ask") a.ask.push(e.target);
    else if (e.event === "untrusted_flag") a.untrusted.push(e.target);
    else if (a[e.event]) a[e.event].push(e.target);
  }
  return { agents, commands };
}

function render({ agents, commands }, opts, file) {
  const lines = [];
  const h = (t) => lines.push(opts.md ? `## ${t}` : t);
  h(`Crew audit for ${opts.date}${opts.session ? `, session ${opts.session}` : ""}${opts.agent ? `, agent ${opts.agent}` : ""}`);
  if (!agents.size) {
    lines.push(`No crew activity logged yet (${path.relative(opts.project, file)}).`);
    return lines.join("\n");
  }
  if (commands.length) lines.push(`Crew commands: ${commands.join(", ")}`);
  lines.push("");
  const order = [...agents.keys()].sort((x, y) => (x === "main" ? -1 : y === "main" ? 1 : x.localeCompare(y)));
  let blockedTotal = 0;
  for (const name of order) {
    const a = agents.get(name);
    blockedTotal += a.blocked.length;
    const label = name === "main" ? "main session" : `${name}${a.runs ? ` (ran ${a.runs}x)` : ""}`;
    lines.push(opts.md ? `### ${label}` : `[${label}]`);
    const row = (title, list, showTop = true) => {
      if (!list.length) return;
      const detail = showTop ? `: ${top(list).join(", ")}` : "";
      lines.push(`${opts.md ? "- " : "  "}${title} ${list.length}${detail}`);
    };
    row("read", a.read);
    row("changed", [...new Set(a.change)], true);
    row("ran", a.run);
    row("used skills", a.skill);
    row("handed work to", a.delegate);
    row("MCP calls", a.mcp);
    row("web/external", a.external);
    row("asked a person to approve", a.ask);
    row("flagged untrusted text", a.untrusted);
    if (a.blocked.length) {
      lines.push(`${opts.md ? "- " : "  "}BLOCKED ${a.blocked.length}:`);
      for (const b of a.blocked.slice(-5)) lines.push(`${opts.md ? "  - " : "    - "}${short(b, 120)}`);
    }
  }
  lines.push("");
  const crew = order.filter((n) => n !== "main").length;
  lines.push(`${crew} crew member${crew === 1 ? "" : "s"} worked today. ${blockedTotal} action${blockedTotal === 1 ? " was" : "s were"} blocked by the guard.`);
  return lines.join("\n");
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { file, events } = load(opts);
  console.log(render(summarise(events), opts, file));
}

if (require.main === module) main();

module.exports = { summarise, render, short };
