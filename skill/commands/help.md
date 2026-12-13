# /crew-help [what you want to do]

Help with the crew's commands. With no input, show them grouped by what people want to do. With a goal in plain words, say which command fits.

## No input

If `.claude/crew/config.json` names a `crewType` other than `software`, show the table in `KIT/crews/<crewType>/help.md` instead of this one. In a folder with no crew yet, show only the first row and say that `/crew-setup` adds the commands for the kind of crew the folder gets.

Show this, as it is:

| Want to | Run |
|---|---|
| Set up or update the crew | `/crew-setup`, `/crew-update`, `/crew-study` (the crew learns the project) |
| See the crew | `/crew-list` |
| Start the day | `/crew-standup` |
| Prepare a meeting, or record one | `/crew-prep "<meeting>"`, `/crew-learn` |
| Find out why something was decided | `/crew-why "<topic>"` |
| Check the brain against the code | `/crew-verify`, `/crew-verify "<section>"` |
| Turn a request into a spec | `/crew-spec "<request>"` |
| Build or review a change | `/crew-build "<task>"`, `/crew-review <branch or PR>` |
| Check or fix security | `/crew-secure`, `/crew-remediate <finding>` |
| Help someone new | `/crew-onboard <role>` |
| Get help leading people (private) | `/crew-coach "<what you need>"` |
| See what the crew did, or what it blocks | `/crew-audit`, `/crew-guard` |
| Remove the crew from this project | `/crew-uninstall` |

Then one line: "Type `/crew-` to see them all, or tell `/crew-help` what you want to do."

## A goal

1. Read the goal. Pick the one command that fits best from the table above (and `KIT/commands/<command>.md` if you need to check what it does).
2. Answer with the exact command in its own fenced code block, with its input filled in from the goal, so it can be copied in one click. Then one line on what the person will get from it. If two commands fit, give the better one first; the other also goes in its own code block.
3. Don't run the command. The person runs it.
