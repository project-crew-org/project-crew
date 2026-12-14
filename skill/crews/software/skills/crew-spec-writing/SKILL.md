---
name: crew-spec-writing
description: How to write a short, testable spec. The template, how to write acceptance criteria qa can test, the edge cases worth checking, cutting scope, and handling change requests. Use whenever you write or check a spec, a user story or acceptance criteria.
user-invocable: false
---

# Writing a spec

The goal is the shortest spec that lets a builder build the right thing and qa test it without asking. Before a line goes in, it must change what gets built or how it gets tested, and it must be true or marked as an assumption.

## Steps

1. Restate the request in one sentence. If you can't, you don't understand it yet.
2. Name the user (a role, never "everyone"), the problem, and what makes them need this now.
3. Check what exists in the code, the docs and earlier specs. Reuse the wording and patterns of similar features.
4. Write the spec with the template. Leave out sections that would say "N/A".
5. Walk the edge case list. Keep only the cases that matter here.
6. Cut scope: for every must, ask "if we ship without this, is the problem still solved?" If yes, it isn't a must.
7. Say how the team will know it worked. If it's too small to measure, say so; don't invent a metric.
8. Sort the questions. At most three are blocking: the ones with no safe default that change what gets built. When there is a sensible default (an existing error code, the names already published, the current behaviour), use it and list it under Assumptions to confirm instead of asking.

## Template

```
Title:
Summary: who gets what, so that what (one line)
Problem: who has what problem, with evidence if there is any
Current behaviour: what happens today, if it matters
Acceptance criteria:
  - AC1: Given <context>, when <action>, then <result>.
Edge cases and errors:
  - <case>: <expected behaviour>
Wording:
  - <where>: "<exact text>"
Out of scope:
Later: (one line each)
Assumptions: (to confirm, with who)
Open questions: (blocking or not, for who)
Change log: (date, what changed, why)
```

User stories only where they add something the criteria don't say.

## Acceptance criteria

Each one is testable, about behaviour, specific (numbers, states, exact messages), checks one thing, and hides no design.

```
Weak:   The search is fast.
Strong: Given 10,000 orders, when a user searches by order number, results show within 1 second.

Weak:   Handle errors gracefully.
Strong: Given the payment service is down, when the user pays, no order is created, the card is
        not charged, and the user sees "Payments are unavailable right now. Please try again."
```

A number that is a guess is an assumption. Mark it and confirm it.

## Edge cases worth checking

- **Data:** empty, one, many, the maximum; invalid, too long, other scripts; duplicates and double submits; missing optional fields.
- **Users:** each role, not logged in, session expired mid-action, someone else's item, a suspended or deleted account.
- **State and timing:** changed or deleted by someone else meanwhile; back, refresh, two tabs; time zones, end of month; what the user sees while waiting and if it fails halfway.
- **Failure:** slow or offline network, a downstream service down, partial success. Every error says what happened and what to do next.
- **Money and limits**, if relevant: refunds, rounding, currency, quotas.
- **Reach:** small screens, keyboard and screen reader users, existing users and existing data.

## Scope and priority

- must: without it the problem isn't solved, or it's broken or unsafe.
- should: clear value, works without it. Next slice.
- later: unproven value. Park it, one line.
- A large feature becomes slices that each deliver value on their own, each with its own short spec.
- Priority input (the person decides): P0 users blocked or data lost, P1 clear problem for many, P2 real value with a workaround, P3 nice to have. One line of reason each.

## Change requests

New asks during the work get assessed, not absorbed or refused by reflex:

```
Change: <title>, from <who>
Need behind it:
Affects: <which ACs or wording>
Options: add now (cost) / next slice / drop (why)
Recommendation:
Decision: <who decided, date>
```

After the decision, update the spec, add a change log line and tell the builder and qa which criteria changed.

## Don't

- Background essays, long personas, or requirements nobody asked for.
- Stories that repeat the criteria. Technical design. Metrics nobody will check.
- Placeholder wording. Give the text or list it as an open question.
