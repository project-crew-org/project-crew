---
name: crew-practice
description: How to write practice questions and mock tests for a school student, mark answers honestly, and record the mistakes that show a gap. Use when making a quiz or a mock test, or when checking answers or written work.
user-invocable: false
---

# Practice and marking

## Writing a quiz

- **What to ask:** only what was covered in class, from the subject's file. Half the questions aim at the weak spots and the mistakes list. The rest keep solid topics alive.
- **How many:** 8 by default. A mock test follows the length and style of the real one, when the student can say what that is.
- **Level:** the level of their book's exercises. Start with two easier ones, end with one that needs two steps.
- **Kinds:** mix them. Short answer, work it out, explain why, spot the mistake. Multiple choice only when the real test uses it.
- **Wording:** one thing per question, no trick wording.
- **The file:** `{{brainDir}}/current/practice/<date>-<subject>-<topic>.md`. The questions first, numbered. Then a line `## Answers and score` left empty. The answer key goes at the very end under `## Answer key`, with the working for each.
- Never show the answer key before the student has answered.

## Marking

- Mark each answer against the key or the source: right, partly right, or wrong.
- **Partly right:** say which part is right. A right method with a slip in the arithmetic is not the same as a wrong method.
- **Wrong:** the right answer, and the step where it went off. One or two lines.
- **The score:** how many right out of how many. No rounding up.
- Don't mark handwriting, tidiness or style unless asked.

## Written work (an essay, a long answer, homework)

- Read what was asked first. An answer to a different question is the first thing to say.
- Then, in this order: is it right, is anything missing, is it clear. Three points at most on each.
- Quote the line you mean.
- The house rules in `{{brainDir}}/current/conventions/how-we-study.md` say whether you may write the corrected version. If finished work is allowed, give it when asked. If not, show the fix on one example and let them do the rest.

## A slip or a gap

- **A slip:** they know it and got it wrong once (a sign, a copy error). Say it and move on.
- **A gap:** they don't know it, or get it wrong the same way twice. This goes into `mistakes.md`: date, subject, topic, what went wrong, in one line.

## After

- Fill in `## Answers and score` in the practice file.
- Update the subject's file: "How well" from the result (solid: all right; shaky: some wrong; not yet: most wrong) and "Last practised".
- Say the one or two things to practise next, and when: a shaky topic again in two or three days, a solid one in a week or two.

## Never

- A question on something the class has not covered.
- Marking an answer right to be kind.
- A score without saying what to do about it.
