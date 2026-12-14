# Setting up a personal crew

How `/crew-setup` goes for a personal folder. It replaces steps 2 to 4 and step 7 of the kit's setup command. The plan, the approval and the checks (steps 5 and 6) stay the same.

## Read the folder

Run detection as usual and keep `brain` and `crewTypes`. Look at file and folder names only. Don't open the person's files: this folder may hold private papers.

## The spec

Write these fields and nothing else:

| Field | Value |
|---|---|
| `crewType` | `personal` |
| `projectName` | The folder's name |
| `domain` | One line, for example "My life, family and work" |
| `brainDir` | `brain.dir` from detection |
| `adopt` | `brain.adopt` from detection |
| `me` | `{ "id": "<first name, lower case>", "name": "<name>" }`, from git, or asked in one line when git has no name |

Leave out the roster, the stack, the sources, the commands, the protected branches and the MCP servers. The person's calendar and mail are connectors of their own account: they work in the main session as they are, and nothing about them is written into the folder.

## The plan, in a few lines

- What is written and where, as for any crew.
- The crew: the main session as the personal helper, `crew-researcher` and `crew-writer`.
- One line on what it keeps: what you tell it about yourself, your family and friends and your work, one file each. Never passwords, card numbers or ID numbers.
- One line on the calendar and mail: it reads them to answer you; every change asks you first; an email is sent only after your yes. It never buys, books or pays, and no code is written here.
- The house rules and where to change them (`<brainDir>/current/conventions/house-rules.md`).

## After applying

The choices file goes to `<brainDir>/current/setup-choices.md`.

Tell the person, in at most 8 lines: the crew is set up, start a new session, then run `/crew-start`. Mention that this folder is about their life, so it should not go into a shared repository or drive, and that a folder with scans of ID papers, bank statements or medical records can be closed to the crew by adding it to `secretPaths` in `.claude/crew/guard.json`.

## Upgrade

Nothing particular to this kind: the members are fixed.
