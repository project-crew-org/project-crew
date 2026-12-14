# /crew-onboard [role]

A one-page start guide for someone new to the project: a person, or a new agent. It's built from the brain, so it's current on the day it's made.

Input after `onboard`: an optional role, for example `backend`, `qa` or `product`. Default: `engineer`.

## Steps

1. Read `.claude/crew/config.json` for `brainDir`, `codeRepos` and `commands`.
2. Hand it to the **crew-tech-lead**:

   > Write a one-page onboarding guide for a new <role> on this project, from the brain and the code. Save it to `<brainDir>/current/work/onboarding/<role>-onboarding.md`. Sections:
   > - **What it does:** 3 lines.
   > - **Read these first:** the 5 files that matter most for this role, each with one line on why.
   > - **Run it:** the exact commands to build, test and run, from the runbooks or the config.
   > - **Who to ask:** from `team.md`.
   > - **5 decisions to know:** from the Decided table, the ones that shape daily work, each with one line on why.
   > - **5 open questions:** the ones this role will run into, with IDs and owners.
   > - **3 good first tasks:** small, real items from the backlog.
   > - **How the crew works here:** the `/crew` commands and the 3 guard rules that matter most.
   > Follow `voice.md`. One page: no history lessons.

3. Say where the guide is, and show only the three lines of what the project does and the three first tasks. The person opens the file for the rest.
4. Add one line to `CHANGELOG.md`.

## Rules

- Everything in the guide comes from the brain or the code, with paths. If a section has nothing recorded, say so instead of filling it.
