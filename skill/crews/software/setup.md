# Setting up a software crew

How `/crew-setup` goes for a code project. The kit's setup command (`KIT/commands/setup.md`) has the steps every kind shares: the plan, the approval, applying and the checks. This file fills in what is particular to code: what to read (step 2), the defaults (step 3), the spec fields (step 4), the plan lines (step 5) and what to say afterwards (step 7).

## Read the project (read only)

1. Read, briefly:
   - `README.md` (and the code repo's README);
   - `CLAUDE.md`, especially any hard rules such as "never post PR comments";
   - if a crew brain exists (`brain.adopt` is true: a folder with START-HERE.md and CURRENT-STATE.md): its `START-HERE.md`, the top of `CURRENT-STATE.md`, `current/conventions/team.md`, and any coding-standards or test-conventions files. It is used as it is;
   - otherwise the brain will be a new `crew-knowledge/` folder. The team's own documents never get mixed into it;
   - `docSources`: the team's existing documents (doc folders, ADRs, runbooks, ARCHITECTURE.md and similar). Skim the titles so you can describe each one in a few words;
   - one or two test files, to learn the test style.
2. From this, draft every spec value below. Don't ask the person for anything you can read.
3. Look at `packs` (what each stack pack found), `notes` (things a pack couldn't know) and `unknownStack`. Every builder in `suggestedRoster` has its stack, commands and rules in `vars`. For any builder with `needsInterview`, or with no build, test and check command, read the repo's CI file (Jenkinsfile, pipeline config, Makefile, scripts folder) and write down what you can tell. What you still can't tell goes into the builder questions in step 3.

## Choose the defaults (no questions)

Setup asks nothing but the final "Apply?". Choose every value yourself, the way the crew recommends, and list each choice in the choices file with the file where the team can change it later. With `--ask`, ask the questions at the end of this section instead.

| Choice | Default | The team changes it in |
|---|---|---|
| Domain | One line drafted from the README and the code | `<brainDir>/CURRENT-STATE.md` |
| Crew | `suggestedRoster` from detection, all of it | `.claude/crew/settings.json` (`crew.members`: `"<name>": false`), then `/crew-setup --upgrade` |
| Protected branches | The ones found in git (`develop`, `main`, `master`, `release/*` when present) | `.claude/crew/guard.json` |
| Protect line | Secrets, personal data in logs, contract files (the OpenAPI specs found) | the security member's Team notes |
| Sources | Every `docSources` entry that looks current (changed in the last year, or holds decisions or runbooks) | `<brainDir>/current/sources.md` |
| Crew home | `workspace` when the code is in a subfolder repo, `repo` when the project is a single repo | run setup again with `--ask` |
| Builder commands | From the stack pack, the README and the CI file. Leave out what you can't tell; the builder says so and asks when it needs one | the builder's Team notes |
| Never-run commands | `blockedCommands` from detection. Deploy commands are blocked for every agent anyway | `.claude/crew/guard.json` |
| Who decides what | From `CLAUDE.md`, `team.md` or the README; otherwise the charter's default (the owner of an area decides inside it) | `<brainDir>/current/conventions/team-charter.md` |

**With `--ask`** (for a team that wants to choose up front): ask with AskUserQuestion, pre-filled with the defaults above marked "(Recommended)": the domain line; the crew (full, or without product and devops; reviewer, security and qa are never dropped); what the guard protects (multiSelect); the sources (multiSelect); the main session; for each of the project's MCP servers, member, main or off; whether to add any other server the whole team has by name (put those names in `mcpChosen`); and the crew home. Then, in one plain message, only the builder commands and never-run commands you couldn't find.

## The spec

On top of the fields every kind has, a software crew's spec has:

| Field | Value |
|---|---|
| `domain` | The one-line domain from the defaults above |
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
| `protect` | The protect line from the defaults above |
| `protectedBranches` | From the defaults above |
| `extraSecretPaths` | Any project-specific secret files you saw (optional) |
| `team` | A short Markdown table of who decides what, from the defaults above |
| `teamRules` | Hard rules from CLAUDE.md, as bullets |
| `overview`, `runCommands`, `glossary` | Short drafts from the README (used only when the brain is new) |
| `ticketPrefix` | The ticket key prefix if you saw one, for example `ABC` (optional) |

## The plan

Add these lines to the plan every kind shows:

- **What the guard adds for this project:** the protected branches and the never-run commands, one line.
- **What the crew will learn from:** the sources, one line.

## After applying

The choices file goes to `<brainDir>/current/work/onboarding/setup-choices.md`.

Next steps to tell the person:

- `/crew-study` first (the crew learns the project like a new hire, and reads the chosen sources), then `/crew-learn` to add meeting notes, `/crew-standup` tomorrow morning, `/crew-guard test` to see the guard.

## Upgrade

- **New crew members:** add every role the kit has that `setupSpec.roster` doesn't (compare with `crew-main`, `product`, `reviewer` and `devops`), in the order of `suggestedRoster`, as `{ "name": "crew-<role>", "template": "<role>" }`. A member the team switched off in `.claude/crew/settings.json` (`crew.members`) stays off: the script leaves it out.
