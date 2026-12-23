# Changelog

## 0.4.2

- In Codex, the guard's question now reaches Codex's approval prompt for every command. Before, a command with a single quote in it (any `ssh host '...'`, most deploy scripts) was handed to Codex in a form Codex could not read: it ran the crew's ask tool without asking, the tool refused, and the work stopped with "Codex did not ask the person". Simple commands were not affected, which hid it.
- Secrets are judged by what a command does with them. Only showing, sending, packing, or copying to an ordinary file name is a question. A silent compare (`cmp -s`, `diff -q`), a quiet search (`grep -q`), a checksum, a check of existence or permissions, an edit in place, a copy that keeps a secret's name (`cp shared/.env releases/42/.env`), and a value read into a variable or loaded with `export` are not.
- When Codex does not ask, the message says what is actually wrong: the rules file missing, a hook not approved, the folder not trusted, or Codex not restarted since the update. It no longer gives one fixed piece of advice.
- `npx project-crew doctor` checks the crew in the project you are in, end to end: the guard, the hooks and whether Codex approved them, the rules file, the approval mode, the line the guard hands to Codex, and Codex's own rule checker. It ends with a live test of the prompt that changes nothing: tell the AI tool to run `node .claude/crew/tools/doctor.js --ask`.
- In a code project the main session opens or shows a secret when you ask for it; the guard asks you first. Its written rule said "never", so it refused.
- `rm -r` on a folder two levels up is only a question when the project is inside that folder.

## 0.4.1

- In Codex, the reminder to record finished work no longer takes the place of your answer. It fired at the end of every turn, and the reply you read became "logs updated". Now Codex is never held up for it: work the brain has no line for is noted and shows in the next session's brief.
- The reminder now sees a record made with the crew's own changelog and daily-log tools. Before, it kept saying the brain had no record, and listed every file of the session again.
- Setup, the guide and the FAQ say which Codex mode shows the guard's questions: Full Access never asks, so use approvals on request with full access.

## 0.4.0

- The guard asks instead of blocking. Before a push to a protected branch, a deploy, a destructive command, opening a secret or a change to the crew's own settings, it asks you, and the action runs when you say yes. It still blocks what a crew member's job does not include, the team's never-run list and what a company's layer names.
- In Codex the question is Codex's own approval prompt, so you can answer it wherever you work, on a phone connected to the session too. Setup writes the rules file that makes Codex ask. Run `$crew-update`, then restart Codex and approve the crew's hooks again with `/hooks`.
- A yes is remembered for 30 minutes in a session, so one deploy is not five questions. Change it with `guard.rememberMinutes` in `.claude/crew/settings.json`.
- You set what each rule does: ask, block or allow. When the guard gets something wrong or asks too often, tell the main session. It changes the rule with the guard's own tool (`node .claude/crew/tools/guard-set.js <rule> ask|block|allow`, or `unprotect <branch>`), and the guard asks you before that change. You are never stuck behind a rule.
- Far fewer false alarms. A key given to `ssh -i`, an env file given to a command, a command run on another machine, a health check piped into `python3 -m json.tool`, `kubectl rollout status` and dry runs no longer stop anything.
- The crew does what you asked, in full. Its rules now say plainly that a request on your own systems (copy production data to this machine, show real records, deploy) is carried out as asked, without limits or warnings you did not ask for.
- In Codex the crew now reminds itself to record finished work in the brain, as it does in Claude Code.

## 0.3.0

- Codex. A crew can now be set up for Codex, or for Claude Code and Codex in the same project, with one brain, one guard and one audit log. In Codex, type `$crew-setup`; in Claude Code, `/crew-setup --codex` adds Codex to a project. The members become Codex agents, the skills and commands become Codex skills (`$crew-build` and the rest), and the session starts with the crew's brief, rules and playbook.
- The guard runs in Codex: secrets, protected branches, destructive commands, the crew's own settings and each member's write limits. Codex cannot stop to ask a person, so what the guard asks about in Claude Code it blocks in Codex, and says why.
- In Codex you trust the folder and approve the crew's hooks with `/hooks` before the guard runs. Setup says so in its plan and again when it is done.
- `npx project-crew` adds the crew's shared commands to Codex when Codex is on the computer.
- `/crew-uninstall` takes the crew out of both tools and puts `.codex/hooks.json` back as it was.
- A teammate who runs setup from one tool in a project that was set up from the other gets the crew for their tool too, not only their personal layer.
- Not in Codex yet: helper members for MCP servers, the voice check, the write-back reminder and the note on text from outside.

## 0.2.1

- You talk to the main session and it gets the crew working. In a code project it now runs the build, review, spec and other flows itself when you ask in plain words, so you don't have to type a command. The approval steps stay.
- Every handoff to a crew member carries a brief written from the conversation: the goal, what you said and decided, what to read, what done looks like and what to send back. A member no longer starts from one fixed sentence.
- `/crew-start` says plainly that it only adds: running it again never deletes or rewrites what is already in the brain.

## 0.2.0

- Apple Calendar on a Mac, for the personal crew. An optional add-on: a small tool reads and changes the Mac's own calendar, with nothing going over the network. Reading is free, the guard asks before every change, and only the main session can use it. It can find past events, so "when did we last see the dentist" gets an answer.
- Add-ons: a kind of crew can have optional parts, each in its own folder. Setup turns one on when the computer can run it and the person has not said no.
- When one shell command holds both a change that needs your yes and something the guard blocks, the block now wins.
- Commands no longer put a plan above a question box, where it could not be read. `/crew-build`, `/crew-spec`, `/crew-verify`, `/crew-study`, `/crew-learn`, `/crew-remediate`, `/crew-why`, `/crew-standup` and `/crew-update` now end their message with what you have to decide, and you reply in one word.
- After `/crew-uninstall`, the closing lines say how to remove the kit when it was installed with `npx project-crew`.
- The readme opens with what the kit is for anyone, not only for people who write code.

## 0.1.0

First release.

- `/crew-setup` gives any repo a brain, a crew and a guard, or adds a teammate to a crew that already exists. It reads the repo, picks the recommended defaults, shows what it will write, and writes nothing before the person approves. Running it again is safe.
- The brain: the project's current state, decisions, meetings and each person's daily log, in its own `crew-knowledge/` folder. It learns from the team's existing docs without moving them, every session starts briefed from it, and each section says what code it covers and when it was last verified.
- The crew: crew-main (the main session), a tech lead, a product agent, one builder per part of the code, a reviewer, security, qa and devops, plus a read-only helper member for each large MCP server. Each has its own model, skills and limits, and no member judges its own work.
- Skills: a playbook for every role, the team charter, and three levels of standards (general, the stack, the team's own).
- The guard: code that runs before every file, shell and MCP action and blocks secrets, pushes to protected branches, destructive and deploy commands, changes to the crew's own files, and merges or approvals over MCP. It fails closed.
- 20 commands for a code project, each as `/crew-<name>`: setup, update, study, onboard, coach, standup, why, prep, learn, verify, spec, build, review, secure, remediate, list, help, guard, audit and uninstall.
- It keeps to itself. Everything the crew adds is in a place with "crew" in the name, and every crew member's name starts with `crew-`. The one file of the project's own that setup edits is `.claude/settings.json`, for its hooks and session limits. `CLAUDE.md` and `.gitignore` are never touched.
- Only the MCP servers a project declares in its `.mcp.json` shape the crew. A person's own connectors stay theirs and are written nowhere in the project.
- `/crew-uninstall` removes exactly what setup added, after showing a plan, and puts `.claude/settings.json` back as it was, session limits included. The brain stays.
- Commands report briefly: the answer and what you have to decide, in at most 15 lines, with the full detail saved in the brain. `/crew-verify` with no input checks only what changed or expired, and stops in one line when nothing did.
- Kinds of crew. Setup asks what a folder is for and installs the crew for it: `software` for code, `business` for clients, documents, numbers and decisions, `school` for study, and `personal` for one person's own life: family and friends, work at overview level, plans and day-to-day questions, with their own calendar and mail. Each kind is one folder with its own members, brain layout, skills and commands, so a copy of the kit can keep only the kinds it needs. Seven commands work everywhere, and a folder shows only its own crew's commands on top.
- Cost and speed are set up for you. Each member runs on the model its job needs, sessions get a limit at which they are summarised, and a hook tells the summary what to keep. One setting, `models.profile`, switches between `economy`, `balanced` and `quality`, and `models.members` sets one member's model.
- Sending, forwarding or responding through an MCP server asks a person first, in every kind of crew.
- Licensed under Apache 2.0. A copy of the licence goes into each project with the crew's files.
- Install with one line: `npx project-crew`. `/crew-update` then updates from npm. A clone with `./install.sh` still works, for people who work on the kit.
- Setup, upgrade and uninstall no longer hide their plan behind a question box. The plan is the message, and you reply `apply` or `remove`.
- Before you approve a setup, it shows the same few plain lines every time: where files go, the one file of yours that changes, who is on the crew, and what this kind of crew keeps and will and won't do.
- `/crew-update` also finds changes that were published without a new version number, gets them, and then upgrades the project. `/crew-setup --upgrade` checks for a newer kit first and offers it.
- A company's layer. A company's copy of the kit can hold rules, guard rules, standards and default settings for every team. Setup writes them into each project, upgrades refresh them, and a team can add to the company's guard but not take from it.
- Stack packs for Java (Maven, Gradle), Node, Python, Go and Terraform. A repo no pack knows still gets a builder, set up from a few questions.
- An audit log of what each crew member read, changed and ran, and what was blocked.
- The guard checks commands the shell would run inside `$( )` and backticks, including inside double quotes. It lets a crew member ask git whether a secret file is ignored or tracked, and list tags, since neither shows a secret nor changes anything. A block message names the command that was blocked.
- Upgrades refresh the crew's agents, skills and scripts, and never touch the brain, the guard rules or the team's notes.
