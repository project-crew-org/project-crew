# /crew-guard [status | test | explain <rule>]

Show what the guard watches and prove it works. The guard is deterministic code, not a prompt: it decides before any tool runs, for the main session and every crew agent. For a risky action it asks the person, through the tool's own approval prompt, and the action runs when they say yes. It blocks only what a crew member's job does not include, the team's never-run list and what the company's layer names.

Input after `guard`: `status` (default), `test`, or `explain <rule>`.

## status

1. Read `.claude/crew/guard.json` and summarise it in a short table:

   | Watches | What happens |
   |---|---|
   | Secrets | asks before a file in `secretPaths` is opened or sent (count, plus 4 examples). Using one is free: a key given to ssh, an env file given to a command. In a crew that is not for code, secrets are blocked |
   | Branches | asks before a push to `protectedBranches`, a force push, or deleting one |
   | Deploys | asks before a command in `deployCommands`. A dry run is free |
   | Crew settings | asks before the main session changes `.claude/settings*.json`, `.claude/crew/**` or `.mcp.json`. Crew members can't |
   | Destructive commands | asks before `rm -rf` on the project, the brain or `.git`, `git reset --hard` and `git clean -fdx` on protected branches, and a download piped into a shell |
   | Never-run commands | blocks `blockedCommands`, for example `terraform apply`. Say "none yet" if the list is empty |
   | Crew roles | blocks, from `agentRules`, for example "security and tech-lead write only in the brain, qa only tests" |
   | MCP | asks before merge, approve, decline, delete, and before create, update, comment and other writes |

   If `guard.json` has `decisions`, show them: each rule the team set to `block` or `allow` in place of the default. Say how long a yes is remembered: `guard.rememberMinutes` in `.claude/crew/settings.json` (30 by default, 0 to be asked every time).

   If `.claude/crew/company-guard.json` exists, add one row: **Company** | what it adds on top (its protected branches, secret paths and never-run commands, a few examples each). Say that these come from the company and a team cannot switch them off.

2. Show the last 5 times it asked or blocked: `node .claude/crew/tools/audit-report.js today` and pick those lines. If there are none, say so.
3. If `"enabled": false`, say clearly that a person switched the guard off and nothing is blocked.

## test

Run `node .claude/crew/tools/guard-selftest.js` and show its output as it is. Nothing runs for real: the guard only decides. Test blocks aren't written to the audit log.

When the person says a prompt did not appear, or the guard's question was not asked, run `node .claude/crew/tools/doctor.js` and show its output as it is. It checks the whole path from the guard to the tool's approval prompt and says what to fix. Then run `node .claude/crew/tools/doctor.js --ask`: the guard wants a yes for it, so the tool's own prompt must appear for the person. Nothing changes whichever way they answer.

## explain <rule>

Explain the named rule (for example `protected-branch`, `secret-file`, `deploy-command`, `agent-scope`, `mcp-block`) in 2-3 sentences: what it watches, why, and whether it asks or blocks in this project.

## Changing the rules

When the person asks for a change, or says the guard got something wrong, make the change yourself with the guard's own tool. The guard asks them before it runs, so nothing changes without their yes. It applies right away, with no restart. Crew members cannot run it; only the main session can.

```bash
node .claude/crew/tools/guard-set.js list                      # every rule and what it does now
node .claude/crew/tools/guard-set.js <rule> ask|block|allow    # what one rule does
node .claude/crew/tools/guard-set.js unprotect <branch>        # or: protect <branch>
node .claude/crew/tools/guard-set.js remember <minutes>        # how long a yes lasts; 0 asks every time
```

What can be changed:

- **What one rule does:** `"decisions": { "<rule>": "ask" | "block" | "allow" }`. For example `"deploy-command": "allow"` stops the question before deploys, and `"protected-branch": "block"` turns a push to a protected branch into a block. The rules: `secret-file`, `self-protect`, `crew-definition`, `protected-branch`, `force-push`, `push-all`, `push-unknown`, `destructive-git`, `destructive-rm`, `deploy-command`, `curl-pipe-shell`, `merge-approve`, `mcp-block`, `mcp-write`, `crew-uninstall`, `crew-tool-write`, `team-blocked-command`.
- **The lists:** `protectedBranches`, `secretPaths` and `secretAllow`, `deployCommands`, `blockedCommands`.
- **How long a yes lasts:** `guard.rememberMinutes` in `.claude/crew/settings.json`.

Change the smallest thing that fixes what the person ran into, and say in one line what you changed.

The company's rules (`.claude/crew/company-guard.json` and `.claude/rules/crew-company.md`) are not changed in the project: every upgrade puts them back. They are changed in the company's copy of the kit.

## What the guard is honest about

The shell check reads command text, so a determined person could hide a command from it. It's a seatbelt for agents. The real locks are branch protection on your code host and the permissions in `.claude/settings.json`. Say this if asked.
