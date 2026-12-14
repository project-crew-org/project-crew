# /crew-uninstall

Take Project Crew out of this project: exactly what setup added, and nothing else.
Nothing is removed until the person approves the plan. All removing is done by `.claude/crew/tools/uninstall.js`, never by hand, so the result is the same every time.

Input: `$ARGUMENTS` after the word `uninstall`. None needed.

## 1. Show the plan (removes nothing)

1. Run `node .claude/crew/tools/uninstall.js plan` and show its output as it is: what is removed, what is edited or restored, what is kept.
2. Say these plainly, in a few lines:
   - **The brain stays.** `<brainDir>/` holds the team's decisions, meetings and notes, and each person's daily log. The person deletes that folder themselves if they don't want it.
   - **`.claude/settings.json` keeps everything that isn't the crew's.** Only the crew's hooks and the `agent` line the crew set are taken out. If nothing else changed since setup, the file goes back to exactly how it was.
   - **Team notes go with the agents.** If the plan marks an agent as having the team's notes, offer to show them so the person can copy them first.
   - **It is for the whole repo.** Once the change is committed, the crew is gone for everyone who uses this repo.

## 2. Get one approval

Get the approval without a question dialog: a dialog would cover the plan. Make the plan from step 1 the last thing you write in this turn, then exactly: "Reply **remove** to take the crew out of this project, or anything else to keep it." Then stop and wait. Don't recommend either answer: this is the person's decision. Continue with step 3 only when they reply `remove` (or yes).

## 3. Remove and check

1. On Remove, run `node .claude/crew/tools/uninstall.js apply`. The guard asks the person to approve this one command. That is expected: removing the crew is a person's decision.
2. Check: `.claude/crew/` and `.claude/agents/crew/` are gone, and `.claude/settings.json` (if it still exists) has no command that runs `.claude/crew/hooks/`.
3. Tell the person, short:
   - What was removed and what was kept (the script's last lines).
   - "Quit Claude Code and open it again. This session still runs as the crew's main agent, and `/clear` does not change that."
   - The kit is still installed for them. To remove it too:

     ```bash
     npx project-crew uninstall
     ```

     or, if they installed from a clone of the repository, `./install.sh --uninstall` in that folder.

## Rules

- No write-back for this command: the tools it would use are gone.
- A crew member never runs the uninstall. The guard blocks it for every agent but the main session, where the person approves it.
- A person can also run it without Claude Code, in a terminal in the project: `node .claude/crew/tools/uninstall.js plan`, then `apply`.
