#!/usr/bin/env node
// Dependency list for /crew secure and /crew remediate. Reads Maven, Gradle and npm manifests and prints every
// declared dependency with its version and the file and line that declares it. Works offline: no vulnerability feed.
// Usage: node deps.js [root] [--json]
"use strict";

const fs = require("fs");
const path = require("path");

const SKIP_DIRS = new Set([".git", "node_modules", "target", "build", "dist", "archive", "personal", "scratch", ".claude"]);

function find(dir, names, depth = 6, out = []) {
  if (depth < 0) return out;
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory() && !SKIP_DIRS.has(e.name)) find(full, names, depth - 1, out);
    else if (e.isFile() && names.test(e.name)) out.push(full);
  }
  return out;
}

function mavenDeps(file) {
  const pom = fs.readFileSync(file, "utf8");
  const props = {};
  for (const m of pom.matchAll(/<([\w.-]+)>([^<${}]+)<\/\1>/g)) props[m[1]] = m[2].trim();
  const resolve = (v) => (v || "").replace(/\$\{([^}]+)\}/g, (_m, k) => props[k] || `\${${k}}`);
  const deps = [];
  const parent = pom.match(/<parent>[\s\S]*?<groupId>([^<]+)<\/groupId>[\s\S]*?<artifactId>([^<]+)<\/artifactId>[\s\S]*?<version>([^<]+)<\/version>[\s\S]*?<\/parent>/);
  const own = pom.replace(/<parent>[\s\S]*?<\/parent>/, "").match(/<artifactId>([^<]+)<\/artifactId>/);
  if (parent) deps.push({ group: parent[1], name: parent[2], version: resolve(parent[3]), kind: "parent", file, line: lineOf(pom, parent.index), projectArtifact: own ? own[1] : null });
  for (const m of pom.matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)) {
    const body = m[1];
    const g = (body.match(/<groupId>([^<]+)</) || [])[1];
    const a = (body.match(/<artifactId>([^<]+)</) || [])[1];
    const v = (body.match(/<version>([^<]+)</) || [])[1];
    if (a) deps.push({ group: g, name: a, version: v ? resolve(v) : "(managed)", kind: "dependency", file, line: lineOf(pom, m.index) });
  }
  return deps;
}

function npmDeps(file) {
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
  const text = fs.readFileSync(file, "utf8");
  return Object.entries(Object.assign({}, pkg.dependencies, pkg.devDependencies)).map(([name, version]) => ({ group: "npm", name, version, kind: "dependency", file, line: lineOf(text, text.indexOf(`"${name}"`)) }));
}

function gradleDeps(file) {
  const text = fs.readFileSync(file, "utf8");
  const deps = [];
  for (const m of text.matchAll(/['"]([\w.-]+):([\w.-]+):([\w.${}-]+)['"]/g)) deps.push({ group: m[1], name: m[2], version: m[3], kind: "dependency", file, line: lineOf(text, m.index) });
  return deps;
}

function lineOf(text, index) {
  return index < 0 ? 1 : text.slice(0, index).split("\n").length;
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const root = path.resolve(args.find((a) => !a.startsWith("--")) || process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const manifests = find(root, /^(pom\.xml|package\.json|build\.gradle(\.kts)?)$/);
  const deps = manifests.flatMap((f) => {
    try {
      if (f.endsWith("pom.xml")) return mavenDeps(f);
      if (f.endsWith("package.json")) return npmDeps(f);
      return gradleDeps(f);
    } catch (e) { return []; }
  }).map((d) => Object.assign(d, { file: path.relative(root, d.file) }));

  if (json) { console.log(JSON.stringify({ deps }, null, 2)); return; }
  console.log(`${deps.length} declared ${deps.length === 1 ? "dependency" : "dependencies"} in ${manifests.length} manifest${manifests.length === 1 ? "" : "s"}.`);
  for (const p of deps.filter((d) => d.kind === "parent")) console.log(`Parent: ${p.group}:${p.name} ${p.version} (${p.file}:${p.line})`);
  for (const d of deps.filter((x) => x.kind !== "parent")) console.log(`- ${d.group ? d.group + ":" : ""}${d.name} ${d.version} (${d.file}:${d.line})`);
  console.log("\nThis lists what is declared and where. It works offline, so it has no vulnerability feed: check versions against the project's own scanner or the package registry.");
}

if (require.main === module) main();

module.exports = { mavenDeps, npmDeps, gradleDeps };
