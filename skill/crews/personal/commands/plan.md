# /crew-plan <what to plan>

Plan something step by step: a trip, a move, a party, a big purchase, a hard week. With the name of a plan that exists, pick it up where it stands.

## Steps

1. Look in `<brainDir>/current/plans/` for the plan. If it exists, read it, show where it stands in at most 8 lines, and ask what changed.
2. For a new plan, read the files of the people involved, and look in the calendar for what is already on around the date when the session has a calendar connector. Then ask in one message only for the fixed points you don't have: the date, the budget, who is involved, what cannot move.
3. If the plan needs facts from outside (prices, opening times, rules, how long something takes), hand those to the **crew-researcher** agent with the Agent tool, with the place, the date and what matters to the person. While it works, say so once.
4. Write the plan to `<brainDir>/current/plans/<what>.md` in the shape `plans/README.md` describes: Decided, To decide, Steps with dates, Costs marked paid, quoted or estimate.
5. Show it in at most 15 lines: the next three steps with dates, what has to be decided and what you would pick, and the total cost with how much of it is an estimate.
6. Offer to put the plan's dates in their calendar (or in `<brainDir>/current/calendar.md` when there is no connector), and put its next step in the to-do list.

## Rules

- Work backwards from the date, and put steps with a waiting time first.
- Every cost says where it comes from. An estimate is called an estimate.
- The crew does not book or buy. A step says what the person does and where.
- One line to the daily log with `node .claude/crew/tools/daily-log.js "<line>"`.
