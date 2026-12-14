---
name: crew-verify
description: "Check the brain against the code. With nothing typed: only the sections whose code changed or that expired. Proposes corrections; you approve. Input: nothing, a section, a file, or all."
argument-hint: "[\"section\" | file | all]"
allowed-tools: Bash(node:*)
disable-model-invocation: true
---

The freshness report below was made by a script before you read this:

!`node ~/.claude/skills/crew/scripts/tools/freshness.js --brief 2>&1 || true`

The person typed this after the command: $ARGUMENTS

- **Nothing typed, and the report says nothing needs checking** (it starts with "Every marked section is fresh" or "Nothing in the brain is marked yet"): show the report exactly as it is, in a plain code block, with nothing before or after it. Use no tools and start no agents. Don't reuse or repeat the result of an earlier check.
- **Anything else:** run the Project Crew command `verify`, exactly as if the person had typed `/crew verify $ARGUMENTS`. The kit is in `~/.claude/skills/crew`. Read `~/.claude/skills/crew/SKILL.md` for the rules every command follows, then read `~/.claude/skills/crew/crews/software/commands/verify.md` again, even if you read it earlier in this session, and follow it with this input: $ARGUMENTS
