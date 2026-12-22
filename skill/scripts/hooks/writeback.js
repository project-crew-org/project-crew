#!/usr/bin/env node
// Project Crew write-back reminder.
// Stop: if this session changed files but the brain has no record of it yet, ask once for a CHANGELOG and daily line.
//       Loop-safe: never fires when stop_hook_active is set, and nudges once per change.
//       In Codex it never asks: there the reply the person reads is the last message of the turn, and a
//       reminder at that point would put "logs updated" where their answer should be. The gap is saved for
//       the next session's briefing instead.
// SessionEnd (--end): can't ask anymore, so it saves the gap for the next session's briefing.
"use strict";

const fs = require("fs");
const path = require("path");
const C = require("../lib/common");

function sessionEvents(project, session) {
  const dir = path.join(C.crewDir(project), "audit");
  const events = [];
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith(".jsonl")).sort().slice(-2); } catch (err) { return events; }
  for (const f of files) {
    for (const line of fs.readFileSync(path.join(dir, f), "utf8").split("\n")) {
      if (!line) continue;
      try {
        const e = JSON.parse(line);
        if (e.session === session) events.push(e);
      } catch (err) { /* skip a broken line */ }
    }
  }
  return events;
}

// Index of the last code change that has no brain record after it, plus the files changed since the last record.
function gap(events, brain) {
  let lastRecord = -1;
  const changes = [];
  events.forEach((e, i) => {
    // The crew's own tools write the CHANGELOG and the daily log. Running one is a record too.
    if (e.event === "run" && /crew\/tools\/(changelog|daily-log)\.js/.test(String(e.target || ""))) { lastRecord = i; return; }
    if (e.event !== "change" || !e.target) return;
    const t = String(e.target).replace(/ \(\+\d+ more\)$/, "");
    const isRecord = t.startsWith(brain + "/") && (/CHANGELOG\.md$/.test(t) || /daily\.md$/.test(t));
    if (isRecord) lastRecord = i;
    else if (!t.startsWith(brain + "/") && !t.startsWith(".claude/")) changes.push({ i, t });
  });
  const open = changes.filter((c) => c.i > lastRecord);
  return { open, lastIndex: open.length ? open[open.length - 1].i : -1 };
}

async function main() {
  const { payload } = await C.readStdin();
  if (!payload) return;
  const project = C.projectDir(payload);
  const cfg = C.loadConfig(project);
  if (!cfg.brainDir || cfg.writeBack === false) return; // a kind of crew can switch the reminder off
  const brain = cfg.brainDir;
  const ending = process.argv.includes("--end") || payload.hook_event_name === "SessionEnd";
  // Codex names the turn in what it sends; Claude Code does not.
  const codex = payload.turn_id !== undefined;
  const pendingFile = path.join(C.crewDir(project), "state", "pending-writeback.json");
  const { open, lastIndex } = gap(sessionEvents(project, payload.session_id), brain);
  if (!open.length) {
    // Everything is recorded. A gap this same session noted earlier is closed.
    if (codex && (C.readJson(pendingFile, {}) || {}).session === payload.session_id) { try { fs.unlinkSync(pendingFile); } catch (err) { /* already gone */ } }
    return;
  }
  const files = [...new Set(open.map((c) => c.t))];
  const stateDir = path.join(C.crewDir(project), "state");

  if (ending || codex) {
    if (ending) C.appendLine(path.join(stateDir, "pending.log"), { ts: new Date().toISOString(), session: payload.session_id, files });
    try {
      fs.mkdirSync(stateDir, { recursive: true });
      fs.writeFileSync(path.join(stateDir, "pending-writeback.json"), JSON.stringify({ ts: new Date().toISOString(), session: payload.session_id, files }, null, 2));
    } catch (err) { /* nothing more to do */ }
    return;
  }

  if (payload.stop_hook_active) return;
  const stateFile = path.join(stateDir, `writeback-${payload.session_id}.json`);
  const state = C.readJson(stateFile, { nudgedIndex: -1 });
  if (state.nudgedIndex >= lastIndex) return; // already asked about these changes
  try {
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(stateFile, JSON.stringify({ nudgedIndex: lastIndex }));
  } catch (err) { return; } // without state we could loop, so stay quiet
  const me = C.readJson(path.join(stateDir, "me.json"), {});
  const daily = me.id ? `${brain}/personal/${me.id}/daily.md` : "your daily log";
  const shown = files.slice(0, 4).join(", ") + (files.length > 4 ? ` and ${files.length - 4} more` : "");
  process.stdout.write(JSON.stringify({
    decision: "block",
    reason: `Project Crew write-back: this session changed ${shown}, and the brain has no record of it yet. Add one line to ${brain}/CHANGELOG.md (node .claude/crew/tools/changelog.js "<line>") and one to ${daily} (node .claude/crew/tools/daily-log.js "<line>"), in the team voice. If it was only a throwaway experiment, say that in one line instead. Do it quietly: the person's answer is what you already wrote, so don't replace it with a report about the logs.`,
  }));
}

if (require.main === module) main().catch(() => {});

module.exports = { gap };
