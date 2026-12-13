# /crew-verify ["section" | file | all]

Check the brain against the code, so the crew never answers from notes that went stale. Each section of a brain file can say what code it covers and when it was last verified. This command checks the sections that need it, proposes edits, and moves the verified date once a person agrees. Nothing is deleted.

Input after `verify`: a section heading in quotes, a brain file, or `all`. With no input: the sections the freshness report flags as changed or expired (at most 8 per run), then the files not marked yet (CURRENT-STATE first, then at most 5 more files).

## Steps

1. **Check the code you'll check against.** For each code repo in `.claude/crew/config.json`, fetch the base branch the way this workspace reaches the remote. Then compare the local branch with it (`git -C <repo> rev-list --count HEAD..origin/<base>`). If the local branch is behind, say by how many commits and ask with AskUserQuestion: "Check against origin/<base> instead?" Options: Use origin/<base> (Recommended), Use the local branch as it is. If the fetch fails, say so and go on with the local branch, naming it. Note the branch and the short commit you'll check against, for example `develop 5961649`.
2. Run `node .claude/crew/tools/freshness.js --json` and pick the sections from the input. If nothing needs checking, say "Every marked section is fresh" with the counts, and stop.
3. **Not marked yet:** mark whole files, not section by section. Hand the files to the **crew-tech-lead**: "For each file, propose one line to put under its title: `Covers: <the code paths it describes>. Verified: <today>.`, or only `Verified: <today>.` if it describes no code (people, process, plans). Read the code to find the paths; don't guess. In CURRENT-STATE, propose a line per section instead, since its sections cover different code." Sections inherit their file's line unless they have their own. A file mark only says when the file was checked, so check its facts in step 4 before marking it verified.
4. **Check the facts.** For each section, hand it to the builder for the area it covers (the tech-lead for sections with no code), with the files changed since it was verified from the report and the branch and commit from step 1: "Check every claim in this section against the code at <branch commit> (read files with `git show <ref>:<path>` when it isn't the local branch). For each claim answer: still true (with `path:line`), changed (what the code says now, with `path:line`, and the corrected sentence), or can't check from code (what it is and who would know). Where a claim is an exact count that changes with every commit (files using a class, number of tests), propose replacing it with the rule it supports, for example 'logging goes through LogUtil', instead of a new number. Also list, without copying them, any personal details in the section: local paths, user IDs, names, client IDs or anything that looks like a credential. Propose only: write nothing, not even the CHANGELOG or a daily log." Run the agents in parallel, one Agent call per area in one message.
5. **Show the result** as one short list per file, never as a table: the file, then each claim as true, changed (was, now, `path:line`) or can't check (who would know). Then, apart from the claims:
   - **Personal details found:** the file and line, and the kind (local path, user ID, client ID). Suggest moving them to the person's own gitignored notes. Never copy the values.
   - **Beyond the facts:** anything an agent found that needs a person or another member (a missing file, a broken reference). Say who it's for.
   - **Edits nobody asked for:** if an agent proposed changes outside the claims it was given, list them separately so the person can say yes or no to each.
6. **Approval.** Ask with AskUserQuestion (multiSelect), one option per section: "Apply these edits and mark it verified today?" Options per section: Apply (Recommended when everything checked out or the edits are clear), Mark verified without edits, Leave it flagged.
7. **Apply** only what was approved, and nothing else: make the edits, and set the line to `Covers: <paths>. Verified: <today> (<branch> <commit>).` Claims nobody could check from code stay as they are, and the section keeps its old date for those, with a line `Needs a person to confirm: <claim> (<who>)`.
8. You add the write-back, once: one line to `CHANGELOG.md` with `node .claude/crew/tools/changelog.js "Verified <n> brain sections against the code; <m> facts corrected"`.

## Rules

- Never delete a fact because it is old or can't be checked. Old facts expire: they stay, flagged, until a person confirms or removes them.
- A fact that conflicts with a recorded decision goes to the person with the decision ID. Don't change either one quietly.
- The code is evidence, not the truth about intent: if the code disagrees with a decision, the code may be the bug. Say which one you think is wrong and why.
- Agents propose; this command applies. An agent that edits a file during the check, or writes the CHANGELOG or a daily log itself, is doing the person's job: undo nothing silently, but report it.
- Settings: `verifyDays`, `briefLines` and `minChangedFiles` are in `.claude/crew/settings.json` under `freshness`. A person changes them.
