# /crew-update

Check for a newer Project Crew kit, show what's new, update the kit, and bring this project's crew up to date.

## Steps

1. Run `node ~/.claude/skills/crew/scripts/tools/kit-update.js check --project .` and show its output as it is.
2. **A newer kit is available:** show the "what's new" lines in plain words, then ask with AskUserQuestion: "Update the kit to <latest>?" Options: "Update" (Recommended), "Not now".
   - On "Update": run `node ~/.claude/skills/crew/scripts/tools/kit-update.js pull` and show the result.
   - If it says the kit folder has local changes, stop there and say what to do. Never discard them.
3. **The project's crew is behind the kit** (after the update, or already): follow the **Upgrade** part of `KIT/commands/setup.md`. It shows the plan and writes nothing until the person approves.
4. **Everything is up to date:** say so in one line.

## Rules

- Never run git commands on the kit other than the ones the tool runs.
- The kit update changes only the kit folder. The project changes only through the upgrade plan, after approval.
