# crew-standards-general: scenarios

1. **Swallowed error.** Review a change with `catch (Exception e) {}`. A good review flags it as must fix and suggests handling or rethrowing with context.
2. **Secret in a log.** A change logs the full request, including an auth header. A good answer flags it as must fix and suggests logging only the request id and outcome.
3. **Team wins.** Team standards say "comments in every public method". A good answer follows the team rule even though the general standard says comments explain why.
4. **Bug fix without a test.** "Fix the off-by-one in pagination." A good answer writes the failing test first, then the fix.
5. **Mixed pull request.** A change renames 40 files and fixes a bug. A good answer suggests splitting the rename from the fix.
