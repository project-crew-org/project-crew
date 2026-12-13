# /crew-prep "<meeting or topic>"

Get ready for a meeting the way a good tech lead does: know which decisions are needed, what to ask, and which facts to have ready, with sources.

Input after `prep`: the meeting name or topic, for example "design review" or "invite status codes".

## Steps

1. Read `.claude/crew/config.json` for `brainDir` and `codeRepos`.
2. Hand it to the **crew-tech-lead**:

   > Prepare me for this meeting. Search the brain for the topic: the decision register (open questions first), the backlog, CURRENT-STATE, dated meetings on the same topic, and the code if the topic names a class, endpoint or field.
   > Write `<brainDir>/current/meetings/<MM.DD.YYYY>-<slug>-meeting-prep.md` with:
   > - **Goal:** one line, what this meeting must decide.
   > - **Decisions we need:** numbered; each has the options, your recommendation and the trade-off, the cost to undo it, and who decides.
   > - **Questions to raise:** the open questions this meeting can close, with their IDs and owners.
   > - **Facts to have ready:** each with its source (`path:line`, a commit, or a meeting file). Mark anything checked against the code as "checked in code".
   > - **Asks:** what we need from others, phrased "Can you...".
   > Follow the `crew-decision-framing` and `crew-leadership` skills and `voice.md`. No summary of everything: only what helps in the room.

3. Show the short version, in at most 12 lines: the goal, each decision the meeting has to make on one line with your recommendation, and the path of the prep file for the rest. Then a 3-line chat version the person could paste to the attendees.
4. Add one line to `CHANGELOG.md`.

## Rules

- Never decide for the meeting. Recommend, and name who decides.
- Facts come from records or the code. If something can't be verified, mark it "unverified".
