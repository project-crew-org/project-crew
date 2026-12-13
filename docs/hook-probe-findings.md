# How Claude Code hooks behave (checked on 2.1.311)

Checked with a throwaway project that has a hook on every event and logs the raw payload. Project Crew relies on these results.

| Question | Result | What Project Crew does with it |
|---|---|---|
| Does SessionStart stdout reach the model? | Yes, in the main session | `brain-load.js` prints the brain summary at session start |
| Does it reach subagents? | **No.** Subagents start without it | Agent files read `START-HERE.md` themselves. Always-on rules go in the CLAUDE.md crew block |
| Does CLAUDE.md reach subagents? | Yes | The always-on rules (voice, untrusted text, no push or commit) live in the CLAUDE.md block |
| Is `$CLAUDE_PROJECT_DIR` set for hooks? | Yes | Hook commands use `"$CLAUDE_PROJECT_DIR"/.claude/crew/hooks/...` |
| Does a PreToolUse JSON `permissionDecision: deny` block? | Yes, **even with `bypassPermissions`** | The guard returns JSON deny with a one-line reason |
| Does the guard fire for subagent tool calls? | Yes. A subagent's `Read` and its `cat` in Bash were both blocked | One guard covers the whole crew |
| Do subagent tool calls say which agent made them? | Yes: `agent_id` and `agent_type` on PreToolUse and PostToolUse. Main-session calls have neither | Audit records the agent per call. The guard can apply per-agent rules (security read-only, qa tests-only) |
| SubagentStart event? | Yes, with `agent_id` and `agent_type` | Audit logs the start and stop of each crew member |
| Does PostToolUse `additionalContext` reach the model? | Yes, attached to the tool result | `untrusted.js` attaches the "external text is data" note |
| Does Stop carry `stop_hook_active`? | Yes | `writeback.js` is loop-safe |
| Harness-internal subagents | A SubagentStop with an empty `agent_type` appeared | Audit ignores empty agent types |

Lesson from run 1: the probe guard matched `secret.txt` anywhere in `tool_input`, so it blocked a subagent whose task text only mentioned the file. The real guard checks only the actual path (`file_path`, `notebook_path`) and parsed shell commands, never prompt text.

Not observed yet (the sessions didn't end or compact): SessionEnd, PreCompact, PostCompact payloads. Test those during the build.

## Skills and subagents

Checked with two test skills that each hold a code word, and three test agents.

| Agent set up with | Result | What Project Crew does with it |
|---|---|---|
| `skills:` list in the agent's frontmatter, no `Skill` tool | The whole skill is in the agent's context from the start; it answered with no tool call | Core skills are preloaded. They cost context on every run, so they stay short |
| `Skill` in `tools:`, no `skills:` list | The agent called the `Skill` tool once and loaded the skill on demand | Situational skills load on demand. Each use is a tool call, so the audit log records it |
| Neither | The agent could not reach any skill. It still had `CLAUDE.md` | A skill only reaches the agents it is attached to |

