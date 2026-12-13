---
name: crew-guard
description: "What the guard blocks and the last blocks, or a live test of every rule. Input: nothing, test, or explain and a rule name."
argument-hint: "[status | test | explain <rule>]"
disable-model-invocation: true
context: fork
agent: general-purpose
model: haiku
---

Run the Project Crew command `guard`, exactly as if the person had typed `/crew guard $ARGUMENTS`.

The kit is in `~/.claude/skills/crew`. Read `~/.claude/skills/crew/SKILL.md` for the rules every command follows, then read `~/.claude/skills/crew/commands/guard.md` and follow it with this input: $ARGUMENTS

You run on your own, apart from the person's session, and your last message is shown to them as it is. So end with the finished answer, ready to read, and don't ask questions: if something needs the person's choice, say what it is and the command to run.
