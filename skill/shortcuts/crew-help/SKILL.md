---
name: crew-help
description: "Which crew command to use. With no input, all commands by what you want to do. Input: nothing, or what you want to do in plain words."
argument-hint: "[what you want to do]"
disable-model-invocation: true
context: fork
agent: general-purpose
model: haiku
---

Run the Project Crew command `help`, exactly as if the person had typed `/crew help $ARGUMENTS`.

The kit is in `~/.claude/skills/crew`. Read `~/.claude/skills/crew/SKILL.md` for the rules every command follows, then read `~/.claude/skills/crew/commands/help.md` and follow it with this input: $ARGUMENTS

You run on your own, apart from the person's session, and your last message is shown to them as it is. So end with the finished answer, ready to read, and don't ask questions: if something needs the person's choice, say what it is and the command to run.
