#!/usr/bin/env node
// Deterministic secret scan for /crew secure. Prints file, line and type, never the secret itself.
// Usage: node scan-secrets.js [path ...] [--json] [--diff BASE]   (--diff scans only lines added since BASE)
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const RULES = [
  ["private key", /-----BEGIN (RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----/],
  ["AWS access key", /\b(AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ["Slack token", /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/],
  ["JWT", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
  ["credentials in a URL", /\b[a-z][a-z0-9+.-]*:\/\/[^\s:\/@]+:[^\s@\/]{3,}@/i],
  ["password or secret value", /\b(password|passwd|pwd|secret|client[_-]?secret|api[_-]?key|access[_-]?token|auth[_-]?token)\b["']?\s*[:=]\s*["']([^"'\s$#{}<>]{6,})["']?/i],
];
// Values that are clearly not real secrets.
const PLACEHOLDER = /^(changeme|change_me|password|secret|example|dummy|test|xxx+|\*+|<.*>|\$\{.*\}|\{\{.*\}\}|null|none|your[_-].*|todo)$/i;
const SKIP_DIRS = new Set([".git", "node_modules", "target", "build", "dist", ".gradle", ".venv", "personal", "archive", "audit"]);
const SKIP_FILES = /\.(png|jpe?g|gif|ico|pdf|zip|jar|war|class|so|dll|exe|woff2?|ttf|lock)$|package-lock\.json$/i;

function walk(p, out) {
  let st;
  try { st = fs.lstatSync(p); } catch (e) { return out; }
  if (st.isSymbolicLink()) return out;
  if (st.isDirectory()) {
    if (SKIP_DIRS.has(path.basename(p))) return out;
    for (const e of fs.readdirSync(p)) walk(path.join(p, e), out);
  } else if (st.isFile() && st.size < 2_000_000 && !SKIP_FILES.test(p)) {
    out.push(p);
  }
  return out;
}

function scanLine(line) {
  for (const [type, re] of RULES) {
    const m = re.exec(line);
    if (!m) continue;
    if (type === "password or secret value" && (PLACEHOLDER.test(m[2]) || /^(true|false|\d+)$/i.test(m[2]))) continue;
    return type;
  }
  return null;
}

function scanFiles(files, root) {
  const findings = [];
  for (const f of files) {
    let text;
    try { text = fs.readFileSync(f, "utf8"); } catch (e) { continue; }
    text.split("\n").forEach((line, i) => {
      const type = scanLine(line);
      if (type) findings.push({ file: path.relative(root, f), line: i + 1, type, test: /(^|\/)(src\/test|test|tests|__tests__)\//.test(path.relative(root, f)) });
    });
  }
  return findings;
}

function scanDiff(base, root) {
  const diff = execFileSync("git", ["-C", root, "diff", "--unified=0", base], { encoding: "utf8", maxBuffer: 50_000_000 });
  const findings = [];
  let file = null;
  let lineNo = 0;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) { file = line.slice(6); continue; }
    const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)/);
    if (hunk) { lineNo = Number(hunk[1]); continue; }
    if (line.startsWith("+") && !line.startsWith("+++")) {
      const type = scanLine(line.slice(1));
      if (type && file) findings.push({ file, line: lineNo, type, test: /(^|\/)(src\/test|test|tests)\//.test(file) });
      lineNo++;
    }
  }
  return findings;
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const di = args.indexOf("--diff");
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  let findings;
  if (di >= 0) {
    findings = scanDiff(args[di + 1], args.find((a, i) => !a.startsWith("--") && i !== di + 1) || root);
  } else {
    const targets = args.filter((a) => !a.startsWith("--"));
    const files = (targets.length ? targets : [root]).flatMap((t) => walk(path.resolve(t), []));
    findings = scanFiles(files, root);
  }
  if (json) { console.log(JSON.stringify(findings, null, 2)); return; }
  if (!findings.length) { console.log("No secrets found by the pattern scan."); return; }
  for (const f of findings) console.log(`${f.file}:${f.line}  ${f.type}${f.test ? "  (test code)" : ""}`);
  console.log(`\n${findings.length} possible secret${findings.length === 1 ? "" : "s"}. Values are not shown.`);
}

if (require.main === module) main();

module.exports = { scanLine };
