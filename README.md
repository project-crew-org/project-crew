# Project Crew

**Make Claude Code and Codex more powerful.**

Using an AI agent well can take months of study. It should not be that complicated. Project Crew is a free, open source kit that handles the complex part, so you can focus on your work. A session normally starts from zero: it does not know your project, what was decided last month or the people involved, and it checks its own work. Project Crew closes that gap.

Website: [projectcrew.org](https://projectcrew.org)

One command, `/crew-setup` (`$crew-setup` in Codex), gives any repo, or any folder of work:

- **A brain:** the project's current state, decisions, meetings and your daily log, in its own `crew-knowledge/` folder. It can learn from the team's existing docs without moving them. Every session starts briefed from it.
- **A crew:** a main agent your sessions start as, a tech lead, a product agent, a builder for each part of the code, a code reviewer, a security reviewer, a QA engineer and a DevOps engineer. Each has its own skills, model and limits, and none of them judges its own work.
- **A guard:** code that runs before every action. Before a risky one, like a push to a protected branch, a deploy or opening a secret, it asks you with the tool's own approval prompt, and the action runs when you say yes. It blocks what a crew member's job does not include.

The crew prepares, builds and reviews. People decide.

- **Not tied to one tool.** The brain, the crew and the guard live in the project. Open it with Claude Code, with Codex, or with both: the crew knows the same things and keeps the same rules.
- **For more than code.** Setup asks what the folder is for and installs the crew for it: `software`, `business`, `school` or `personal`. Each kind is one folder in the kit, so a copy can keep only the kinds it needs.
- **Cost is handled.** Each member runs on the model its job needs, and long sessions are summarised with what matters kept. One setting changes it: economy, balanced or quality.
- **One standard for many teams.** A company can add its own rules and guard on top, for every team at once.

## Start here (10 minutes)

1. **Install the kit, once.** One line in your terminal. You need Node.js 18 or newer.

   ```bash
   npx project-crew
   ```

   It puts the kit in `~/.project-crew` and links it into Claude Code. Nothing is added to any project yet.
2. **Set up your project.** Open a Claude session in the project and run `/crew-setup`. It reads the repo, picks the recommended defaults, shows exactly what it will write and where to change each choice later, and writes nothing until you say yes.
3. **Quit Claude Code and open it again in the project.** Your session becomes the crew's main agent only when Claude Code starts; `/clear` is not enough.
4. **Let the crew learn the project.** Run `/crew-study`. Each crew member studies the code for its role, like a new hire in their first days.
5. **Use it.** Type `/crew-` to see every command, or ask `/crew-help` what to run. Try `/crew-why <a decision>`, `/crew-review <your branch>` or `/crew-standup`. `/crew-list` shows your crew.

Teammates install the kit and run `/crew-setup` in the same project. It sees the crew is there and only adds their personal layer.

**Using Codex?** The same crew works there, with the same brain and the same guard. In Codex, type `$crew-setup` in the project. In Claude Code, `/crew-setup --codex` adds Codex to a project. [What is different in Codex](docs/guide.md#using-the-crew-from-codex).

## Safe to try

- **It keeps to itself.** Everything it adds is in a place with "crew" in the name: `crew-knowledge/`, `.claude/crew/`, `.claude/agents/crew/`, `.claude/skills/crew-*` and `.claude/rules/crew*.md`. Set up for Codex, it also adds `.codex/agents/crew-*` and `.agents/skills/crew-*`. Your own agents, skills and rules are not touched, and `CLAUDE.md`, `AGENTS.md` and `.gitignore` are never edited.
- **One file of yours changes.** `.claude/settings.json` gets the crew's hooks and one or two session limits, and a copy of the file as it was is kept. For Codex it is `.codex/hooks.json`, in the same way.
- **No account, and no server of ours.** The kit is plain files in your own folder.
- **One command removes it.** `/crew-uninstall` shows a plan and takes out exactly what setup added. Your brain and your files stay. `npx project-crew uninstall` removes the kit from your computer.

## Read more

| Doc | For |
|---|---|
| [docs/guide.md](docs/guide.md) | How it works: the brain, the kinds of crew, skills, standards, the guard, cost, a company's layer, upgrades |
| [docs/commands.md](docs/commands.md) | Every command, with an example |
| [docs/faq.md](docs/faq.md) | Common questions |
| [CHANGELOG.md](CHANGELOG.md) | What changed in each version |

## Upgrade

Run `/crew-update` in a project. It checks for a newer kit, shows what's new, updates it, and upgrades the project's crew after you approve. The crew's skills and agents get better; your brain and your team's notes are never touched. The session brief tells you when a newer kit is installed.

## Licence

Apache License 2.0. See [LICENSE](LICENSE). You may use, change and share the kit, in private and commercial work. The name "Project Crew" is not part of the licence.

## Contributing

To work on the kit itself, clone this repo and run `./install.sh` in it. That links Claude Code to your clone, so your changes are live, and `/crew-update` then updates with `git pull`. `npm test` runs every check.

Work on a feature branch and open a pull request into `develop`. [CLAUDE.md](CLAUDE.md) has the rules and the test commands. To add a stack, a skill or a new kind of crew, see [skill/crews/software/packs/README.md](skill/crews/software/packs/README.md), [skill/crews/software/skills/README.md](skill/crews/software/skills/README.md) and [skill/crews/README.md](skill/crews/README.md). For a company's own rules, see [skill/company-example/README.md](skill/company-example/README.md).
