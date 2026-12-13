#!/usr/bin/env node
// Keeps the repo clean: no personal details, local paths, private keys or AI attribution
// in files or commit messages. Run before every commit and push.
//
//   node tests/run-hygiene.js
//   CREW_HYGIENE_PATTERNS=/path/outside/the/repo/words.txt node tests/run-hygiene.js
//
// The optional patterns file holds extra words to refuse (one regex per line, # for comments), for
// example your organisation's hostnames, ID formats and service names. Keep it outside the repo.
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const repo = path.resolve(__dirname, "..");
const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

const RULES = [
  { name: "home or user folder path", re: /\/home\/[a-z][a-z0-9_-]*\/|\/Users\/[A-Za-z][\w.-]*\/|C:\\Users\\/ },
  { name: "email address", re: /\b[\w.+-]+@(?!example\.(com|org|net)\b)[\w-]+(\.[\w-]+)*\.(com|net|org|io|co|uk|edu|gov)\b/i },
  { name: "private key", re: /^\s*-----BEGIN [A-Z ]*PRIVATE KEY-----\s*$/ },
];
// Files: Claude Code is what this kit is for, so only credit lines are refused.
const AI_CREDIT = /co-authored-by|generated with (claude|ai)|\u{1F916}/iu;
// Commit messages: no AI mention at all (the file name CLAUDE.md is fine).
const AI_IN_MESSAGE = /co-authored-by|generated with|\banthropic\b|\bclaude\b(?!\.md)/i;
const SELF = "tests/run-hygiene.js";

function privatePatterns() {
  const file = process.env.CREW_HYGIENE_PATTERNS;
  if (!file) return [];
  const lines = fs.readFileSync(file, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  return lines.map((l) => ({ name: "private word list", re: new RegExp(l, "i") }));
}

function scanText(text, rules) {
  const hits = [];
  text.split("\n").forEach((line, i) => {
    for (const r of rules) if (r.re.test(line)) hits.push({ line: i + 1, rule: r.name, text: line.trim().slice(0, 100) });
  });
  return hits;
}

const rules = RULES.concat(privatePatterns());
const problems = [];

// Every file git would commit: tracked, plus new files that aren't ignored.
const files = git("ls-files", "-co", "--exclude-standard").split("\n").filter(Boolean);
for (const f of files) {
  if (f === SELF || !fs.existsSync(path.join(repo, f))) continue;
  let text;
  try { text = fs.readFileSync(path.join(repo, f), "utf8"); } catch (err) { continue; }
  if (text.includes("\u0000")) continue; // binary
  const extra = [{ name: "AI credit line", re: AI_CREDIT }];
  for (const h of scanText(text, rules.concat(extra))) problems.push(`${f}:${h.line}  [${h.rule}]  ${h.text}`);
}

// Commit messages on this branch (author fields are git's own and not checked).
let log = "";
try { log = git("log", "--format=%H%n%B%n--end--"); } catch (err) { log = ""; }
for (const entry of log.split("--end--\n").filter((e) => e.trim())) {
  const [hash, ...lines] = entry.split("\n");
  for (const h of scanText(lines.join("\n"), rules.concat([{ name: "AI mention", re: AI_IN_MESSAGE }]))) problems.push(`commit ${hash.slice(0, 8)}  [${h.rule}]  ${h.text}`);
}

if (problems.length) {
  console.log(problems.join("\n"));
  console.log(`\nHygiene: ${problems.length} problem${problems.length === 1 ? "" : "s"}. Fix them before committing or pushing.`);
  process.exit(1);
}
const commits = log.split("--end--").length - 1;
console.log(`Hygiene: clean (${files.length} files, ${commits} commit message${commits === 1 ? "" : "s"}${process.env.CREW_HYGIENE_PATTERNS ? ", private word list included" : ""}).`);
