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

| `addons` | Only when the person says no to an add-on: `{ "apple-calendar": false }`. Leave it out otherwise (optional) |

Leave out the roster, the stack, the sources, the commands, the protected branches and the MCP servers. The person's calendar and mail are connectors of their own account: they work in the main session as they are, and nothing about them is written into the folder.

## The plan, in a few lines

The script prints the lines to show, including this crew's own: what it keeps, what it does with the calendar and mail, and where the house rules are. Show them as they are.

## Add-ons

On a Mac with Apple's command line tools, the crew includes **Apple Calendar on this Mac**: a tool that reads and changes the Mac's own calendar, with nothing going over the network. The script decides whether this computer can run it and prints a line about it in the plan. If the person replies that they don't want it ("without Apple Calendar"), add `"addons": { "apple-calendar": false }` to the spec and run the plan again.

## After applying

The choices file goes to `<brainDir>/current/setup-choices.md`.

Tell the person, in at most 8 lines: the crew is set up, start a new session, then run `/crew-start`. Mention that this folder is about their life, so it should not go into a shared repository or drive, that it can be used from a phone with `claude remote-control` while this computer is on, and that a folder with scans of ID papers, bank statements or medical records can be closed to the crew by adding it to `secretPaths` in `.claude/crew/guard.json`.

## Upgrade

Nothing particular to this kind: the members are fixed.
