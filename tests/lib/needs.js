// Some suites use one kind of crew as their fixture. In a copy of the kit without that kind they have
// nothing to test, so they say so and pass. tests/run-crews.js still checks every kind the copy has.
"use strict";
const fs = require("fs");
const path = require("path");

module.exports = function needs(kind) {
  if (fs.existsSync(path.join(__dirname, "..", "..", "skill", "crews", kind, "crew.json"))) return;
  console.log(`Skipped: this copy of the kit has no ${kind} crew.`);
  process.exit(0);
};
