# /crew-study [agent name] [--refresh]

The crew's first days on a project. Each crew member studies the project for its own role and writes down what it learned, the way an experienced engineer does in a new team. Every agent reads its notes at the start of each task from then on.

Run it once after setup, and again with `--refresh` after big changes. With one or more agent names (for example `/crew-study product reviewer devops`), only those crew members study.

## Steps

1. Read `.claude/crew/config.json` for `brainDir` and `roster`, and `.claude/agents/crew/<name>.md` for each crew member's role and work path.
2. **Sources first.** If `<brainDir>/current/sources.md` lists the team's documents, hand them to the **crew-tech-lead** before the others start: "Read these sources and feed the brain, never copying whole pages and never editing the sources. Fill `CURRENT-STATE.md` with the facts that are true now, add decisions you find (ADRs, decision logs) to the Decided table of `current/decisions/open-questions-and-decisions.md`, add terms to `current/project/glossary.md`, and list the runbooks in `current/runbooks/README.md` with a one-line purpose each. End every fact with (source: <path>). Where sources disagree with each other or with the code, add an open question instead of choosing. In `current/sources.md`, set each source's Read column to today's date and its What it holds column to one line. Don't add `Covers:` lines to `CURRENT-STATE.md` in this step: they are proposed at the end, and added only after the person says yes." With `--refresh`, only sources changed since their Read date (check `git log --since=<date> -- <path>`).
3. Hand each crew member a study brief with the Agent tool, all in parallel. Every brief says: read only, change no code, run only commands that change nothing, never copy a secret, and write the result to `<brainDir>/current/crew/<name>.md` (with `--refresh`, update that file instead). Role focus:
   - Every brief also says: "Read the sources in `<brainDir>/current/sources.md` that matter for your role (for example coding guides for builders, test plans for qa, security notes for security), and cite them as (source: <path>)."
   - **tech-lead:** who the team is and who decides what (`team.md`, the team charter), the decision register and open questions, recent CHANGELOG entries and meetings, the architecture on one page, and where the risks are.
   - **each builder:** its work path. The structure and the main flows. The conventions it sees in the code, each with two or three example paths (naming, errors, logging, tests). How to build, test and check, running the safe commands to confirm them. Dependencies and their versions. Where the code differs from the crew standards skills.
   - **security:** entry points, authentication, data flows and where sensitive data goes, how secrets are handled. Run `node .claude/crew/tools/scan-secrets.js` and `node .claude/crew/tools/deps.js` and note what they find.
   - **qa:** the test layout and frameworks, the fastest useful test run, slow or flaky areas, and the riskiest untested areas.
   - **product:** who uses the product and for what, the main user flows as they work today, earlier specs, tickets or docs that say what was asked for, the wording users see (labels, errors), and features that look half finished.
   - **reviewer:** the patterns the code really follows (layers, error handling, logging, naming), each with two or three example paths, the helpers a change should reuse, the parts that are hard to change safely, and how recent reviews in `<brainDir>/current/work/prs/` judged changes.
   - **devops:** how the project builds and ships: the CI files and their stages, the build and test commands the pipeline runs, the environments and how their config differs, where secrets are referenced (names only), how a release is made and rolled back, and anything only a person seems to know.
4. Each notes file starts with one line under its title: `Covers: \`<the paths it studied>/**\`. Verified: <today>.`, so the session brief can tell when the code it describes changes. It has these sections, at most 80 lines, facts with paths, and "Not found" where something isn't there:
   - **What this is** (three lines)
   - **Where things are**
   - **Conventions I saw** (with example paths)
   - **How to build, test and check**
   - **Risks and watch-outs**
   - **Questions for the team**
5. **Save the full report** to `<brainDir>/current/work/onboarding/<YYYY-MM-DD>-study.md`: the combined list of questions for the team, any differences from the crew standards the builders found (as proposed lines for `<brainDir>/current/conventions/team-standards.md`), what nobody could check and why, and the `Covers:` line the **crew-tech-lead** proposes for each section of `<brainDir>/CURRENT-STATE.md` that describes code.
6. **Show the short version**, in at most 15 lines:
   - one line: who studied, and where the notes are;
   - anything that needs fixing now, one line each, at most three, each with the command to act on it in its own code block;
   - one line: how many questions the crew has for the team, and the two that matter most;
   - one line each, only when there is something: proposed team-standards lines (the count), things nobody could check (the count);
   - the path of the full report.
7. **Ask once**, at the end of the same message, as a numbered list of at most three things you can do next: (1) add the crew's questions to the open-questions register; (2) write the proposed team-standards lines (only when there are some); (3) add the `Covers:` lines to CURRENT-STATE, keeping each section's `Verified:` date. Then exactly: "Reply with the numbers you want, for example **1 and 3**, **all**, or **none**." Then stop and wait. No question dialog: it would cover what the person has to read. Nothing is written to the register, the standards or CURRENT-STATE before the person says yes.
8. Add one line to `CHANGELOG.md`.

## Rules

- Notes describe this project only. The crew's general expertise comes from the skills, not from the notes.
- Never invent a convention. If the code is inconsistent, say so, with an example of each.
