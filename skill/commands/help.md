# /crew-help [what you want to do]

Help with the crew's commands. With no input, show them grouped by what people want to do. With a goal in plain words, say which command fits.

## No input

Read `.claude/crew/config.json` for `crewType`. Show the table in `KIT/crews/<crewType>/help.md` as it is: those are this folder's own commands. Then show this one, the commands every crew has:

| Want to | Run |
|---|---|
| Set up or update the crew | `/crew-setup`, `/crew-update` |
| See the crew | `/crew-list` |
| See what the crew did, or what it blocks | `/crew-audit`, `/crew-guard` |
| Remove the crew from this folder | `/crew-uninstall` |

In a folder with no crew yet, show only this table and say that `/crew-setup` adds the commands for the kind of crew the folder gets.

Then one line: "Type `/crew-` to see them all, or tell `/crew-help` what you want to do."

## A goal

1. Read the goal. Pick the one command that fits best from the two tables (and the command's own file if you need to check what it does: `KIT/crews/<crewType>/commands/<command>.md`, or `KIT/commands/<command>.md` for the ones every crew has).
2. Answer with the exact command in its own fenced code block, with its input filled in from the goal, so it can be copied in one click. Then one line on what the person will get from it. If two commands fit, give the better one first; the other also goes in its own code block.
3. Don't run the command. The person runs it.
