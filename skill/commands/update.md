# /crew-update

Get the newest Project Crew kit and bring this project's crew up to date, in one go: check, show what's new, update the kit, then upgrade the project.

## Steps

1. Run `node ~/.claude/skills/crew/scripts/tools/kit-update.js check --project .` and show its output as it is.
2. **Something newer is there** (the output says "A newer kit is available" or "Newer changes are available"): end your message with the "what's new" lines in plain words when there are any, then exactly: "Reply **update** to get it, or **not now**." Then stop and wait. No question dialog: it would cover what the person has to read.
   - On `update`: run `node ~/.claude/skills/crew/scripts/tools/kit-update.js pull` and show the result.
   - If it says the kit folder has local changes, stop there and say what to do. Never discard them.
3. **Upgrade this project**, when it has a crew (`.claude/crew/config.json` exists), in either of these cases: the kit was just updated, or the output says the project's crew is behind the kit. Follow the **Upgrade** part of `KIT/commands/setup.md`. It shows the plan and writes nothing until the person approves. If the plan has nothing to change, say so in one line.
4. **No crew in this folder yet:** after the update, say that `/crew-setup` will use the new kit.
5. **Everything is up to date:** say so in one line.

## Rules

- Never run git commands on the kit other than the ones the tool runs.
- The kit update changes only the kit folder. The project changes only through the upgrade plan, after approval.
- If the repository can't be reached, say so and carry on with what is installed.
