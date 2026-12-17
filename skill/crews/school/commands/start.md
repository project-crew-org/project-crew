# /crew-start

The crew gets to know the student: the subjects, what is coming up, and what feels hard. Run it once after setup, and again at the start of a new term.

## Steps

1. Read `.claude/crew/config.json` for `brainDir`. Look at what is already in the folder (file and folder names only at first). Read what looks like a syllabus, a timetable or class notes, so you ask less.
2. Ask in one plain message, and wait for the answer. Ask only what you could not read:
   - Which subjects are you taking this term, and which book or course does each use?
   - Which tests, deadlines or homework are coming up, with dates?
   - Which topics feel hard right now?
3. Write what you learned into the brain:
   - one file per subject in `<brainDir>/current/subjects/`, in the shape `subjects/README.md` describes. Leave "How well" as "not yet" unless the student told you;
   - `<brainDir>/current/calendar.md`: one line per test or deadline, soonest first;
   - `<brainDir>/CURRENT-STATE.md`: replace the first line with `> **Update <today>** <one line on where things stand>`, and fill in the subjects and the weak spots they named.
4. Show the result in at most 10 lines: the subjects, what is coming up first, and the topics they called hard.
5. End with the one next step that fits best, in its own code block. For example, with a test this week: `/crew-plan`.

## Rules

- **It only adds.** When this command runs again, what is already in the brain stays: never delete or rewrite a file or a line that is there. Add what is new. If something the person says now disagrees with a line, show both and ask which is right.
- Write only what the student said or what the files show. Don't guess a subject, a date or a level.
- One line to the daily log with `node .claude/crew/tools/daily-log.js "<line>"`.
