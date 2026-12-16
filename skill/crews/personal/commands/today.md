# /crew-today [week]

What is on: today and the next few days. With `week`, the next seven days.

## Steps

1. Read the events for the period from the person's calendar: with the `crew-apple-calendar` skill when you have it (`list --days <n>`), or from a calendar connector when the session has one. Then read `<brainDir>/current/calendar.md` (including "Every year"), `<brainDir>/current/todo.md`, "Waiting on" in `<brainDir>/CURRENT-STATE.md` and the last section of the daily log.
2. Show it in at most 10 lines, in this order, leaving out any part that is empty:
   - **Coming up:** by day, soonest first. When an event is about one person, say whose it is.
   - **To do:** items that are late or due.
   - **Waiting on:** anything waited on for more than a week.
   - **First:** the one thing worth doing first, and why, in one line.
3. If there is no calendar in reach, say so in one line at the end. If everything is empty, say so and suggest `/crew-start` in its own code block.

## Rules

- Use no crew members for this.
- Don't list what is fine or far off, and don't copy calendar events into the brain.
- Nothing is written, so no daily-log line.
