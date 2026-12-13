// How fresh the brain is. Each section of a brain file can say what it covers and when a person last checked it:
//
//   ## Orders
//   Covers: `order-service/src/main/java/com/acme/orders/**`, `api/orders.yaml`. Verified: 2026-12-11 (develop 5961649).
//
// The part in brackets says what the facts were checked against: the branch and commit.
//
// For every marked section this finds the files it covers that changed in git since that date, and whether the
// section is past the team's verifyDays. It reads files and runs `git log`; it changes nothing and never throws.
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const C = require("./common");

// Brain folders that hold facts about now. Dated records (meetings, work, personal) don't go stale the same way.
const SKIP_DIRS = new Set(["work", "meetings", "personal", "archive", "scratch"]);
const MARK = /^(?:\*\*|_)?(Covers|Verified)(?:\*\*|_)?:/i;

function brainFiles(project, brainDir) {
  const root = path.join(project, brainDir);
  const out = [];
  if (fs.existsSync(path.join(root, "CURRENT-STATE.md"))) out.push(path.join(brainDir, "CURRENT-STATE.md"));
  const walk = (dir, rel) => {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const e of entries) {
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name), path.join(rel, e.name)); }
      else if (e.name.endsWith(".md") && e.name !== "README.md") out.push(path.join(rel, e.name));
    }
  };
  walk(path.join(root, "current"), path.join(brainDir, "current"));
  return out;
}

// The sections of one file: { heading, line, covers: [globs], verified: "YYYY-MM-DD" | null, marked }.
// A mark above the first section (under the file's title) covers the whole file: sections without their own inherit it.
function sectionsOf(text) {
  const out = [];
  const file = { covers: [], verified: null, ref: null, marked: false };
  let cur = file;
  (text || "").split("\n").forEach((line, i) => {
    const h = line.match(/^##\s+(.+?)\s*$/);
    if (h) { cur = { heading: h[1], line: i + 1, covers: [], verified: null, marked: false }; out.push(cur); return; }
    if (!MARK.test(line.trim())) return;
    cur.marked = true;
    const covers = line.match(/Covers[*_:\s]*(.*?)(?:Verified|$)/i);
    if (covers) cur.covers.push(...(covers[1].match(/`([^`]+)`/g) || []).map((g) => g.replace(/`/g, "")));
    const v = line.match(/Verified[*_:\s]*(\d{4}-\d{2}-\d{2})(?:\s*\(([^)]+)\))?/i);
    if (v) { cur.verified = v[1]; cur.ref = v[2] ? v[2].trim() : null; }
  });
  for (const s of out) {
    if (s.marked || !file.marked) continue;
    Object.assign(s, { covers: file.covers.slice(), verified: file.verified, ref: file.ref || null, marked: true, inherited: true });
  }
  return out;
}

// The git repos a covered path can live in: the project itself and each code repo under it.
function reposOf(project, cfg) {
  const repos = [];
  const isRepo = (dir) => { try { return fs.existsSync(path.join(dir, ".git")); } catch (e) { return false; } };
  for (const r of cfg.codeRepos || []) {
    const rel = typeof r === "string" ? r : r.path;
    if (rel && isRepo(path.join(project, rel))) repos.push(rel.replace(/\/+$/, ""));
  }
  if (isRepo(project)) repos.push("");
  return repos.sort((a, b) => b.length - a.length); // the deepest repo wins
}

// Files changed in a repo since a date, relative to the project root. One git call per repo and date.
function changedSince(project, repo, since, cache) {
  const key = `${repo}@${since}`;
  if (cache.has(key)) return cache.get(key);
  let files = [];
  try {
    const out = execFileSync("git", ["-C", path.join(project, repo), "log", `--since=${since}T23:59:59`, "--name-only", "--pretty=format:"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 });
    files = [...new Set(out.split("\n").filter(Boolean))].map((f) => (repo ? `${repo}/${f}` : f));
  } catch (e) { files = []; }
  cache.set(key, files);
  return files;
}

function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 86400000);
}

// Every section of every brain file, with what changed since it was verified and its status:
// "drifted" (covered files changed), "expired" (past verifyDays), "unmarked" (no Covers or Verified line), or "fresh".
function report(project, opts = {}) {
  const cfg = C.loadConfig(project);
  if (!cfg.brainDir) return null;
  const settings = C.loadSettings(project).freshness;
  const todayIso = opts.today || process.env.CREW_TODAY || C.today();
  const repos = reposOf(project, cfg);
  const cache = new Map();
  const sections = [];
  for (const file of brainFiles(project, cfg.brainDir)) {
    let text = "";
    try { text = fs.readFileSync(path.join(project, file), "utf8"); } catch (e) { continue; }
    for (const s of sectionsOf(text)) {
      const item = { file, heading: s.heading, line: s.line, covers: s.covers, verified: s.verified, ref: s.ref || null, age: null, changed: [], status: "unmarked" };
      if (s.verified) {
        item.age = daysBetween(s.verified, todayIso);
        for (const glob of s.covers) {
          const repo = repos.find((r) => r === "" || glob === r || glob.startsWith(r + "/"));
          if (repo === undefined) continue;
          const re = C.globToRegex(glob);
          const bare = glob.replace(/\/+$/, "");
          // A plain folder path covers everything under it.
          const covered = (f) => re.test(f) || (!/[*?]/.test(glob) && f.startsWith(bare + "/"));
          for (const f of changedSince(project, repo, s.verified, cache)) if (covered(f) && !item.changed.includes(f)) item.changed.push(f);
        }
        item.status = item.changed.length >= settings.minChangedFiles ? "drifted" : item.age > settings.verifyDays ? "expired" : "fresh";
      }
      sections.push(item);
    }
  }
  return { brainDir: cfg.brainDir, today: todayIso, settings, sections };
}

// The few lines the session brief shows. Nothing when everything is fresh.
function briefLines(r) {
  if (!r || !r.sections.length) return [];
  const { settings } = r;
  const drifted = r.sections.filter((s) => s.status === "drifted").sort((a, b) => b.changed.length - a.changed.length);
  const expired = r.sections.filter((s) => s.status === "expired").sort((a, b) => b.age - a.age);
  const marked = r.sections.filter((s) => s.status !== "unmarked");
  const lines = [];
  for (const s of drifted) lines.push(`Freshness: ${s.file} "${s.heading}" (verified ${s.verified}${s.ref ? ` against ${s.ref}` : ""}): ${s.changed.length} file${s.changed.length === 1 ? "" : "s"} it covers changed since. Check it with /crew-verify "${s.heading}" before relying on it.`);
  for (const s of expired) lines.push(`Freshness: ${s.file} "${s.heading}" was last verified ${s.verified}, ${s.age} days ago (limit ${settings.verifyDays}). Treat it as unconfirmed until /crew-verify checks it.`);
  const shown = lines.slice(0, settings.briefLines);
  if (lines.length > shown.length) shown.push(`Freshness: ${lines.length - shown.length} more section${lines.length - shown.length === 1 ? "" : "s"} to check. Run /crew-verify for the list.`);
  if (!marked.length) shown.push("Freshness: the brain's sections don't say what code they cover or when they were checked yet. Run /crew-verify once to mark them.");
  return shown;
}

module.exports = { report, briefLines, sectionsOf, brainFiles, reposOf };
