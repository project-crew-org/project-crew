# Setting up a business crew

How `/crew-setup` goes for a business folder. It replaces steps 2 to 4 and step 7 of the kit's setup command. The plan, the approval and the checks (steps 5 and 6) stay the same.

## Read the folder

Run detection as usual and keep `brain`, `crewTypes` and `mcpServers`. Look at file and folder names to see what kind of work is here. Don't read the files: `/crew-start` does that with the person. Choose the shared defaults (main session, cost and speed, the project's own MCP servers, the person) as the kit's setup command says.

## The spec

Write these fields and nothing else:

| Field | Value |
|---|---|
| `crewType` | `business` |
| `projectName` | The folder's name |
| `domain` | One line on what the folder is for, for example "Client work and admin" |
| `brainDir` | `brain.dir` from detection |
| `adopt` | `brain.adopt` from detection |
| `me` | `{ "id": "<first name, lower case>", "name": "<name>" }`, from git, or asked in one line when git has no name |
| `mcp` | The project's own servers, as in the kit's setup command. Leave it out when there are none |

Leave out the roster, the stack, the sources, the commands and the protected branches: the business crew brings its own members and needs none of the others.

## The plan, in a few lines

- What is written and where, as for any crew.
- The crew: the main session as the desk, `crew-researcher`, `crew-writer`, `crew-analyst` and `crew-checker`.
- One line: the crew never sends, signs, pays or promises, and its members write only in the brain, so the business's own files are not changed by them.
- The house rules and where to change them (`<brainDir>/current/conventions/how-we-work.md`).

## After applying

The choices file goes to `<brainDir>/current/setup-choices.md`.

Tell the person, in at most 8 lines: the crew is set up, start a new session, then run `/crew-start` so the crew learns the business. Mention that folders with contracts, payroll or bank exports can be closed to the crew by adding them to `secretPaths` in `.claude/crew/guard.json`.

## Upgrade

Nothing particular to this kind: the members are fixed.
