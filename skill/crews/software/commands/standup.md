# /crew-standup [yesterday | YYYY-MM-DD]

Write the person's standup the way they'd say it on a call: Yesterday, Today, Blockers. Built from what actually happened, in their voice.

Input: optional day after `standup`. Default: the last working day before today.

## Steps

1. Read `.claude/crew/config.json` (`brainDir`, `codeRepos`) and `.claude/crew/state/me.json` (`id`, `name`).
2. Gather, without a subagent (it's quick):
   - The last two sections of `<brainDir>/personal/<id>/daily.md`. Ticked items (`- [x]`) are done, unticked ones are open.
   - The top entries of `<brainDir>/CHANGELOG.md` since that day.
   - For each code repo: `git -C <repo> log --all --since="<day> 00:00" --author="<name or email>" --format="%h %s"`. The email comes from `git config user.email`.
   - Backlog rows marked **blocked** in `<brainDir>/current/decisions/backlog.md` that name this person.
3. Read the voice: `<brainDir>/personal/<id>/voice.md` first, then the team `voice.md`. Use the **Standup** register.
4. Write it:

   ```
   Yesterday: <the main work first, in plain sentences; side tasks in a few words>
   Today: <what's planned, from open items and the backlog>
   Blockers: <only real ones, with who can unblock; or "none">
   ```

   At most 6 lines. No ticket numbers, links or decision IDs. Say where a decision came from when it matters ("from the design review"). Don't list things that didn't happen.
5. End your message with one more line: "Reply **add** to put today's plan in your daily log." No question dialog: it would cover the standup. On `add`, run `node .claude/crew/tools/daily-log.js "<item>" --todo` once per Today item, which adds them under today's heading in the log's own format.

## Rules

- Only what the records and commits show. If a day has no records, say "No daily log for <day>" and build from commits only.
- It's spoken, so read it aloud in your head. If it doesn't sound like this person, fix it.
