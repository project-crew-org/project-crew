# /crew-audit [today | YYYY-MM-DD] [--agent NAME] [--session ID]

Show what the crew did: per crew member, what it read, changed and ran, what it handed to others, and what the guard blocked. Built from the audit log by a script, so it's exact and instant.

## Steps

1. Run `node .claude/crew/tools/audit-report.js <args>` with the arguments after `audit` (default `today`).
2. Show the output as it is, in a code block.
3. Add one line under it only if something stands out: a block, a flagged untrusted text, or an agent that changed files outside its role. Otherwise add nothing.
4. If the person asks to keep it, save the report with `--md` to `<brainDir>/current/work/audit/<date>.md`.

## Notes

- The log is `.claude/crew/audit/<date>.jsonl`. It's gitignored and stays in this workspace.
- Secrets in commands are redacted before they're written. Ordinary prompts aren't logged; only `/crew` commands are.
