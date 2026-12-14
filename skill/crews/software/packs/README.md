# Stack packs

A pack teaches `/crew-setup` about one kind of project: how to spot it, how it's built and checked, what the crew member working on it should know, and which commands the guard must never let an agent run.

Packs are optional. When no pack matches a repo, setup still creates a builder agent and asks the person the few things it couldn't read. A pack only makes that first setup better.

## Packs in the kit

| Pack | Spots | Crew member |
|---|---|---|
| `java-maven` | `pom.xml` | `java-backend` |
| `java-gradle` | `build.gradle(.kts)` and no `pom.xml` | `java-backend` or `kotlin-backend` |
| `node` | each `package.json`; a UI framework makes it a frontend | `frontend` or `node-backend` |
| `python` | `pyproject.toml`, `requirements.txt`, `setup.py` | `python-backend` |
| `go` | `go.mod` | `go-backend` |
| `terraform` | `.tf` files | `terraform-infra` |

## Add a pack

Copy this into `packs/<id>.js`, fill it in, add a fixture to `tests/run-packs.js`, and open a pull request.

```js
"use strict";

module.exports = {
  id: "my-stack",            // file name, lowercase
  name: "My stack",          // shown to people
  detect(ctx) {
    const markers = ctx.byName(/^my-stack\.toml$/);
    if (!markers.length) return null;          // not this stack: return null
    return {
      stack: "My stack 2",                     // one line, shown in the agent and CLAUDE.md
      role: "backend",                         // backend | frontend | infra | data | mobile | other
      agentName: "mystack-backend",            // the crew member's name
      path: ctx.rel(ctx.dirOf(markers[0])),    // where this part of the code lives
      commands: {                              // leave out what you don't know; setup asks
        build: "mystack build",
        test: "mystack test",
        singleTest: "mystack test <name>",
        check: "mystack lint",
      },
      testPaths: ["**/tests/**"],              // where the qa agent may write
      workRules: ["One line per rule the agent must follow on this stack."],
      blockedCommands: [                       // the guard refuses these for every agent
        { command: "mystack deploy", why: "Deploying is a person's decision." },
      ],
      notes: ["Anything setup should ask the person about."],
    };
  },
};
```

A pack may return one result, an array (for example one per `package.json`), or `null`.

### What `ctx` gives you

| Call | Returns |
|---|---|
| `ctx.byName(regex)` | files whose name matches, as absolute paths |
| `ctx.has(regex)` | true if any file name matches |
| `ctx.read(file)` | the file's text, or `""`. Large files are cut at 200 KB |
| `ctx.rel(file)` | the path relative to the project root, `.` for the root |
| `ctx.dirOf(file)` | the folder a file is in |
| `ctx.root` | the project root |

### Rules for packs

- Read only. A pack never writes, runs commands or calls the network.
- Fast. Prefer file names over reading files, and read only what you need.
- Honest. If you don't know a command, leave it out so setup asks. Never guess a deploy or apply command.
- `blockedCommands` match by words: `"terraform apply"` blocks `terraform -chdir=infra apply` too. The first word must be the command. `*` matches any one word.
