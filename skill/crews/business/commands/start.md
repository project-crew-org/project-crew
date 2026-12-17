# /crew-start

The crew gets to know the business: what it does, who it works with, what is on. Run it once after setup, and again when a lot has changed.

## Steps

1. Read `.claude/crew/config.json` for `brainDir`. Look at what is in the folder, file and folder names first. Read what looks like a plan, a client list, a price list or recent notes, so you ask less. Don't open anything the guard blocks.
2. Ask in one plain message, and wait for the answer. Ask only what you could not read:
   - What does the business do, and for whom?
   - Who are the main clients, partners and suppliers right now?
   - What is due in the next few weeks, with dates?
   - Who decides on prices, on spending and on what goes to a client?
3. Write what you learned into the brain:
   - one file per client, partner or supplier in `<brainDir>/current/clients/`, in the shape `clients/README.md` describes;
   - `<brainDir>/current/calendar.md` and `<brainDir>/current/actions.md`: one line each, soonest first;
   - "Who decides what" in `<brainDir>/current/conventions/how-we-work.md`;
   - `<brainDir>/CURRENT-STATE.md`: replace the first line with `> **Update <today>** <one line on where things stand>`, and fill in the three sections.
4. Show the result in at most 10 lines: what the business does, the clients you recorded, what is due first, and what you could not find out.
5. End with the one next step that fits best, in its own code block. For example: `/crew-brief`.

## Rules

- **It only adds.** When this command runs again, what is already in the brain stays: never delete or rewrite a file or a line that is there. Add what is new. If something the person says now disagrees with a line, show both and ask which is right.
- Write only what the person said or what the files show. Don't guess a client, a date or a price.
- One line to the daily log with `node .claude/crew/tools/daily-log.js "<line>"`.
