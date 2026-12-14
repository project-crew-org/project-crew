#!/usr/bin/env node
// Project Crew compaction notes.
// PreCompact: Claude Code is about to replace a long conversation with a summary. What this prints becomes
// instructions for that summary, so the summary keeps what the work needs and drops what can be read again.
// The crew's rules are loaded again afterwards by the session brief. Never blocks.
"use strict";

const C = require("../lib/common");

function notes(cfg) {
  const brain = cfg.brainDir || "the brain";
  const out = [
    "Project Crew: what this summary should keep.",
    "- Keep: what the person asked for; what they approved or refused; decisions made and why; the task in hand and its next step; the names of files changed and commands that mattered; anything the crew's guard blocked.",
    `- Drop: file contents and tool output that can be read again; text copied from ${brain}/ (it is on disk and is read again when needed); finished side tasks beyond one line each.`,
    "- The crew's rules are loaded again after the summary. Don't copy them into it.",
  ];
  // A kind of crew can add what matters for its work.
  for (const line of Array.isArray((cfg.brief || {}).keep) ? cfg.brief.keep : []) out.push(`- Keep: ${String(line).slice(0, 300)}`);
  return out.join("\n");
}

function main() {
  let payload = {};
  try { payload = JSON.parse(require("fs").readFileSync(0, "utf8") || "{}"); } catch (err) { payload = {}; }
  const cfg = C.loadConfig(C.projectDir(payload));
  if (!cfg.brainDir) return;
  process.stdout.write(notes(cfg) + "\n");
}

if (require.main === module) { try { main(); } catch (err) { /* a hook must never break the session */ } }

module.exports = { notes };
