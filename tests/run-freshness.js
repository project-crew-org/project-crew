#!/usr/bin/env node
// Tests for brain freshness: reading the Covers and Verified marks, finding what changed in git since,
// expiry, the session brief, the report tool, and the team's settings file.
"use strict";

require("./lib/needs")("software"); // this suite uses the software crew as its fixture
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync, spawnSync } = require("child_process");

const kit = path.resolve(__dirname, "..", "skill");
const F = require(path.join(kit, "scripts/lib/freshness.js"));
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + detail}`); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "crew-fresh-"));
const write = (root, rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
const git = (dir, args, date) => execFileSync("git", ["-C", dir, ...args], { stdio: "ignore", env: Object.assign({}, process.env, date ? { GIT_AUTHOR_DATE: `${date}T12:00:00`, GIT_COMMITTER_DATE: `${date}T12:00:00` } : {}) });
const commit = (dir, msg, date) => { git(dir, ["add", "-A"]); git(dir, ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", msg], date); };

// ---- parsing the marks
const parsed = F.sectionsOf("# State\n\n## Orders\nCovers: `svc/src/orders/**`, `api/orders.yaml`. Verified: 2026-11-01.\n\nText.\n\n## People\n**Verified:** 2026-10-01\n\n## Plain\nNo marks.\n");
check("reads Covers and Verified on one line", JSON.stringify(parsed[0].covers) === '["svc/src/orders/**","api/orders.yaml"]' && parsed[0].verified === "2026-11-01", JSON.stringify(parsed[0]));
check("reads a bold Verified line with no Covers", parsed[1].verified === "2026-10-01" && parsed[1].covers.length === 0 && parsed[1].marked, JSON.stringify(parsed[1]));
check("a section with no marks is unmarked", !parsed[2].marked && !parsed[2].verified, JSON.stringify(parsed[2]));

const inherit = F.sectionsOf("# Branching\nCovers: `svc/**`. Verified: 2026-11-01.\n\n## Branches\nText.\n\n## Deploys\nVerified: 2026-12-01.\n");
check("a mark under the title covers every section without its own", inherit[0].verified === "2026-11-01" && inherit[0].covers[0] === "svc/**" && inherit[0].inherited && inherit[1].verified === "2026-12-01" && !inherit[1].inherited, JSON.stringify(inherit));

const withRef = F.sectionsOf("## Orders\nCovers: `svc/**`. Verified: 2026-12-11 (develop 5961649).\n");
check("reads what a section was checked against: branch and commit", withRef[0].verified === "2026-12-11" && withRef[0].ref === "develop 5961649", JSON.stringify(withRef[0]));
const verifyCmd = fs.readFileSync(path.join(kit, "crews/software/commands/verify.md"), "utf8");
check("/crew-verify fetches first, writes the commit into the mark, and only applies what was approved", /fetch the base branch/.test(verifyCmd) && /Verified: <today> \(<branch> <commit>\)/.test(verifyCmd) && /Apply\*\* only what was approved/.test(verifyCmd), "verify.md");
check("/crew-verify agents propose only, counts become rules, personal details are flagged, no tables", /Propose only: write nothing, not even the CHANGELOG/.test(verifyCmd) && /exact count that changes with every commit/.test(verifyCmd) && /Personal details found/.test(verifyCmd) && /never as a table/.test(verifyCmd), "verify.md");
check("/crew-verify with no input checks only what changed or expired, and stops in one line when nothing did", /\*\*Nothing:\*\* only the sections the freshness report flags as changed or expired/.test(verifyCmd) && /start no agents\. Show what the script printed, as it is, and stop/.test(verifyCmd) && /\*\*`all`:\*\* also the files that have no mark yet/.test(verifyCmd), "verify.md");
check("/crew-verify shows a short result with one question, and saves the full check in the brain", /in at most 15 lines/.test(verifyCmd) && /Don't list the claims that are true/.test(verifyCmd) && /current\/work\/audit\/<YYYY-MM-DD>-verify\.md/.test(verifyCmd) && /Reply \*\*apply\*\* to make the <k> corrections and mark these <n> files verified today, \*\*choose\*\* to pick file by file, or \*\*not now\*\*/.test(verifyCmd) && (verifyCmd.match(/AskUserQuestion/g) || []).length === 1, "verify.md");
check("/crew-verify reads the short freshness report, not every section", /Don't add `--json`/.test(verifyCmd) && !/freshness\.js --json/.test(verifyCmd), "verify.md");
const routerDoc = fs.readFileSync(path.join(kit, "SKILL.md"), "utf8");
check("every command keeps what it shows short, and says once that the crew is working", /in at most 15 lines unless the command sets another shape/.test(routerDoc) && /Don't post an update each time one finishes/.test(routerDoc), "SKILL.md");
const capped = ["setup", "study", "verify", "review", "build", "prep", "spec", "learn", "remediate"];
const uncapped = capped.filter((c) => !/in at most \d+ lines/.test(fs.readFileSync(c === "setup" ? path.join(kit, "commands/setup.md") : path.join(kit, "crews/software/commands", `${c}.md`), "utf8")));
check("each command that reports a result says how short the result must be", uncapped.length === 0, uncapped.join(", "));
const studyCmd = fs.readFileSync(path.join(kit, "crews/software/commands/study.md"), "utf8");
check("/crew-study saves the full report in the brain and asks once", /Save the full report\*\* to `<brainDir>\/current\/work\/onboarding\/<YYYY-MM-DD>-study\.md`/.test(studyCmd) && /\*\*Ask once\*\*, at the end of the same message, as a numbered list of at most three things/.test(studyCmd) && /Reply with the numbers you want/.test(studyCmd), "study.md");
// Setup is in two parts: the steps every kind shares, and what the software kind adds.
const setupCmd = fs.readFileSync(path.join(kit, "commands/setup.md"), "utf8") + fs.readFileSync(path.join(kit, "crews/software/setup.md"), "utf8");
check("/crew-setup shows the plan as a few plain lines and saves every choice in the brain", /Show the plan in at most 15 lines, as plain lines and never as a table/.test(setupCmd) && /current\/work\/onboarding\/setup-choices\.md/.test(setupCmd), "setup.md");

// ---- a project: the brain at the root, the code in its own repo
const project = path.join(tmp, "workspace");
write(project, ".claude/crew/config.json", JSON.stringify({ brainDir: "knowledge", codeRepos: [{ path: "svc" }] }));
write(project, "knowledge/CURRENT-STATE.md", [
  "# Current state", "",
  "## Orders", "Covers: `svc/src/orders/**`. Verified: 2026-11-01 (main 1a2b3c4).", "Orders are created by POST /orders.", "",
  "## Users", "Covers: `svc/src/users`. Verified: 2026-11-20.", "Users sign in with SSO.", "",
  "## How we work", "Verified: 2026-08-01.", "Standup at 9.", "",
  "## Roadmap", "Q1 plans.", "",
].join("\n"));
write(project, "knowledge/current/meetings/2026-01-01-old.md", "## Old meeting\nVerified: 2020-01-01.\n");
write(project, "knowledge/current/project/overview.md", "# Overview\n\n## Architecture\nCovers: `svc/src/**`. Verified: 2026-12-05.\n");
const svc = path.join(project, "svc");
fs.mkdirSync(svc, { recursive: true });
git(svc, ["init", "-q", "-b", "main"]);
write(svc, "src/orders/Order.java", "class Order {}\n");
write(svc, "src/users/User.java", "class User {}\n");
commit(svc, "start", "2026-10-15");
write(svc, "src/orders/Order.java", "class Order { int id; }\n");
write(svc, "src/orders/OrderApi.java", "class OrderApi {}\n");
commit(svc, "order changes", "2026-11-15");
write(svc, "src/users/User.java", "class User { }\n");
commit(svc, "user change before it was verified", "2026-11-18");

let r = F.report(project, { today: "2026-12-11" });
const sec = (h) => r.sections.find((s) => s.heading === h) || {};
check("finds the files a section covers that changed since it was verified", sec("Orders").status === "drifted" && sec("Orders").changed.sort().join(",") === "svc/src/orders/Order.java,svc/src/orders/OrderApi.java", JSON.stringify(sec("Orders")));
check("a plain folder path covers what is under it, and older changes don't count", sec("Users").status === "fresh" && sec("Users").changed.length === 0, JSON.stringify(sec("Users")));
check("a section past verifyDays (90) is expired", sec("How we work").status === "expired" && sec("How we work").age === 132, JSON.stringify(sec("How we work")));
check("a section with no marks is reported as unmarked", sec("Roadmap").status === "unmarked", JSON.stringify(sec("Roadmap")));
check("reads facts in current/, skips dated records like meetings", sec("Architecture").status === "fresh" && !r.sections.some((s) => s.heading === "Old meeting"), r.sections.map((s) => s.heading).join(","));

let lines = F.briefLines(r);
check("the brief names the changed section first, with the command to check it", /^Freshness: knowledge\/CURRENT-STATE\.md "Orders" \(verified 2026-11-01 against main 1a2b3c4\): 2 files it covers changed since\. Check it with \/crew-verify "Orders"/.test(lines[0] || ""), lines.join("\n"));
check("the brief says when a section expired", lines.some((l) => /"How we work" was last verified 2026-08-01, 132 days ago \(limit 90\)\. Treat it as unconfirmed/.test(l)), lines.join("\n"));

// ---- the team's settings change the limits
write(project, ".claude/crew/settings.json", JSON.stringify({ freshness: { verifyDays: 15, briefLines: 1 } }));
r = F.report(project, { today: "2026-12-11" });
lines = F.briefLines(r);
check("settings: a shorter verifyDays expires more sections", sec("Users").status === "expired", JSON.stringify(sec("Users")));
check("settings: briefLines caps the brief and counts the rest", lines.length === 2 && /^Freshness: 2 more sections to check\. Run \/crew-verify for the list\.$/.test(lines[1]), lines.join("\n"));
fs.unlinkSync(path.join(project, ".claude/crew/settings.json"));

// ---- the session brief, end to end
const brainLoad = path.join(kit, "scripts/hooks/brain-load.js");
const brief = spawnSync("node", [brainLoad], { input: JSON.stringify({ hook_event_name: "SessionStart", source: "startup" }), encoding: "utf8", env: Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: project, CREW_TODAY: "2026-12-11" }) }).stdout;
check("the session brief includes the freshness lines", /Freshness: knowledge\/CURRENT-STATE\.md "Orders"/.test(brief), brief);
const compact = spawnSync("node", [brainLoad, "--rules"], { input: "{}", encoding: "utf8", env: Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: project, CREW_TODAY: "2026-12-11" }) }).stdout;
check("after a compact, only the rules come back (no freshness lines)", !/Freshness:/.test(compact), compact);

// ---- the everyday answer of /crew-verify comes from the script
const briefTool = (dir, today) => spawnSync("node", [path.join(kit, "scripts/tools/freshness.js"), "--brief", "--project", dir], { encoding: "utf8", env: Object.assign({}, process.env, { CREW_TODAY: today }) }).stdout;
const toCheck = briefTool(project, "2026-12-11");
check("the brief report lists the sections to check, one line each", /^\d+ sections? to check:$/m.test(toCheck) && /^- knowledge\/CURRENT-STATE\.md "Orders": \d+ files? it covers changed since /m.test(toCheck) && toCheck.trim().split("\n").length <= 10, toCheck);
const calm = path.join(tmp, "calm");
write(calm, ".claude/crew/config.json", JSON.stringify({ brainDir: "knowledge" }));
write(calm, "knowledge/CURRENT-STATE.md", "# Current state\n\n## The system\nCovers: `src/**`. Verified: 2026-12-10.\nAn order service.\n");
write(calm, "knowledge/current/conventions/voice.md", "# Voice\n\n## Rules\nShort.\n");
write(calm, "src/a.js", "1;\n");
const allFresh = briefTool(calm, "2026-12-11");
check("the brief report is two lines when nothing changed: all fresh, and how to mark the rest", allFresh.trim() === "Every marked section is fresh (1 section). Nothing to check.\n1 file has no mark yet. To check and mark them: /crew-verify all", allFresh);
const verifySc = fs.readFileSync(path.join(kit, "crews/software/shortcuts/crew-verify/SKILL.md"), "utf8");
check("/crew-verify runs the brief report before the model reads it, and stops there when all is fresh", /^!`node ~\/\.claude\/skills\/crew\/scripts\/tools\/freshness\.js --brief/m.test(verifySc) && /Use no tools and start no agents/.test(verifySc) && /read `~\/\.claude\/skills\/crew\/crews\/software\/commands\/verify\.md` again, even if you read it earlier in this session/.test(verifySc), verifySc);

// ---- an older brain with no marks at all
const old = path.join(tmp, "old");
write(old, ".claude/crew/config.json", JSON.stringify({ brainDir: "knowledge" }));
write(old, "knowledge/CURRENT-STATE.md", "# Current state\n\n## The system\nAn order service.\n");
lines = F.briefLines(F.report(old, { today: "2026-12-11" }));
check("an unmarked brain gets one line saying to run /crew-verify once", lines.length === 1 && /don't say what code they cover or when they were checked yet\. Run \/crew-verify once/.test(lines[0]), lines.join("\n"));
check("no crew here: no report, no lines, no crash", F.report(path.join(tmp, "nothing")) === null && F.briefLines(null).length === 0, "crash");

// ---- the report tool
const tool = spawnSync("node", [path.join(kit, "scripts/tools/freshness.js"), "--project", project], { encoding: "utf8", env: Object.assign({}, process.env, { CREW_TODAY: "2026-12-11" }) }).stdout;
check("the report tool lists what to check, changed first, with the files", /^Brain freshness \(knowledge\/, 2026-12-11, verify every 90 days\): 1 drifted, 1 expired, 1 unmarked, 2 fresh/.test(tool) && /DRIFTED  knowledge\/CURRENT-STATE\.md:3 "Orders"[\s\S]*Changed since: svc\/src\/orders\//.test(tool) && !/FRESH/.test(tool) && /^UNMARKED  knowledge\/CURRENT-STATE\.md: 1 section with no Covers or Verified line$/m.test(tool), tool);

// ---- setup creates the settings once, and upgrades only add new keys
const setupJs = path.join(kit, "scripts/setup/crew-setup.js");
const proj = path.join(tmp, "setup-proj");
fs.mkdirSync(proj, { recursive: true });
const spec = path.join(tmp, "spec.json");
fs.writeFileSync(spec, JSON.stringify({ projectName: "order-service", domain: "Orders.", brainDir: "knowledge", adopt: false, crewHome: "workspace", codeRepos: [], stack: ["Java 21, Maven"], roster: ["tech-lead", "qa"], me: { id: "sam", name: "Sam" } }));
spawnSync("node", [setupJs, "apply", spec, "--project", proj], { encoding: "utf8" });
const settingsFile = path.join(proj, ".claude/crew/settings.json");
const made = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
check("setup creates settings.json with the defaults", made.freshness.verifyDays === 90 && made.brief.staleDays === 7 && /A person changes them/.test(made.notes), JSON.stringify(made));
fs.writeFileSync(settingsFile, JSON.stringify({ freshness: { verifyDays: 30 } }, null, 2));
const out = spawnSync("node", [setupJs, "apply", spec, "--project", proj], { encoding: "utf8" }).stdout;
const after = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
check("upgrade keeps the team's values and adds only what is missing", after.freshness.verifyDays === 30 && after.freshness.briefLines === 3 && after.brief.staleDays === 7 && /adds new settings: guard, freshness\.briefLines, freshness\.minChangedFiles, brief/.test(out), out + JSON.stringify(after));
const again = spawnSync("node", [setupJs, "apply", spec, "--project", proj], { encoding: "utf8" }).stdout;
check("running setup again changes nothing", /Nothing to change/.test(again), again);
const tpl = fs.readFileSync(path.join(proj, "knowledge/CURRENT-STATE.md"), "utf8");
check("a new brain marks every section with a Verified date", (tpl.match(/^Verified: \d{4}-\d{2}-\d{2}\.$/gm) || []).length === 4, tpl);

const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed.`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
