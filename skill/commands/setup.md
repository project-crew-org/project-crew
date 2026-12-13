# /crew-setup

Give this project a brain, a crew and a guard. Or, if the crew already exists, add this person to it (join).
Nothing is written until the person approves the write plan. All file writing is done by `KIT/scripts/setup/crew-setup.js`, never by hand, so the result is the same every time and a re-run is safe.

Input: `$ARGUMENTS` after the word `setup`. Accepts `--upgrade` (refresh the crew's scripts and agents after a kit update) and `--ask` (choose everything up front instead of taking the defaults).

## 1. Join or set up?

Check if `.claude/crew/config.json` exists.
- **It exists:** this is a teammate joining (or an upgrade). Go to **Join** at the end.
- **It doesn't:** continue with step 2.

## 2. Read the project (read only)

First run detection (the command is in step 1 below) and settle the kind of crew: `suggestedCrewType`, or the person's answer to "What is this folder for?" (see the table in step 3). For any kind but `software`, read `KIT/crews/<kind>/setup.md` now and follow it in place of steps 2 to 4 and step 7. Steps 5 and 6 (the plan, the approval, applying and the checks) are the same for every kind.

1. Run `node ~/.claude/skills/crew/scripts/setup/detect-stack.js .` and keep the JSON.
2. Read, briefly:
   - `README.md` (and the code repo's README);
   - `CLAUDE.md`, especially any hard rules such as "never post PR comments";
   - if a crew brain exists (`brain.adopt` is true: a folder with START-HERE.md and CURRENT-STATE.md): its `START-HERE.md`, the top of `CURRENT-STATE.md`, `current/conventions/team.md`, and any coding-standards or test-conventions files. It is used as it is;
   - otherwise the brain will be a new `crew-knowledge/` folder. The team's own documents never get mixed into it;
   - `docSources`: the team's existing documents (doc folders, ADRs, runbooks, ARCHITECTURE.md and similar). Skim the titles so you can describe each one in a few words;
   - one or two test files, to learn the test style.
3. From this, draft every spec value in step 4. Don't ask the person for anything you can read.
4. Look at `packs` (what each stack pack found), `notes` (things a pack couldn't know) and `unknownStack`. Every builder in `suggestedRoster` has its stack, commands and rules in `vars`. For any builder with `needsInterview`, or with no build, test and check command, read the repo's CI file (Jenkinsfile, pipeline config, Makefile, scripts folder) and write down what you can tell. What you still can't tell goes into the builder questions in step 3.

## 3. Choose the defaults (no questions)

Setup asks nothing but the final "Apply?". Choose every value yourself, the way the crew recommends, and list each choice in the summary in step 5 with the file where the team can change it later. With `--ask`, ask the questions at the end of this section instead.

| Choice | Default | The team changes it in |
|---|---|---|
| Domain | One line drafted from the README and the code | `<brainDir>/CURRENT-STATE.md` |
| Crew | `suggestedRoster` from detection, all of it | `.claude/crew/settings.json` (`crew.members`: `"<name>": false`), then `/crew-setup --upgrade` |
| Protected branches | The ones found in git (`develop`, `main`, `master`, `release/*` when present) | `.claude/crew/guard.json` |
| Protect line | Secrets, personal data in logs, contract files (the OpenAPI specs found) | the security member's Team notes |
| Sources | Every `docSources` entry that looks current (changed in the last year, or holds decisions or runbooks) | `<brainDir>/current/sources.md` |
| Main session | crew-main | `.claude/settings.json` (remove `"agent"`) |
| Kind of crew | `suggestedCrewType` from detection: a folder with code gets `software`. When it is empty and `crewTypes` lists more than one kind, ask with AskUserQuestion, before anything else: "What is this folder for?", one option per kind with its name and what it is for. When the kit has only one kind, use it | Run `/crew-uninstall`, then `/crew-setup` again |
| MCP servers | Only the project's own servers: the ones in its `.mcp.json` (`mcpServers` from detection). For each: more than 10 tools: `member` (a `crew-mcp-<name>` helper on Haiku); 10 or fewer: `main`; writes off. Count a server's tools from your own `mcp__<server>__...` tools; a server you can't count is `member`. Servers that come from the person's own account or their own Claude settings are personal: leave them out of the spec and don't mention them in the plan. They stay available in the main session, and nothing about them is written into the project | `.claude/crew/settings.json` (`mcp.servers`), then `/crew-setup --upgrade` |
| Crew home | `workspace` when the code is in a subfolder repo, `repo` when the project is a single repo | run setup again with `--ask` |
| Builder commands | From the stack pack, the README and the CI file. Leave out what you can't tell; the builder says so and asks when it needs one | the builder's Team notes |
| Never-run commands | `blockedCommands` from detection. Deploy commands are blocked for every agent anyway | `.claude/crew/guard.json` |
| Who decides what | From `CLAUDE.md`, `team.md` or the README; otherwise the charter's default (the owner of an area decides inside it) | `<brainDir>/current/conventions/team-charter.md` |
| Person | `git config user.name` and `git config user.email` (the person's id is their first name in lower case, for example `priya`; their own folder in the brain is named after it. Use the start of the email only when git has no name. The script shortens whatever it is given to its first word). Ask in one plain message only if git has neither | `.claude/crew/state/me.json` |

**With `--ask`** (for a team that wants to choose up front): ask with AskUserQuestion, pre-filled with the defaults above marked "(Recommended)": the domain line; the crew (full, or without product and devops; reviewer, security and qa are never dropped); what the guard protects (multiSelect); the sources (multiSelect); the main session; for each of the project's MCP servers, member, main or off; whether to add any other server the whole team has by name (put those names in `mcpChosen`); and the crew home. Then, in one plain message, only the builder commands and never-run commands you couldn't find.

## 4. Write the spec

Write a JSON file to a temporary path, such as `/tmp/crew-spec-<project>.json` (never inside `.claude/crew/`). Fields:

| Field | Value |
|---|---|
| `projectName` | Workspace or repo name |
| `domain` | The one-liner from step 3 |
| `brainDir` | `brain.dir` from detection: the existing crew brain, or `crew-knowledge` for a new one |
| `adopt` | `brain.adopt` from detection |
| `sources` | The chosen `docSources`: `[{ "path", "pages", "decisions", "note" }]`, where `note` is a few words on what it holds. Empty for none |
| `crewHome` | `workspace` or `repo` |
| `codeRepos` | `[{ "path", "baseBranch" }]` from detection |
| `roster` | `suggestedRoster` from detection: `crew-main`, `crew-tech-lead`, `crew-product`, one builder per part of the project (named for its stack, for example `crew-java-backend`, with its `vars`: `role`, `stack`, `workPath`, `buildCommand`, `testCommand`, `singleTestCommand`, `checkCommand`, `workRules`), `crew-reviewer`, `crew-security`, `crew-qa`, `crew-devops`. Every member's name starts with `crew-`; the script adds it if it is missing. Fill what you found for each builder into its `vars`. For an unknown stack, rename `crew-builder` to something that says what it is, for example `crew-reports-builder` |
| `blockedCommands` | `blockedCommands` from detection, plus any never-run command named in `CLAUDE.md` or the README: `[{ "command": "terraform apply", "why": "..." }]` |
| `testPaths` | `testPaths` from detection, plus any test or validation folder you saw |
| `stack`, `frontendStack` | From detection |
| `buildCommand`, `testCommand`, `singleTestCommand`, `frontendBuildCommand` | From detection, corrected by what the README or runbooks say |
| `standardsFile` | Path to the coding standards, or "the patterns in the existing code" |
| `testConventions` | One line on the test style you saw |
| `protect` | The protect line from step 3 |
| `protectedBranches` | From step 3 |
| `extraSecretPaths` | Any project-specific secret files you saw (optional) |
| `team` | A short Markdown table of who decides what, from step 3 |
| `teamRules` | Hard rules from CLAUDE.md, as bullets |
| `overview`, `runCommands`, `glossary` | Short drafts from the README (used only when the brain is new) |
| `ticketPrefix` | The ticket key prefix if you saw one, for example `ABC` (optional) |
| `crewType` | The kind of crew from step 3, for example `software`. For any kind but `software`, leave out `roster`, the stack and the builder commands: that kind brings its own members |
| `me` | `{ "id": "<id>", "name": "<name>" }` from step 3 |
| `mcp` | `{ "<server>": "member" \| "main" \| "off" }` from step 3, for the project's own servers only. The script ignores any server that is not in `.mcp.json` or in `mcpChosen` |
| `mcpChosen` | Only with `--ask`: the names of servers the person chose to add that are not in `.mcp.json` (optional) |
| `mainAgent` | `false` only if the team chose plain sessions with `--ask` |

## 5. Show the plan and get one approval

1. Run `node ~/.claude/skills/crew/scripts/setup/crew-setup.js plan <spec> --project .`
2. Show the plan in at most 15 lines, as plain lines and never as a table:
   - **What is written:** one line with the number of files and where they go: `<brainDir>/`, `.claude/crew/`, `.claude/agents/crew/`, `.claude/skills/crew-*` and `.claude/rules/crew.md`.
   - **What changes of theirs:** one line. Only `.claude/settings.json`, which gets the crew's hooks and the line that starts sessions as `crew-main` (or say it is created, when they have none). `CLAUDE.md`, `.gitignore` and their own agents, skills and rules are not touched.
   - **The crew:** the members' names on one line.
   - **What the guard adds for this project:** the protected branches and the never-run commands, one line.
   - **What the crew will learn from:** the sources, one line.
   - **What you couldn't find**, one line each, at most three (a build command, the person), and what happens without it.
   - One line: "`/crew-uninstall` takes all of it out again and keeps the brain."
3. Don't list every choice. The rest are the defaults from step 3. Say in one line that every choice and the file to change it in will be saved to `<brainDir>/current/work/onboarding/setup-choices.md`, and that they can ask to see them now.
4. Ask with AskUserQuestion: "Apply this setup?" Options: Apply (Recommended), Cancel. If the person wants a different choice, tell them which file it lives in after setup, or run `/crew-setup --ask`.

## 6. Apply and check

1. Run `node ~/.claude/skills/crew/scripts/setup/crew-setup.js apply <spec> --project .`
2. Check:
   - `jq . .claude/settings.json > /dev/null` is valid JSON;
   - `node .claude/crew/tools/guard-selftest.js` shows every case as expected;
   - `.claude/rules/crew.md` exists and its first line starts with `<!-- crew:rules`;
   - `.claude/crew/manifest.json` exists (the list `/crew-uninstall` works from).
3. Write `<brainDir>/current/work/onboarding/setup-choices.md`: every choice from step 3 as a short list, each with what was chosen and the file to change it in.
4. Delete the temporary spec file.

## 7. Tell the person (short)

Write this summary the way `voice.md` says: answer first, plain sentences, no em dashes, no filler. At most 10 lines.


- What the crew is (names), where the brain is, and that the guard is on (paste the self-test's last line).
- "Start a new session now. Hooks and agents load when a session starts."
- Next steps: `/crew-study` first (the crew learns the project like a new hire, and reads the chosen sources), then `/crew-learn` to add meeting notes, `/crew-standup` tomorrow morning, `/crew-guard test` to see the guard.
- Remind them the personal layer (`<brainDir>/personal/<id>/`) and the audit log are gitignored, by ignore files inside the crew's own folders. The team layer (brain, agents, guard, hooks) is meant to be committed and shared.
- If they change their mind: `/crew-uninstall` removes exactly what setup added and keeps the brain.

## Join

For a teammate in a project that already has the crew.
1. Take their name from `git config user.name`; their id is their first name in lower case. Use the start of `git config user.email` only when git has no name. Ask in one plain message only if git has neither.
2. Read `.claude/crew/config.json` for `brainDir`, and write a minimal spec: `{ "brainDir": "...", "projectName": "...", "me": { "id": "...", "name": "..." } }`.
3. Run `crew-setup.js plan <spec> --project .` then `crew-setup.js join <spec> --project .` (no approval needed: it only creates their own gitignored files).
4. Tell them: "You're on the crew. Start a new session, then try /crew-standup."

**Upgrade** (`--upgrade`): use `setupSpec` from `.claude/crew/config.json` as the spec, add `me` from `.claude/crew/state/me.json`, run `plan`, show what changes (the crew's scripts, agents and skills: the kit's expertise), and apply after approval. Show the plan as the files that change, one line each, and nothing else. The team's files are never overwritten: the brain, `guard.json`, the team charter, team standards and each agent's Team notes. If a team edited the kit's part of an agent or skill, the plan says so and the upgrade saves their version in `.claude/crew/backups/` first.

An upgrade asks nothing but the final "Apply?", like setup:
- **New crew members:** add every role the kit has that `setupSpec.roster` doesn't (compare with `crew-main`, `product`, `reviewer` and `devops`), in the order of `suggestedRoster`, as `{ "name": "crew-<role>", "template": "<role>" }`. A member the team switched off in `.claude/crew/settings.json` (`crew.members`) stays off: the script leaves it out.
- **MCP servers the team hasn't decided on yet** (in the project's `.mcp.json`, but not in `mcp.servers` in `settings.json`): choose the default from step 3 and add it to the spec's `mcp`. Servers already in `settings.json` are never changed; the team's values win.
- In the summary, list what's new: the members added, the MCP choices, and the file to change each. Then ask "Apply this upgrade?" (Apply, Cancel).
- After applying, say what takes effect when: the guard, the hooks and the tools are read on every use, so the new ones work at once. A new session is needed only when agents, skills or the rules file changed.
