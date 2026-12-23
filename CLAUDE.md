# Project Crew (kit repo)

This repo is the Project Crew kit. It is open source and works for any team, so nothing in it is tied to one organisation.

## Build and test

```bash
node tests/run-hooks.js && node tests/run-other-hooks.js && node tests/run-setup.js && node tests/run-tools.js && node tests/run-packs.js && node tests/run-skills.js && node tests/run-freshness.js && node tests/run-uninstall.js && node tests/run-crews.js && node tests/run-company.js && node tests/run-install.js && node tests/run-codex.js && node tests/run-hygiene.js
```

All of them pass before every commit. `npm test` runs the same list.

`node tests/live-codex.js` runs the guard's questions through a real Codex. It needs the `codex` command, signed in, so it is not in the list. Run it before a release that touches the guard, the hooks or the Codex side: feeding the guard made-up tool calls does not show what Codex does with its answer.

The kit is also an npm package (`package.json`, `bin/project-crew.js`). Its version is `skill/VERSION`; keep the two the same.

## What goes in this repo

- Nothing personal: no names, IDs or emails of real people, in files, tests, examples, comments or commit messages.
- Nothing from a specific team or organisation: no real repo, service, ticket, environment or colleague names, and no in-house tools, platforms, frameworks or naming conventions. Name a kind of tool (ticket tracker, wiki, code host), not one vendor's product, unless a feature is about that product.
- No local paths: no home folders or machine-specific paths.
- Examples and fixtures use made-up names (Sam, Priya, order-service, ABC-123).
- `tests/run-hygiene.js` checks all of this. Point `CREW_HYGIENE_PATTERNS` at a word list outside the repo to add your own organisation's names, hostnames and ID formats.

## Commits and pull requests

- Work on a feature branch and open a pull request into `develop`.
- The subject says what changed, for someone using the kit. The body says why, if it isn't obvious.
- No AI attribution and no co-author trailers.
- Add a line to `CHANGELOG.md` for anything a user would notice.
