# /crew-write <what to write, and to whom>

A letter, an email or a message: to an office, a company, a landlord, a school, a friend. The crew drafts it. An email is sent only after you say yes to the exact text.

Input after `write`: what to write and to whom. A letter or paper to answer is optional.

## Steps

1. Work out who reads it and what the person wants to happen. If either is unclear, ask one question and wait.
2. Collect what is true: what happened, the dates, the amounts, the reference numbers, from the person and any paper they named. If it is to or about someone with a file in `<brainDir>/current/people/`, read it. If it answers an email and the session has a mail connector, read that email. Note what is missing.
3. For two or three lines to a friend or family, write it yourself. For anything longer or formal, hand it to the **crew-writer** agent with the Agent tool: the task in one sentence, who it is for, what should happen, the facts, and the papers to read. Ask it to save the draft to `<brainDir>/current/letters/<date>-<what>.md`. While it works, say so once.
4. Show the result in at most 15 lines: the draft in a code block when it is short, or its path and a three-line summary when it is long, and the gaps the person must fill.
5. For an email, when the session has a mail connector, offer two things: save it as a draft in their mail, or send it. Send only after the person says yes to the text as shown. The guard asks them once more.
6. If an answer is expected, add "wait for the answer from ..." to "Waiting on" in `<brainDir>/CURRENT-STATE.md`.

## Rules

- Nothing is sent without a yes to the exact text. Say "ready to send" until it really was sent, then say that it was and to whom.
- A missing date, amount or number stays a gap. Card, ID and account numbers are always a gap the person fills in by hand.
- One line to the daily log with `node .claude/crew/tools/daily-log.js "<line>"`.
