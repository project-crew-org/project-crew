// Python: pyproject.toml, requirements.txt or setup.py.
"use strict";

module.exports = {
  id: "python",
  name: "Python",
  detect(ctx) {
    const markers = ctx.byName(/^(pyproject\.toml|requirements\.txt|setup\.py)$/);
    if (!markers.length) return null;
    const text = markers.map((f) => ctx.read(f)).join("\n");
    const pytest = /pytest/i.test(text) || ctx.has(/^(test_.*|.*_test)\.py$/) || ctx.has(/^conftest\.py$/);
    return {
      stack: "Python",
      role: "backend",
      agentName: "python-backend",
      path: ctx.rel(ctx.dirOf(markers[0])),
      commands: {
        test: pytest ? "python -m pytest -q" : null,
        singleTest: pytest ? "python -m pytest -q <path>::<test>" : null,
        check: /ruff/i.test(text) ? "ruff check ." : null,
      },
      testPaths: ["**/tests/**", "**/test_*.py", "**/*_test.py", "**/conftest.py"],
    };
  },
};
