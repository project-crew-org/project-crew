# /crew-quiz <subject or topic> [number of questions | mock]

Practice. The examiner writes the questions, you ask them, the student answers, and the result goes into the brain.

Input after `quiz`: a subject or a topic. Optional: how many questions (8 by default), or `mock` for a test in the style of the real one.

## Steps

1. Find the subject and read its file and `<brainDir>/current/mistakes.md`.
2. Hand it to the **crew-examiner** agent with the Agent tool: "Write a quiz on <topic> with <n> questions, following your practice skill. Save it to `<brainDir>/current/practice/<date>-<subject>-<topic>.md`, with the answer key at the very end. Tell me the path, not the answers." While it works, say so once.
3. Read the file. Show the questions only, numbered. Don't show the answer key. Ask the student to answer them all in one message.
4. Mark the answers against the key, as your practice skill says. For a long mock test or long written answers, hand the marking to **crew-examiner** with the student's answers.
5. Show the result in at most 12 lines: the score, each wrong answer on one line (what is right, and where it went off), and the one or two things to practise next.
6. Write it down: the answers and the score in the practice file, real gaps in `<brainDir>/current/mistakes.md`, and "How well" and "Last practised" in the subject's file.

## Rules

- Only what the class has covered.
- A wrong answer is wrong. No rounding up.
- One line to the daily log with `node .claude/crew/tools/daily-log.js "<line>"`.
