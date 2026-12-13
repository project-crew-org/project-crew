# School study crew

A kind of crew for school study. The main session is the study partner: it explains, plans and runs practice, because tutoring is a conversation. Two members do the long work: `crew-materials` makes summaries, flashcards and study guides, and `crew-examiner` writes and marks practice.

It is set up with `/crew-setup` in a folder that is not a code project. See `setup.md` here for how setup goes, and `help.md` for its commands.

| Part | Where |
|---|---|
| Who is on the crew, its commands, what it sets for the hooks | `crew.json` |
| The members | `templates/agents/` |
| The brain's layout: subjects, calendar, mistakes, materials, practice | `templates/brain/` |
| How the crew talks, and the house rules a person can change | `templates/conventions/` |
| The rules every member follows | `templates/rules-crew.md` |
| What the guard protects | `templates/guard.json` |
| The members' skills | `skills/` |
| The commands and their shortcuts | `commands/`, `shortcuts/` |
| This kind's own tests | `checks.js` |

This folder is the whole school study crew. Nothing outside it names it, so a copy of the kit that should not have it can delete this folder.
