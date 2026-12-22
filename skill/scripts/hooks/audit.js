#!/usr/bin/env node
// Project Crew audit (PostToolUse, SubagentStart, SubagentStop, UserPromptSubmit).
// Appends one redacted line per event to .claude/crew/audit/YYYY-MM-DD.jsonl. Never blocks, never prints.
"use strict";

const path = require("path");
const C = require("../lib/common");

const KIND = {
  Read: "read", Grep: "read", Glob: "read", NotebookRead: "read",
  Edit: "change", Write: "change", MultiEdit: "change", NotebookEdit: "change", apply_patch: "change",

  Bash: "run", Agent: "delegate", Task: "delegate", WebFetch: "external", WebSearch: "external",
  Skill: "skill",
};

function relative(project, p) {
  if (!p) return p;
  const rel = path.relative(project, path.resolve(project, String(p)));
  return rel.startsWith("..") ? String(p) : rel;
}

function toolTarget(project, tool, input) {
  if (tool === "Agent" || tool === "Task") return C.redact(`${input.subagent_type || "agent"}: ${input.description || ""}`, 120);
  if (tool === "Skill") return C.redact(String(input.skill || input.name || ""), 80);
  if (input.file_path || input.notebook_path) return relative(project, input.file_path || input.notebook_path);
  // Codex changes files with a patch that names each one. The first is recorded, with how many more there are.
  if (tool === "apply_patch") {
    const files = String(input.command || input.patch || "").split("\n").map((l) => (l.match(/^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+?)\s*$/) || [])[1]).filter(Boolean);
    return files.length ? relative(project, files[0]) + (files.length > 1 ? ` (+${files.length - 1} more)` : "") : "";
  }
  if (input.command) return C.redact(input.command, 200);
  if (input.url) return C.redact(input.url, 200);
  if (input.path || input.pattern) return C.redact([input.pattern, input.path].filter(Boolean).join(" in "), 200);
  return "";
}

function failed(response) {
  if (!response || typeof response !== "object") return false;
  return Boolean(response.is_error || response.error || response.interrupted);
}

function record(payload, project) {
  const base = { ts: new Date().toISOString(), session: payload.session_id };
  const ev = payload.hook_event_name;
  if (ev === "PostToolUse") {
    const tool = payload.tool_name || "";
    const kind = tool.startsWith("mcp__") ? "mcp" : KIND[tool] || "tool";
    return Object.assign(base, {
      agent: C.agentOf(payload),
      agent_id: payload.agent_id || undefined,
      event: kind,
      tool,
      target: toolTarget(project, tool, payload.tool_input || {}),
      ok: !failed(payload.tool_response),
    });
  }
  if (ev === "SubagentStart" || ev === "SubagentStop") {
    if (!payload.agent_type) return null; // harness-internal helpers have no type
    // The main session's own background helpers carry the main agent's name: not a crew member's run.
    if (payload.agent_type === C.mainAgentOf(payload)) return null;
    return Object.assign(base, { agent: payload.agent_type, agent_id: payload.agent_id, event: ev === "SubagentStart" ? "agent_start" : "agent_stop" });
  }
  if (ev === "UserPromptSubmit") {
    const prompt = String(payload.prompt || "").trim();
    if (!/^\/crew\b/.test(prompt)) return null; // only crew commands, never what people type in general
    return Object.assign(base, { agent: "main", event: "command", target: C.redact(prompt, 80) });
  }
  return null;
}

async function main() {
  const { payload } = await C.readStdin();
  if (!payload) return;
  const project = C.projectDir(payload);
  // The guard asked the person about this call, and it ran: they said yes. The same question is not asked again
  // for a while in this session. (In Codex the crew's ask tool does this itself.)
  if (payload.hook_event_name === "PostToolUse") {
    try {
      const id = C.callId(payload);
      const asked = C.readAsk(project, id);
      if (asked && !asked.command && asked.session === payload.session_id) {
        C.removeAsk(project, id);
        if (!failed(payload.tool_response)) C.rememberApproval(project, asked.session, asked.key);
      }
    } catch (err) { /* asking again next time is fine */ }
  }
  const line = record(payload, project);
  if (line) C.appendLine(C.auditFile(project), line);
}

if (require.main === module) main().catch(() => {});

module.exports = { record };
