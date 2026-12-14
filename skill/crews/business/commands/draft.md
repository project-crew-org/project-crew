# /crew-draft <what to write, and for whom>

A text someone will read: an email, a reply, a proposal, a report, a post. The writer drafts it, the checker checks it when it goes outside, and the person sends it.

Input after `draft`: what to write and who it is for. A file to work from is optional.

## Steps

1. Work out who reads it and what it should make them do. If either is unclear, ask one question and wait.
2. Read the reader's file in `<brainDir>/current/clients/` if there is one. Collect the facts the text needs and note which are missing.
3. Hand it to the **crew-writer** agent with the Agent tool: the task in one sentence, who it is for, what it should make them do, the facts with their sources, and the files to read. Ask it to save the draft to `<brainDir>/current/documents/<date>-<what>.md`. While it works, say so once.
4. If the text goes to someone outside the business and the house rules have "Checked before it leaves" on, hand the draft to the **crew-checker** agent. If the verdict is not "Ready", hand the findings back to the writer once, then check again.
5. Show the result in at most 15 lines: the draft itself in a code block when it is short (an email), or its path and a three-line summary when it is long; the checker's verdict in one line; and the gaps the person must fill.
6. Write it down: one dated line in the reader's file under History ("Drafted: ..., not sent").

## Rules

- The crew never sends. Say plainly that the draft is ready to send, not that it was sent.
- A missing price, date or promise stays a gap. Don't fill it.
- One line to the daily log with `node .claude/crew/tools/daily-log.js "<line>"`.
