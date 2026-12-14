# /crew-check <file or pasted text>

Have something checked before it goes out: a draft, a report, an analysis, or a text the person wrote themselves.

Input after `check`: a file, or the text pasted in. Who it is for helps.

## Steps

1. Find what is being checked and who it is for. For pasted text, save it to `<brainDir>/scratch/` first so the checker can read it.
2. Hand it to the **crew-checker** agent with the Agent tool: the file, who it is for, and the sources the facts should match (the client's file, the analysis, the quote). Ask it to save the check next to the work, or in `<brainDir>/current/documents/<date>-<what>-check.md`. While it works, say so once.
3. Show the result in at most 10 lines: the verdict first (**Ready**, **Ready after fixes**, **Not ready**), then the findings, most serious first, one line each with what to do.
4. If the person asks for the fixes to be made, make the clear ones in a crew draft, or show the exact edits for a file of their own. Then offer to check again.

## Rules

- The checker does not check work it made, and you don't soften its verdict.
- Don't list what is fine.
- One line to the daily log with `node .claude/crew/tools/daily-log.js "<line>"`.
