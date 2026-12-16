# /crew-remember <something to keep> | what <topic>

Keep something so it does not have to be remembered: a fact about a person, a date, something to do, a place you liked, an idea. Or, with `what <topic>`, show what is kept about a topic.

You don't need this command for most things: tell the crew in plain words and it keeps what matters. Use it when you want to be sure.

## Keeping something

1. Read `<brainDir>/current/conventions/house-rules.md`.
2. If the thing is a password, a PIN, a card number, an ID or passport number or a full account number: don't write it anywhere and don't repeat it. Say "I didn't keep that", and offer to note where it is kept instead. Stop.
3. If the house rules narrow what is kept (for example health "only when asked"), follow them: this command counts as being asked.
4. Put it where it will be found, in one line with today's date:
   - about the person themselves: `<brainDir>/current/me.md`;
   - about a family member or friend: their file in `<brainDir>/current/people/` (start one if there is none);
   - about a job, a business or an idea: its file in `<brainDir>/current/work/`;
   - a domain name, a car, a subscription: `<brainDir>/current/assets.md`;
   - a place they liked or want to try: `<brainDir>/current/places.md`;
   - something on a date: offer to add it to their calendar when you can reach one (Apple Calendar on this Mac, or a connector); otherwise `<brainDir>/current/calendar.md` (under "Every year" if it comes back);
   - something to do: `<brainDir>/current/todo.md`;
   - anything else: `<brainDir>/current/notes/<topic>.md` or a list in `<brainDir>/current/lists/`.
5. Confirm in one or two lines: what you kept and where.

## what <topic>

Search the brain for the topic: `me.md`, the people and work files, assets, places, the calendar file, the to-do list, notes and lists. Show what is there in at most 10 lines, each with its file. If nothing is kept, say "Nothing kept about that."

## Rules

- Keep the fact and its date, not the story around it.
- A line that is no longer true is struck through with the date, not deleted.
- One line to the daily log with `node .claude/crew/tools/daily-log.js "<line>"`. The line says what kind of thing was kept, not the detail.
