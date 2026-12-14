# Review format

How the crew writes a PR review. A review reads like a senior engineer asking a teammate for changes: terse, specific, no filler.
Reviews stay local in `{{brainDir}}/current/work/prs/`. The crew never posts comments, approves, declines or merges. A person copies what they want.

## How to review

1. Diff the branch against its cut point: `git merge-base origin/<branch> origin/<base>`, then `git diff <merge-base> origin/<branch>`.
2. Read full files with `git show origin/<branch>:<path>` when the diff isn't enough.
3. Review source and tests. Flag config only when it changes behaviour or deployment.
4. Check each finding against the decision register. Don't flag a decided item as wrong.
5. Don't claim "won't compile" without checking the branch tree. A missing class is usually an uncommitted local file.

## Template

```
# PR review: <ticket> <short topic>

<One line: what the PR does and what's good.> <One line: needs a few fixes before it merges.>

## Must fix

1. <Blocking issue and why, then the concrete ask.> (<agent>) `path:line`

## Questions / smaller stuff

- <Non-blocking point or open question.> (<agent>)

<One closing line naming what's already right.>
```

## Rules

- **Must fix** covers correctness, security, contracts and data only. Everything else is smaller stuff.
- At most 5 findings per agent. The tech lead merges them, drops duplicates, and keeps the strongest.
- Each finding names the agent that raised it: reviewer, security, qa.
- Asks are phrased "Can you..." or "Please...", with the fix, not only the problem.
- Straight apostrophes, no em dashes, short sentences.
