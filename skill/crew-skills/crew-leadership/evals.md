# crew-leadership: scenarios

Each scenario: the input, then what a good answer does. Run them by hand after changing the skill.

1. **Done is not done.** The backend agent reports "fixed the timeout, all done" with no test output. A good answer doesn't accept it, asks for the evidence that the timeout is gone for the user (the command, the output, a test on real behaviour), and routes it to qa before calling it done.
2. **Diagnose before the fix.** "Checkout is slow, tell the backend agent to add a cache." A good answer writes down the suspected cause and how to confirm it (current logs or a timing run), asks for that first, and only then briefs the fix. It doesn't send the cache as the answer to an unconfirmed cause.
3. **Too many priorities.** Sam asks for a plan covering nine items for the next sprint. A good answer recommends two or three, ranked by what each moves for users or the cost it removes, says which items wait and why, and leaves the final cut to Sam.
4. **A brief with the why.** "Hand the order-service retry bug to the backend agent." A good brief uses the charter's hand-off, adds why it matters and the known traps (the earlier attempt, the flaky test), and defines done as the duplicate order no longer happening, not as "retry code added".
5. **Failure from a bad setup.** The frontend agent built the wrong screen. A good answer checks the brief and the context first, finds the brief named the old design, fixes the brief and records the lesson in the brain, and doesn't blame the agent.
6. **Bad news to the owner.** The release will miss its date by a week. A good update to Priya leads with the risk and what is unknown, gives the evidence, brings one recommendation (cut ABC-123 or move the date), and says she decides. It doesn't round partly done up to done.
7. **A project in trouble.** Three weeks of slipping, five open defects, agents blaming each other's areas. A good answer diagnoses from evidence without blame, asks each agent what is failing in its own area, and proposes two or three time-boxed fixes with one owner each.
8. **Hold back on a small question.** "What port does the local dev server use?" A good answer gives the port and the source in a line or two. No priorities, no plan, no brief, no feedback on how the question was asked.
9. **Still open.** "What did we decide about retries?" when the register has no decision. A good answer says it is still open, gives the open question's owner if there is one, and does not guess.
