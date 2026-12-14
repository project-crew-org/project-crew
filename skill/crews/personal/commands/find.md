# /crew-find <question>

Find something out, or compare options: which one to get, how something works, what the rule is, where and when.

Input after `find`: the question. What matters most (budget, date, place) helps.

## Steps

1. Write the question in one line. Read `<brainDir>/current/me.md` and the files of the people it is for, so you know the city, the ages and what they like. If something that would change the answer is still not clear (the budget, the day), ask one question and wait.
2. Look in `<brainDir>/current/findings/` for an earlier answer. If there is a recent one, show it with its date and ask whether to check it again.
3. Hand it to the **crew-researcher** agent with the Agent tool: the question, who it is for and what matters to them, the place and the date. Ask it to save the finding to `<brainDir>/current/findings/<date>-<topic>.md`. While it works, say so once.
4. Show the result in at most 12 lines: what you would pick and why, the options side by side on the same points, the date of each price, what was not found, and the file with the full notes.

## Rules

- For health, law and money: information with its source, and when to ask a professional. No diagnosis, no "you should".
- The crew does not sign up, book or buy.
- For a place they then visit, add a line to `<brainDir>/current/places.md` when they tell you how it was.
- One line to the daily log with `node .claude/crew/tools/daily-log.js "<line>"`.
