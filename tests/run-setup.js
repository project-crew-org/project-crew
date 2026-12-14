#!/usr/bin/env node
// Tests for crew-setup.js: fresh setup, re-run safety, settings merge, adopting a brain, join mode.
"use strict";

require("./lib/needs")("software"); // this suite uses the software crew as its fixture
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync, execFileSync } = require("child_process");

const setup = path.resolve(__dirname, "../skill/scripts/setup/crew-setup.js");
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + detail}`); };
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const write = (root, rel, content) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), content); };
const read = (root, rel) => { try { return fs.readFileSync(path.join(root, rel), "utf8"); } catch (e) { return null; } };

function run(mode, project, spec) {
  const specFile = path.join(tmp("crew-spec-"), "spec.json");
  fs.writeFileSync(specFile, JSON.stringify(spec));
  const r = spawnSync("node", [setup, mode, specFile, "--project", project], { encoding: "utf8" });
  return { code: r.status, out: r.stdout + r.stderr };
}

const baseSpec = {
  projectName: "order-service",
  domain: "Lets customers place and track orders.",
  brainDir: "knowledge",
  codeRepos: [{ path: "order-service", baseBranch: "develop" }],
  roster: [{ name: "tech-lead", template: "tech-lead" }, { name: "java-backend", template: "backend" }, { name: "security", template: "security" }, { name: "qa", template: "qa" }],
  stack: "Java 21, Maven, Spring Boot",
  buildCommand: "mvn -q -DskipTests package", testCommand: "mvn -q test", singleTestCommand: "mvn test -Dtest=<TestClass> -DfailIfNoTests=false",
  standardsFile: "knowledge/current/conventions/coding-standards.md", testConventions: "component tests with Cucumber", protect: "card and personal data in logs",
  team: "| Name | Role |\n|---|---|\n| Sam | engineer |", teamRules: "- Never post PR comments.", overview: "A service.", runCommands: "mvn spring-boot:run", glossary: "AU: authorized user",
  me: { id: "SAM", name: "Sam" },
};

// ---------- fresh project
const fresh = tmp("crew-fresh-");
write(fresh, "order-service/pom.xml", "<project/>");
execFileSync("git", ["-C", path.join(fresh, "order-service"), "init", "-q", "-b", "develop"]);
let r = run("plan", fresh, baseSpec);
check("plan writes nothing", r.code === 0 && !fs.existsSync(path.join(fresh, "knowledge")) && /create/.test(r.out), r.out);
check("the plan ends with the lines to show the person, and leaves out one it has no value for", /Show the person these lines as they are:\n- Writes \d+ new files, only in crew-named places: knowledge\//.test(r.out) && /- The crew: crew-tech-lead, crew-java-backend, crew-security, crew-qa\./.test(r.out) && !/not set yet/.test(r.out.split("Show the person")[1]) && !/The crew will learn from/.test(r.out), r.out.slice(-700));
r = run("apply", fresh, baseSpec);
check("apply succeeds", r.code === 0 && /Start a new session/.test(r.out), r.out);
check("brain created", read(fresh, "knowledge/START-HERE.md") && read(fresh, "knowledge/current/decisions/open-questions-and-decisions.md"), "missing brain files");
check("conventions copied", ["voice.md", "ways-of-working.md", "review-format.md", "write-back.md", "team-charter.md", "team-standards.md"].every((f) => read(fresh, "knowledge/current/conventions/" + f)), "missing conventions");
check("four agents, each named crew-*, in the crew's own agents folder", ["crew-tech-lead", "crew-java-backend", "crew-security", "crew-qa"].every((a) => read(fresh, `.claude/agents/crew/${a}.md`)) && /^name: crew-java-backend$/m.test(read(fresh, ".claude/agents/crew/crew-java-backend.md")) && /^name: crew-qa$/m.test(read(fresh, ".claude/agents/crew/crew-qa.md")), "agents");
check("hooks and tools copied, with the licence they come under", ["hooks/guard.js", "hooks/audit.js", "lib/common.js", "tools/audit-report.js", "VERSION", "LICENSE", "NOTICE"].every((f) => read(fresh, ".claude/crew/" + f)) && /Apache License/.test(read(fresh, ".claude/crew/LICENSE")), "runtime");
const settings = JSON.parse(read(fresh, ".claude/settings.json"));
check("settings.json gets the 9 crew hook events and the session limit of the balanced profile, and nothing else", Object.keys(settings.hooks).length === 9 && Object.keys(settings).join(",") === "hooks,autoCompactWindow" && settings.autoCompactWindow === 200000 && /compact\.js/.test(settings.hooks.PreCompact[0].hooks[0].command), JSON.stringify(Object.keys(settings)));
const guard = JSON.parse(read(fresh, ".claude/crew/guard.json"));
check("guard rules filled for this brain, under each member's own name", guard.agentRules["crew-security"].writeOnly[0] === "knowledge/**" && !guard.agentRules.security, JSON.stringify(guard.agentRules));
const rules = read(fresh, ".claude/rules/crew.md") || "";
check("the crew's rules are their own file, and no CLAUDE.md is created", /^<!-- crew:rules/.test(rules) && /crew-tech-lead, crew-java-backend, crew-security, crew-qa/.test(rules) && !fs.existsSync(path.join(fresh, "CLAUDE.md")), rules.slice(0, 300));
check("personal layer for the person", /Joined the crew/.test(read(fresh, "knowledge/personal/sam/daily.md") || "") && JSON.parse(read(fresh, ".claude/crew/state/me.json")).id === "sam", "personal");
check("no .gitignore at the project root: the crew's own folders carry the ignore lines", !fs.existsSync(path.join(fresh, ".gitignore")) && /^personal\/$/m.test(read(fresh, "knowledge/.gitignore") || "") && /^audit\/$/m.test(read(fresh, ".claude/crew/.gitignore") || "") && /^backups\/$/m.test(read(fresh, ".claude/crew/.gitignore") || ""), `${read(fresh, "knowledge/.gitignore")} | ${read(fresh, ".claude/crew/.gitignore")}`);
const leftovers = (spawnSync("grep", ["-rl", "{{", fresh, "--exclude-dir=.git", "--exclude=*.js"], { encoding: "utf8" }).stdout || "").trim().split("\n").filter(Boolean)
  .filter((f) => !f.endsWith("adr/0000-template.md"));
check("no unfilled {{placeholders}} in written files", leftovers.length === 0, leftovers.join(", "));
const configLeft = (read(fresh, ".claude/agents/crew/crew-java-backend.md").match(/\(\w+ not set yet\)/g) || []);
check("backend agent has every value it needs", configLeft.length === 0, configLeft.join(", "));
const manifest = JSON.parse(read(fresh, ".claude/crew/manifest.json"));
check("the manifest lists what the crew created outside its own folders", manifest.files.includes(".claude/agents/crew/crew-qa.md") && manifest.files.includes(".claude/rules/crew.md") && manifest.files.every((f) => !f.startsWith("knowledge/") && !f.startsWith(".claude/crew/")), JSON.stringify(manifest.files.slice(0, 8)));
check("the manifest lists the folders that were not there before, and what was done to settings.json", manifest.dirs.includes(".claude") && manifest.dirs.includes(".claude/agents/crew") && manifest.settings.createdByCrew === true && manifest.brain.createdByCrew === true, JSON.stringify({ dirs: manifest.dirs, settings: manifest.settings, brain: manifest.brain }));

// ---------- re-run is a no-op
r = run("apply", fresh, baseSpec);
check("re-run changes nothing", r.code === 0 && /Nothing to change/.test(r.out), r.out);

// ---------- people's own files are kept
write(fresh, "knowledge/current/conventions/voice.md", "# Our voice\nMine.\n");
fs.writeFileSync(path.join(fresh, ".claude/crew/guard.json"), JSON.stringify(Object.assign(guard, { enabled: false })));
r = run("apply", fresh, baseSpec);
check("a team's own voice file is kept", read(fresh, "knowledge/current/conventions/voice.md") === "# Our voice\nMine.\n", "voice overwritten");
check("a person's guard edits are kept", JSON.parse(read(fresh, ".claude/crew/guard.json")).enabled === false, "guard overwritten");

// ---------- existing settings and hooks
const withSettings = tmp("crew-settings-");
const originalSettings = JSON.stringify({ model: "opus", hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "my-own-check.sh" }] }] }, permissions: { allow: ["Bash(mvn:*)"], deny: ["Read(./prod.yml)"] } }, null, 2);
write(withSettings, ".claude/settings.json", originalSettings);
r = run("apply", withSettings, baseSpec);
const merged = JSON.parse(read(withSettings, ".claude/settings.json"));
check("other settings kept, and no deny rules added", merged.model === "opus" && merged.permissions.allow[0] === "Bash(mvn:*)" && JSON.stringify(merged.permissions.deny) === '["Read(./prod.yml)"]', JSON.stringify(merged.permissions));
check("the team's own hook kept next to the crew's", merged.hooks.PreToolUse.length === 2 && merged.hooks.PreToolUse[0].hooks[0].command === "my-own-check.sh", JSON.stringify(merged.hooks.PreToolUse));
check("the file as it was is saved in the crew's backups, not next to it", read(withSettings, ".claude/crew/backups/.claude/settings.json.before-crew") === originalSettings && !fs.existsSync(path.join(withSettings, ".claude/settings.json.crew-bak")), "no backup");
r = run("apply", withSettings, baseSpec);
check("re-run doesn't duplicate crew hooks", JSON.parse(read(withSettings, ".claude/settings.json")).hooks.PreToolUse.length === 2, read(withSettings, ".claude/settings.json"));

// ---------- adopt an existing brain
const adopt = tmp("crew-adopt-");
write(adopt, "knowledge/START-HERE.md", "# Start here\n\nOur own read order.\n");
write(adopt, "knowledge/CHANGELOG.md", "# Changelog\n\n## 2026-11-30\n- Old entry.\n");
write(adopt, "knowledge/CURRENT-STATE.md", "# Current state\nOurs.\n");
write(adopt, "CLAUDE.md", "# Order service\n\nNever post PR comments.\n");
write(adopt, ".claude/agents/pr-reviewer.md", "---\nname: pr-reviewer\n---\nours\n");
write(adopt, ".claude/agents/security.md", "---\nname: security\n---\nour own security agent\n");
const adoptSpec = Object.assign({}, baseSpec, { adopt: true });
r = run("apply", adopt, adoptSpec);
check("adopt: existing brain files kept", read(adopt, "knowledge/CURRENT-STATE.md") === "# Current state\nOurs.\n" && /Our own read order/.test(read(adopt, "knowledge/START-HERE.md")), "brain overwritten");
check("adopt: START-HERE gets one crew block", read(adopt, "knowledge/START-HERE.md").split("<!-- crew:begin").length === 2, read(adopt, "knowledge/START-HERE.md"));
check("adopt: CHANGELOG gets one dated entry on top", /^# Changelog\n\n## \d{4}-\d{2}-\d{2}\n- Brain adopted by Project Crew/.test(read(adopt, "knowledge/CHANGELOG.md")) && /Old entry/.test(read(adopt, "knowledge/CHANGELOG.md")), read(adopt, "knowledge/CHANGELOG.md"));
check("adopt: CLAUDE.md is not touched", read(adopt, "CLAUDE.md") === "# Order service\n\nNever post PR comments.\n", read(adopt, "CLAUDE.md"));
check("adopt: missing brain parts added", Boolean(read(adopt, "knowledge/current/conventions/team-charter.md")) && Boolean(read(adopt, "knowledge/current/crew/README.md")), "team charter or crew notes folder missing");
check("adopt: the team's own security agent is kept, and the crew's sits beside it under its own name", read(adopt, ".claude/agents/security.md") === "---\nname: security\n---\nour own security agent\n" && /^name: crew-security$/m.test(read(adopt, ".claude/agents/crew/crew-security.md") || ""), "agent overwritten");
check("adopt: unrelated agents untouched", read(adopt, ".claude/agents/pr-reviewer.md") === "---\nname: pr-reviewer\n---\nours\n", "agent changed");
r = run("apply", adopt, adoptSpec);
check("adopt: re-run adds nothing twice", read(adopt, "knowledge/CHANGELOG.md").split("Brain adopted").length === 2 && /Nothing to change/.test(r.out), r.out);

// ---------- kinds of crew
const freshConfig = JSON.parse(read(fresh, ".claude/crew/config.json"));
check("a software crew: its own commands are added to the project", freshConfig.crewType === "software" && freshConfig.crewCommands.includes("build") && /^name: crew-build$/m.test(read(fresh, ".claude/skills/crew-build/SKILL.md") || "") && /^name: crew-why$/m.test(read(fresh, ".claude/skills/crew-why/SKILL.md") || "") && !fs.existsSync(path.join(fresh, ".claude/skills/crew-setup")), JSON.stringify(freshConfig.crewCommands));
// A second kind of crew, made up for this test: one helper, its own brain layout, one command.
const crews = tmp("crew-types-");
write(crews, "notes/crew.json", JSON.stringify({ id: "notes", name: "Notes", for: "A folder of notes.", roster: [{ name: "helper", template: "helper" }], makers: ["helper"], commands: ["tidy"] }));
write(crews, "notes/templates/agents/helper.md", "---\nname: {{agentName}}\ndescription: Helper for {{projectName}}. Keeps the notes tidy.\ntools: Read, Edit, Write\nmodel: haiku\n---\n<!-- crew:agent v1 helper -->\n\nYou keep the notes of {{projectName}} tidy.\n\n## Before you start\n\nRead `{{brainDir}}/START-HERE.md`.\n\n## Hard rules\n\n- Never delete a note.\n");
write(crews, "notes/templates/brain/START-HERE.md", "# Start here\n\nNotes for {{projectName}}.\n");
write(crews, "notes/templates/brain/CURRENT-STATE.md", "# Current state\n\nNothing yet.\n");
write(crews, "notes/templates/guard.json", JSON.stringify({ enabled: true, agentRules: {}, blockedCommands: [] }));
write(crews, "notes/skills/catalog.json", JSON.stringify({ skills: {} }));
write(crews, "notes/commands/tidy.md", "# /crew-tidy\n\nTidy the notes.\n");
write(crews, "notes/shortcuts/crew-tidy/SKILL.md", "---\nname: crew-tidy\ndescription: \"Tidy the notes.\"\ndisable-model-invocation: true\n---\n\nRead the kit's crews/notes/commands/tidy.md and follow it.\n");
const withType = (mode, project, spec) => {
  const specFile = path.join(project, "..", path.basename(project) + "-spec.json");
  fs.writeFileSync(specFile, JSON.stringify(spec));
  const res = spawnSync("node", [setup, mode, specFile, "--project", project], { encoding: "utf8", env: Object.assign({}, process.env, { CREW_CREWS_DIR: crews }) });
  return { code: res.status, out: res.stdout + res.stderr };
};
const notes = tmp("crew-notes-");
r = withType("apply", notes, { projectName: "my-notes", domain: "Notes.", brainDir: "crew-knowledge", crewType: "notes", me: { name: "Sam" } });
const notesConfig = JSON.parse(read(notes, ".claude/crew/config.json") || "{}");
check("another kind of crew: its own members, with no roster in the spec", r.code === 0 && JSON.stringify(notesConfig.roster) === '["crew-helper"]' && notesConfig.crewType === "notes" && /^name: crew-helper$/m.test(read(notes, ".claude/agents/crew/crew-helper.md") || "") && !fs.existsSync(path.join(notes, ".claude/agents/crew/crew-tech-lead.md")), r.out);
check("another kind of crew: its own brain layout", read(notes, "crew-knowledge/START-HERE.md") === "# Start here\n\nNotes for my-notes.\n" && !fs.existsSync(path.join(notes, "crew-knowledge/current/decisions")), r.out);
check("another kind of crew: its own commands, and none of the software crew's", JSON.stringify(notesConfig.crewCommands) === '["tidy"]' && Boolean(read(notes, ".claude/skills/crew-tidy/SKILL.md")) && !fs.existsSync(path.join(notes, ".claude/skills/crew-build")), r.out);
check("another kind of crew: the guard names the members that may change the folder", JSON.stringify(notesConfig.builders) === '["crew-helper"]', JSON.stringify(notesConfig.builders));
check("another kind of crew: what it doesn't bring comes from the kit (voice, rules, hooks)", Boolean(read(notes, "crew-knowledge/current/conventions/voice.md")) && /^<!-- crew:rules/.test(read(notes, ".claude/rules/crew.md") || "") && Boolean(read(notes, ".claude/crew/hooks/guard.js")), r.out);
r = withType("apply", tmp("crew-unknown-"), { projectName: "x", brainDir: "crew-knowledge", crewType: "gardening", me: { name: "Sam" } });
check("a kind of crew the kit doesn't have is refused, with the kinds it does have", r.code === 1 && /No crew type called "gardening"\. This kit has: notes/.test(r.out), r.out);

// ---------- a person's id is short, and stays the same once they are on the crew
const ids = tmp("crew-ids-");
r = run("apply", ids, Object.assign({}, baseSpec, { me: { id: "priya.shah.42", name: "Priya Shah" } }));
check("an id that is the start of an email becomes the first name", JSON.parse(read(ids, ".claude/crew/state/me.json")).id === "priya" && Boolean(read(ids, "knowledge/personal/priya/daily.md")) && !fs.existsSync(path.join(ids, "knowledge/personal/priya.shah.42")), read(ids, ".claude/crew/state/me.json"));
const named = tmp("crew-named-");
r = run("apply", named, Object.assign({}, baseSpec, { me: { name: "Priya Shah" } }));
check("with only a name, the id is the first name in lower case", JSON.parse(read(named, ".claude/crew/state/me.json")).id === "priya", r.out);
r = run("apply", ids, Object.assign({}, baseSpec, { me: { id: "someone-else", name: "Priya Shah" } }));
check("a person already on the crew keeps the id they have", JSON.parse(read(ids, ".claude/crew/state/me.json")).id === "priya" && !fs.existsSync(path.join(ids, "knowledge/personal/someone")), r.out);

// ---------- a teammate joins
const joinSpec = Object.assign({}, baseSpec, { me: { id: "PRIYA", name: "Priya" } });
r = run("join", fresh, joinSpec);
check("join: only the personal layer is created", r.code === 0 && /knowledge\/personal\/priya\/daily\.md/.test(r.out) && !r.out.split("\n").filter((l) => /^(create|update|merge) /.test(l)).some((l) => /agents|settings|guard|CLAUDE\.md/.test(l)), r.out);
check("join: the first person's layer is untouched", /Joined the crew/.test(read(fresh, "knowledge/personal/sam/daily.md")), "first person's daily changed");
const notSetUp = tmp("crew-none-");
r = run("join", notSetUp, joinSpec);
check("join without a crew says so", r.code === 1 && /No crew here yet/.test(r.out), r.out);

// ---------- cost and speed: one profile sets each member's model and the session limits
const modelOf = (root, name) => ((read(root, `.claude/agents/crew/${name}.md`) || "").match(/^model: (.*)$/m) || [])[1];
check("balanced: each member runs on the model its job was designed for", modelOf(fresh, "crew-tech-lead") === "opus" && modelOf(fresh, "crew-java-backend") === "sonnet" && modelOf(fresh, "crew-qa") === "sonnet", modelOf(fresh, "crew-tech-lead"));
const teamFile = path.join(fresh, ".claude/crew/settings.json");
const setTeam = (change) => { const t = JSON.parse(fs.readFileSync(teamFile, "utf8")); change(t); fs.writeFileSync(teamFile, JSON.stringify(t, null, 2) + "\n"); };
const freshSettings = () => JSON.parse(read(fresh, ".claude/settings.json"));
const freshManifest = () => JSON.parse(read(fresh, ".claude/crew/manifest.json"));
check("the team's settings have the profile, and the manifest records the limit the kit set", JSON.parse(read(fresh, ".claude/crew/settings.json")).models.profile === "balanced" && freshManifest().settings.tuning.autoCompactWindow === 200000, JSON.stringify(freshManifest().settings));
setTeam((t) => { t.models.profile = "economy"; t.models.members = { qa: "haiku" }; });
r = run("apply", fresh, baseSpec);
check("economy: the members that judge and plan move to sonnet, the others stay", modelOf(fresh, "crew-tech-lead") === "sonnet" && modelOf(fresh, "crew-security") === "sonnet" && modelOf(fresh, "crew-java-backend") === "sonnet", r.out);
check("one member's model can be set by name, with or without the crew- prefix", modelOf(fresh, "crew-qa") === "haiku", modelOf(fresh, "crew-qa"));
check("economy: sessions are summarised sooner and command output is shorter", freshSettings().autoCompactWindow === 120000 && freshSettings().bashOutputMaxChars === 20000 && freshManifest().settings.tuning.bashOutputMaxChars === 20000, JSON.stringify(freshSettings()));
// The team sets a limit of its own: from then on it is theirs.
const own = freshSettings(); own.autoCompactWindow = 300000; fs.writeFileSync(path.join(fresh, ".claude/settings.json"), JSON.stringify(own, null, 2) + "\n");
setTeam((t) => { t.models.profile = "quality"; t.models.members = {}; });
r = run("apply", fresh, baseSpec);
check("quality: the members that do the work move to opus", modelOf(fresh, "crew-java-backend") === "opus" && modelOf(fresh, "crew-qa") === "opus" && modelOf(fresh, "crew-tech-lead") === "opus", r.out);
check("quality: the kit takes back the limits it set, and leaves the one the team changed", freshSettings().autoCompactWindow === 300000 && !("bashOutputMaxChars" in freshSettings()) && JSON.stringify(freshManifest().settings.tuning) === "{}", JSON.stringify(freshSettings()));
setTeam((t) => { t.models.profile = "balanced"; t.session.tune = false; });
r = run("apply", fresh, baseSpec);
check("a team can tell the kit to set no session limits at all", freshSettings().autoCompactWindow === 300000 && Object.keys(freshSettings()).sort().join(",") === "autoCompactWindow,hooks" && modelOf(fresh, "crew-java-backend") === "sonnet", JSON.stringify(Object.keys(freshSettings())));
check("the main session has no model line: it keeps the model the person chose", !/^model:/m.test((read(path.join(__dirname, ".."), "skill/crews/software/templates/agents/crew-main.md") || "").split("\n---\n")[0]), "crew-main has a model");
const asked = tmp("crew-profile-");
r = run("apply", asked, Object.assign({}, baseSpec, { profile: "economy" }));
check("a profile chosen at setup is saved for the team and applied", JSON.parse(read(asked, ".claude/crew/settings.json")).models.profile === "economy" && modelOf(asked, "crew-tech-lead") === "sonnet" && JSON.parse(read(asked, ".claude/settings.json")).autoCompactWindow === 120000, r.out);

const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed.`);
process.exit(failed ? 1 : 0);
