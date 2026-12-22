# /crew-setup

Give this folder a brain, a crew and a guard. Or, if the crew already exists, add this person to it (join).
Nothing is written until the person approves the write plan. All file writing is done by `KIT/scripts/setup/crew-setup.js`, never by hand, so the result is the same every time and a re-run is safe.

Input: `$ARGUMENTS` after the word `setup`. Accepts `--upgrade` (refresh the crew's scripts and agents after a kit update), `--ask` (choose everything up front instead of taking the defaults) and `--codex` (set the crew up for Codex as well as Claude Code).

This file holds the steps every kind of crew shares. What is particular to one kind is in `KIT/crews/<kind>/setup.md`.

## 1. Join or set up?

Check if `.claude/crew/config.json` exists.
- **It exists:** this is a teammate joining (or an upgrade). Go to **Join** at the end. With `--codex` it is an upgrade that adds Codex: go to **Upgrade** and add `"tools": ["claude", "codex"]` to the spec.
- **It exists, but not for the tool you are running in:** its `tools` does not list this tool (`claude` for Claude Code, `codex` for Codex; a config with no `tools` is for Claude Code only). A teammate set the crew up from the other tool. Go to **Upgrade**, add this tool to the spec's `tools`, and after it is applied do **Join** for this person.
- **It doesn't:** continue with step 2.

## 2. What kind of crew (read only)

1. Run `node ~/.claude/skills/crew/scripts/setup/detect-stack.js .` and keep the JSON.
2. Settle the kind of crew. `suggestedCrewType` says which one fits: a folder with code gets `software`. When it is empty and `crewTypes` lists more than one kind, ask with AskUserQuestion, before anything else: "What is this folder for?", one option per kind with its name and what it is for. When the kit has only one kind, use it.
3. Read `KIT/crews/<kind>/setup.md` and follow it for what to read in the folder, which defaults to choose, what goes into the spec and what to say afterwards. Don't ask the person for anything you can read.
4. If a crew brain exists (`brain.adopt` is true: a folder with START-HERE.md and CURRENT-STATE.md), read its `START-HERE.md` and the top of `CURRENT-STATE.md`. It is used as it is. Otherwise the brain will be a new `crew-knowledge/` folder, and the person's own documents never get mixed into it.

## 3. The choices every kind shares (no questions)

Setup asks nothing but the final "Apply?", which the person answers with one word. Choose every value yourself, and say in the plan where each one can be changed later. The only question before the plan is the kind of crew, and only when it could not be told.

| Choice | Default | Change it in |
|---|---|---|
| Kind of crew | From step 2 | Run `/crew-uninstall`, then `/crew-setup` again |
| Main session | crew-main | `.claude/settings.json` (remove `"agent"`) |
| Tools | The tool setup runs in. With `--codex`, or when the person asks to use the crew from Codex too: both, with one brain and one guard | `/crew-setup --codex` adds Codex. A later setup never drops a tool |
| Cost and speed | The `balanced` profile: each member runs on the model its job needs. The kit sets it, so the person does not have to think about it | `.claude/crew/settings.json` (`models.profile`: `economy`, `balanced` or `quality`), then `/crew-setup --upgrade` |
| MCP servers | Only the project's own servers: the ones in its `.mcp.json` (`mcpServers` from detection). For each: more than 10 tools: `member` (a `crew-mcp-<name>` helper on Haiku); 10 or fewer: `main`; writes off. Count a server's tools from your own `mcp__<server>__...` tools; a server you can't count is `member`. Servers that come from the person's own account or their own Claude settings are personal: leave them out of the spec and don't mention them in the plan. They stay available in the main session, and nothing about them is written into the project | `.claude/crew/settings.json` (`mcp.servers`), then `/crew-setup --upgrade` |
| Person | `git config user.name` and `git config user.email` (the person's id is their first name in lower case, for example `priya`; their own folder in the brain is named after it. Use the start of the email only when git has no name. The script shortens whatever it is given to its first word). Ask in one plain message only if git has neither | `.claude/crew/state/me.json` |

## 4. Write the spec

Write a JSON file to a temporary path, such as `/tmp/crew-spec-<project>.json` (never inside `.claude/crew/`). If you use another temporary folder, create it first with `mkdir -p`: it may not exist yet. Every kind has these fields; the kind's own `setup.md` lists the rest.

| Field | Value |
|---|---|
| `crewType` | The kind of crew from step 2, for example `software` |
| `projectName` | The folder or repo name |
| `brainDir` | `brain.dir` from detection: the existing crew brain, or `crew-knowledge` for a new one |
| `adopt` | `brain.adopt` from detection |
| `me` | `{ "id": "<id>", "name": "<name>" }` from step 3 |
| `mcp` | `{ "<server>": "member" \| "main" \| "off" }` from step 3, for the project's own servers only. The script ignores any server that is not in `.mcp.json` or in `mcpChosen` |
| `mcpChosen` | Only with `--ask`: the names of servers the person chose to add that are not in `.mcp.json` (optional) |
| `mainAgent` | `false` only if the person chose plain sessions with `--ask` |
| `tools` | Leave it out for Claude Code only. `["claude", "codex"]` with `--codex`, or when the person asked for Codex as well. The script keeps every tool the project is already set up for |
| `profile` | Only if the person asked for it: `economy` or `quality`. Leave it out for `balanced`, or for the company's default when the kit has one |

## 5. Show the plan and get one approval

1. Run `node ~/.claude/skills/crew/scripts/setup/crew-setup.js plan <spec> --project .`
2. The script's output ends with "Show the person these lines as they are". Show exactly those lines, all of them, in that order. They are what the person is agreeing to, so don't shorten, merge or reword them. Then add **what you couldn't find**, one line each, at most three, and what happens without it. Show the plan in at most 15 lines, as plain lines and never as a table. For reference, the script's lines cover:
   - **What is written:** one line with the number of files and where they go: `<brainDir>/`, `.claude/crew/`, `.claude/agents/crew/`, `.claude/skills/crew-*` and `.claude/rules/`.
   - **What changes of theirs:** one line. Only `.claude/settings.json`, which gets the crew's hooks and the line that starts sessions as `crew-main` (or say it is created, when they have none). `CLAUDE.md`, `.gitignore` and their own agents, skills and rules are not touched.
   - **Codex**, when the crew is set up for it: its places (`.codex/agents/crew-*`, `.agents/skills/crew-*`), what happens to `.codex/hooks.json`, and that the folder must be trusted and the hooks approved there.
   - **The crew:** the members' names on one line.
   - The kind's own lines (the `plan` list in its `crew.json`): what this crew keeps and what it will and won't do.
   - One line: "`/crew-uninstall` takes all of it out again and keeps the brain."
3. Don't list every choice. Say in one line that every choice and the file to change it in will be saved in the brain, and that they can ask to see them now.
4. Get the approval without a question dialog. A dialog covers the plan, and only a short question fits inside it. So make the plan the last thing you write in this turn: the script's lines as they are, each on its own line, then your "couldn't find" lines, then exactly: "Reply **apply** to set this up, or tell me what to change." Then stop and wait. Run no more tools in this turn.
5. When the person replies `apply` (or yes, ok, go ahead), continue with step 6. If they ask for a different choice, tell them which file it lives in after setup, or run `/crew-setup --ask`. Anything else: write nothing, and say so.

## 6. Apply and check

1. Run `node ~/.claude/skills/crew/scripts/setup/crew-setup.js apply <spec> --project .`
2. Check:
   - `jq . .claude/settings.json > /dev/null` is valid JSON;
   - `node .claude/crew/tools/guard-selftest.js` shows every case as expected;
   - `.claude/rules/crew.md` exists and its first line starts with `<!-- crew:rules`;
   - `.claude/crew/manifest.json` exists (the list `/crew-uninstall` works from).
3. Write the choices file: every choice as a short list, each with what was chosen and the file to change it in. The kind's `setup.md` says where; without one, `<brainDir>/current/setup-choices.md`.
4. Delete the temporary spec file.

## 7. Tell the person (short)

Write this summary the way the brain's `voice.md` says: answer first, plain sentences, no em dashes, no filler. At most 10 lines.

- What the crew is (names), where the brain is, and that the guard is on (paste the self-test's last line).
- "Quit Claude Code and open it again in this folder." Say that `/clear` is not enough: it loads the guard and the rules, but the session becomes `crew-main` only when Claude Code starts.
- If the crew is set up for Codex: the script's closing line about Codex, as it is (trust the folder, then `/hooks`). See **Codex** below.
- The next steps the kind's `setup.md` names.
- The personal layer (`<brainDir>/personal/<id>/`) and the audit log are gitignored, by ignore files inside the crew's own folders. The rest (brain, agents, guard, hooks) is meant to be committed and shared.
- If they change their mind: `/crew-uninstall` removes exactly what setup added and keeps the brain.

## Join

For a teammate in a project that already has the crew.
1. Take their name from `git config user.name`; their id is their first name in lower case. Use the start of `git config user.email` only when git has no name. Ask in one plain message only if git has neither.
2. Read `.claude/crew/config.json` for `brainDir`, and write a minimal spec: `{ "brainDir": "...", "projectName": "...", "me": { "id": "...", "name": "..." } }`.
3. Run `crew-setup.js plan <spec> --project .` then `crew-setup.js join <spec> --project .` (no approval needed: it only creates their own gitignored files).
4. Tell them: "You're on the crew. Quit Claude Code and open it again in this folder." and the first command the kind's help table lists for a day's work.

**Upgrade** (`--upgrade`): use `setupSpec` from `.claude/crew/config.json` as the spec, add `me` from `.claude/crew/state/me.json`, run `plan`, show what changes (the crew's scripts, agents and skills: the kit's expertise), and apply after approval. Show the plan as the files that change, one line each, and nothing else. The team's files are never overwritten: the brain, `guard.json`, the team's settings and each agent's Team notes. If a team edited the kit's part of an agent or skill, the plan says so and the upgrade saves their version in `.claude/crew/backups/` first.

Before the plan, see whether the kit itself is behind: run `node ~/.claude/skills/crew/scripts/tools/kit-update.js check --project .`. If it says something newer is there, offer the update first, exactly as `KIT/commands/update.md` step 2 does, then go on with the upgrade. If the repository can't be reached, go on with the installed kit.

An upgrade asks nothing but the final "Apply?", like setup:
- **What the kind adds:** the kind's own `setup.md` says what an upgrade brings for that kind, for example new crew members.
- **MCP servers the team hasn't decided on yet** (in the project's `.mcp.json`, but not in `mcp.servers` in `settings.json`): choose the default from step 3 and add it to the spec's `mcp`. Servers already in `settings.json` are never changed; the team's values win.
- In the summary, list what's new: the members added, the MCP choices, and the file to change each. Then end your turn with: "Reply **apply** to upgrade, or tell me what to change." No question dialog, for the same reason as in setup: it would cover the plan.
- After applying, say what takes effect when: the guard, the hooks and the tools are read on every use, so the new ones work at once. Quitting Claude Code and opening it again is needed only when the main agent changed; `/clear` reloads the rules files but not the main agent.

## Codex

A crew can be set up for Claude Code, for Codex, or for both in one project. The brain, the guard's rules, the audit log and the team's settings are one copy. Each tool gets the members, skills, commands and hooks where it looks for them. The script does all of it from the spec's `tools`; never write Codex's files by hand.

- **In Codex** the members are `.codex/agents/crew-*.toml`, the skills and commands are `.agents/skills/crew-*` (a command is called as `$crew-build`), and the hooks are in `.codex/hooks.json`. The crew's rules and the main session's playbook are given to the session when it starts.
- **The person has two things to do in Codex:** trust the folder, and approve the crew's hooks with `/hooks`. Until then the guard does not run there. Always say this.
- **The guard's questions are Codex's own approval prompts.** Setup writes `.codex/rules/crew.rules`, which makes Codex ask before a command the guard wants a yes for. The prompt shows wherever the person works, on a phone connected to the session too. A file change that needs a yes is made as a shell command, so that Codex can ask about it. If Codex runs with every approval switched off, which is what Full Access means in the Codex app, there is nobody to ask and these go through. For the guard's questions the person sets `approval_policy = "on-request"` in `~/.codex/config.toml` (with `sandbox_mode = "danger-full-access"` to keep full access) and picks the custom permissions mode in the app. A chat keeps the mode it started with, so they start a new one. Say this when they expect a prompt and get none.
- **Codex's sandbox does not let a command write into `.codex/`.** The script checks first, writes nothing if it may not, and says so. Run it again with the person's approval to run outside the sandbox.
- **Team notes** are changed in the member's own file: `.claude/agents/crew/<name>.md`, or `.claude/crew/agents/<name>.md` in a project set up for Codex only. The next setup or upgrade copies them into the Codex agent.
- **Not in Codex yet:** helper members for MCP servers, the voice check, the write-back reminder and the note on text from outside. A member's model becomes how much thinking it gets (low, medium or high).
