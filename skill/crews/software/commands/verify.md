# /crew-verify ["section" | file | all]

Check the brain against the code, so the crew never answers from notes that went stale. Each section of a brain file can say what code it covers and when it was last verified. This command checks the sections that need it, proposes corrections, and moves the verified date once a person agrees. Nothing is deleted.

Input after `verify`:

- **Nothing:** only the sections the freshness report flags as changed or expired (at most 8 per run). If there are none, say so in one line and stop.
- **A section heading in quotes, or a brain file:** that section or file.
- **`all`:** also the files that have no mark yet (CURRENT-STATE first, then at most 5 more files per run).

Keep it short. The person should be able to read the result in half a minute: the corrections, and one question. Everything else goes into a file.

## Steps

1. **Check the code you'll check against.** For each code repo in `.claude/crew/config.json`, fetch the base branch the way this workspace reaches the remote. Then compare the local branch with it (`git -C <repo> rev-list --count HEAD..origin/<base>`). If the local branch is behind, say by how many commits and ask with AskUserQuestion: "Check against origin/<base> instead?" Options: Use origin/<base> (Recommended), Use the local branch as it is. If there is no remote or the fetch fails, go on with the local branch and say so in a few words. Note the branch and the short commit you'll check against, for example `develop 5961649`.
2. Run `node .claude/crew/tools/freshness.js --brief` (the `/crew-verify` shortcut has usually run it already) and pick the sections from the input. For the files with no mark yet, run it without `--brief`. Don't add `--json`, which prints every section.
   - **No input, and nothing is changed or expired:** start no agents. Show what the script printed, as it is, and stop. It says that every marked section is fresh, how many files have no mark yet, and the command to check and mark them.
3. **Not marked yet** (only with `all`, or when the input names such a file): mark whole files, not section by section. Hand the files to the **crew-tech-lead**: "For each file, propose one line to put under its title: `Covers: <the code paths it describes>. Verified: <today>.`, or only `Verified: <today>.` if it describes no code (people, process, plans). Read the code to find the paths; don't guess. In CURRENT-STATE, propose a line per section instead, since its sections cover different code." Sections inherit their file's line unless they have their own. A file mark only says when the file was checked, so check its facts in step 4 before marking it verified.
4. **Check the facts.** For each section, hand it to the builder for the area it covers (the tech-lead for sections with no code), with the files changed since it was verified from the report and the branch and commit from step 1: "Check every claim in this section against the code at <branch commit> (read files with `git show <ref>:<path>` when it isn't the local branch). For each claim answer: still true (with `path:line`), changed (what the code says now, with `path:line`, and the corrected sentence), or can't check from code (what it is and who would know). Where a claim is an exact count that changes with every commit (files using a class, number of tests), propose replacing it with the rule it supports, for example 'logging goes through LogUtil', instead of a new number. Also list, without copying them, any personal details in the section: local paths, user IDs, names, client IDs or anything that looks like a credential. Propose only: write nothing, not even the CHANGELOG or a daily log." Run the agents in parallel, one Agent call per area in one message. While they work, say so once. Don't post an update each time one finishes.
5. **Save the full result** to `<brainDir>/current/work/audit/<YYYY-MM-DD>-verify.md`. Per file, every claim as true, changed (was, now, `path:line`) or can't check (who would know), as short lists, never as a table. Then, under their own headings:
   - **Personal details found:** the file and line, and the kind (local path, user ID, client ID). Never copy the values. A name in an owner or author field is what that field is for; leave it out.
   - **Needs a person:** anything an agent found that a person or another member has to settle (a missing file, a broken reference). Say who it's for.
   - **Edits nobody asked for:** changes an agent proposed outside the claims it was given.
6. **Show the short version**, in at most 15 lines:
   - one line: what it was checked against, how many claims, how many need correcting;
   - each correction on one line: `file:line`, what it said, what is true now;
   - one line each, only when there is one: a personal detail that should move; something that needs the person's decision;
   - the path of the full result.

   Don't list the claims that are true, and don't list what couldn't be checked: give the count. Don't show the three headings from step 5 when they are empty.
7. **Approval.** Make the result from step 6 the end of your message, then exactly: "Reply **apply** to make the <k> corrections and mark these <n> files verified today, **choose** to pick file by file, or **not now**." Then stop and wait. No question dialog: it would cover what the person has to read. On `choose`, list the files with a number each and ask which numbers to apply.
8. **Apply** only what was approved, and nothing else: make the edits, and set the line to `Covers: <paths>. Verified: <today> (<branch> <commit>).` Claims nobody could check from code stay as they are, and the section keeps its old date for those, with a line `Needs a person to confirm: <claim> (<who>)`. An edit nobody asked for is never part of "Apply all": the person asks for it by name.
9. You add the write-back, once: one line to `CHANGELOG.md` with `node .claude/crew/tools/changelog.js "Verified <n> brain sections against the code; <m> facts corrected"`.

## Rules

- Never delete a fact because it is old or can't be checked. Old facts expire: they stay, flagged, until a person confirms or removes them.
- A fact that conflicts with a recorded decision goes to the person with the decision ID. Don't change either one quietly.
- The code is evidence, not the truth about intent: if the code disagrees with a decision, the code may be the bug. Say which one you think is wrong and why.
- Agents propose; this command applies. An agent that edits a file during the check, or writes the CHANGELOG or a daily log itself, is doing the person's job: undo nothing silently, but report it.
- Settings: `verifyDays`, `briefLines` and `minChangedFiles` are in `.claude/crew/settings.json` under `freshness`. A person changes them.
