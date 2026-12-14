# Crew skills

Skills are how the crew gets depth. Each crew member gets a few, chosen by role in `catalog.json`. `/crew-setup` copies them into the project's `.claude/skills/` and attaches them to the agents.

| Skill | Who gets it | Load |
|---|---|---|
| `crew-team-charter` | every crew member | preload |
| `crew-leadership` | tech-lead | preload |
| `crew-decision-framing` | tech-lead; product on demand | preload |
| `crew-lead-playbook` | tech-lead | preload |
| `crew-building` | builders | preload |
| `crew-qa-testing` | qa | preload |
| `crew-security-review` | security; reviewer on demand | preload |
| `crew-spec-writing` | product; tech-lead and qa on demand | preload |
| `crew-code-review` | reviewer; tech-lead on demand | preload |
| `crew-devops` | devops; tech-lead on demand | preload |
| `crew-standards-general` | builders, reviewer and qa; tech-lead, security and devops on demand | preload |
| `crew-standards-java` | Java builders and the reviewer (Maven or Gradle); others on demand | preload |

Skills hold expertise that is true on any team. What is specific to one team goes in its brain: the team charter, `team-standards.md`, and each agent's Team notes.

## Preload or on demand

- **preload:** the whole skill is in the agent's context from the start, through the `skills:` list in the agent file. Use it for what the agent needs on almost every task, and keep it under 120 lines. A role's own playbook (`"playbook": true` in the catalog) is always preloaded for that role and may be up to 170 lines: an agent never works without its method.
- **on-demand:** the agent loads it with the Skill tool when the task needs it. Only the description is always visible, so the description must say exactly when to use it. Every load is recorded in the audit log.

## Add a skill

1. Create `skills/crew-<name>/SKILL.md` in this folder with `name` and `description` frontmatter. The description says what the skill does and when to use it ("Use when ...").
2. Write the skill as steps, rules and one strong example, in the team voice: short, plain, no em dashes. Use `{{brainDir}}` for paths in the brain.
3. Add `evals.md` with at least three scenarios: a prompt, and what a good answer must do. Include one where the skill should hold back (for example, refusing to decide for the team).
4. Add it to `catalog.json` with its roles and load.
5. Run `node tests/run-skills.js`, then try the scenarios with a real crew agent.

## After setup

The kit owns its skills. Every `/crew-setup --upgrade` refreshes them, so improvements reach every team. A team adapts the crew in its own files (the team charter, team standards, each agent's Team notes), not in the skills. If a skill was edited in a project anyway, the upgrade saves that version in `.claude/crew/backups/` before refreshing it.
