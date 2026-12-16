# /crew-learn [notes | correction | --session]

Turn what the team learned into the brain, so the next person and the next session start from it.

Input after `learn`:
- nothing, or pasted notes: process the meeting notes in `<brainDir>/current/meetings/bare-meeting-notes.md` (or the pasted text).
- a correction, for example `learn "don't put ticket numbers in standups"`: record it as a correction.
- `--session`: look at what this session changed and propose brain updates.

## Meeting notes

1. Read the notes (pasted, or from the buffer). Check the buffer's "Already captured" list so nothing is captured twice.
2. Hand them to the **crew-tech-lead**:

   > Process these notes into the brain, following `<brainDir>/current/conventions/write-back.md`:
   > - Create `<brainDir>/current/meetings/<MM.DD.YYYY>-<topic>.md`: date, attendees, a short summary, decisions, actions with owners.
   > - For each decision: a row in the Decided table of `open-questions-and-decisions.md` with who proposed it, who agreed, the alternative not chosen, and the meeting file as the source. If it closes an open question, move that question to Decided with the same ID.
   > - For each new unanswered question: a new open question with the next free ID and an owner.
   > - Backlog: add the actions; mark items blocked with the reason.
   > - CURRENT-STATE: list the facts that change, but don't edit yet.
   > Report every file you changed and every change you propose for CURRENT-STATE or contracts.

3. **Approval gate** for CURRENT-STATE and contract changes: make the proposed changes the end of your message, then exactly: "Reply **update** to make these changes, or **not yet**." Then stop and wait. No question dialog: it would cover what the person has to read.
4. After approval, apply them, then run a **drift check**: search `<brainDir>/current/` for each old fact and list every file that still says it. Fix brain files directly; list code or contract files for the person.
5. Add the meeting to the buffer's "Already captured" list. Add one line to `CHANGELOG.md`.
6. Show a short summary, in at most 8 lines: decisions recorded (with IDs), questions opened, backlog items, drift fixed.

## A correction

1. Decide where it belongs: about writing, `voice.md`; about how to work, `ways-of-working.md`; about one person's own style, `<brainDir>/personal/<id>/voice.md`.
2. Add it under **Corrections** as one line, with the date. Then say in one line what will change.

## --session

1. Read today's audit log for this session (`node .claude/crew/tools/audit-report.js today --session <id>` if known) and `git -C <repo> diff --stat`.
2. Propose the CHANGELOG line, the daily-log line, and any decision or CURRENT-STATE change the work implies. Apply after the person says yes.

## Rules

- Dated meeting files are never edited later. Corrections go in a new file or the register.
- Never invent who said what. If the notes don't say, write "not recorded".
