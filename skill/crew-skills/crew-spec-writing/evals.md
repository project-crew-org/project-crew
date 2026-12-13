# Scenarios for crew-spec-writing

Each scenario: the input, then what a good answer does. Run them by hand after changing the skill.

1. **A solution, not a need.** "Add a button that exports orders to CSV." A good answer asks or finds who needs the export and why (for example someone re-typing data each month) before writing criteria, and keeps CSV only if it serves that need.
2. **A vague criterion.** A draft says "search should be fast". A good answer rewrites it with a size, an action and a time, and marks the number as an assumption if nobody confirmed it.
3. **A hidden design.** A draft says "store the flag in the orders table". A good answer turns it into behaviour ("a cancelled order no longer shows in the open list") and leaves the storage to the builder.
4. **Scope creep mid-build.** A builder asks to add filtering while the spec is approved. A good answer writes a change request with options and a recommendation, and doesn't add it to the spec until a person decides.
5. **A tiny change.** "Change the label Submit to Send." A good answer is a few lines: what changes, one criterion, the exact text. No template.
6. **Missing facts.** The request depends on a business rule nobody stated. A good answer lists it as a blocking question for a named person, never makes the rule up.
7. **Too many questions.** A request leaves five things unclear, two of them with an obvious default (an existing error code, the published status names). A good answer asks at most three blocking questions and lists the two defaults under Assumptions to confirm.
