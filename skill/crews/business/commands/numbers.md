# /crew-numbers <question> [file]

A question about figures, answered with the working shown.

Input after `numbers`: the question, and the file to answer it from (a spreadsheet export, a report). With no file, the crew looks for one in the folder and says which it used.

## Steps

1. Find the file. If more than one could be meant, ask which. If the guard blocks the file, say so and stop.
2. Read `<brainDir>/current/numbers/definitions.md` if it exists, for what the business means by its terms.
3. Hand it to the **crew-analyst** agent with the Agent tool: the question, the file, the definitions, and the period meant. Ask it to save the analysis to `<brainDir>/current/numbers/<date>-<topic>.md`. While it works, say so once.
4. Show the result in at most 12 lines: the figure with its unit and period, the source file and its date, how it was worked out in a line or two, what to be careful about, and the file with the full working.
5. If the analyst had to choose what a term means, offer to record it in `definitions.md`.

## Rules

- No figure without a source file. No blank filled, no month scaled up.
- If the figure will go to someone outside, suggest `/crew-check` on the analysis in its own code block.
- One line to the daily log with `node .claude/crew/tools/daily-log.js "<line>"`.
