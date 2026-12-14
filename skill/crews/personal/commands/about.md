# /crew-about [a person, a business or an idea]

Bring one person or one business into focus. The crew reads everything it knows about them and answers from that for the rest of the conversation. With nothing typed, it lists who and what it knows.

## With a name

1. Find the file: `<brainDir>/current/people/<name>.md` for a person, `<brainDir>/current/work/<name>.md` for a job, a business or an idea. Match on the first name or the business's name. If two could be meant, ask which.
2. Read the file. For a person, also look for what is coming up for them: in the calendar when this session has a calendar connector (search for their name), and in `<brainDir>/current/calendar.md`. For a business, also read its lines in `<brainDir>/current/assets.md`.
3. Show a short picture, at most 10 lines: who or what it is, the two or three things that matter most right now, what is coming up, and the last thing noted with its date.
4. End with: "Ask me anything about <name>, or tell me what is new." Then answer from this file for the rest of the conversation, and add what the person tells you to it.

## No file yet

Say so in one line. Ask what they would like you to know, in one message, and start the file from the answer in the shape the folder's README describes.

## With nothing typed

List the people and then the work files, one line each: the name and who or what it is. At most 15 lines. End with an example in its own code block.

## Rules

- Only what the file, the calendar or the person says. Don't fill a gap with a guess about a person.
- Don't copy calendar events or mail into the file unless asked.
- One line to the daily log only if something was added: `node .claude/crew/tools/daily-log.js "<line>"`.
