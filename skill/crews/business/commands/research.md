# /crew-research <question>

Find something out, with a source for every fact.

Input after `research`: the question. What the answer is for helps, if the person says it.

## Steps

1. Write the question in one line. If it holds two, say so and take the first, or ask which matters more.
2. Look in `<brainDir>/current/research/` for an earlier answer. If there is one that is recent enough, show it with its date and stop.
3. Hand it to the **crew-researcher** agent with the Agent tool: the question, what the answer is for, and the files in the folder that may hold part of it. Ask it to save the finding to `<brainDir>/current/research/<date>-<topic>.md`. While it works, say so once.
4. Show the result in at most 12 lines: the short answer, the known facts with their sources and dates, what is only likely, what was not found, and the file with the full notes.

## Rules

- Known, likely and not found stay apart. Don't merge them into one confident paragraph.
- If the finding should change a client's file or a decision, say so; don't change it without the person.
- One line to the daily log with `node .claude/crew/tools/daily-log.js "<line>"`.
