# Personal crew

A kind of crew for one person's own life. One helper knows the whole picture: the person, their family and friends, their job and businesses at overview level, the places they like and what is coming up. So "where can we go on Saturday", "when did we last see the pediatrician", "help my son choose his subjects" and "what could I build on this domain" are answered in the same place, by something that knows who is asking.

How it is built:

- **A file per person, not an agent per person.** `crew-knowledge/current/people/<name>.md` holds what the person said about them. The helper reads the right file, and `/crew-about <name>` brings one person into focus. Questions across the family work because one helper can read them all.
- **Work is an overview.** One file per job, business or idea. No code is written here: building something is a project of its own, with its own crew.
- **The person's own calendar and mail.** The main session reads them to answer. Every change asks the person first, and an email is sent only after a yes to the exact text. Nothing about the connectors is written into the folder.
- **Apple Calendar on the Mac, optional.** On a Mac with Apple's command line tools, setup adds a small tool that reads and changes the Mac's own calendar. Nothing goes over the network, and the guard asks before every change. It is in `addons/apple-calendar/`, and a person can leave it out.
- **Two members for the long work.** `crew-researcher` finds things out and compares options; `crew-writer` drafts letters and messages. Neither can reach the calendar or mail.
- **Private.** No password, card number or ID number is ever kept. It never buys, books, pays or signs.

This is a first version. Expect to adjust it after the first weeks of use.

## From a phone

The crew runs on the person's computer. To use it from a phone, run `claude remote-control` in the folder and leave it running, then open the session in the Claude app's Code tab. The computer has to be on and awake: a desktop computer that stays on works best, or the laptop left open when needed.

Running it in the cloud, with no computer on, would mean putting this folder in a hosted repository. It holds a person's private life, so the kit does not support that for now.

It is set up with `/crew-setup` in a folder that is not a code project. See `setup.md` here for how setup goes, and `help.md` for its commands.

| Part | Where |
|---|---|
| Who is on the crew, its commands, what it sets for the hooks | `crew.json` |
| The members | `templates/agents/` |
| The brain's layout: me, people, work, assets, places, calendar, to-do, plans, lists, notes, letters, findings | `templates/brain/` |
| How the crew talks, and the house rules the person can change | `templates/conventions/` |
| The rules every member follows | `templates/rules-crew.md` |
| What the guard protects, and what it asks about | `templates/guard.json` |
| The members' skills | `skills/` |
| The commands and their shortcuts | `commands/`, `shortcuts/` |
| Optional parts, each in its own folder | `addons/` |
| This kind's own tests | `checks.js` |

This folder is the whole personal crew. Nothing outside it names it, so a copy of the kit that should not have it can delete this folder.
