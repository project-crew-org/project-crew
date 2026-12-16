#!/usr/bin/env node
// Tests for the deterministic security tools: scan-secrets.js and deps.js.
"use strict";

require("./lib/needs")("software"); // this suite uses the software crew as its fixture
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const tools = path.resolve(__dirname, "../skill/scripts/tools");
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + detail}`); };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "crew-tools-"));
const write = (rel, content) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), content); };
const run = (script, args) => spawnSync("node", [path.join(tools, script), ...args], { encoding: "utf8", env: Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: dir }) }).stdout;

// Fake values only, built at runtime so this file itself holds no secret-looking strings.
const awsKey = "AKIA" + "ABCDEFGHIJKLMNOP";
write("src/main/resources/application-local.yml", `db:\n  url: jdbc:postgresql://svc_user:Sup3rS3cret@db.local/app\n  password: "${"Tr0ub4dor" + "&3x"}"\naws:\n  key: ${awsKey}\n`);
write("src/main/resources/application.yml", "db:\n  password: ${DB_PASSWORD}\n  token: changeme\nfeature: true\n");
write("src/test/resources/fixture.yml", `password: "${"testpass" + "word1"}"\n`);
write("certs/server.pem", "-----BEGIN " + "PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n");

let out = run("scan-secrets.js", ["--json", dir]);
const found = JSON.parse(out);
check("finds the password in local config", found.some((f) => f.file.endsWith("application-local.yml") && f.line === 3 && f.type === "password or secret value"), out);
check("finds credentials inside a URL", found.some((f) => f.type === "credentials in a URL"), out);
check("finds the AWS key", found.some((f) => f.type === "AWS access key"), out);
check("finds the private key", found.some((f) => f.file.endsWith("server.pem")), out);
check("ignores ${ENV} references and placeholders", !found.some((f) => f.file.endsWith("application.yml")), out);
check("marks secrets in test code as test code", found.some((f) => f.file.includes("src/test") && f.test), out);
out = run("scan-secrets.js", [dir]);
check("never prints the secret value", !/Sup3rS3cret|Tr0ub4dor|ABCDEFGHIJKLMNOP/.test(out), out);

write("svc/pom.xml", `<project>\n  <parent>\n    <groupId>net.example.boot</groupId>\n    <artifactId>example-boot-starter-parent</artifactId>\n    <version>4.0.3</version>\n  </parent>\n  <artifactId>order-service</artifactId>\n  <properties><lib.version>1.2.3</lib.version></properties>\n  <dependencies>\n    <dependency><groupId>org.x</groupId><artifactId>lib</artifactId><version>\${lib.version}</version></dependency>\n  </dependencies>\n</project>\n`);
out = run("deps.js", [path.join(dir, "svc")]);
check("reads the parent version with its line", /Parent: net\.example\.boot:example-boot-starter-parent 4\.0\.3 \(pom\.xml:2\)/.test(out), out);
check("lists each declared dependency with its version and line", /- org\.x:lib 1\.2\.3 \(pom\.xml:\d+\)/.test(out), out);
check("says plainly that it has no vulnerability feed", /no vulnerability feed/.test(out), out);
const json = JSON.parse(run("deps.js", [path.join(dir, "svc"), "--json"]));
check("resolves ${property} versions", json.deps.some((d) => d.name === "lib" && d.version === "1.2.3"), JSON.stringify(json.deps));

// ---- daily-log
const { addLine, headingFormat } = require(path.join(tools, "daily-log.js"));
check("a log with MM.DD.YYYY headings keeps that format", headingFormat("## 11.30.2026\n- a\n") === "us", "");
check("a log with YYYY-MM-DD headings keeps that format", headingFormat("## 2026-11-30\n- a\n") === "iso", "");
check("a new log uses YYYY-MM-DD", headingFormat("") === "iso", "");
let day = addLine("# Daily\n\n## 2026-11-30\n- [x] old\n", "Fixed the invite mapping", "2026-12-10");
check("new day gets its own heading", /## 2026-11-30\n- \[x\] old\n\n## 2026-12-10\n- \[x\] Fixed the invite mapping\n$/.test(day.text), day.text);
day = addLine(day.text, "Review PR 640", "2026-12-10", { todo: true });
check("same day adds under the existing heading", (day.text.match(/## 2026-12-10/g) || []).length === 1 && /- \[ \] Review PR 640\n$/.test(day.text), day.text);
day = addLine("## 12.09.2026\n- [x] a", "b", "2026-12-10");
check("MM.DD.YYYY log gets 12.10.2026", /## 12\.10\.2026\n- \[x\] b\n$/.test(day.text), day.text);
write(".claude/crew/config.json", JSON.stringify({ brainDir: "knowledge" }));
write(".claude/crew/state/me.json", JSON.stringify({ id: "sam", name: "Sam" }));
out = spawnSync("node", [path.join(tools, "daily-log.js"), "Paired on the Kafka setup", "--date", "2026-12-10"], { encoding: "utf8", env: Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: dir }) }).stdout;
const logText = fs.readFileSync(path.join(dir, "knowledge/personal/sam/daily.md"), "utf8");
check("the CLI creates the log and adds the line", /Added to knowledge\/personal\/sam\/daily\.md under ## 2026-12-10/.test(out) && /# Daily log: Sam/.test(logText) && /- \[x\] Paired on the Kafka setup/.test(logText), out + logText);

// ---- audit-report
const { short } = require(path.join(tools, "audit-report.js"));
check("audit report shows one short line per command", short("python3 - <<'EOF'\nprint(1)\nEOF") === "python3 - <<'EOF'" && short("x".repeat(200)).length === 80, short("x".repeat(200)));

// ---- kit-update: a newer kit on the remote, what's new, and a safe pull
const gitEnv = Object.assign({}, process.env, { GIT_AUTHOR_NAME: "Sam", GIT_AUTHOR_EMAIL: "sam@example.com", GIT_COMMITTER_NAME: "Sam", GIT_COMMITTER_EMAIL: "sam@example.com" });
const g = (cwd, ...args) => spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnv });
const remote = path.join(dir, "kit-remote.git");
const seed = path.join(dir, "kit-seed");
const kitClone = path.join(dir, "kit");
g(dir, "init", "-q", "--bare", "-b", "develop", remote);
fs.mkdirSync(path.join(seed, "skill"), { recursive: true });
g(seed, "init", "-q", "-b", "develop");
fs.writeFileSync(path.join(seed, "skill/VERSION"), "0.1.0\n");
fs.writeFileSync(path.join(seed, "CHANGELOG.md"), "# Changelog\n\n## 0.1.0\n\n- Crew skills.\n");
g(seed, "add", "-A"); g(seed, "commit", "-q", "-m", "0.1.0"); g(seed, "remote", "add", "origin", remote); g(seed, "push", "-q", "origin", "develop");
g(dir, "clone", "-q", "-b", "develop", remote, kitClone);
fs.writeFileSync(path.join(seed, "skill/VERSION"), "0.2.0\n");
fs.writeFileSync(path.join(seed, "CHANGELOG.md"), "# Changelog\n\n## 0.2.0\n\n- A new update command.\n- Crew knowledge.\n\n## 0.1.0\n\n- Crew skills.\n");
g(seed, "commit", "-q", "-am", "0.2.0"); g(seed, "push", "-q", "origin", "develop");
const proj = path.join(dir, "proj");
fs.mkdirSync(path.join(proj, ".claude/crew"), { recursive: true });
fs.writeFileSync(path.join(proj, ".claude/crew/VERSION"), "0.1.0\n");
const upd = (...args) => spawnSync("node", [path.join(tools, "kit-update.js"), ...args], { encoding: "utf8", env: Object.assign({}, gitEnv, { CREW_KIT_DIR: kitClone }) }).stdout;
out = upd("check", "--project", proj);
check("update check: finds the newer kit and says what's new", /Kit installed: 0\.1\.0/.test(out) && /Latest in the repository: 0\.2\.0/.test(out) && /- A new update command\./.test(out) && !/- Crew skills\./.test(out), out);
check("update check: says the project's crew is behind", /This project's crew: 0\.1\.0/.test(out) && /run \/crew-setup --upgrade/.test(out), out);
fs.writeFileSync(path.join(kitClone, "skill/VERSION"), "0.1.0-local\n");
out = upd("pull");
check("update pull: refuses when the kit has local changes", /Not updated: the kit folder has local changes/.test(out) && fs.readFileSync(path.join(kitClone, "skill/VERSION"), "utf8").includes("local"), out);
g(kitClone, "checkout", "-q", "--", "skill/VERSION");
out = upd("pull");
check("update pull: fast-forwards the kit to the new version", /Kit updated from 0\.1\.0 to 0\.2\.0/.test(out), out);
out = upd("check");
check("update check after the pull: up to date", /The kit is up to date/.test(out), out);
// Changes pushed without a new version number are still found, pulled, and said to need an upgrade.
fs.writeFileSync(path.join(seed, "notes.md"), "A fix between versions.\n");
g(seed, "add", "-A"); g(seed, "commit", "-q", "-m", "a fix"); g(seed, "push", "-q", "origin", "develop");
out = upd("check", "--project", proj);
check("update check: finds newer changes that have no new version number", /Newer changes are available: 1 commit/.test(out) && /run the upgrade here/.test(out), out);
out = upd("pull");
check("update pull: gets them, and says the projects need an upgrade", /Kit updated to the latest changes \(still version 0\.2\.0\)/.test(out) && fs.existsSync(path.join(kitClone, "notes.md")), out);
out = upd("pull");
check("update pull with nothing new: says the kit is up to date", /The kit is up to date \(0\.2\.0\)/.test(out), out);

// ---- crew-list: reads the agent files and says what each member is
const lp = path.join(dir, "list-proj");
fs.mkdirSync(path.join(lp, "svc"), { recursive: true });
fs.writeFileSync(path.join(lp, "svc/pom.xml"), "<project><artifactId>svc</artifactId></project>");
const lspec = path.join(dir, "list-spec.json");
fs.writeFileSync(lspec, JSON.stringify({ projectName: "order-service", domain: "Orders.", brainDir: "crew-knowledge", adopt: false, crewHome: "workspace", codeRepos: [], stack: ["Java 21, Maven"], roster: [{ name: "tech-lead", template: "tech-lead" }, { name: "java-backend", template: "builder", pack: "java-maven", vars: { role: "backend", stack: "Java 21, Maven" } }, { name: "qa", template: "qa" }], me: { id: "sam", name: "Sam" } }));
spawnSync("node", [path.resolve(__dirname, "../skill/scripts/setup/crew-setup.js"), "apply", lspec, "--project", lp], { encoding: "utf8" });
fs.writeFileSync(path.join(lp, "crew-knowledge/current/crew/crew-qa.md"), "# qa notes\n");
const shortList = spawnSync("node", [path.join(tools, "crew-list.js"), "--project", lp], { encoding: "utf8" }).stdout;
check("crew-list: one line per member by default, with what each may change", /^crew-tech-lead {4,}Tech lead, opus\. May change: only crew-knowledge\/\*\*$/m.test(shortList) && /^crew-java-backend  Backend engineer, sonnet\. May change: code in its area$/m.test(shortList) && /^crew-qa {9,}QA engineer, sonnet\. May change: only crew-knowledge\/\*\* and \d+ more$/m.test(shortList) && !/Skills:/.test(shortList) && shortList.trim().split("\n").length <= 9, shortList);
check("crew-list: the short list says how to see more, and who has not studied", /^No study notes yet for crew-tech-lead, crew-java-backend\. Run: \/crew-study crew-tech-lead crew-java-backend$/m.test(shortList) && /^For each member's skills and notes: \/crew-list details$/m.test(shortList), shortList);
const oneMember = spawnSync("node", [path.join(tools, "crew-list.js"), "--member", "qa", "--project", lp], { encoding: "utf8" }).stdout;
check("crew-list: one member by its short name is shown in full", /^crew-qa  QA engineer, sonnet$/m.test(oneMember) && /Skills: crew-team-charter/.test(oneMember) && !/crew-tech-lead  /.test(oneMember), oneMember);
out = spawnSync("node", [path.join(tools, "crew-list.js"), "--details", "--project", lp], { encoding: "utf8" }).stdout;
check("crew-list: names each member with its model and skills", /^crew-tech-lead  Tech lead, opus$/m.test(out) && /^crew-java-backend  Backend engineer, sonnet$/m.test(out) && /Skills: crew-team-charter, crew-standards-general, crew-standards-java/.test(out), out);
check("crew-list: what each may change, and study notes", /crew-qa  QA engineer[\s\S]*?May change: only crew-knowledge\/\*\*/.test(out) && /crew-qa  QA engineer[\s\S]*?Study notes: updated/.test(out) && /crew-tech-lead[\s\S]*?Study notes: not yet/.test(out), out);
const kitV = path.join(dir, "kit-VERSION");
// A version far ahead of any real one, so this check does not depend on the kit's own version.
fs.writeFileSync(kitV, "99.0.0\n");
out = spawnSync("node", [path.join(tools, "crew-list.js"), "--details", "--project", lp], { encoding: "utf8", env: Object.assign({}, process.env, { CREW_KIT_VERSION_FILE: kitV }) }).stdout;
check("crew-list: ends with the study command for members without notes", /^No study notes yet for crew-tech-lead[^\n]*Run: \/crew-study crew-tech-lead/m.test(out) && !/Run: \/crew-study[^\n]*\bcrew-qa\b/.test(out), out);
check("crew-list: says when a newer kit is installed", /A newer kit is installed \(99\.0\.0\)\. Run: \/crew-setup --upgrade/.test(out), out);
out = spawnSync("node", [path.join(tools, "crew-list.js"), "--project", dir], { encoding: "utf8" }).stdout;
check("crew-list outside a crew: says to set it up", /isn't set up here yet/.test(out), out);

// ---- changelog: newest first, today's heading on top, the file's own date format
const CL = require(path.join(tools, "changelog.js"));
let cl = CL.addLine("# Changelog\n\nNewest first.\n\n## 2026-12-10\n- older line\n", "Added order search", "2026-12-11").text;
check("changelog: a new day goes on top, above older days", /## 2026-12-11\n- Added order search\n\n## 2026-12-10\n- older line/.test(cl), cl);
cl = CL.addLine(cl, "Fixed the status code", "2026-12-11").text;
check("changelog: a second line the same day stays under today's heading", /## 2026-12-11\n- Added order search\n- Fixed the status code\n\n## 2026-12-10/.test(cl), cl);
check("changelog: keeps the file's US date format", /^## 12\.11\.2026\n- x$/m.test(CL.addLine("# C\n\n## 12.10.2026\n- old\n", "x", "2026-12-11").text), "format");
const clDir = path.join(dir, "cl-project");
fs.mkdirSync(path.join(clDir, ".claude", "crew"), { recursive: true });
fs.writeFileSync(path.join(clDir, ".claude", "crew", "config.json"), JSON.stringify({ brainDir: "knowledge" }));
out = spawnSync("node", [path.join(tools, "changelog.js"), "Spec approved for order search", "--date", "2026-12-11"], { encoding: "utf8", env: Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: clDir }) });
check("changelog: the command writes the brain's CHANGELOG", /## 2026-12-11\n- Spec approved for order search/.test(fs.readFileSync(path.join(clDir, "knowledge", "CHANGELOG.md"), "utf8")) && /Added to knowledge\/CHANGELOG\.md/.test(out.stdout), out.stdout + out.stderr);

// ---- /crew-coach keeps people matters out of the project
const coachCmd = fs.readFileSync(path.join(kitRoot(), "crews", "software", "commands", "coach.md"), "utf8");
const coachGuide = fs.readFileSync(path.join(kitRoot(), "crews", "software", "coach", "manager-coach.md"), "utf8");
check("coach: no write-back, notes only on request in the personal folder", /No write-back for this command/.test(coachCmd) && /personal\/<id>\/coaching\//.test(coachCmd) && /Save notes only if the person asks/.test(coachCmd), coachCmd.slice(0, 200));
check("coach: the guide has a privacy section and names no source", /^## Privacy/m.test(coachGuide) && !/course|school|study shows|research shows/i.test(coachGuide) && !/[\u2013\u2014]/.test(coachGuide), "guide");
function kitRoot() { return path.resolve(__dirname, "..", "skill"); }

const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed.`);
fs.rmSync(dir, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
