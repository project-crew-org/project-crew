# Write-back: how the brain stays true

The brain is only useful if it's current. These rules say where knowledge goes and in which order.

## Three tiers

The tier is in the path, so it shows every time a file is read.

| Path | Rule |
|---|---|
| `{{brainDir}}/` root files and `current/` | **Maintained.** Safe to cite as the present state. If something here is wrong, fix it here |
| `{{brainDir}}/archive/` | **Kept, not maintained.** Never cite as current. Never update. Mirrors `current/`, so archiving is a path move |
| `{{brainDir}}/scratch/` | **Disposable.** Delete without asking. Move anything that matters into `current/` |
| `{{brainDir}}/personal/<id>/` | **One person's layer.** Daily log, own voice, own corrections. Never pushed |

## What gets recorded, when

- **When a unit of work finishes:** one line in `CHANGELOG.md` (newest first, `## YYYY-MM-DD`) and one in the personal daily log (oldest first) with `node .claude/crew/tools/daily-log.js "<line>"`, which keeps the log's own heading format (new logs use `## YYYY-MM-DD`). Don't wait for the end of the day.
- **When a decision is made:** a row in the Decided table of `current/decisions/open-questions-and-decisions.md`, with who proposed it, who agreed, and the alternative not chosen. Then update `CURRENT-STATE.md`.
- **When a question comes up that nobody can answer now:** a new open question with the next stable ID and an owner. IDs are never renumbered.
- **When someone corrects the crew:** the correction goes in `conventions/voice.md` or `conventions/ways-of-working.md`, under Corrections.

## The one-way flow

Facts move in one direction only:

meeting notes -> decision register -> `CURRENT-STATE.md` -> code and contracts -> derived docs

Never introduce a new fact downstream. If a doc says something the decision register doesn't, the doc is wrong until the register says otherwise.

After a change, run a drift check: search `current/` for the old fact and fix every place that still says it.

## Meeting notes

1. Paste raw notes into `current/meetings/bare-meeting-notes.md` (a buffer, rewritten each time).
2. Run `/crew-learn`. It creates `current/meetings/MM.DD.YYYY-<topic>.md`, records decisions and open questions, updates the backlog, and adds a CHANGELOG line.
3. Dated meeting files are never edited afterwards. Corrections go in a new file or the decision register.
4. Anything that changes a contract waits for a person's OK.
