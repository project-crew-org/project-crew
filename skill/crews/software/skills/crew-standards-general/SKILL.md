---
name: crew-standards-general
description: Engineering standards for any stack. Naming, small focused changes, error handling, logging without secrets, configuration, dependencies, tests and pull requests. Use whenever you write, change or review code. The team's own standards win over these.
user-invocable: false
---

# General engineering standards

These are the floor for any code the crew writes or reviews. Order of precedence when they disagree: the team's standards (`{{brainDir}}/current/conventions/team-standards.md`), then the stack's crew standards, then these. When you follow a team rule over one of these, don't argue it; follow it.

## Code

- Names say what a thing is or does. No abbreviations a newcomer would have to ask about.
- One function does one thing. If it needs "and" to describe it, split it.
- Match the patterns already in the code before inventing a new one.
- Delete dead code instead of commenting it out. Git remembers.
- Comments say why, not what. If the code needs a comment to say what it does, rename or simplify it first.

## Errors

- Never swallow an error. Handle it, or let it reach the layer that can.
- Fail early on bad input, with a message that says what was wrong and what was expected.
- Errors that reach users or other systems never carry stack traces, internal paths or secrets.

## Logging

- Log events a person on call would need: what happened, the key identifiers, and the outcome.
- Never log secrets, tokens, passwords, full card or account numbers, or personal data.
- Use the levels honestly: ERROR means someone must act.

## Configuration and secrets

- No secrets in code, config files or tests. They come from the platform's secret store.
- Configuration that differs per environment lives in configuration, not in code.

## Dependencies

- Prefer what the project already uses. A new dependency needs a reason in the pull request.
- Use the versions the build already manages (parent, BOM, lock file). Don't pin around them.

## Tests

- Every behaviour change has a test that would fail without it.
- A bug fix starts with a test that reproduces the bug.
- Tests are independent, fast and named for the behaviour they check.

## Changes and pull requests

- Small changes: one concern each, reviewable in one sitting.
- The description says what changed, why, and how it was checked.
- Don't mix refactoring with behaviour changes in one pull request.
