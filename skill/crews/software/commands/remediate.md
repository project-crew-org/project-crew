# /crew-remediate <SEC-n | dependency | description>

Fix one security finding or outdated dependency end to end: confirm it, plan it, fix it on a branch, prove it with a test, rescan. The person approves the plan and does the commit and push.

Input after `remediate`: a finding ID from `/crew-secure` (for example `SEC-2`), a dependency (for example `spring-boot 3.3.5`), or a short description.

## Steps

1. **Start the clock.** Note the time. The audit log has it too.
2. **Load the finding.** For `SEC-n`, read it from the newest file in `<brainDir>/current/work/security/`. For a dependency, run `node .claude/crew/tools/deps.js <repo>` and find the line where the version is declared.
3. **Confirm.** Hand the finding to the **crew-security** agent: "Confirm this is real and still present. Give the root cause in one line, the exact lines involved, and how you'd prove the fix (which test, which scan)." If it's no longer present, say so and stop.
4. **Plan.** Hand the confirmed finding to the **crew-tech-lead**: a plan of at most 6 lines covering the branch name, the change, the test, the commands to run, and the risk. For dependency upgrades, include the upgrade notes or recipe the team uses if the brain has them (search `<brainDir>/current/work/tasks/` and `runbooks/`). Check the plan against the decision register.
5. **Approval gate.** Show the plan as its six lines. Add one more line only when it needs a contract change or touches an open question. Make it the end of your message, then exactly: "Reply **go ahead** to fix it this way, tell me what to change, or **stop**." Then stop and wait. No question dialog: it would cover what the person has to read.
6. **Branch.** In the code repo: `git switch -c fix/<ticket-or-SEC-n>-<short-slug>` from the current base branch. Never work on a protected branch.
7. **Test first.** Hand to **crew-qa**: "Write a regression test that fails now because of this finding, run it, and show that it fails for the right reason." For a dependency upgrade with no behaviour to test, qa runs the existing tests as the before result.
8. **Fix.** Hand to the builder for the area: the plan, the failing test, and "Make the smallest change that fixes it. Run the new test and the related tests."
9. **Prove it.** qa runs the regression test again (it must pass) and the related tests. security rescans the changed files (`scan-secrets.js` on them, `deps.js` for dependencies) and confirms the finding is gone.
10. **Write it up.** Write `<brainDir>/current/work/prs/<id>-remediation.md`:

    ```
    # <id>: <one-line finding>

    Root cause: <one line>
    Fix: <one or two lines, the files changed>
    Proof: <test name> failed before, passes after (<command>). Rescan clean.
    Finding to fix ready: <minutes> min

    Commit message:
    <ticket> <short summary in the team's format>
    ```

    Update the finding's status in the security file to "fixed on branch fix/...". Add one line to `CHANGELOG.md` and the person's daily log.
11. **Hand over.** Show the summary in at most 10 lines and stop. Tell the person: "Review the diff with `git diff <base>`. Commit and push the branch yourself, then open the PR." The guard blocks pushes to protected branches anyway.

## Rules

- Never commit or push. Never touch a protected branch.
- If the test can't be made to fail before the fix, say so and explain why, instead of claiming proof.
- If the fix needs a contract change, stop at the plan and ask.
