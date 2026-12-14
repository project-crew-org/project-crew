# /crew-brief [week]

The picture of the day: what is due, what is late, who the business is waiting on, and what to do first. With `week`, the same for the next seven days.

## Steps

1. Read `<brainDir>/current/calendar.md`, `<brainDir>/current/actions.md`, the "Waiting on" part of `<brainDir>/CURRENT-STATE.md` and the last section of the person's daily log.
2. Show it in at most 12 lines, in this order, leaving out any part that is empty:
   - **Due:** today's and this week's dates, soonest first.
   - **Late or due:** open actions past their date or due today, with who owns each.
   - **Waiting on:** who owes the business something, and since when.
   - **First:** the one thing you would do first, and why, in one line.
3. If the calendar and the actions are both empty, say so in one line and suggest `/crew-start` in its own code block.

## Rules

- Use no crew members for this. It is read from the brain.
- Don't list what is fine or far off.
- Nothing is written, so no daily-log line.
