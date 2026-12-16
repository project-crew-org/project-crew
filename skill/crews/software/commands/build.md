# /crew-build "<task>" [ticket]

Build a change the way a careful team would: product makes the need clear, the tech lead plans, the person approves, a builder writes it, the reviewer and qa check it, security checks the diff, and the brain records it. Nobody judges their own work. The person commits.

Input after `build`: the task in quotes, and optionally a ticket key.

## Steps

1. Read `.claude/crew/config.json` (`brainDir`, `codeRepos`, `commands`, `roster`).
2. **Spec.** Look for `<brainDir>/current/work/tasks/<ticket-or-slug>/spec.md`.
   - Approved spec there: use it.
   - None, and the task is a feature or changes what users see: hand it to **crew-product** as in `spec.md` (steps 2 to 5), and continue once the person approves the spec.
   - None, and the task is a small fix, a refactor or an upgrade with clear done criteria: skip the spec and say so in one line.
   - No product member (an older crew): skip the spec and say once that `/crew-setup --upgrade` adds one.
3. **Plan.** Hand the task (and the spec) to the **crew-tech-lead**: "Plan this in at most 10 lines: the files to change, the approach, the tests, the commands, and the risks. Check it against the decision register and CURRENT-STATE. If it touches an open question or a contract, say so first. Say if it changes the pipeline, the build or environment config."
4. **Stop if it conflicts.** If the plan hits an open question ("Q2 is still open") or needs a contract change, show that and ask the person what to do before anything else.
5. **Approval gate.** Make the plan the end of your message, as the tech lead wrote it, at most 10 lines, then exactly: "Reply **build** to go ahead, tell me what to change, or **stop**." Then stop and wait. No question dialog: it would cover what the person has to read. Continue only when the person replies `build` (or yes). If they ask for a change, hand it back to the tech lead and show the new plan the same way.
6. **Save the plan** to `<brainDir>/current/work/tasks/<slug>/plan.md`.
7. **Branch.** `git -C <repo> switch -c feature/<ticket-or-slug>` from the base branch, unless the person is already on a feature branch for this.
8. **Build.** Hand the plan to the builder for the area: "Implement it in small steps. Run the build and the related tests as you go. Report the files changed, with one line each." Pipeline, build or environment config changes in the plan go to **crew-devops** in the same way.
9. **Test.** Hand to **crew-qa**: "Add or update tests for this change so each behaviour change, and each acceptance criterion in the spec, is covered. Run them and report the result."
10. **Review.** Hand the diff (`git diff <base>...HEAD`), the spec and the plan to the **crew-reviewer** and **crew-security** in parallel (two Agent calls in one message). Security works as in `secure.md`, scope `diff`.
    - A must-fix from the reviewer or a high finding from security goes back to the builder with the finding as written. Then the reviewer and security check only the fix.
    - At most 2 rounds. If a must-fix is still open after that, stop and show it to the person with both sides in a few lines. The person decides.
    - No reviewer (an older crew): skip this half, say so once, and keep the security check.
11. **Finish.** Show, in at most 15 lines:
    - the files changed, one line each;
    - the tests run, with the command and the result;
    - the reviewer's verdict and the security result, one line each;
    - for a pipeline or config change, devops' check and anything a person must do in an environment;
    - a commit message in the team's format.

    Add one line to `CHANGELOG.md` and the person's daily log. Tell them to review with `git diff` and commit themselves.

## Rules

- Never commit, push, merge or deploy.
- The builder never reviews its own change; the reviewer never edits it.
- If the task grows beyond the plan or the spec, stop and say so. Don't widen it silently.
