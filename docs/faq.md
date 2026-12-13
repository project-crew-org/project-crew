# FAQ

**Does the crew push, merge or post anything?**
No. It prepares commits, reviews and messages. You commit, push, post and merge. The guard blocks pushes to protected branches and merges over MCP even if an agent tries.

**The session brief only shows my last two days. Does the crew forget the rest?**
No. The brief is a short start-of-session summary. The brain keeps everything, and commands like `/crew-why` search all of it: decisions, meeting notes, the CHANGELOG and git history.

**We already have docs. Will the crew move or change them?**
No. The crew keeps its own brain in `crew-knowledge/`. It reads the team documents you choose at setup and writes short facts with a link to the source (`crew-knowledge/current/sources.md` lists them). `/crew-study --refresh` reads them again when they change.

**What does setup change in my project?**
It adds files only in places with "crew" in the name: `crew-knowledge/`, `.claude/crew/`, `.claude/agents/crew/`, `.claude/skills/crew-*` and `.claude/rules/crew.md`. The one file of yours it edits is `.claude/settings.json`, to add its hooks, and it keeps a copy of the file as it was. `CLAUDE.md`, `.gitignore` and your own agents, skills and rules are not touched.

**What is shared with my team?**
The brain, the crew, the guard and the hooks are meant to be committed. Your daily log, your writing style and the audit log are gitignored and stay with you.

**Can the crew read our secrets?**
No. The guard blocks reading `.env` files, keys and credentials, so they never reach the model. Add project-specific secret files to `secretPaths` in `.claude/crew/guard.json`.

**The guard blocked something I need. What now?**
Run the command yourself, outside the crew. If the rule is wrong for your team, a person can change `.claude/crew/guard.json`. Agents can't. `"enabled": false` turns the guard off, but keep branch protection on at your code host either way.

**How do I change how an agent works for my team?**
Write it in the agent's **Team notes** section in `.claude/agents/crew/<name>.md`, in the team charter or in team standards. Upgrades keep all three. Don't edit the rest of the agent or the crew's skills: upgrades refresh them.

**Does it work on my stack?**
Yes. Stack packs know Java (Maven, Gradle), Node, Python, Go and Terraform. For anything else, setup still creates a builder and asks you how a change is checked and what must never run.

**How do I add a stack or a skill?**
A stack is one file in `skill/packs/`. A skill is a folder in `skill/crew-skills/`. Both have a short guide in their folder. Open a pull request.

**Does the crew cost a lot of tokens?**
Each crew member runs in its own context and returns a short summary. Its core skills are loaded at start, so they are kept short. The tech lead, product, the reviewer and security use Opus. The builders, qa and devops use Sonnet. Simple commands cost little: `/crew-list` is a script whose output the model only shows, and `/crew-help`, `/crew-guard` and `/crew-audit` run on Haiku in a separate context. Your own session never changes model, so its prompt cache stays warm.

**Why does my session say it's crew-main?**
Sessions in a crew project start as crew-main, the crew's main agent: Claude Code with the crew's skills and playbook built in. To use plain Claude Code in that project, remove `"agent": "crew-main"` from `.claude/settings.json`.

**Why can't crew-main use every MCP server (the wiki, the ticket tracker) directly?**
To keep every session small, crew-main carries only the MCP servers your team chose for it. The others have a `crew-mcp-<name>` member it asks for data. To change it, edit `mcp.servers` in `.claude/crew/settings.json`, run `/crew-setup --upgrade`, and open a new tab.

**I have my own connectors (mail, calendar, drive). Do they become part of the crew?**
No. Only the MCP servers your project declares in its `.mcp.json` shape the crew. Connectors from your own account stay yours: they work in your session as before, and nothing about them is written into the project. To include a server the whole team has, add it by name to `mcp.servers` in `.claude/crew/settings.json`.

**How do I know there is a new version?**
Run `/crew-update`. It checks the kit's repository, shows what's new and updates when you say yes. The session brief also says when the installed kit is newer than the project's crew. `CHANGELOG.md` says what changed.

**How do I remove the crew from a project?**
Run `/crew-uninstall`. It shows what it will remove, and after your yes it takes out exactly what setup added: the crew's agents, skills, rules, its `.claude/crew/` folder and its hooks in `.claude/settings.json`. The brain stays, and so does every file of your own. Without Claude Code, run `node .claude/crew/tools/uninstall.js plan` in the project, then `apply`.
