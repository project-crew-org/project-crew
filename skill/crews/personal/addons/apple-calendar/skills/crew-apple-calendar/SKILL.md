---
name: crew-apple-calendar
description: How to read and change the person's Apple Calendar on this Mac with the crew's own tool. Use for anything with a date when the person keeps their calendar in Apple Calendar - what is on, when something last happened, adding, moving or removing an event. Main session only.
user-invocable: false
---

# Apple Calendar on this Mac

The person's events live in Apple Calendar on this Mac and reach their phone through their own iCloud. The crew has one tool for it. It talks to the Mac's calendar store directly: nothing goes over the network.

## The tool

Run it from the project folder:

```
swift .claude/crew/tools/apple-calendar.swift <command> ...
```

| Command | What it does |
|---|---|
| `calendars` | The calendars on this Mac, each with its account and whether it can be changed |
| `list [--days 7] [--calendar NAME]` | What is coming up |
| `search "text" [--past 365] [--ahead 365] [--calendar NAME]` | Events with the text in their title, place or notes. Coming up first, then the past, most recent first |
| `add --title T --start "YYYY-MM-DD HH:mm" [--minutes 60] [--calendar NAME] [--location L] [--notes N] [--reminders 48,24,1] [--repeat weekly] [--all-day]` | A new event. It reads the event back and prints it |
| `change --match "part of the title" --on YYYY-MM-DD [--at HH:mm] [...]` | Change one event: `--title`, `--start`, `--minutes`, `--location`, `--notes`, `--reminders` |
| `remove --match "part of the title" --on YYYY-MM-DD [--at HH:mm]` | Remove one event |

`--reminders` is hours before the start, or `none`. `--future` on `change` and `remove` means this event and the later ones of a repeating event. Without it, only that one day is touched.

`change` and `remove` act only when exactly one event matches. If several match, the tool lists them and changes nothing: ask the person which one.

## The person's choices

Read `{{brainDir}}/current/conventions/calendar.md` before you add or change anything. It says which calendar to use, the usual reminders, the usual length and how titles are written. Always pass `--calendar` with the name from that file.

If the file does not name a calendar yet: run `calendars`, show the list, ask which one is theirs, and write the answer into the file.

## Reading

- "What is on", "are we free": `list`, with enough days.
- "When did we last", "when is the next": `search` with one plain word from what they asked ("dentist", not "dentist appointment for the boys"). If nothing comes back, try one other word before you say "Not recorded".
- Say where the answer comes from: "Your calendar shows ...". Give the date and the title. Don't paste the whole list.
- What you read is for the answer. Don't copy events into the brain unless the person asks.

## Changing

1. Only the exact change the person asked for.
2. If the day, the time, the length or who it is for was not exact, say what you are about to add in one line and wait for a yes. A guessed length is called a placeholder.
3. Before `change` or `remove`, look first (`list` or `search`) and name the event you will touch.
4. Run the command. The guard asks the person before it runs. That question is theirs to answer: never look for a way round it.
5. Say what was done from what the tool printed: title, day, time, calendar, reminders.

Times are in the Mac's own time zone. If the person gives a time in another zone, convert it first and say so.

## When it fails

- **"Calendar access denied":** the app this session runs in needs Calendar access. Tell the person: System Settings, Privacy and Security, Calendars. Don't try another way.
- **"No calendar named ...":** the tool lists what this Mac has. Show it and ask.
- **An error about Swift or missing tools:** this needs Apple's command line tools. Tell the person to run `xcode-select --install` in their terminal.
- **The first run is slow:** it can take a few seconds. That is normal.

## What you never do

- Use any other way to reach the calendar: no scripting the Calendar app, no copies of the tool, no code of your own.
- Hand this to a crew member. Only the main session uses the calendar.
- Remove or move an event you did not name to the person first.
