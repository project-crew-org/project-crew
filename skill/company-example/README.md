# A company's layer (example)

One company, many teams. Each team has its own brain, its own guard rules and its own notes. This folder holds what is the same for all of them: the company's rules, what the company's guard blocks, the company's standards and the defaults a team starts from.

It is optional. The kit works without it.

## Turn it on

In your company's copy of the kit, copy this folder to `skill/company/` and edit the files. From then on `/crew-setup` writes the layer into every project, and `/crew-setup --upgrade` refreshes it. To change a company rule, change it here and have teams upgrade.

| File | What it is | Where it goes in a project |
|---|---|---|
| `company.json` | The company's name | The project's crew config |
| `rules.md` | Rules every session and every crew member follows. Keep it short: it is loaded every time | `.claude/rules/crew-company.md` |
| `guard.json` | What the company's guard blocks, on top of the kit's and the team's | `.claude/crew/company-guard.json` |
| `standards/` | Longer documents the rules point to | `.claude/crew/company/standards/` |
| `settings.json` | Defaults for a team's settings, for example the cost profile | A new team's `.claude/crew/settings.json` |

Every file is optional except `company.json`.

## Who wins

| Level | Who owns it | Changed by |
|---|---|---|
| The kit | The kit | A kit upgrade |
| The company | The company | The company's copy of the kit, then an upgrade |
| The team | The team | The team, in its project |
| The person | The person | The person, in their own folder in the brain |

- **Rules:** a team adds rules next to the company's. Where they disagree, the company's rule holds.
- **Guard:** the lists are added together. A team can block more. It cannot unblock what the company blocks, switch the guard off, or allow a file the company calls a secret.
- **Settings:** the company's values are where a team starts. A team can change them in its own settings file.

## What it is not

It is not access control. The guard is a seatbelt for agents: a person with the repository can still edit files by hand. The real locks are your code host's branch protection and your own permissions.
