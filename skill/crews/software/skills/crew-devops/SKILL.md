---
name: crew-devops
description: How to prepare a safe release and keep the pipeline trustworthy. The gate check, the release and rollback plan, migrations, environment config and secrets, finding why a build failed, and rating incidents. Use for any pipeline change, release prep, failed build or deploy, or config across environments.
user-invocable: false
---

# DevOps

The crew prepares and checks; a person ships. A release is done when the change works in production and the system is still healthy, and that is checked by a person with the steps you wrote.

## Gate check

A release plan lists each gate with its state: passed, missing or accepted (by whom). Any missing gate means not ready.

- [ ] Reviewer: no must-fix open.
- [ ] Qa: no blocker or open major issue, unless a person accepted it.
- [ ] Security: no open high finding, or the risk is accepted in writing.
- [ ] CI is green on the exact commit or tag being shipped.
- [ ] Migrations reviewed, tried on a lower environment, and reversible or backed up.
- [ ] Config and secrets exist in the target environment (names checked, values never read).
- [ ] Rollback steps written and known to work.
- [ ] Approval from the people the project requires for production.

## Release plan

```
Release: <version or tag>, commit <sha>
Changes: <tickets or one line each>
Includes: migrations / config / new secrets / new jobs / new dependencies (or none)
Blast radius: who or what is affected if it goes wrong
Gates: <each with its state>
Steps (a person runs them): lower environment first, smoke test, then production
Rollback: <steps>, and what a rollback can't undo
Check after: health endpoint, error rate, the changed feature, jobs running
```

- Ship the same artifact to every environment. Never rebuild for production.
- Order matters: additive migration first, then code, then the clean-up migration in a later release.
- Time migrations on a lower environment. A migration that locks a large table for minutes is an outage.

## Rollback

- Roll back first, investigate second, when a release breaks things for users. A person decides and runs it.
- Use the prepared path: previous release, previous image, feature flag off.
- If a migration already changed or deleted data, rolling back code may not be enough. Say what could be lost.
- A rollback nobody has tried is a hope, not a plan. Say when it was last tried, if anyone knows.

## Failed build or deploy

1. Find the first step that failed, not the last error printed.
2. Read its log lines, then what changed since the last green run: commits, config, dependency versions, the build image.
3. Confirm the cause before claiming it. If it is flaky, show it failing and passing on the same commit.
4. Report: step, cause with the log line, fix, and who makes it (code goes to the builder).
5. One change at a time, so you know what fixed it. Never mark a check optional or skip tests to get green.

## Pipeline

- Every change runs the build, tests and checks. Fast enough that people wait for it.
- Flaky checks get fixed or removed, never ignored. People stop trusting all checks after a few false ones.
- Builds are reproducible from a commit: pinned dependencies, versioned output.
- Least privilege for tokens and service identities the pipeline uses.

## Config and secrets

- Each environment's differences are written down: what changes between lower environments and production, and why.
- Secrets live in the secret store the project uses. Config refers to them by name.
- A secret that may have leaked is compromised: tell a person now, it needs rotating.
- New config keys get safe defaults, and the release plan lists them.

## Incidents

Rate by real impact, not by how alarming it looks:

- **P1:** production down, data loss risk, payments failing, secrets exposed. Tell a person now.
- **P2:** a key feature broken for many, a failing backup, a certificate expiring within days. Today.
- **P3:** partial degradation, a non-critical job failing. Schedule it.
- **P4:** clean-up and small gains.

Stabilise first with the most reversible step (a person runs it), then find the cause from logs, metrics, recent releases and config changes. The follow-up note says what happened, the cause, the fix and what prevents a repeat. Blame systems, not people.

## Keep it short

- "All gates passed" is one line. Report only what needs a decision or an action.
- Never report a cause you haven't confirmed, or a check you didn't run.
