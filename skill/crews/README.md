# Crew types

A crew type is one kind of crew: who is on it, what it knows and which commands it has. `/crew-setup` installs the one a folder is for. A folder with code gets `software`. For anything else, setup asks "What is this folder for?" when the kit has more than one type.

Everything else is shared by every type: the brain's place in the project, the session brief, the guard, the audit log, setup, upgrade and uninstall.

## Types in this copy of the kit

Each folder here is one type. Its `crew.json` says what it is for, and `/crew-setup` lists them when it asks. A type is self-contained: nothing outside its folder names it, so a copy of the kit that should not have a type can delete that folder, and its tests go with it.

`software` is the first type, and the kit's shared templates, skills and commands are still its own. Every other type brings everything it needs.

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
- `commands`: the commands this type has, on top of the ones every crew shares (`setup`, `update`, `uninstall`, `list`, `help`, `guard`, `audit`).

Next to `crew.json`, a type can have:

| Folder or file | What it holds | If it is missing |
|---|---|---|
| `templates/agents/<template>.md` | The members | The kit's shared agent of that name |
| `templates/brain/` | The layout of the brain for this kind of work | The kit's shared layout |
| `templates/conventions/` | Voice and ways of working | The kit's shared ones |
| `templates/rules-crew.md` | The rules every member follows | The kit's shared rules |
| `templates/guard.json` | What the guard protects, and each member's write limits (by template) | The kit's shared guard |
| `skills/` with a `catalog.json` | The members' skills | The kit's shared skills |
| `commands/<command>.md` | What each command does | The kit's shared command of that name |
| `shortcuts/crew-<command>/SKILL.md` | The `/crew-<command>` entry. Setup copies these into the project | No shortcut for it |
| `help.md` | The table `/crew-help` shows for this type | The shared help |
| `setup.md` | How setup goes for this type: what to read and what goes in the spec | The kit's setup steps, which are written for code |
| `checks.js` | Tests that are only about this type | Only the checks every type gets |

## Rules for a type

- Design it with a real person who does that kind of work. A type that was guessed at is worse than none.
- Keep the roster small. Add a member only when it has a job nobody else on the crew may do.
- Every command shows a short result and saves the detail in the brain.
- `tests/run-crews.js` checks every type the same way and sets each one up in a throwaway folder. Put checks that are only about your type in a `checks.js` next to its `crew.json`.
