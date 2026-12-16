#!/usr/bin/env node
// Tests for crew skills: the catalog, each skill's shape and scenarios, how setup attaches skills by role
// and stack, kit-owned refreshes with Team notes kept, the crew's notes, and the upgrade notice.
"use strict";

require("./lib/needs")("software"); // this suite uses the software crew as its fixture
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const kit = path.resolve(__dirname, "..", "skill");
const skillsDir = path.join(kit, "crews/software/skills");
const setupJs = path.join(kit, "scripts/setup/crew-setup.js");
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + detail}`); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "crew-skills-"));
const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return null; } };

// ---- the catalog and every skill in it
const catalog = JSON.parse(read(path.join(skillsDir, "catalog.json"))).skills;
const ROLES = ["*", "crew-main", "tech-lead", "product", "builder", "reviewer", "security", "qa", "devops"];
const PACKS = fs.readdirSync(path.join(kit, "crews/software/packs")).filter((f) => f.endsWith(".js")).map((f) => f.replace(/\.js$/, ""));
for (const [name, entry] of Object.entries(catalog)) {
  const text = read(path.join(skillsDir, name, "SKILL.md")) || "";
  const fm = (text.match(/^---\n([\s\S]*?)\n---\n/) || [])[1] || "";
  const desc = ((fm.match(/^description:\s*(.+)$/m) || [])[1] || "").trim();
  const loads = Object.entries(entry.roles || {});
  check(`${name}: SKILL.md exists and its name matches the folder`, new RegExp(`^name: ${name}$`, "m").test(fm), fm.slice(0, 80));
  check(`${name}: description says what and when, under 400 characters`, desc.length > 40 && desc.length <= 400 && /\bUse (for|when|before|whenever|on)\b/.test(desc), `${desc.length}: ${desc}`);
  check(`${name}: roles and loads are valid`, loads.length > 0 && loads.every(([r, l]) => ROLES.includes(r) && ["preload", "on-demand"].includes(l)), JSON.stringify(entry.roles));
  if (entry.packs) check(`${name}: packs exist`, entry.packs.every((p) => PACKS.includes(p)), JSON.stringify(entry.packs));
  const cap = entry.playbook ? 170 : 120;
  if (loads.some(([, l]) => l === "preload")) check(`${name}: short enough to preload (at most ${cap} lines)`, text.split("\n").length <= cap, text.split("\n").length);
  if (entry.playbook) check(`${name}: a role's playbook is always loaded for that role`, loads.some(([, l]) => l === "preload"), JSON.stringify(entry.roles));
  check(`${name}: no em or en dashes`, !/[–—]/.test(text), "dash found");
  const evals = read(path.join(skillsDir, name, "evals.md")) || "";
  check(`${name}: at least 3 scenarios in evals.md`, (evals.match(/^\d+\.\s+\*\*/gm) || []).length >= 3, evals.slice(0, 80));
}
for (const dir of fs.readdirSync(skillsDir).filter((d) => fs.statSync(path.join(skillsDir, d)).isDirectory())) {
  check(`${dir}: listed in the catalog`, Boolean(catalog[dir]), "a skill folder the catalog doesn't name");
}

// ---- a Java project: who gets what
function project(name, roster, skillsOverride) {
  const root = path.join(tmp, name);
  fs.mkdirSync(path.join(root, "svc"), { recursive: true });
  fs.writeFileSync(path.join(root, "svc/pom.xml"), "<project><artifactId>svc</artifactId></project>");
  const spec = { projectName: "order-service", domain: "Takes and tracks orders.", brainDir: "knowledge", adopt: false, crewHome: "workspace", codeRepos: [], stack: ["Java 21, Maven"], roster, me: { id: "sam", name: "Sam" } };
  const specFile = path.join(tmp, `${name}-spec.json`);
  fs.writeFileSync(specFile, JSON.stringify(spec));
  const env = Object.assign({}, process.env, skillsOverride ? { CREW_SKILLS_DIR: skillsOverride } : {});
  return { root, apply: () => spawnSync("node", [setupJs, "apply", specFile, "--project", root], { encoding: "utf8", env }) };
}
const JAVA_CREW = [{ name: "tech-lead", template: "tech-lead" }, { name: "java-backend", template: "builder", pack: "java-maven", vars: { role: "backend", stack: "Java 21, Maven", workPath: "svc" } }, { name: "security", template: "security" }, { name: "qa", template: "qa" }];
const fmOf = (file) => ((read(file) || "").match(/^---\n([\s\S]*?)\n---\n/) || [])[1] || "";
const preloads = (file) => (fmOf(file).match(/^  - (\S+)$/gm) || []).map((l) => l.trim().slice(2));
const hasSkillTool = (file) => /^tools:.*\bSkill\b/m.test(fmOf(file));

let p = project("java", JAVA_CREW);
let out = p.apply();
const agent = (n) => path.join(p.root, ".claude/agents/crew", `crew-${n}.md`);
check("tech-lead preloads team charter, leadership, decision framing and its playbook", ["crew-team-charter", "crew-leadership", "crew-decision-framing", "crew-lead-playbook"].every((s) => preloads(agent("tech-lead")).includes(s)), preloads(agent("tech-lead")) + out.stderr);
check("tech-lead loads the standards on demand, with the Skill tool", hasSkillTool(agent("tech-lead")) && /`crew-standards-java` \(load it with the Skill tool/.test(read(agent("tech-lead"))), fmOf(agent("tech-lead")));
check("the Java builder preloads general and Java standards", ["crew-team-charter", "crew-standards-general", "crew-standards-java"].every((s) => preloads(agent("java-backend")).includes(s)), preloads(agent("java-backend")));
check("qa preloads the charter and general standards, Java on demand", ["crew-team-charter", "crew-standards-general"].every((s) => preloads(agent("qa")).includes(s)) && !preloads(agent("qa")).includes("crew-standards-java") && hasSkillTool(agent("qa")), preloads(agent("qa")));
check("builders read the team's standards, which win", /the team's standards: `knowledge\/current\/conventions\/team-standards\.md`\. Team standards win/.test(read(agent("java-backend"))), (read(agent("java-backend")) || "").slice(0, 1200));
check("every agent reads its own project notes", ["tech-lead", "java-backend", "security", "qa"].every((n) => new RegExp(`knowledge/current/crew/crew-${n}\\.md`).test(read(agent(n)))), "notes line missing");
const skillText = read(path.join(p.root, ".claude/skills/crew-standards-java/SKILL.md")) || "";
check("skills are copied with the brain path filled in, scenarios stay in the kit", /`knowledge\/current\/conventions\/team-standards\.md`/.test(skillText) && !/\{\{/.test(skillText) && !fs.existsSync(path.join(p.root, ".claude/skills/crew-standards-java/evals.md")), skillText.slice(0, 300));
check("the brain has the team charter, team standards and the crew notes folder", ["knowledge/current/conventions/team-charter.md", "knowledge/current/conventions/team-standards.md", "knowledge/current/crew/README.md"].every((f) => fs.existsSync(path.join(p.root, f))), "missing");

// ---- the members that judge or shape others' work: product, reviewer, devops
const FULL_CREW = [{ name: "tech-lead", template: "tech-lead" }, { name: "product", template: "product" }, JAVA_CREW[1], { name: "reviewer", template: "reviewer" }, { name: "security", template: "security" }, { name: "qa", template: "qa" }, { name: "devops", template: "devops" }];
const full = project("full", FULL_CREW);
out = full.apply();
const fa = (n) => path.join(full.root, ".claude/agents/crew", `crew-${n}.md`);
check("product preloads spec writing, decision framing on demand", preloads(fa("product")).includes("crew-spec-writing") && /`crew-decision-framing` \(load it with the Skill tool/.test(read(fa("product"))), preloads(fa("product")) + out.stderr);
check("reviewer preloads code review and the general and Java standards", ["crew-code-review", "crew-standards-general", "crew-standards-java"].every((s) => preloads(fa("reviewer")).includes(s)), preloads(fa("reviewer")));
check("reviewer has no Edit tool and reads the team's standards", !/^tools:.*\bEdit\b/m.test(fmOf(fa("reviewer"))) && /team-standards\.md`\. Team standards win/.test(read(fa("reviewer"))), fmOf(fa("reviewer")));
check("devops preloads the devops skill and runs on sonnet", preloads(fa("devops")).includes("crew-devops") && /^model: sonnet$/m.test(fmOf(fa("devops"))), fmOf(fa("devops")));
check("product and reviewer run on opus", ["product", "reviewer"].every((n) => /^model: opus$/m.test(fmOf(fa(n)))), "model");
const fullGuard = JSON.parse(read(path.join(full.root, ".claude/crew/guard.json")));
check("the guard limits product and reviewer to the brain, devops to pipeline and config", JSON.stringify(fullGuard.agentRules["crew-product"].writeOnly) === '["knowledge/**"]' && JSON.stringify(fullGuard.agentRules["crew-reviewer"].writeOnly) === '["knowledge/**"]' && fullGuard.agentRules["crew-devops"].writeOnly.includes("Jenkinsfile*") && !fullGuard.agentRules["crew-java-backend"], JSON.stringify(fullGuard.agentRules));
const guardJs = fs.readFileSync(path.join(kit, "scripts/hooks/guard.js"), "utf8");
const kitDeploy = JSON.parse(read(path.join(kit, "crews/software/templates/guard.json"))).deployCommands;
check("the guard's built-in deploy list matches the template", guardJs.includes(`deployCommands: [${kitDeploy.map((c) => JSON.stringify(c)).join(", ")}]`), "lists differ");

// ---- crew-main: the main session, with its skills written into its own file
const main = project("main", [{ name: "crew-main", template: "crew-main" }].concat(FULL_CREW));
out = main.apply();
const mainFile = path.join(main.root, ".claude/agents/crew/crew-main.md");
const mainText = read(mainFile) || "";
check("crew-main has its always-loaded skills written in, not a skills list", /## Your skills/.test(mainText) && ["crew-team-charter", "crew-main-playbook", "crew-leadership", "crew-decision-framing", "crew-standards-general", "crew-standards-java"].every((s) => mainText.includes(`<!-- skill: ${s} -->`)) && !/^skills:/m.test(fmOf(mainFile)), fmOf(mainFile) + out.stderr);
check("crew-main's skill text is filled in and its headings sit under Your skills", /### Working as the main session/.test(mainText) && /#### Every answer/.test(mainText) && !/\{\{/.test(mainText), mainText.slice(0, 400));
check("crew-main's own playbook comes first among its skills", mainText.indexOf("<!-- skill: crew-main-playbook -->") < mainText.indexOf("<!-- skill: crew-team-charter -->"), "order");
check("crew-main keeps every tool and the session's model (no tools or model line)", !/^tools:/m.test(fmOf(mainFile)) && !/^model:/m.test(fmOf(mainFile)), fmOf(mainFile));
check("crew-main loads the building skill on demand when it writes code", /`crew-building` \(load it with the Skill tool/.test(mainText), "no building skill");
check("crew-main keeps its Team notes and its hard rules last", /## Team notes/.test(mainText) && mainText.lastIndexOf("## Hard rules") > mainText.lastIndexOf("## Your skills"), "order");
const mainSettings = JSON.parse(read(path.join(main.root, ".claude/settings.json")));
const mainConfig = JSON.parse(read(path.join(main.root, ".claude/crew/config.json")));
check("sessions start as crew-main, and the config knows it", mainSettings.agent === "crew-main" && mainConfig.mainAgent === "crew-main", JSON.stringify({ agent: mainSettings.agent, mainAgent: mainConfig.mainAgent }));
check("crew-main has no write limits in the guard: it's the person working", !JSON.parse(read(path.join(main.root, ".claude/crew/guard.json"))).agentRules["crew-main"], "rule found");
const mainList = spawnSync("node", [path.join(kit, "scripts/tools/crew-list.js"), "--details", "--project", main.root], { encoding: "utf8" }).stdout;
check("the crew list describes the main agent as your session, with its built-in skills and no write limits", /^crew-main  Main session, your session's model$/m.test(mainList) && /^  Skills \(written into its instructions\): .*crew-main-playbook/m.test(mainList) && /^  Skills \(written into its instructions\): .*crew-team-charter/m.test(mainList) && /^  May change: anything you ask it to: it is your own session$/m.test(mainList) && (mainList.match(/^crew-\S+  /gm) || []).length === 8, mainList.slice(0, 600));
const own = project("own-agent", [{ name: "crew-main", template: "crew-main" }].concat(JAVA_CREW));
fs.mkdirSync(path.join(own.root, ".claude"), { recursive: true });
fs.writeFileSync(path.join(own.root, ".claude/settings.json"), JSON.stringify({ agent: "our-lead" }));
own.apply();
check("a team that starts sessions as its own agent keeps it", JSON.parse(read(path.join(own.root, ".claude/settings.json"))).agent === "our-lead", read(path.join(own.root, ".claude/settings.json")));

const offSpecRoot = project("main-off", [{ name: "crew-main", template: "crew-main" }].concat(JAVA_CREW));
const offSpec = path.join(tmp, "main-off-spec.json");
fs.writeFileSync(offSpec, JSON.stringify(Object.assign(JSON.parse(read(offSpec)), { mainAgent: false })));
offSpecRoot.apply();
check("a team that turns crew-main off: no session agent, the agent file still there", !JSON.parse(read(path.join(offSpecRoot.root, ".claude/settings.json"))).agent && fs.existsSync(path.join(offSpecRoot.root, ".claude/agents/crew/crew-main.md")), read(path.join(offSpecRoot.root, ".claude/settings.json")));
const commonJs = path.join(kit, "scripts/lib/common.js");
const agentAs = (payload) => spawnSync("node", ["-e", `process.stdout.write(require(${JSON.stringify(commonJs)}).agentOf(${JSON.stringify(payload)}))`], { encoding: "utf8", env: Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: main.root }) }).stdout;
check("hooks see the main session as main, even when it runs as crew-main", agentAs({ agent_type: "crew-main" }) === "main" && agentAs({ agent_type: "qa", agent_id: "a1" }) === "qa" && agentAs({}) === "main", [agentAs({ agent_type: "crew-main" }), agentAs({ agent_type: "qa", agent_id: "a1" })].join(","));
const auditJs = path.join(main.root, ".claude/crew/hooks/audit.js");
spawnSync("node", [auditJs], { input: JSON.stringify({ hook_event_name: "SubagentStop", agent_type: "crew-main", agent_id: "h1", session_id: "s1" }), encoding: "utf8", env: Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: main.root }) });
const auditDir = path.join(main.root, ".claude/crew/audit");
const logged = fs.existsSync(auditDir) ? fs.readdirSync(auditDir).map((f) => read(path.join(auditDir, f))).join("") : "";
check("the main session's background helpers don't show up as crew runs in the audit", !/crew-main/.test(logged), logged.slice(0, 300));

// ---- MCP servers: helper members, and what crew-main leaves out
const TRACKER = "tracker-mcp-server", WIKI = "wiki-mcp-server";
const mcpP = project("mcp", [{ name: "crew-main", template: "crew-main" }].concat(JAVA_CREW));
const mcpSpecFile = path.join(tmp, "mcp-spec.json");
// The project declares three servers. The spec also names one from the person's own account, which must be left out.
fs.writeFileSync(path.join(mcpP.root, ".mcp.json"), JSON.stringify({ mcpServers: { [TRACKER]: {}, notes: {}, [WIKI]: {} } }));
fs.writeFileSync(mcpSpecFile, JSON.stringify(Object.assign(JSON.parse(read(mcpSpecFile)), { mcp: { [TRACKER]: "member", notes: "main", [WIKI]: "off", "my-own-mail": "member" } })));
out = mcpP.apply();
const mcpWritten = () => [".claude/crew/settings.json", ".claude/crew/config.json", ".claude/agents/crew/crew-main.md"].map((f) => read(path.join(mcpP.root, f)) || "").join("");
check("a server from the person's own account is left out of the shared crew", !fs.existsSync(path.join(mcpP.root, ".claude/agents/crew/crew-mcp-my-own-mail.md")) && !/my-own-mail/.test(mcpWritten()), mcpWritten().match(/.{0,60}my-own-mail.{0,60}/) + out.stderr);
const trackerFile = path.join(mcpP.root, ".claude/agents/crew/crew-mcp-tracker.md");
const mainOf = () => fmOf(path.join(mcpP.root, ".claude/agents/crew/crew-main.md"));
check("a helper member per MCP server: its whole server, Haiku, no skills, read only", new RegExp(`^tools: mcp__${TRACKER}$`, "m").test(fmOf(trackerFile)) && /^model: haiku$/m.test(fmOf(trackerFile)) && !/^skills:/m.test(fmOf(trackerFile)) && /Read only\./.test(read(trackerFile) || ""), (fmOf(trackerFile) || "missing") + out.stderr);
check("crew-main leaves out the member and off servers and the rarely used built-ins, keeps the rest", new RegExp(`disallowedTools: .*Monitor.*mcp__${TRACKER}, mcp__${WIKI}`).test(mainOf()) && !/notes/.test(mainOf()), mainOf());
let mcpSettings = JSON.parse(read(path.join(mcpP.root, ".claude/crew/settings.json")));
check("the MCP answers are saved in the team's settings", mcpSettings.mcp.servers[TRACKER].use === "member" && mcpSettings.mcp.servers[WIKI].use === "off" && mcpSettings.mcp.model === "haiku", JSON.stringify(mcpSettings.mcp));
mcpSettings.mcp.servers[TRACKER] = { use: "off", writes: false };
mcpSettings.crewMain.fullTools = true;
fs.writeFileSync(path.join(mcpP.root, ".claude/crew/settings.json"), JSON.stringify(mcpSettings, null, 2));
out = mcpP.apply();
check("a server switched off in settings: its member is removed on the next setup", !fs.existsSync(trackerFile) && /removed: its MCP server is no longer a helper member/.test(out.stdout), out.stdout);
check("fullTools: crew-main keeps every built-in, still leaves out unused servers", !/Monitor/.test(mainOf()) && new RegExp(`mcp__${TRACKER}`).test(mainOf()), mainOf());
mcpSettings.mcp.servers[TRACKER] = { use: "member", writes: true };
fs.writeFileSync(path.join(mcpP.root, ".claude/crew/settings.json"), JSON.stringify(mcpSettings, null, 2));
mcpP.apply();
check("writes turned on for a server: its member may make simple updates, the guard asks", /Can also make simple updates; the guard asks a person before each one\./.test(read(trackerFile) || ""), read(trackerFile));
const chosen = project("mcp-chosen", [{ name: "crew-main", template: "crew-main" }].concat(JAVA_CREW));
const chosenSpecFile = path.join(tmp, "mcp-chosen-spec.json");
fs.writeFileSync(chosenSpecFile, JSON.stringify(Object.assign(JSON.parse(read(chosenSpecFile)), { mcp: { "team-wiki": "member" }, mcpChosen: ["team-wiki"] })));
chosen.apply();
check("a server the person chose by name is included, even without a .mcp.json", fs.existsSync(path.join(chosen.root, ".claude/agents/crew/crew-mcp-team-wiki.md")), "member missing");
const setupMd = read(path.join(kit, "commands/setup.md"));
const softwareSetupMd = read(path.join(kit, "crews/software/setup.md"));
check("an upgrade gives undecided MCP servers the default, and never changes decided ones", /MCP servers the team hasn't decided on yet/.test(setupMd.slice(setupMd.indexOf("**Upgrade**"))) && /Servers already in `settings.json` are never changed/.test(setupMd), "setup.md upgrade");
check("the guard knows crew agent and skill files", JSON.stringify(JSON.parse(read(path.join(kit, "crews/software/templates/guard.json"))).crewDefinitionPaths) === '[".claude/agents/**",".claude/skills/**",".claude/rules/crew*.md"]', "template");

// ---- the guard's built-in defaults and its template say the same thing
const guardTemplate = JSON.parse(read(path.join(kit, "crews/software/templates/guard.json")));
const guardDefaults = require(path.join(kit, "scripts/hooks/guard.js")).DEFAULT_GUARD;
for (const key of ["enabled", "protectedBranches", "secretPaths", "secretAllow", "selfProtectedPaths", "crewDefinitionPaths", "blockedCommands", "deployCommands", "mcp"]) {
  check(`guard defaults match the template: ${key}`, JSON.stringify(guardDefaults[key]) === JSON.stringify(guardTemplate[key]), `guard.js has ${JSON.stringify(guardDefaults[key])}, the template has ${JSON.stringify(guardTemplate[key])}`);
}
const guardKnownKeys = new Set(Object.keys(guardDefaults).concat(["notes"]));
check("every setting in the guard template is one the guard reads", Object.keys(guardTemplate).every((k) => guardKnownKeys.has(k)), Object.keys(guardTemplate).filter((k) => !guardKnownKeys.has(k)).join(", "));

// ---- defaults first: setup asks only to apply, and the team changes choices in settings.json
const setupDoc = setupMd + softwareSetupMd;
check("setup asks nothing but Apply, unless --ask or it cannot tell what the folder is for", (setupDoc.match(/AskUserQuestion/g) || []).length === 2 && /What is this folder for\?/.test(setupDoc) && /Get the approval without a question dialog/.test(setupDoc) && /"Reply \*\*apply\*\* to set this up, or tell me what to change\."/.test(setupDoc) && /Run no more tools in this turn/.test(setupDoc) && /\*\*With `--ask`\*\*/.test(setupDoc) && /An upgrade asks nothing but the final "Apply\?"/.test(setupDoc), "setup.md");
check("every default says where the team changes it", /\| Choice \| Default \| The team changes it in \|/.test(setupDoc) && /crew\.members/.test(setupDoc) && /mcp\.servers/.test(setupDoc), "setup.md table");
const off = project("off", FULL_CREW);
off.apply();
const offSettings = path.join(off.root, ".claude/crew/settings.json");
const offS = JSON.parse(read(offSettings));
offS.crew.members = { "crew-devops": false, "crew-product": false };
fs.writeFileSync(offSettings, JSON.stringify(offS, null, 2));
const productFile = path.join(off.root, ".claude/agents/crew/crew-product.md");
const savedNotes = () => { const d = path.join(off.root, ".claude/crew/backups/.claude/agents/crew"); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.startsWith("crew-product.md.")).map((f) => read(path.join(d, f))).join("") : ""; };
fs.writeFileSync(productFile, read(productFile).replace("None yet.", "Specs go to the PO on Fridays."));
out = off.apply();
check("a member switched off in settings is removed, and its Team notes kept in the crew's backups", !fs.existsSync(path.join(off.root, ".claude/agents/crew/crew-devops.md")) && !fs.existsSync(productFile) && /Specs go to the PO on Fridays/.test(savedNotes()) && !fs.existsSync(productFile + ".crew-bak") && /switched off in settings\.json \(crew\.members\)/.test(out.stdout), out.stdout);
out = off.apply();
check("a member switched off stays off on the next upgrade", !fs.existsSync(path.join(off.root, ".claude/agents/crew/crew-devops.md")) && /Nothing to change/.test(out.stdout), out.stdout);
const offConfig = JSON.parse(read(path.join(off.root, ".claude/crew/config.json")));
check("the crew list no longer names a switched-off member", !offConfig.roster.includes("crew-devops") && offConfig.roster.includes("crew-reviewer"), JSON.stringify(offConfig.roster));

// ---- an older crew gains the new members: their limits are added, the team's rules kept
const older = project("older", JAVA_CREW);
older.apply();
const olderGuardFile = path.join(older.root, ".claude/crew/guard.json");
const g = JSON.parse(read(olderGuardFile));
for (const n of ["crew-product", "crew-reviewer", "crew-devops"]) delete g.agentRules[n];
g.agentRules["crew-qa"].writeOnly.push("**/e2e/**");
g.blockedCommands = [{ command: "make release", why: "Team rule." }];
fs.writeFileSync(olderGuardFile, JSON.stringify(g, null, 2));
const olderSpec = path.join(tmp, "older-spec.json");
const os2 = JSON.parse(read(olderSpec));
os2.roster = FULL_CREW;
fs.writeFileSync(olderSpec, JSON.stringify(os2));
out = older.apply();
const g2 = JSON.parse(read(olderGuardFile));
check("upgrade adds write limits for new members and says so", ["crew-product", "crew-reviewer", "crew-devops"].every((n) => g2.agentRules[n]) && /adds write limits for crew-product, crew-reviewer, crew-devops/.test(out.stdout), out.stdout + out.stderr);
check("upgrade keeps the team's own guard rules", g2.agentRules["crew-qa"].writeOnly.includes("**/e2e/**") && g2.blockedCommands[0].command === "make release", JSON.stringify(g2));

// ---- a Python project gets no Java standards
const py = project("python", [{ name: "tech-lead", template: "tech-lead" }, { name: "python-backend", template: "builder", pack: "python", vars: { role: "backend", stack: "Python" } }, { name: "qa", template: "qa" }]);
py.apply();
check("no Java standards on a Python crew", !fs.existsSync(path.join(py.root, ".claude/skills/crew-standards-java")) && !/crew-standards-java/.test(read(path.join(py.root, ".claude/agents/crew/crew-tech-lead.md"))), "Java standards attached");

// ---- an older spec without packs: the stack line decides
const old = project("legacy", [{ name: "tech-lead", template: "tech-lead" }, { name: "java-backend", template: "backend" }, { name: "qa", template: "qa" }]);
old.apply();
check("an older crew (backend template, no pack) still gets Java standards", preloads(path.join(old.root, ".claude/agents/crew/crew-java-backend.md")).includes("crew-standards-java"), preloads(path.join(old.root, ".claude/agents/crew/crew-java-backend.md")));

// ---- the kit owns skills: they refresh; team edits are saved first
const skillFile = path.join(p.root, ".claude/skills/crew-decision-framing/SKILL.md");
fs.appendFileSync(skillFile, "\n- A team rule written in the skill by mistake.\n");
const altSkills = path.join(tmp, "alt-skills");
fs.cpSync(skillsDir, altSkills, { recursive: true });
fs.appendFileSync(path.join(altSkills, "crew-decision-framing/SKILL.md"), "\n(new kit line)\n");
const pAlt = project("java", JAVA_CREW, altSkills);
out = pAlt.apply();
const skillBackups = path.join(p.root, ".claude/crew/backups/.claude/skills/crew-decision-framing");
const savedSkill = fs.existsSync(skillBackups) ? fs.readdirSync(skillBackups).map((f) => read(path.join(skillBackups, f))).join("") : "";
check("an upgrade refreshes a crew skill and saves the team's edit in the crew's backups", /new kit line/.test(read(skillFile)) && !/by mistake/.test(read(skillFile)) && /by mistake/.test(savedSkill) && !fs.existsSync(skillFile + ".crew-bak"), out.stdout);
out = pAlt.apply();
check("running setup again changes nothing", /Nothing to change/.test(out.stdout), out.stdout);

// ---- a team's own skill with the same name is never overwritten
const mine = project("not-ours", JAVA_CREW);
fs.mkdirSync(path.join(mine.root, ".claude/skills/crew-team-charter"), { recursive: true });
fs.writeFileSync(path.join(mine.root, ".claude/skills/crew-team-charter/SKILL.md"), "---\nname: crew-team-charter\ndescription: The team's own.\n---\n");
mine.apply();
check("a skill the crew didn't write is left alone", /The team's own/.test(read(path.join(mine.root, ".claude/skills/crew-team-charter/SKILL.md"))), "overwritten");

// ---- the session brief says when a newer kit is installed
const brainLoad = path.join(p.root, ".claude/crew/hooks/brain-load.js");
const kitVersion = path.join(tmp, "kit-VERSION");
const brief = (version) => {
  fs.writeFileSync(kitVersion, version + "\n");
  return spawnSync("node", [brainLoad], { input: JSON.stringify({ hook_event_name: "SessionStart", source: "startup", session_id: "u1" }), encoding: "utf8", env: Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: p.root, CREW_KIT_VERSION_FILE: kitVersion }) }).stdout;
};
const here = read(path.join(p.root, ".claude/crew/VERSION")).trim();
// A version far ahead of any real one, so this check does not depend on the kit's own version.
check("newer kit installed: the brief says to upgrade", /A newer Project Crew is installed \(99\.0\.0; this project has/.test(brief("99.0.0")), brief("99.0.0"));
check("same kit: no upgrade notice", !/newer Project Crew/.test(brief(here)), brief(here));

// ---- the crew's skills stay out of the / menu; every command has its own shortcut
for (const name of Object.keys(catalog)) {
  const fm = ((read(path.join(skillsDir, name, "SKILL.md")) || "").match(/^---\n([\s\S]*?)\n---\n/) || [])[1] || "";
  check(`${name}: hidden from the / menu (agents still load it)`, /^user-invocable: false$/m.test(fm), fm);
}
const router = read(path.join(kit, "SKILL.md"));
const listed = ((router.match(/follow it exactly:\n\s*(.+)\n/) || [])[1] || "").match(/`([a-z]+)`/g).map((x) => x.replace(/`/g, ""));
const shortcutsDir = path.join(kit, "shortcuts");
const sharedShortcuts = fs.readdirSync(shortcutsDir).sort();
// The software crew's own commands: their shortcuts live with the crew type and are copied into a project by setup.
const softwareCrew = JSON.parse(read(path.join(kit, "crews/software/crew.json")));
const softwareShortcutsDir = path.join(kit, "crews/software/shortcuts");
const softwareShortcuts = fs.readdirSync(softwareShortcutsDir).sort();
const dirOf = (sc) => (sharedShortcuts.includes(sc) ? shortcutsDir : softwareShortcutsDir);
const shortcuts = sharedShortcuts.concat(softwareShortcuts);
check("the /crew hint doesn't list commands that can go out of date", !/setup\|standup/.test(router.match(/^argument-hint:.*$/m)[0]), router.match(/^argument-hint:.*$/m)[0]);
check("one shortcut per command every crew shares, no extras", JSON.stringify(sharedShortcuts) === JSON.stringify(listed.map((c) => `crew-${c}`).sort()) && listed.length === 7, `${sharedShortcuts} vs ${listed}`);
check("the software crew has one shortcut per command of its own, no extras", JSON.stringify(softwareShortcuts) === JSON.stringify(softwareCrew.commands.map((c) => `crew-${c}`).sort()) && softwareCrew.commands.length === 13, `${softwareShortcuts} vs ${softwareCrew.commands}`);
check("the router sends a crew's own commands through the project's config", /`crewCommands` lists the commands that kind has/.test(router) && /KIT\/crews\/<crewType>\/commands\/<command>\.md/.test(router), "SKILL.md");
for (const sc of shortcuts) {
  const text = read(path.join(dirOf(sc), sc, "SKILL.md")) || "";
  const fm = (text.match(/^---\n([\s\S]*?)\n---\n/) || [])[1] || "";
  const cmd = sc.replace(/^crew-/, "");
  check(`${sc}: no angle brackets in the description (the menu escapes them)`, !/[<>]/.test(((fm.match(/^description: (.*)$/m) || [])[1]) || ""), fm);
  check(`${sc}: user-only, quoted description, runs commands/${cmd}.md`, new RegExp(`^name: ${sc}$`, "m").test(fm) && /^description: ".+"$/m.test(fm) && /^disable-model-invocation: true$/m.test(fm) && text.includes(`commands/${cmd}.md`) && fs.existsSync(path.join(kit, sharedShortcuts.includes(sc) ? "commands" : "crews/software/commands", `${cmd}.md`)), fm);
}
// ---- models per command: the person's own session never changes model
const forked = [];
for (const sc of shortcuts) {
  const text = read(path.join(dirOf(sc), sc, "SKILL.md")) || "";
  const fm = (text.match(/^---\n([\s\S]*?)\n---\n/) || [])[1] || "";
  const fork = /^context: fork$/m.test(fm);
  if (fork) forked.push(sc);
  check(`${sc}: a model is set only for a forked command (switching the session's model loses its cache)`, !/^model:/m.test(fm) || fork, fm);
  if (fork) {
    const doc = read(path.join(kit, sharedShortcuts.includes(sc) ? "commands" : "crews/software/commands", `${sc.replace(/^crew-/, "")}.md`)) || "";
    check(`${sc}: forked, so its command asks no questions and starts no crew agents`, !/AskUserQuestion|Agent tool|Agent calls|\bHand (it|the|this|all)\b/.test(doc) && /^model: haiku$/m.test(fm), doc.slice(0, 200));
  }
}
check("help, guard and audit run forked on Haiku", ["crew-help", "crew-guard", "crew-audit"].every((s) => forked.includes(s)), forked);
const listSc = read(path.join(shortcutsDir, "crew-list", "SKILL.md"));
const bang = (listSc.match(/^!`node (\S+)/m) || [])[1] || "";
check("/crew-list runs its script before the model reads it, from the installed kit", bang === "~/.claude/skills/crew/scripts/tools/crew-list.js" && fs.existsSync(path.join(kit, "scripts/tools/crew-list.js")) && /^allowed-tools: Bash\(node:\*\)$/m.test(listSc), listSc);

const home = path.join(tmp, "home");
fs.mkdirSync(path.join(home, ".claude"), { recursive: true });
const inst = spawnSync("bash", [path.join(kit, "..", "install.sh")], { encoding: "utf8", env: Object.assign({}, process.env, { HOME: home, CLAUDE_CONFIG_DIR: "" }) });
const linked = (() => { try { return fs.readdirSync(path.join(home, ".claude", "skills")).sort(); } catch (e) { return []; } })();
check("install links the kit and the commands every crew shares, and no crew's own commands", linked.includes("crew") && sharedShortcuts.every((sc) => linked.includes(sc)) && !softwareShortcuts.some((sc) => linked.includes(sc)) && linked.length === 8, inst.stdout + inst.stderr + linked);
// An older install linked every command. A link to a command that now comes with the project's crew is cleared.
fs.symlinkSync(path.join(kit, "shortcuts", "crew-build"), path.join(home, ".claude", "skills", "crew-build"));
fs.mkdirSync(path.join(home, ".claude", "skills", "crew-mine"));
spawnSync("bash", [path.join(kit, "..", "install.sh")], { encoding: "utf8", env: Object.assign({}, process.env, { HOME: home, CLAUDE_CONFIG_DIR: "" }) });
const after = fs.readdirSync(path.join(home, ".claude", "skills")).sort();
check("install clears a stale link from an older install, and leaves the person's own crew- folder alone", !after.includes("crew-build") && after.includes("crew-mine") && after.includes("crew-list"), after);
fs.rmdirSync(path.join(home, ".claude", "skills", "crew-mine"));
spawnSync("bash", [path.join(kit, "..", "install.sh"), "--uninstall"], { encoding: "utf8", env: Object.assign({}, process.env, { HOME: home, CLAUDE_CONFIG_DIR: "" }) });
check("uninstall removes them all", fs.readdirSync(path.join(home, ".claude", "skills")).length === 0, fs.readdirSync(path.join(home, ".claude", "skills")));

const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed.`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
