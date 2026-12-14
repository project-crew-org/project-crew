# /crew-guard [status | test | explain <rule>]

Show what the guard protects and prove it works. The guard is deterministic code, not a prompt: it decides before any tool runs, for the main session and every crew agent.

Input after `guard`: `status` (default), `test`, or `explain <rule>`.

## status

1. Read `.claude/crew/guard.json` and summarise it in a short table:

   | Protects | Rule |
   |---|---|
   | Secrets | reading or writing: `secretPaths` (count, plus 4 examples) |
   | Branches | no pushes to `protectedBranches`, no force push, no deleting them |
   | Crew settings | agents can't edit `.claude/settings*.json`, `.claude/crew/**`, `.mcp.json` |
   | Destructive commands | `rm -rf` on the project, the brain or `.git`; `git reset --hard` and `git clean -fdx` on protected branches; download piped into a shell |
   | Never-run commands | from `blockedCommands`, for example `terraform apply`. Say "none yet" if the list is empty |
   | Crew roles | from `agentRules`, for example "security and tech-lead write only in the brain, qa only tests" |
   | MCP | blocked: merge, approve, decline, delete. Asks first: create, update, comment and other writes |

   If `.claude/crew/company-guard.json` exists, add one row: **Company** | what it adds on top (its protected branches, secret paths and never-run commands, a few examples each). Say that these come from the company and a team cannot switch them off.

2. Show the last 5 blocks: `node .claude/crew/tools/audit-report.js today` and pick the BLOCKED lines. If there are none, say so.
3. If `"enabled": false`, say clearly that a person switched the guard off and nothing is blocked.

## test

Run `node .claude/crew/tools/guard-selftest.js` and show its output as it is. Nothing runs for real: the guard only decides. Test blocks aren't written to the audit log.

## explain <rule>

Explain the named rule (for example `protected-branch`, `secret-file`, `agent-scope`, `mcp-block`) in 2-3 sentences: what it stops and why.

## Changing the rules

The guard protects its own rules, so the crew can't change them. If the person asks for a change, give them the exact edit to make in `.claude/crew/guard.json` and say that the change applies right away, with no restart needed.

The company's rules (`.claude/crew/company-guard.json` and `.claude/rules/crew-company.md`) are not changed in the project: every upgrade puts them back. They are changed in the company's copy of the kit.

## What the guard is honest about

The shell check reads command text, so a determined person could hide a command from it. It's a seatbelt for agents. The real locks are branch protection on your code host and the permissions in `.claude/settings.json`. Say this if asked.
