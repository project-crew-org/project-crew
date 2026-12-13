---
name: crew-list
description: "The crew of this project, one line per member: role, model and what it may change. Input: nothing, details, or a member's name."
argument-hint: "[details | member]"
allowed-tools: Bash(node:*)
disable-model-invocation: true
---

The crew list below was made by a script before you read this, so there's nothing to look up:

!`node ~/.claude/skills/crew/scripts/tools/crew-list.js 2>&1 || true`

The person typed this after the command: $ARGUMENTS

- Nothing typed: show the list exactly as it is, in a plain code block, with nothing before or after it. Use no tools, unless the script didn't run at all; then follow `~/.claude/skills/crew/commands/list.md`.
- `details` or a member's name: follow `~/.claude/skills/crew/commands/list.md` for that input, and show only what its script prints.
