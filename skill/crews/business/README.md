# Business crew

A kind of crew for running a business or a team's work. The main session is the person's desk: it knows what is on, answers from the brain and hands the long work on. Four members do that work: `crew-researcher` finds things out, `crew-writer` drafts, `crew-analyst` works with numbers, and `crew-checker` checks anything before it goes outside.

The crew prepares. It never sends, signs, pays or promises: a person does.

This is a first version. It has not been tried by a real business yet, so expect to adjust it after the first weeks of use.

It is set up with `/crew-setup` in a folder that is not a code project. See `setup.md` here for how setup goes, and `help.md` for its commands.

| Part | Where |
|---|---|
| Who is on the crew, its commands, what it sets for the hooks | `crew.json` |
| The members | `templates/agents/` |
| The brain's layout: clients, calendar, actions, decisions, meetings, documents, research, numbers | `templates/brain/` |
| How the business writes, and the house rules a person can change | `templates/conventions/` |
| The rules every member follows | `templates/rules-crew.md` |
| What the guard protects | `templates/guard.json` |
| The members' skills | `skills/` |
| The commands and their shortcuts | `commands/`, `shortcuts/` |
| This kind's own tests | `checks.js` |

This folder is the whole business crew. Nothing outside it names it, so a copy of the kit that should not have it can delete this folder.
