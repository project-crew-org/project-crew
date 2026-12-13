---
name: crew-verify
description: "Check the brain against the code: the sections whose code changed, expired facts, and sections not marked yet. Proposes edits; you approve. Input: nothing, a section, a file, or all."
argument-hint: "[\"section\" | file | all]"
disable-model-invocation: true
---

Run the Project Crew command `verify`, exactly as if the person had typed `/crew verify $ARGUMENTS`.

The kit is in `~/.claude/skills/crew`. Read `~/.claude/skills/crew/SKILL.md` for the rules every command follows, then read `~/.claude/skills/crew/commands/verify.md` and follow it with this input: $ARGUMENTS
