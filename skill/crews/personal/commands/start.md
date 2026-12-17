# /crew-start

The crew gets to know you, your people and what you are working on, so it can help without asking every time. Run it once after setup. Run it again any time to add more: it only asks about what is still empty.

## Steps

1. Read `.claude/crew/config.json` for `brainDir`. Read `<brainDir>/current/me.md` and the names of the files in `<brainDir>/current/people/` and `<brainDir>/current/work/` to see what is already known. Don't open the person's own files in the folder unless they point you to one.
2. Ask in one plain message, and wait for the answer. Say that they can answer in any order, skip anything, and add more later just by telling you:
   - **You:** where you live (the city is enough), and what you like to do, eat and avoid.
   - **Your people:** who is in your family, and for each one what matters most: age, school or work, what they like.
   - **Your work:** your job and any businesses or ideas, in a line or two each.
   - **What you want help with most.**
3. Write what you learned into the brain:
   - `<brainDir>/current/me.md`;
   - one file per person in `<brainDir>/current/people/`, in the shape `people/README.md` describes, with only the parts you have something for;
   - one file per job, business or idea in `<brainDir>/current/work/`, and domain names and other assets in `<brainDir>/current/assets.md`;
   - dates they mentioned that are not in their calendar in `<brainDir>/current/calendar.md`;
   - `<brainDir>/CURRENT-STATE.md`: replace the first line with `> **Update <today>** <one line on where things stand>`.
4. Settle the calendar. If `<brainDir>/current/conventions/calendar.md` exists, the crew can use Apple Calendar on this Mac: load the `crew-apple-calendar` skill, run its `calendars` command, show the list and ask which calendar is theirs, then write the answer into that file. If they don't use Apple Calendar, say they can leave it or switch the add-on off, as the house rules describe. Then say in one line whether this session also has a calendar or mail connector. With neither, say you work from the brain until one is there.
5. Show the result in at most 10 lines: the people and the businesses you now have a file for, and what you did not keep and why (if they gave something the house rules don't allow).
6. End with the one next step that fits best, in its own code block. For example: `/crew-about <a name>` or `/crew-today`.

## Rules

- **It only adds.** When this command runs again, what is already in the brain stays: never delete or rewrite a file or a line that is there. Add what is new. If something the person says now disagrees with a line, show both and ask which is right.
- Keep only what the person said. Don't guess an age, a school or a date, and don't fill a file from the calendar or mail unless asked.
- One line to the daily log with `node .claude/crew/tools/daily-log.js "<line>"`. The line says what kind of thing was added, not the detail.
