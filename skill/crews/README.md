# Crew types

A crew type is one kind of crew: who is on it, what it knows and which commands it has. `/crew-setup` installs the one a folder is for. A folder with code gets `software`. For anything else, setup asks "What is this folder for?" when the kit has more than one type.

What every type shares is the engine: the brain's place in the folder, the session brief, the guard, the audit log, the cost profile, setup, upgrade and uninstall.

## Types in this copy of the kit

Each folder here is one type. Its `crew.json` says what it is for, and `/crew-setup` lists them when it asks. A type is self-contained: nothing outside its folder names it, so a copy of the kit that should not have a type can delete that folder, and its tests go with it.

Every type brings everything it needs: its members, its brain layout, its skills and its commands. A copy of the kit that is for one kind of work keeps that folder and deletes the rest.

## What a type is

A folder here with a `crew.json`:

```json
{
  "id": "my-type",
  "name": "Shown to the person",
  "for": "One line: what kind of folder this crew is for.",
  "roster": [
    { "name": "crew-main", "template": "crew-main" },
    { "name": "crew-helper", "template": "helper" }
  ],
  "makers": ["helper"],
  "commands": ["tidy"]
}
```

- `roster`: the members. Each name starts with `crew-`, and each `template` is an agent file. The `software` type has `"roster": "detected"`, because setup builds its roster from the stack it finds.
- `makers`: the templates of the members that change the folder's own files. The guard names them when it stops another member.
- `plan` (optional): one to four plain sentences that setup shows the person before they approve: what this crew keeps, and what it will and won't do. `{{brainDir}}` is filled in.
- `commands`: the commands this type has, on top of the ones every crew shares (`setup`, `update`, `uninstall`, `list`, `help`, `guard`, `audit`).

Next to `crew.json`, a type can have:

| Folder or file | What it holds | If it is missing |
|---|---|---|
| `templates/agents/<template>.md` | The members | Setup stops: every member needs its file |
| `templates/brain/` | The layout of the brain for this kind of work | A small generic brain |
| `templates/conventions/` | Voice and ways of working | A short generic voice file |
| `templates/rules-crew.md` | The rules every member follows | A short generic set |
| `templates/guard.json` | What the guard protects, and each member's write limits (by template) | The guard protects secrets and the crew's own files, with no limits per member |
| `skills/` with a `catalog.json` | The members' skills | The members have no skills |
| `commands/<command>.md` | What each command does | The command cannot run |
| `shortcuts/crew-<command>/SKILL.md` | The `/crew-<command>` entry. Setup copies these into the project | No shortcut for it |
| `help.md` | The table `/crew-help` shows for this type | Only the shared commands are shown |
| `setup.md` | How setup goes for this type: what to read, the defaults and what goes in the spec | The shared setup steps alone |
| `addons/<id>/` | An optional part: a tool, its skill and its settings file, with an `addon.json`. Setup turns it on when the computer can run it and the person has not said no | No optional parts |
| `checks.js` | Tests that are only about this type | Only the checks every type gets |

## Rules for a type

- Design it with a real person who does that kind of work. A type that was guessed at is worse than none.
- Keep the roster small. Add a member only when it has a job nobody else on the crew may do.
- Every command shows a short result and saves the detail in the brain.
- `tests/run-crews.js` checks every type the same way and sets each one up in a throwaway folder. Put checks that are only about your type in a `checks.js` next to its `crew.json`.

## Add-ons

An add-on is for something only some people can use or want, for example a tool that needs one kind of computer. It is a folder in the type's `addons/` with an `addon.json`:

```json
{
  "name": "Shown to the person",
  "for": "One line: what it adds.",
  "needs": { "platform": "darwin", "check": ["some-command", "--version"] },
  "skills": { "crew-my-skill": { "roles": { "crew-main": "on-demand" } } },
  "asks": { "my-tool.swift": { "verbs": ["add", "remove"], "what": "your calendar" } },
  "plan": "One sentence setup shows when the add-on is included.",
  "missing": "One sentence setup shows when only something installable is missing."
}
```

- `needs`: when this computer can run it. `check` is a short command that succeeds only then.
- `skills/<name>/`: the skill that tells a member how to use it, with its scenarios.
- `tools/`: files copied to `.claude/crew/tools/` in the project.
- `brain/`: files created in the brain, for the person's own choices.
- `asks`: tools that change something outside the folder. The guard lets only the main session run them, and asks the person before the verbs listed. The verb is the first word after the tool's file name.

It is on when the team's settings say so (`addons` in `.claude/crew/settings.json`). Before that is decided, it is on when the computer can run it, unless the person says no at setup. When it is off, its tool and its skill are taken out of the project.
