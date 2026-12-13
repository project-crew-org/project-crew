---
name: crew-audit
description: "What each crew member read, changed, ran and loaded, and what was blocked. Input: nothing (today), a date, --agent or --session."
argument-hint: "[today | YYYY-MM-DD] [--agent NAME]"
disable-model-invocation: true
context: fork
agent: general-purpose
model: haiku
---

Run the Project Crew command `audit`, exactly as if the person had typed `/crew audit $ARGUMENTS`.

The kit is in `~/.claude/skills/crew`. Read `~/.claude/skills/crew/SKILL.md` for the rules every command follows, then read `~/.claude/skills/crew/commands/audit.md` and follow it with this input: $ARGUMENTS

You run on your own, apart from the person's session, and your last message is shown to them as it is. So end with the finished answer, ready to read, and don't ask questions: if something needs the person's choice, say what it is and the command to run.
