# Commands

Type `/crew-` to see every command with what it does. Seven commands work in any folder: setup, update, uninstall, list, help, guard and audit. The rest belong to the project's crew and appear once setup has run there; the ones below are the software crew's, and the other kinds are at the end. Each one also works as `/crew <command>`, for example `/crew-why` or `/crew why`. Run `/crew` on its own for the list. Nothing is pushed, posted, merged or committed by any command: that stays with you.

## Getting started

| Command | Example | What it does |
|---|---|---|
| `/crew-setup` | `/crew-setup` | Reads the repo, picks the recommended defaults, shows the write plan with what it chose and where to change each, and builds the brain, crew and guard after you approve. `--ask` lets you choose up front. In a project that already has a crew, it adds only your personal layer |
| `/crew-update` | `/crew-update` | Checks for a newer kit, shows what's new, updates the kit after you say yes, then offers the upgrade plan for this project |
| `/crew-setup --codex` | `/crew-setup --codex` | Sets the crew up for Codex as well: the same members, skills, commands and guard, and one brain. In Codex the commands are called with `$`, for example `$crew-setup` |
| `/crew-setup --upgrade` | `/crew-setup --upgrade` | Refreshes the crew to the installed kit version. Shows the plan first. Never touches the brain or the team's files |
| `/crew-study` | `/crew-study`, `/crew-study qa --refresh` | The crew's first days: each member studies the project for its role and writes notes in `crew-knowledge/current/crew/`. Brings back questions for the team |
| `/crew-onboard` | `/crew-onboard backend` | A one-page start guide for a new person: what the project is, what to read, how to run it, who to ask, good first tasks |

## Removing it

| Command | Example | What it does |
|---|---|---|
| `/crew-uninstall` | `/crew-uninstall` | Shows what it will remove, then takes out exactly what setup added: the crew's agents, skills, rules, hooks and its `.claude/crew/` folder. The brain and your own files stay. Also runs without Claude Code: `node .claude/crew/tools/uninstall.js plan`, then `apply` |

## Every day

| Command | Example | What it does |
|---|---|---|
| `/crew-standup` | `/crew-standup`, `/crew-standup yesterday` | Yesterday, today and blockers from your daily log and commits, in your voice. Offers to add today's plan to your log |
| `/crew-why` | `/crew-why "order status code"` | Who decided it, when, the alternative and the source. Says "still open" or "not recorded" when that's the truth |
| `/crew-prep` | `/crew-prep "design review"` | Meeting prep: the decisions needed with options and a recommendation, questions to raise, facts with sources. Saved in `crew-knowledge/current/meetings/` |
| `/crew-verify` | `/crew-verify`, `/crew-verify "Orders"`, `/crew-verify all` | Checks the brain against the code. With no input: only the sections whose code changed since they were verified, or that expired; if there are none it says so and stops. `all` also checks and marks files that have no mark yet. It shows the corrections in a few lines with one question, and saves the full check in the brain. You approve; nothing is deleted |
| `/crew-learn` | `/crew-learn`, `/crew-learn "standups have no ticket numbers"` | Turns meeting notes into decisions, open questions and backlog items. Asks before changing CURRENT-STATE. Also records corrections |

## Changing code

| Command | Example | What it does |
|---|---|---|
| `/crew-spec` | `/crew-spec "customers can search orders" ABC-123` | The product agent turns a request into a short spec: the need, acceptance criteria, edge cases, wording, out of scope, open questions. You approve it. Saved in `crew-knowledge/current/work/tasks/` |
| `/crew-build` | `/crew-build "add order search" ABC-123` | Product writes a spec if the task needs one, the tech lead plans, you approve, a builder writes it, qa tests it, the reviewer and security check it (at most 2 fix rounds). Ends with a proposed commit message. You commit |
| `/crew-review` | `/crew-review feature/order-search`, `/crew-review 42` | The reviewer, security and qa review in parallel, the tech lead merges it into one review with a verdict. Saved in `crew-knowledge/current/work/prs/`, never posted |

## Leading people

| Command | Example | What it does |
|---|---|---|
| `/crew-coach` | `/crew-coach "prepare a one-to-one with someone who missed two deadlines"` | Coaching for a person who leads people: a plan, a script, an agenda or a decision you can use in the next hour. Private: nothing about a person is saved to the project, and notes are kept only if you ask, in your own gitignored folder |

## Security

| Command | Example | What it does |
|---|---|---|
| `/crew-secure` | `/crew-secure`, `/crew-secure src/orders` | Secret scan, dependency check and a security review. Each finding has a file and line, and a fix |
| `/crew-remediate` | `/crew-remediate SEC-2` | Fixes one finding on a branch, with a test that fails before the fix and passes after. You approve the plan and commit |

## Checking the crew

| Command | Example | What it does |
|---|---|---|
| `/crew-list` | `/crew-list`, `/crew-list details`, `/crew-list qa` | The crew, one line per member: role, model and what it may change. `details` adds each member's skills, Team notes and study notes; a name shows that one member in full |
| `/crew-help` | `/crew-help`, `/crew-help "I have a design review tomorrow"` | The commands by what you want to do, or the right command for a goal in plain words |
| `/crew-guard` | `/crew-guard`, `/crew-guard test` | What the guard blocks and the last blocks. `test` runs every rule and shows the result. Nothing runs for real |
| `/crew-audit` | `/crew-audit today`, `/crew-audit --agent qa` | What each crew member read, changed, ran and loaded, and what was blocked |

## The other kinds of crew

A folder shows only the commands of its own crew. `/crew-help` lists them there.

### Business

| Command | Example | What it does |
|---|---|---|
| `/crew-start` | `/crew-start` | The crew learns what the business does, who it works with and what is on |
| `/crew-brief` | `/crew-brief`, `/crew-brief week` | What is due, what is late, who you are waiting on, and what to do first |
| `/crew-draft` | `/crew-draft "reply to Acme about the late delivery"` | The writer drafts an email, a proposal or a report. Checked before it goes outside. Never sent |
| `/crew-research` | `/crew-research "what do others charge for delivery"` | Facts with a source and a date for each, and what could not be found |
| `/crew-numbers` | `/crew-numbers "margin last quarter" sales.csv` | A figure from a file, with the working shown and what to be careful about |
| `/crew-decide` | `/crew-decide "take on a second supplier"` | Real options, what is not known and a recommendation. Records the decision once you make it |
| `/crew-meeting` | `/crew-meeting prep "Acme renewal"`, `/crew-meeting notes` | Prepares a meeting, or turns notes into decisions and actions with owners and dates |
| `/crew-check` | `/crew-check proposal.md` | A verdict before something goes out: wrong facts, promises nobody made, confidential details |

### School

| Command | Example | What it does |
|---|---|---|
| `/crew-start` | `/crew-start` | The crew learns the subjects, what is coming up and what feels hard |
| `/crew-explain` | `/crew-explain "quadratic equations"` | One idea at a time, a worked example, then a question to check it landed |
| `/crew-make` | `/crew-make flashcards "the French Revolution"` | A summary, flashcards or a study guide, from the student's own books and notes |
| `/crew-quiz` | `/crew-quiz "quadratics"`, `/crew-quiz maths mock` | Practice questions, marked honestly, with what to practise next |
| `/crew-check` | `/crew-check essay.md` | The student's own work checked: is it right, is anything missing, is it clear |
| `/crew-plan` | `/crew-plan` | A plan for the week from the calendar and the weak spots |

### Personal

Most things need no command here: ask in plain words ("where can we go on Saturday", "when did we last see the dentist").

| Command | Example | What it does |
|---|---|---|
| `/crew-start` | `/crew-start` | The crew gets to know you, your family and friends, and your work. Run it again any time to add more |
| `/crew-today` | `/crew-today`, `/crew-today week` | What is coming up, from your calendar and the brain, what is late, and what to do first |
| `/crew-about` | `/crew-about Priya`, `/crew-about` | Brings one person or one business into focus: what the crew knows and what is coming up for them. Then ask anything about them |
| `/crew-plan` | `/crew-plan "trip in June"` | Steps with dates, what to decide, and costs marked paid, quoted or estimate |
| `/crew-write` | `/crew-write "tell the teacher he is away on Monday"` | A letter, an email or a message in your own voice. An email is sent only after you say yes to the exact text |
| `/crew-find` | `/crew-find "somewhere for dinner on Friday, the four of us"` | Options that fit you and your family, with sources and dates, and one pick |
| `/crew-remember` | `/crew-remember "boiler serviced on 3 March"` | Keeps a fact about a person, a date, a place or an idea in the right file. Never keeps passwords or card numbers |
