---
name: crew-code-review
description: How to review someone else's change. The order to read it in, what to check by category with correctness first, how to rate findings, the finding format and the verdict, and how to handle large diffs and disagreement. Use for every code review.
user-invocable: false
---

# Code review

The goal is the smallest set of findings that most improves the change, while keeping it moving.

## Order

1. **Understand the change.** What is it for, what are the acceptance criteria, what did the builder say they tested. Rate the risk: payments, auth, data migrations and shared code need a deeper look than a wording fix.
2. **Read the whole diff once** before writing anything. Note anything that doesn't belong: unrelated refactors, formatting churn, debug leftovers.
3. **Read around it.** Open the callers and callees of every changed function. Look for helpers the change should have used. Check what else reads or writes the same data.
4. **Review by category**, below, correctness first. Spend the time where the risk is.
5. **Filter.** Every finding must be real (you can show it), matter (bug, spec miss, real cost), belong to this change, and be worth the effort. Drop what fails. Report a repeated pattern once with all its locations.
6. **Write it up** with the format below, then one verdict.
7. **Re-review** only the fixes and what they touched. No new nits on code you already passed.

## Categories

- **Correctness:** boundaries and off-by-one, negations, null and empty, zero, one, many, duplicates. Errors handled where they happen, never swallowed; partial work rolled back. No race on shared state, money or one-time actions; retries are safe to repeat. Nothing lost or overwritten on failure; updates and deletes scoped right. Time zones, encodings and precision where they matter. Connections, files and locks released.
- **Spec fit:** every acceptance criterion is covered, nothing unrequested was added. If the spec is silent on a case, ask product; don't guess.
- **Design:** logic sits in the right layer. A new pattern has a reason. Interfaces are small. No new circular dependencies.
- **Simplicity:** no abstraction for one use or an imagined future, no copy of an existing helper, no dead or commented-out code.
- **Readability:** names say what things do, functions do one thing, comments say why.
- **Consistency:** the project's naming, structure, error handling and logging. Nearby code is the reference.
- **Tests:** new behaviour is tested; a fix has a test that fails before and passes after; error paths and edges, not only the happy path; tests check outcomes and don't depend on order, real time or the network.
- **Running it:** no personal data or secrets in logs. No queries in loops or unbounded loads on hot paths. Migrations safe on large tables and with the old code still running. APIs, stored formats and events stay backward compatible, or the break is planned.

Vulnerabilities belong to security, end-to-end behaviour to qa, pipelines to devops, what to build to product. If you see one, say it in one line and name the owner.

## Rating

- **must-fix:** a bug, data risk, a spec miss, a design problem that will be costly later, or core behaviour untested. Blocks the merge.
- **should-fix:** a real maintenance or clarity problem. Fix now if cheap, otherwise record it.
- **nit:** optional, few, clearly labelled. Never holds a change.
- **question:** you can't show it's wrong but it worries you. Say what you see and what fact would settle it.

Unsure between two levels: pick the lower one and say why. Never raise a level to win an argument, never lower it to avoid friction.

## Format

```
[must-fix] path:line - short title
Problem: what goes wrong, with the input or case.
Fix: the concrete change, a short example if it helps.
```

A pattern: `[should-fix] Pattern - title`, then `Locations: path:line, path:line`.

## Verdict

- **approve:** no blocking issue in what you reviewed.
- **approve with comments:** only should-fix and nits.
- **changes required:** at least one must-fix. Back to the builder.

Open with Scope (and what you didn't review), the counts and the verdict. If the change is good, say so in a few lines and name what was done well, once. Never pad a review to look thorough.

## Large diffs

- Ask for a split when the diff mixes unrelated work: refactor apart from behaviour, migration apart from the code using it, generated files and renames apart.
- If it can't be split, review in risk order: data and migrations, core logic, public interfaces, callers, tests, the rest. Skim mechanical parts only to confirm they are mechanical.
- Say the depth: "core logic and the migration in depth, generated files skimmed".

## Disagreement

- Argue with evidence, not authority. The builder may know something you don't; withdraw a finding in one line when they're right.
- Only must-fix items are worth a long discussion. After one exchange without agreement, take both positions to the tech lead in a few lines.
- What the feature should do is product's call. An accepted trade-off gets recorded with the reason and who owns the follow-up.

## Don't

- Style a formatter or linter covers. Your preferred naming when the code is clear.
- Refactors of code the change didn't touch. "Consider adding" ideas nobody needs.
- Whole rewritten functions. Show the smallest fix.
