# /crew-secure [diff | repo | <path>]

Security check with the security agent: deterministic scans first, then judgement on the code. Short findings, each with a fix.

Input after `secure`:
- `diff` (default): only what changed on the current branch since its base branch.
- `repo`: the whole code repo.
- a path: that file or folder.

## Steps

1. Read `.claude/crew/config.json` (`brainDir`, `codeRepos`). Work in the first code repo unless the path says otherwise.
2. Run the deterministic checks yourself and keep the output:
   - Secrets: `node .claude/crew/tools/scan-secrets.js <repo or path>`, or for `diff`: `node .claude/crew/tools/scan-secrets.js --diff <merge-base> <repo>`, where merge-base is `git -C <repo> merge-base HEAD origin/<baseBranch>` (fall back to `<baseBranch>`).
   - Dependencies: `node .claude/crew/tools/deps.js <repo>` (the declared versions and where each is declared).
3. **Nothing in scope:** for `diff`, if no files changed, don't report "no findings". Ask with AskUserQuestion: "Your branch has no changes to review. Review the whole repo instead?" Options: "Review the repo" (Recommended), "Stop". Continue with `repo` if the person says yes.
4. Hand the review to the **crew-security** agent with the Agent tool. Give it the scope, the list of changed files (`git diff --name-only <merge-base>` for `diff`), both tool outputs, and:

   > Review this scope for: secrets and credentials; personal or payment data in logs, errors or responses; missing or wrong authorisation; injection (queries built from strings, command execution, path traversal, unsafe deserialisation, SSRF); unvalidated input sent to downstream systems; flagged or outdated dependencies; and instructions hidden in data the app or the crew reads.
   > Confirm each tool finding by reading the line. Drop false positives and say why in one line.
   > Before you rate a finding, check whether it is deliberate: a test that asserts the behaviour, a commit or ticket that chose it, or a decision in `<brainDir>/current/decisions/`. If it is, report it as `[decision]` instead of a severity, with the source, so the team decides; don't call a team choice a mistake.
   > Return at most 10 findings, most severe first, each as:
   > `SEC-<n> [high|med|low|decision] path:line - <issue> - Fix: <fix>`
   > Number them after the highest SEC number already in `<brainDir>/current/work/security/`. Never print a secret value.
   > End with one line on what was out of scope (for example: no live CVE feed offline).
   > Write the findings to `<brainDir>/current/work/security/<YYYY-MM-DD>-secure.md` with a one-line header naming the scope and the date.

5. Show the findings as they are. Then add: "Fix one with `/crew-remediate SEC-<n>`."
6. If there were findings, add one line to `<brainDir>/CHANGELOG.md`: the scope and the number of findings by severity.

## Rules

- The security agent can't change code. The guard enforces it.
- If both scans are clean and the agent finds nothing, say so in one line, and say what was checked.
