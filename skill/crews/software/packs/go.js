// Go: a go.mod file.
"use strict";

module.exports = {
  id: "go",
  name: "Go",
  detect(ctx) {
    const mods = ctx.byName(/^go\.mod$/);
    if (!mods.length) return null;
    const version = (ctx.read(mods[0]).match(/^go\s+(\S+)/m) || [])[1];
    return {
      stack: `Go${version ? " " + version : ""}`,
      role: "backend",
      agentName: "go-backend",
      path: ctx.rel(ctx.dirOf(mods[0])),
      commands: { build: "go build ./...", test: "go test ./...", singleTest: "go test ./<package> -run <TestName>", check: "go vet ./..." },
      testPaths: ["**/*_test.go", "**/testdata/**"],
    };
  },
};
