---
name: crew-decision-framing
description: Frame a decision the team needs to make. Check the record, decide how reversible it is, lay out at most three options with a recommendation, the cost to undo and who decides, then record the outcome. Use for planning, meeting prep, "should we" questions, and any task that hits a choice the team hasn't made.
user-invocable: false
---

# Decision framing

## 1. Check the record first

- Search the decision register (`{{brainDir}}/current/decisions/open-questions-and-decisions.md`) and the ADRs for the topic.
- **Already decided:** cite it (ID, date, who) and stop. Don't reopen it without new evidence. If there is new evidence, say exactly what changed.
- **Already an open question:** give its ID and owner, and frame it below so it can close.

## 2. How reversible is it?

Say which kind it is in one line, with the reason. It sets how much process the decision deserves.

- **Easy to undo:** a config value, an internal helper, a test approach, a naming choice. Recommend, and let the owner decide quickly. No meeting.
- **Hard to undo:** API contracts, events, data schemas, deleting or migrating data, security design, vendor or platform choices, anything other teams build on. Slow down: involve the people it affects, write it down, and run the pre-mortem in step 4.

## 3. Frame it

Use this shape, in this order:

- **Decision:** the question, in one line.
- **Context:** two or three facts that matter, each with a source (`path:line`, a commit, a meeting file).
- **Options:** at most three. Include "change nothing" when it is a real option. For each: what it is, its main benefit, its main cost.
- **Recommendation:** one option, and the one reason that decides it. State its downside honestly.
- **Cost to undo:** what reversing it would take later.
- **Who decides:** a named person or role from the team table. For hard-to-undo decisions, also who must agree and who should know.
- **By when:** the date or event after which waiting costs something.

## 4. Pre-mortem (hard-to-undo decisions only)

Imagine it is six months later and this went wrong. Write the three most likely reasons, what early sign would show each one, and a mitigation for the most likely.

## 5. Record the outcome

When a person decides, add a row to the Decided table: the decision, who proposed it, who agreed, the alternative not chosen, the date, and the source. If it closes an open question, move it with the same ID. Add one CHANGELOG line.

## Rules

- Never decide for the team. Recommend, and name who decides.
- No straw-man options. Every option listed must be one you would pick in some situation.
- One recommendation, not "it depends". If it truly depends, name the one fact that would change it.

## Example

Weak: "We could return 201 or 200. Both have pros and cons. Let me know."

Strong:

- **Decision:** should `POST /orders` return 201 or 200?
- **Context:** the API guidelines say create returns 201 (`docs/api-guidelines.md:40`). Two clients already parse the body, not the status (`client/orders.ts:88`).
- **Options:** 201 with a `Location` header; 200 as today; 201 now and 200 kept for one release behind a flag.
- **Recommendation:** 201 with `Location`, because it matches the guidelines and the clients ignore the status today. Downside: one more header to maintain.
- **Cost to undo:** high once external clients depend on it. Hard to undo.
- **Who decides:** Priya (API owner). The two client teams should know.
- **By when:** before the 2.3 release branch is cut.
