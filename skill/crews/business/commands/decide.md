# /crew-decide <the decision>

Lay out a decision so a person can make it, then record what they decide.

Input after `decide`: the question to decide. Or `record "<what was decided>"` to write down a decision that was already made.

## Steps

1. Read `<brainDir>/current/decisions.md` for earlier decisions on the same thing, and the client's file if it concerns one.
2. Find what the decision rests on. Facts from outside: hand to **crew-researcher**. Figures: hand to **crew-analyst**. Run them at the same time when both are needed. Skip this when the brain already holds what is needed.
3. Show the decision on one page, at most 15 lines:
   - the question, and who decides (from "Who decides what" in the house rules);
   - two or three real options, each with what it costs, what it gains and what could go wrong;
   - what is not known;
   - your recommendation and the one reason that carries it.
4. Save the full version to `<brainDir>/current/documents/<date>-decision-<topic>.md`, and add the question to "Open questions" in `decisions.md`.
5. Ask what they decide. When they say, add a row to the table in `decisions.md` (date, decision, why, who decided, instead of), remove it from the open questions, and add any action that follows to `actions.md` with an owner and a date.

## record

Add the row to `decisions.md` from what the person said. Ask only for what is missing: who decided, and why.

## Rules

- A decision is recorded only after a person made it. A recommendation is not a decision.
- One line to the daily log with `node .claude/crew/tools/daily-log.js "<line>"`.
