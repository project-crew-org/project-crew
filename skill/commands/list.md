# /crew-list [details | member]

Show this project's crew. One line per member: who is on it, what each one is for, its model and what it may change.

Input after `list`: nothing, `details`, or a member's name (with or without `crew-`).

## Steps

1. Nothing typed: run `node .claude/crew/tools/crew-list.js` (or `~/.claude/skills/crew/scripts/tools/crew-list.js` if the project copy is missing) and show its output as it is.
2. `details`: run it with `--details`. This adds each member's skills, Team notes and study notes.
3. A member's name: run it with `--member <name>`. This shows that one member in full.

The script adds the next step itself when there is one: the study command for members with no notes, and the upgrade command when a newer kit is installed. Add nothing to its output.
