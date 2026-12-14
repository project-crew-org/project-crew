---
name: crew-remediate
description: "Fix a security finding on a branch with a test that fails before and passes after. Input: a finding ID, a dependency, or a description."
argument-hint: "<SEC-n | dependency | description>"
disable-model-invocation: true
---

Run the Project Crew command `remediate`, exactly as if the person had typed `/crew remediate $ARGUMENTS`.

The kit is in `~/.claude/skills/crew`. Read `~/.claude/skills/crew/SKILL.md` for the rules every command follows, then read `~/.claude/skills/crew/crews/software/commands/remediate.md` and follow it with this input: $ARGUMENTS
