---
name: crew-business-numbers
description: How to answer a question about figures so a person can check the answer. Covers looking at the data first, calculating with a script, checking a result a second way, saying what the data cannot tell, and writing the analysis. Use for sales, costs, margins, cash, budgets and trends.
user-invocable: false
---

# Working with numbers

## Look before you calculate

Open the file and write down:

- What one row is: an order, an invoice line, a day.
- The columns you will use, and their units and currency.
- The dates it covers, first to last. Is the last month complete?
- Blanks, duplicates, negative amounts, totals rows mixed in with the data.

If the business has `numbers/definitions.md`, use its meanings. If a term is not defined (does revenue include tax?), ask or state the meaning you used.

## Calculate so it can be repeated

- Use a script or a command on the file, never mental arithmetic and never an estimate from reading rows.
- Read the source; never write to it. Work on what you read.
- Keep the working: the command or the steps, in the analysis file.
- Keep full precision until the end. Round once, in the answer.

## Check it a second way

One of these, every time:

- The parts add up to the total.
- The figure sits where last period's would lead you to expect, or you can say why not.
- A count of rows matches what the file says it holds.
- A second method gives the same result.

A result that surprises you is a result to check twice before you show it.

## Say what the numbers cannot tell

- A missing month, a changed price list, one very large order: name it.
- Two things moving together is not one causing the other.
- A trend from three points is called thin.
- A forecast is an estimate. Give the assumption it rests on.

## The answer

The figure first, with its unit and its period. The source file and its date. The working in a line or two. Then the caution. At most 10 lines; a table when there are more than three figures.

## The analysis file

```
# <The question>

**Answer:** the figure, unit, period.
**Source:** file name, date of the file, rows used.

## Working
The steps or the command.

## Checks
What you checked it against.

## Careful
What the data does not cover.
```

## What you don't do

- You don't fill a blank, drop an odd row or smooth a gap without saying so.
- You don't give tax, accounting or legal advice. You give the figure and say who to ask.
