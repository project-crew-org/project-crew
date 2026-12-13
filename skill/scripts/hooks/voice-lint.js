#!/usr/bin/env node
// Project Crew voice check (PostToolUse on Write, Edit, MultiEdit).
// For text people read (brain files, drafts), flags the things that make writing look AI-made.
// It checks only the text just written, and only reports: the agent fixes it, nothing is blocked.
"use strict";

const path = require("path");
const C = require("../lib/common");

const PHRASES = [
  "i hope this helps", "it's worth noting", "it is worth noting", "it's important to note", "it is important to note",
  "in summary", "in conclusion", "delve", "tapestry", "game-changer", "game changer", "in today's fast-paced",
  "let me know if you have any questions", "great question", "i'd be happy to", "as an ai", "navigate the complexities",
  "seamlessly", "unlock the power", "elevate your", "a testament to", "rest assured", "needless to say",
];

const CHECKS = [
  ["em or en dash (use a hyphen, comma or brackets)", /[\u2013\u2014]/],
  ["curly quote (use straight quotes)", /[\u2018\u2019\u201C\u201D]/],
  ["\"Not X. It's Y.\" shape (say what it is, once)", /\bNot [^.\n]{2,60}\.\s+(It's|It is|It was|They're|They are)\b/],
];

const SKIP = ["{{brainDir}}/archive/**", "{{brainDir}}/reference/**", "{{brainDir}}/scratch/**", "**/bare-meeting-notes.md", "**/*.prompt.md"];

function writtenText(tool, input) {
  if (tool === "Write") return String(input.content || "");
  if (tool === "Edit") return String(input.new_string || "");
  if (tool === "MultiEdit") return (input.edits || []).map((e) => e.new_string || "").join("\n");
  return "";
}

function lint(text) {
  const issues = [];
  text.split("\n").forEach((line, idx) => {
    if (/^\s*```/.test(line) || /^\s{4}/.test(line)) return; // leave code alone
    for (const [name, re] of CHECKS) if (re.test(line)) issues.push(`line ${idx + 1}: ${name}`);
    const lower = line.toLowerCase();
    for (const p of PHRASES) if (lower.includes(p)) issues.push(`line ${idx + 1}: "${p}"`);
  });
  return issues;
}

function inScope(file, project, cfg) {
  const brain = cfg.brainDir || C.DEFAULT_BRAIN_DIR;
  if (!/\.(md|txt)$/i.test(file)) return false;
  const abs = path.resolve(project, file);
  const skip = (cfg.voiceSkip || SKIP).map((g) => g.split("{{brainDir}}").join(brain));
  if (C.matchAny(abs, skip, project)) return false;
  const scope = (cfg.voiceScope || ["{{brainDir}}/**", "**/*-review.md", "**/*-remediation.md"]).map((g) => g.split("{{brainDir}}").join(brain));
  return Boolean(C.matchAny(abs, scope, project));
}

async function main() {
  const { payload } = await C.readStdin();
  if (!payload || payload.hook_event_name !== "PostToolUse") return;
  const project = C.projectDir(payload);
  const cfg = C.loadConfig(project);
  if (!cfg.brainDir || cfg.voiceLint === false) return;
  const input = payload.tool_input || {};
  const file = input.file_path;
  if (!file || !inScope(file, project, cfg)) return;
  const issues = lint(writtenText(payload.tool_name, input));
  if (!issues.length) return;
  const shown = issues.slice(0, 8).join("; ") + (issues.length > 8 ? `; and ${issues.length - 8} more` : "");
  process.stdout.write(JSON.stringify({
    decision: "block",
    reason: `Voice check on ${path.relative(project, path.resolve(project, file))}: ${shown}. Fix these in the text you just wrote, following ${cfg.brainDir}/current/conventions/voice.md.`,
  }));
}

if (require.main === module) main().catch(() => {});

module.exports = { lint, inScope };
