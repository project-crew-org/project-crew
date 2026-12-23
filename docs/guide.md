# How Project Crew works

## The idea

An experienced engineer joining a new team brings two things: their **expertise** (how to code, review, lead and write) and, after a few days, **knowledge of this team** (the codebase, the people, the decisions). Project Crew gives Claude agents both, and keeps them apart:

| | Expertise | Team knowledge |
|---|---|---|
| What | Skills, standards, agent instructions | The brain, the team charter, team standards, Team notes |
| Comes from | The kit | The team, and the crew's own study of the project |
| Improves when | The kit is upgraded, for every team | The team learns something |

## What setup creates

```
your-project/
├── crew-knowledge/               the crew's brain (shared with the team)
│   ├── START-HERE.md             read order for people and agents
│   ├── CURRENT-STATE.md          what's true now
│   ├── CHANGELOG.md              what changed, newest first
│   ├── current/
│   │   ├── decisions/            decisions with who and when, open questions, backlog
│   │   ├── meetings/             dated meeting notes
│   │   ├── conventions/          voice, ways of working, team charter, team standards
│   │   ├── crew/                 each crew member's notes on this project
│   │   └── sources.md            the team's own docs the crew learned from
│   └── personal/<you>/           your daily log and style (never pushed)
└── .claude/
    ├── crew/                     guard, hooks, tools, settings, audit log, backups
    ├── agents/crew/crew-*.md     the crew
    ├── skills/crew-*/            the crew's skills
    ├── rules/crew.md             the crew's rules, loaded in every session
    └── settings.json             yours: the crew adds its hooks and session limits to it
```

Everything the crew adds is in a place with "crew" in its name, so it never mixes with your own files. Your own agents, skills and rules sit next to the crew's and are not touched. `CLAUDE.md` and `.gitignore` are never edited. The one file of yours that changes is `.claude/settings.json`: the crew adds its hooks, the line that starts sessions as `crew-main` unless you already start them as an agent of your own, and the session limits of the cost profile where you have none of your own. A copy of the file as it was is kept in `.claude/crew/backups/`.

The crew's brain is always its own folder. The team's documents (a `docs/` folder, a wiki, ADRs, runbooks, `ARCHITECTURE.md`) stay where they are and are never mixed in. Setup lists the ones it finds and asks which the crew should learn from. `/crew-study` then writes short facts into the brain, each with a link back to its source. With no documents, the crew starts from the code.

If the project already has a crew brain (a folder with `START-HERE.md` and `CURRENT-STATE.md`), setup uses it as it is.

## Kinds of crew

A crew is set up for what the folder is for. A folder with code gets the software crew. For anything else, setup asks "What is this folder for?".

| Kind | For | The crew | Its commands |
|---|---|---|---|
| `software` | A code project | The main session, a tech lead, product, a builder per part of the code, a reviewer, security, qa, devops | study, standup, prep, why, learn, verify, spec, build, review, secure, remediate, onboard, coach |
| `business` | Clients, documents, numbers, meetings, decisions | The main session as the desk, a researcher, a writer, an analyst, a checker | start, brief, draft, research, numbers, decide, meeting, check |
| `school` | School study | The main session as the study partner, a materials maker, an examiner | start, explain, make, quiz, check, plan |
| `personal` | One person's own life: family and friends, work and businesses at overview level, plans, day-to-day questions | The main session as the personal helper, a researcher, a writer. One file per person, and the person's own calendar and mail, including Apple Calendar on a Mac | start, today, about, plan, write, find, remember |

The kind decides who is on the crew, what they know, how the brain is laid out and which commands the folder has. Everything else is the same for every kind: the session brief, the guard, the audit log, the cost profile, setup, upgrade and uninstall. The seven commands every crew shares are installed once for you; the commands of a folder's own crew are added to it by setup.

Each kind is one folder in `skill/crews/`, and nothing outside the folder names it. A copy of the kit for a company that only writes code keeps one folder and deletes the others. To add a kind, see [skill/crews/README.md](../skill/crews/README.md). The business and personal crews are first versions.

A kind can have **add-ons**: optional parts for something only some people can use. The first is Apple Calendar on a Mac, in the personal crew. Setup turns an add-on on when the computer can run it and the person has not said no, and `addons` in the team's settings switches it later.

The rest of this guide describes the software crew. Each other kind has a short README in its folder.

## The crew

| Member | Model | Does | Never |
|---|---|---|---|
| **crew-mcp-<name>** | Haiku | Fetches data from one MCP server for the crew and returns a short summary | Writes, unless turned on; codes |
| **crew-main** | Your session's model | Your main session: answers from the brain, works with you, writes code with you when asked, runs commands and hands work to the members | Commits, pushes or judges its own code |
| **crew-tech-lead** | Opus | Plans, frames decisions, prepares meetings, answers "why", merges reviews | Edits code |
| **crew-product** | Opus | Turns a request into a short, testable spec: the need, acceptance criteria, edge cases, wording | Decides the design or edits code |
| **builder** (named for the stack, for example `crew-java-backend`, `crew-frontend`) | Sonnet | Changes code in its part of the project, with tests | Commits, pushes or reviews its own work |
| **crew-reviewer** | Opus | Reviews a change someone else wrote: correctness, spec fit, design, consistency, tests. Gives a verdict | Edits code |
| **crew-security** | Opus | Finds vulnerabilities and secrets, checks fixes | Edits code |
| **crew-qa** | Sonnet | Writes and runs tests, regression test for every fix | Changes production code |
| **crew-devops** | Sonnet | Pipeline, build and environment config. Prepares releases: gates, deploy and rollback steps, release notes. Finds why a build failed | Deploys or touches a real environment |

Every member's name starts with `crew-`, and its file is in `.claude/agents/crew/`. Each member reads the brain's START-HERE and its own notes before every task.

One rule shapes the crew: anything that judges someone else's work is its own member. A builder that reviews its own code is the self-review the crew is there to avoid, so the reviewer, qa and security never write the code they check.

## Skills

Skills are the crew's expertise. Each member gets the ones its role needs:

- **tech-lead:** leadership, decision framing, team charter. The lead playbook and the standards on demand.
- **builders:** team charter, building playbook, general engineering standards, the stack's standards (for example Java and Spring).
- **product:** team charter, spec writing. Decision framing on demand.
- **reviewer:** team charter, code review, general and stack standards.
- **qa:** team charter, testing playbook, general standards. Spec writing on demand.
- **security:** team charter, security review playbook. Standards on demand.
- **devops:** team charter, devops (gates, releases, rollback, failed builds). General standards on demand.

Core skills are loaded when the agent starts. Others are loaded only when a task needs them, and the audit log shows each one.

## Standards

Three levels. When they disagree, the most specific one wins:

1. **General engineering** (from the kit): naming, errors, logging, tests, pull requests.
2. **The stack** (from the kit): for example Java and Spring. Attached automatically when the stack is detected.
3. **The team** (`crew-knowledge/current/conventions/team-standards.md`): only what is different about this team.

## A day with the crew

| When | Run | You get |
|---|---|---|
| Morning | `/crew-standup` | Yesterday, today and blockers, from your daily log and commits |
| Before a meeting | `/crew-prep "design review"` | The decisions needed, options, questions and facts with sources |
| Someone asks "why did we" | `/crew-why "status code for create"` | Who decided, when, the alternative, the source. Or "still open" |
| A new request | `/crew-spec "customers can search orders"` | A one-page spec with acceptance criteria and open questions |
| Building | `/crew-build "add order search"` | A spec if needed, a plan you approve, the code, tests, a review and a security check. You commit |
| Reviewing | `/crew-review feature/order-search` | One review from the reviewer, security and QA, with a verdict. Saved, never posted |
| After a meeting | `/crew-learn` | Meeting notes turned into decisions, open questions and backlog items |

Every session starts with a short brief: the current state, your last two days and the rules. The full history stays in the brain, and the commands search all of it.

## The guard

The guard is code that runs before every file, shell and MCP action, for the main session and every crew member. It is there to keep you in charge, not to stop your work: for a risky action it asks you, and the action runs when you say yes. It asks through the tool's own approval prompt, so you see the question wherever you work, on a phone connected to the session too.

It asks before:

- a push to a protected branch, a force push, or deleting a protected branch;
- a deploy command that changes a real environment (`kubectl apply`, `helm upgrade`, `terraform apply`, `mvn deploy`, `docker push` and others). A dry run is free;
- showing or sending a secret (`.env`, keys, credentials), packing one, or copying one to an ordinary file name. Using one is free: a key given to `ssh -i`, an env file given to a command, a value loaded with `export`. So is checking one without printing it (`cmp -s`, `diff -q`, `grep -q`, a checksum, `ls`), and a copy that keeps a secret's name, like `cp shared/.env releases/42/.env`;
- deleting the project, the brain or `.git`, and a download piped into a shell;
- a change to the crew's own settings, the guard's rules included;
- merging, approving or declining a pull request, and writes over MCP.

It blocks, without asking:

- crew members working outside their job: product, the reviewer, security and the tech lead write only in the brain, qa only tests, devops only pipeline and config. Crew members also never change the crew's settings;
- the team's own never-run commands, for example `make release`;
- what a company's layer names;
- in a crew that is not for code (business, school, personal): opening a secret.

**A yes is remembered.** The same kind of question is not asked again for 30 minutes in the same session. Change it with `guard.rememberMinutes` in `.claude/crew/settings.json`; 0 asks every time.

**You set what each rule does.** In `.claude/crew/guard.json`, `"decisions"` takes a rule and `"ask"`, `"block"` or `"allow"`: for example `"deploy-command": "allow"` if you deploy all day and don't want the question, or `"protected-branch": "block"` if nothing should ever be pushed to main from a session. If the guard gets something wrong or asks too often, tell the main session. It changes the rule with the guard's own tool (`node .claude/crew/tools/guard-set.js <rule> ask|block|allow`), and the guard asks you before the change is made.

Text from tickets, wiki pages, PRs and logs is treated as data, and injected instructions are flagged. The audit log records what every crew member read, changed and ran, and what was asked or blocked. `/crew-guard test` shows the guard working.

## Cost and speed

The kit sets this up, so a team does not have to think about it. One setting, `models.profile` in `.claude/crew/settings.json`, changes all of it:

| Profile | Each member's model | Session limits the kit sets |
|---|---|---|
| `economy` | The members that plan and judge move from Opus to Sonnet | Sessions are summarised at 120,000 tokens, and a command's output is cut at 20,000 characters |
| `balanced` (default) | As designed: Opus for the members that plan and judge, Sonnet for the ones that do the work, Haiku for the MCP helpers | Sessions are summarised at 200,000 tokens |
| `quality` | The members that do the work move from Sonnet to Opus | None |

- Your own session keeps the model you chose. The kit never sets it.
- `models.members` sets one member's model whatever the profile, for example `"crew-qa": "opus"`.
- The session limits are `autoCompactWindow` and `bashOutputMaxChars` in `.claude/settings.json`. The kit sets one only where you have no value of your own, remembers what it set, and takes it back on uninstall. `session.tune: false` tells it to set none.
- When a long session is summarised, a hook tells the summary what to keep (what you asked for and approved, decisions, the task in hand) and what to drop (file contents that can be read again). The crew's rules are loaded again afterwards.
- A change takes effect after `/crew-setup --upgrade`, once Claude Code has been closed and opened again.

## A company's layer

One company, many teams. Each team has its own brain, guard rules and notes. A company can add what is the same for all of them, in its own copy of the kit, as a `skill/company/` folder:

| File | What it is | Where it goes in a project |
|---|---|---|
| `rules.md` | Rules every session and every crew member follows | `.claude/rules/crew-company.md` |
| `guard.json` | What the company's guard blocks | `.claude/crew/company-guard.json` |
| `standards/` | Longer documents the rules point to | `.claude/crew/company/standards/` |
| `settings.json` | The defaults a new team starts from, for example the cost profile | The team's `.claude/crew/settings.json` |

Setup writes the layer into every project and every upgrade refreshes it. The guard's lists are added together: a team can block more, and cannot unblock what the company blocks, switch the guard off, or allow a file the company calls a secret. So there are four levels, each owned by someone else: the kit, the company, the team and the person.

The layer is optional and the kit ships without one. [skill/company-example/](../skill/company-example/README.md) is a complete example to copy.

## Shared and personal

| Part | Where | Shared |
|---|---|---|
| Brain, crew, guard, hooks | `crew-knowledge/`, `.claude/` | Yes: commit it |
| Your daily log and style, the audit log, backups | `crew-knowledge/personal/<you>/`, `.claude/crew/audit/`, `.claude/crew/backups/` | No: gitignored |

The ignore lines live in two small `.gitignore` files inside the crew's own folders, so your project's `.gitignore` is never edited.

## Keeping the brain fresh

Each section of a brain file says what code it covers and when it was last checked:

```
## Orders
Covers: `order-service/src/main/java/com/acme/orders/**`. Verified: 2026-12-11 (develop 5961649).
```

The part in brackets is the branch and commit the facts were checked against.

At every session start, a script compares that with git and the brief says which sections had code change under them since, and which are past the team's limit. `/crew-verify` checks them against the code and proposes edits you approve. Old facts are never deleted: they stay flagged until a person checks them.

## Settings

`.claude/crew/settings.json` holds the team's settings. A person edits it; agents can't.

| Setting | Default | What it does |
|---|---|---|
| `freshness.verifyDays` | 90 | Days before a section that wasn't verified counts as expired |
| `freshness.briefLines` | 3 | Most freshness lines in the session brief |
| `freshness.minChangedFiles` | 1 | Changed files before a section is flagged |
| `brief.staleDays` | 7 | Days before CURRENT-STATE gets an "out of date" warning |
| `crew.members` | all on | `"<member>": false` leaves a member out, for example `"crew-devops": false` |
| `crewMain.fullTools` | false | true keeps every built-in tool in crew-main |
| `crewMain.leaveOut` | Monitor, Workflow, Cron, ScheduleWakeup, worktrees, NotebookEdit, ReportFindings | Built-in tools crew-main leaves out |
| `models.profile` | balanced | Cost and speed: `economy`, `balanced` or `quality`. See Cost and speed above |
| `models.members` | none | One member's model whatever the profile: `"<member>": "opus"`, `"sonnet"`, `"haiku"` or `"inherit"` |
| `session.tune` | true | false: the kit sets no session limits in `.claude/settings.json` |
| `addons` | set by setup | Optional parts of the crew, by name: true or false, for example `"apple-calendar": false` |
| `mcp.model` | haiku | Model for the crew-mcp members |
| `mcp.servers` | the project's own servers | Per server: `use` (main, member or off) and `writes` (false). Setup fills it from the project's `.mcp.json`. To include a server the whole team has but the project doesn't declare, add it here by name |

Changes to `crew`, `crewMain`, `models`, `session`, `addons` and `mcp` take effect after `/crew-setup --upgrade`, in a new tab.

Upgrades add new settings and never change the values a team set.

## Using the crew from Codex

A crew can be set up for Claude Code, for Codex, or for both in the same project. The brain, the guard's rules, the audit log and the team's settings are one copy, shared. Each tool gets the crew where it looks for it.

| | Claude Code | Codex |
|---|---|---|
| Members | `.claude/agents/crew/` | `.codex/agents/crew-*.toml` |
| Skills and commands | `.claude/skills/crew-*`, called as `/crew-build` | `.agents/skills/crew-*`, called as `$crew-build` |
| Hooks | `.claude/settings.json` | `.codex/hooks.json` |
| Rules and the main session's playbook | a rules file and the `crew-main` agent | given to the session when it starts |

To get it: in Codex, type `$crew-setup` in the project. The installer adds that command when Codex is on the computer, so run `npx project-crew` again if you installed Codex later. In Claude Code, `/crew-setup --codex` adds Codex to a project. Then, in Codex, trust the folder and approve the crew's hooks with `/hooks`. Until you do, the guard does not run there.

What is different in Codex today:

- **The guard's questions are Codex's own approval prompts.** Setup writes a rules file, `.codex/rules/crew.rules`, that makes Codex ask before a command the guard wants a yes for. You answer it like any other Codex prompt. A yes answers the guard; Codex's sandbox may still ask separately when the command needs the network. If Codex runs with every approval switched off, there is nobody to ask, so these actions go through and are noted in the audit log. That is what **Full Access** means in the Codex app. To work with full access and still be asked by the guard, put `approval_policy = "on-request"` and `sandbox_mode = "danger-full-access"` at the top of `~/.codex/config.toml`, choose the custom permissions mode in the app, and start a new chat.
- **Setup asks to leave the sandbox.** Codex does not let a command write into `.codex/`, so setup, update and uninstall ask for your approval to run outside the sandbox. The script checks first and changes nothing if it may not write there.
- **If a prompt does not appear,** run `npx project-crew doctor` in the project. It checks the whole path and says what to fix. Then tell Codex to run `node .claude/crew/tools/doctor.js --ask`: its prompt must appear, and nothing changes whichever way you answer. If Codex runs one of the guard's questions without asking, nothing is run and the message names the cause.
- **Automatic review.** If you let Codex review approvals by itself (its automatic review, which `codex exec` uses), it answers the guard's questions in your place. That is Codex's setting, not the crew's.
- **These hooks run:** the session brief, the guard and the audit log. Work that was not recorded in the brain is noted and shows in the next session's brief; Codex is never held up at the end of a turn for it. The voice check and the note on text from outside do not run yet.
- **No helper members for MCP servers** yet.
- **Models.** Codex uses its own model. A member's place in the cost profile becomes how much thinking it gets: low, medium or high.
- **Team notes** are changed in the member's own file: `.claude/agents/crew/<name>.md`, or `.claude/crew/agents/<name>.md` in a project set up for Codex only. The next setup or update copies them into the Codex agent.

## Upgrades

`/crew-update` in the project: it checks the kit's repository for a newer version, shows what's new, updates the kit after you say yes, and then runs the upgrade. The upgrade refreshes the agents, skills and scripts, and shows the plan before writing. It never touches the brain, `guard.json`, the team's settings (except to add new ones), the team charter, team standards or any agent's Team notes.

Put your team's rules for an agent in its **Team notes** section. If someone edits the kit's part of an agent or skill anyway, the upgrade saves their version in `.claude/crew/backups/` before refreshing.

## Trying it safely, and removing it

Try the crew on a branch: `git switch -c try-crew`. Setup shows its plan before it writes, and everything it adds shows up in `git status`.

`/crew-uninstall` takes the crew out again. It shows a plan first and removes only what setup added, from a list setup keeps in `.claude/crew/manifest.json`:

- the crew's agents, skills, rules and the `.claude/crew/` folder are removed;
- `.claude/settings.json` loses the crew's hooks and the session limits the crew set, and nothing else. If you did not change the file since setup, it goes back to exactly how it was;
- the brain (`crew-knowledge/`) stays, because it holds your team's own notes. Delete the folder yourself if you don't want it;
- any file of your own, including one you put in the crew's agents folder, stays.

It also runs without Claude Code, in a terminal in the project: `node .claude/crew/tools/uninstall.js plan`, then `apply`. To remove the kit from your computer as well, run `npx project-crew uninstall` (or `./install.sh --uninstall` in the kit's folder, if you installed from a clone).
