# FAQ

**Does the crew push, merge or post anything?**
Not on its own. It prepares commits, reviews and messages, and does these things when you ask for them. Before a push to a protected branch, a deploy or a merge, the guard asks you, and it runs when you say yes.

**The session brief only shows my last two days. Does the crew forget the rest?**
No. The brief is a short start-of-session summary. The brain keeps everything, and commands like `/crew-why` search all of it: decisions, meeting notes, the CHANGELOG and git history.

**We already have docs. Will the crew move or change them?**
No. The crew keeps its own brain in `crew-knowledge/`. It reads the team documents you choose at setup and writes short facts with a link to the source (`crew-knowledge/current/sources.md` lists them). `/crew-study --refresh` reads them again when they change.

**What does setup change in my project?**
It adds files only in places with "crew" in the name: `crew-knowledge/`, `.claude/crew/`, `.claude/agents/crew/`, `.claude/skills/crew-*` and `.claude/rules/crew*.md`. The one file of yours it edits is `.claude/settings.json`, to add its hooks and one or two session limits where you have none, and it keeps a copy of the file as it was. `CLAUDE.md`, `.gitignore` and your own agents, skills and rules are not touched.

**What is shared with my team?**
The brain, the crew, the guard and the hooks are meant to be committed. Your daily log, your writing style and the audit log are gitignored and stay with you.

**Can the crew read our secrets?**
Not without your yes. Before a `.env` file, a key or credentials are opened, the guard asks you. Using one is free: a key given to `ssh -i`, an env file given to a command. In a crew that is not for code, secrets are blocked. Add project-specific secret files to `secretPaths` in `.claude/crew/guard.json`.

**The guard asks too often, or stopped something it should not have. What now?**
Tell the main session what happened and ask it to change the rule. It runs the guard's own tool for that, and the guard asks you before the change is made. Under `"decisions"` each rule can be `"ask"`, `"block"` or `"allow"`, so `"deploy-command": "allow"` stops the question before deploys. A yes is remembered for 30 minutes in a session (`guard.rememberMinutes` in `.claude/crew/settings.json`). `"enabled": false` turns the guard off, but keep branch protection on at your code host either way.

**How do I change how an agent works for my team?**
Write it in the agent's **Team notes** section in `.claude/agents/crew/<name>.md`, in the team charter or in team standards. Upgrades keep all three. Don't edit the rest of the agent or the crew's skills: upgrades refresh them.

**Is it only for code?**
No. Setup asks what the folder is for. The kit has a crew for code, one for business work, one for school study and one for a person's own life. Each has its own members, brain layout and commands. The business and personal crews are first versions.

**We are a company with many teams. Can we set rules for all of them?**
Yes. Put a `skill/company/` folder in your company's copy of the kit: rules, guard rules, standards and default settings. Every project gets them at setup and every upgrade refreshes them. A team can add to the company's guard and cannot take from it. See `skill/company-example/`.

**We only write code. Do we carry the other crews around?**
No. Each kind of crew is one folder in `skill/crews/`. Delete the ones you don't want from your copy of the kit and nothing else changes.

**Does the personal crew work with Apple Calendar?**
Yes, on a Mac. Setup adds a small tool that reads and changes the Mac's own calendar, so nothing goes over the network and there is no account to connect. Your events reach your phone through your own iCloud, as they always do. Reading is free, and the guard asks you before every change. It needs Apple's command line tools (`xcode-select --install`). If you don't want it, say "without Apple Calendar" when setup shows its plan, or set `"apple-calendar": false` under `addons` in `.claude/crew/settings.json` later.

**Can I use the crew from my phone?**
Yes, through Remote Control, which is part of Claude Code. The crew runs on your computer and the Claude app on your phone shows it (the Code tab). In the crew's folder, run `claude remote-control` and leave it running, or switch on "Enable Remote Control for all sessions" in `/config`. The computer has to be on and awake: a desktop computer that stays on works best, or leave the laptop open when you need it. It reconnects by itself after sleep.

**Why not run it in the cloud, so no computer has to be on?**
A cloud session needs the folder in a hosted repository. For a personal or business folder that means your private information leaves your computer, so the kit does not support it for now. We will come back to this.

**Does it work on my stack?**
Yes. Stack packs know Java (Maven, Gradle), Node, Python, Go and Terraform. For anything else, setup still creates a builder and asks you how a change is checked and what must never run.

**How do I add a stack or a skill?**
A stack is one file in `skill/crews/software/packs/`. A skill is a folder in a crew's `skills/` folder, for example `skill/crews/software/skills/`. Both have a short guide in their folder. Open a pull request.

**Does the crew cost a lot of tokens?**
Each crew member runs in its own context and returns a short summary. Its core skills are loaded at start, so they are kept short. The tech lead, product, the reviewer and security use Opus. The builders, qa and devops use Sonnet. Simple commands cost little: `/crew-list` is a script whose output the model only shows, and `/crew-help`, `/crew-guard` and `/crew-audit` run on Haiku in a separate context. Your own session never changes model, so its prompt cache stays warm. The kit also picks each member's model and sets when a long session is summarised. One setting, `models.profile` in `.claude/crew/settings.json`, moves all of it between `economy`, `balanced` and `quality`.

**Why does my session say it's crew-main?**
Sessions in a crew project start as crew-main, the crew's main agent: Claude Code with the crew's skills and playbook built in. To use plain Claude Code in that project, remove `"agent": "crew-main"` from `.claude/settings.json`.

**Why can't crew-main use every MCP server (the wiki, the ticket tracker) directly?**
To keep every session small, crew-main carries only the MCP servers your team chose for it. The others have a `crew-mcp-<name>` member it asks for data. To change it, edit `mcp.servers` in `.claude/crew/settings.json`, run `/crew-setup --upgrade`, and open a new tab.

**I have my own connectors (mail, calendar, drive). Do they become part of the crew?**
No. Only the MCP servers your project declares in its `.mcp.json` shape the crew. Connectors from your own account stay yours: they work in your session as before, and nothing about them is written into the project. To include a server the whole team has, add it by name to `mcp.servers` in `.claude/crew/settings.json`.

**Does it work with Codex?**
Yes. In Codex, type `$crew-setup` in the project; in Claude Code, `/crew-setup --codex` adds Codex to a project that has the crew. Both tools then share one brain, one guard and one audit log. In Codex you trust the folder and approve the crew's hooks with `/hooks` first. The guard's questions come as Codex's own approval prompts, so you can answer them from a phone connected to the session too. Codex's Full Access mode never asks, so there the guard lets its questions through; the guide says which setting gives you full access and the prompts. The guide lists every difference.

**Codex ran something of the guard's "without showing its approval prompt". What now?**
Nothing was run, and the message names the cause it found. For the whole picture run `npx project-crew doctor` in the project: it checks the hooks and whether Codex approved them, the rules file, the approval mode and the hand-over to Codex, and says what to do about each. Then tell Codex to run `node .claude/crew/tools/doctor.js --ask`: its allow or block prompt must appear, and nothing changes whichever way you answer. Codex reads its rules only when it starts, so after an update quit it and open it again.

**How do I know there is a new version?**
Run `/crew-update`. It checks the kit's repository, shows what's new and updates when you say yes. The session brief also says when the installed kit is newer than the project's crew. `CHANGELOG.md` says what changed.

**How do I remove the crew from a project?**
Run `/crew-uninstall`. It shows what it will remove, and after your yes it takes out exactly what setup added: the crew's agents, skills, rules, its `.claude/crew/` folder and its hooks in `.claude/settings.json`. The brain stays, and so does every file of your own. Without Claude Code, run `node .claude/crew/tools/uninstall.js plan` in the project, then `apply`.
