// Node.js: each package.json is either a UI (React, Vue, Angular, Svelte, Next) or a backend or library.
"use strict";

const UI = ["react", "vue", "@angular/core", "svelte", "next"];

module.exports = {
  id: "node",
  name: "Node.js (backend or UI)",
  detect(ctx) {
    const results = [];
    for (const file of ctx.byName(/^package\.json$/)) {
      let pkg;
      try { pkg = JSON.parse(ctx.read(file) || "{}"); } catch (err) { continue; }
      const deps = Object.assign({}, pkg.dependencies, pkg.devDependencies);
      const scripts = pkg.scripts || {};
      const ui = UI.find((d) => deps[d]);
      const ts = Boolean(deps.typescript);
      const run = (s) => (scripts[s] ? `npm run ${s}` : null);
      results.push({
        stack: ui ? `${ui.replace("@angular/core", "Angular")}${ts ? ", TypeScript" : ""}` : `Node.js${ts ? ", TypeScript" : ""}`,
        role: ui ? "frontend" : "backend",
        agentName: ui ? "frontend" : "node-backend",
        path: ctx.rel(ctx.dirOf(file)),
        commands: {
          build: run("build"),
          test: scripts.test ? "npm test" : null,
          singleTest: scripts.test ? "npm test -- <file>" : null,
          check: run("lint"),
        },
        testPaths: ["**/__tests__/**", "**/*.test.*", "**/*.spec.*", "**/test/**", "**/tests/**"],
      });
    }
    return results.length ? results : null;
  },
};
