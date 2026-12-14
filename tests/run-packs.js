#!/usr/bin/env node
// Tests for stack packs, the generic builder, the team's never-run list and team-owned agents.
"use strict";

require("./lib/needs")("software"); // this suite uses the software crew as its fixture
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const kit = path.resolve(__dirname, "..", "skill");
const detectJs = path.join(kit, "scripts/setup/detect-stack.js");
const setupJs = path.join(kit, "scripts/setup/crew-setup.js");
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + detail}`); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "crew-packs-"));

function project(name, files) {
  const root = path.join(tmp, name);
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), content);
  }
  return root;
}
const detect = (root) => JSON.parse(spawnSync("node", [detectJs, root], { encoding: "utf8" }).stdout);
const names = (d) => d.suggestedRoster.map((r) => r.name);
const builder = (d, n) => d.suggestedRoster.find((r) => r.name === n);

// ---- every pack follows the contract
const packDir = path.join(kit, "crews/software/packs");
for (const file of fs.readdirSync(packDir).filter((f) => f.endsWith(".js"))) {
  const pack = require(path.join(packDir, file));
  const emptyCtx = { root: "/x", byName: () => [], has: () => false, read: () => "", rel: (f) => f, dirOf: (f) => path.dirname(f) };
  check(`pack ${file}: has id, name and detect(), and finds nothing in an empty project`, pack.id === file.replace(/\.js$/, "") && pack.name && typeof pack.detect === "function" && pack.detect(emptyCtx) === null, JSON.stringify(Object.keys(pack)));
}

// ---- an infra-only repo: the infra builder is the crew's builder
let root = project("infra-only", {
  "infra-repo/main.tf": "resource \"x\" \"y\" {}\n",
  "infra-repo/modules/net/main.tf": "resource \"x\" \"z\" {}\n",
});
let d = detect(root);
check("infra-only repo: the whole crew, every name starting with crew-", names(d).join(",") === "crew-main,crew-tech-lead,crew-product,crew-terraform-infra,crew-reviewer,crew-security,crew-qa,crew-devops", names(d));
check("infra-only repo: the infra agent gets the stack rules, and no invented build command", builder(d, "crew-terraform-infra").vars.workRules.some((w) => /Never apply, destroy, import or change state/.test(w)) && !builder(d, "crew-terraform-infra").vars.buildCommand, JSON.stringify(builder(d, "crew-terraform-infra").vars));

// ---- infra code inside an app repo belongs to the app's builder
root = project("app-with-infra", {
  "svc/pom.xml": "<project><artifactId>svc</artifactId></project>",
  "svc/infra/main.tf": "resource \"x\" \"y\" {}\n",
});
d = detect(root);
check("app repo with infra code: no separate infra agent", names(d).join(",") === "crew-main,crew-tech-lead,crew-product,crew-java-backend,crew-reviewer,crew-security,crew-qa,crew-devops", names(d));
check("app repo with infra code: java-backend gets the infra rules", builder(d, "crew-java-backend").vars.workRules.some((w) => /^Terraform: /.test(w)), JSON.stringify(builder(d, "crew-java-backend").vars.workRules));
check("app repo with infra code: Maven is still the main build", d.build.buildCommand === "mvn -q -DskipTests package", JSON.stringify(d.build));
check("app repo with infra code: the infra never-run list still applies", d.blockedCommands.some((b) => b.command === "terraform apply"), JSON.stringify(d.blockedCommands));

// ---- Node: a UI and a backend, and two UIs get distinct names
root = project("node", {
  "web/package.json": JSON.stringify({ dependencies: { react: "18" }, scripts: { build: "vite build", test: "vitest" } }),
  "admin/package.json": JSON.stringify({ dependencies: { react: "18" } }),
  "api/package.json": JSON.stringify({ dependencies: { express: "4" }, scripts: { test: "jest" } }),
});
d = detect(root);
check("Node: two UIs and a backend give frontend-admin, frontend-web and node-backend", ["crew-frontend-admin", "crew-frontend-web", "crew-node-backend"].every((n) => names(d).includes(n)), names(d));

// ---- a stack no pack knows: a builder anyway, marked for the interview
root = project("unknown", { "db/schema.sql": "create table x (id int);\n", "README.md": "# Reports\n" });
d = detect(root);
check("unknown stack: still gets a builder, marked for the interview", d.unknownStack === true && builder(d, "crew-builder") && builder(d, "crew-builder").needsInterview === true, JSON.stringify(d.suggestedRoster));

// ---- Terraform: setup writes the never-run list, and the guard enforces it
root = project("tf", { "infra/main.tf": "resource \"x\" \"y\" {}\n", "infra/variables.tf": "variable \"a\" {}\n" });
d = detect(root);
check("Terraform: terraform-infra agent and a never-run list", names(d).includes("crew-terraform-infra") && d.blockedCommands.some((b) => b.command === "terraform apply"), JSON.stringify(d.blockedCommands));
const spec = { projectName: "tf", domain: "Test infra.", brainDir: "knowledge", adopt: false, crewHome: "workspace", codeRepos: [], roster: d.suggestedRoster, stack: d.stack, blockedCommands: d.blockedCommands, testPaths: d.testPaths, me: { id: "tess", name: "Tess" } };
const specFile = path.join(tmp, "tf-spec.json");
fs.writeFileSync(specFile, JSON.stringify(spec));
let out = spawnSync("node", [setupJs, "apply", specFile, "--project", root], { encoding: "utf8" });
const guardJson = JSON.parse(fs.readFileSync(path.join(root, ".claude/crew/guard.json"), "utf8"));
check("Terraform: guard.json holds the never-run list", guardJson.blockedCommands.some((b) => b.command === "terraform destroy"), out.stdout + out.stderr);
const agentText = fs.readFileSync(path.join(root, ".claude/agents/crew/crew-terraform-infra.md"), "utf8");
check("Terraform: the agent names the never-run commands and the check command", /`terraform apply`/.test(agentText) && /terraform fmt -check/.test(agentText) && !/not set yet\)/.test(agentText.split("## Before you start")[0]), agentText.slice(0, 600));

const guardHook = path.join(root, ".claude/crew/hooks/guard.js");
const bash = (command) => {
  const res = spawnSync("node", [guardHook], { input: JSON.stringify({ hook_event_name: "PreToolUse", session_id: "p1", tool_name: "Bash", tool_input: { command }, cwd: root }), encoding: "utf8", env: Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: root, CREW_SELFTEST: "1" }) });
  const j = (() => { try { return JSON.parse(res.stdout); } catch (e) { return {}; } })();
  return ((j.hookSpecificOutput || {}).permissionDecision) || "allow";
};
check("guard: terraform apply is blocked", bash("terraform apply") === "deny", bash("terraform apply"));
check("guard: flags in between don't get around it", bash("cd infra && terraform -chdir=prod apply -auto-approve") === "deny", "allowed");
check("guard: terraform plan and state list are allowed", bash("terraform plan") === "allow" && bash("terraform state list") === "allow", `${bash("terraform plan")} ${bash("terraform state list")}`);

// ---- a crew member that can't change code is sent to this crew's builder, by name
const reasonFor = (agent, tool, toolInput, configPatch) => {
  const configFile = path.join(root, ".claude/crew/config.json");
  const configBefore = fs.readFileSync(configFile, "utf8");
  if (configPatch) fs.writeFileSync(configFile, JSON.stringify(Object.assign(JSON.parse(configBefore), configPatch)));
  const res = spawnSync("node", [guardHook], { input: JSON.stringify({ hook_event_name: "PreToolUse", session_id: "p1", agent_id: "a1", agent_type: agent, tool_name: tool, tool_input: toolInput, cwd: root }), encoding: "utf8", env: Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: root, CREW_SELFTEST: "1" }) });
  fs.writeFileSync(configFile, configBefore);
  try { return (JSON.parse(res.stdout).hookSpecificOutput || {}).permissionDecisionReason || ""; } catch (e) { return ""; }
};
const codeWrite = { file_path: "infra/main.tf", content: "x" };
check("guard: config records the crew's builders", JSON.stringify(JSON.parse(fs.readFileSync(path.join(root, ".claude/crew/config.json"), "utf8")).builders) === '["crew-terraform-infra"]', fs.readFileSync(path.join(root, ".claude/crew/config.json"), "utf8").slice(0, 400));
check("guard: a blocked write names the crew's builder", /Ask the crew-terraform-infra agent to change code\./.test(reasonFor("crew-security", "Write", codeWrite)), reasonFor("crew-security", "Write", codeWrite));
check("guard: a blocked write says where a throwaway file can go", /For a throwaway file, such as a script to try something out, use knowledge\/scratch\/\./.test(reasonFor("crew-security", "Write", codeWrite)), reasonFor("crew-security", "Write", codeWrite));
check("guard: a blocked shell change names the crew's builder", /Hand this to the crew-terraform-infra agent\./.test(reasonFor("crew-security", "Bash", { command: "rm infra/main.tf" })), reasonFor("crew-security", "Bash", { command: "rm infra/main.tf" }));
check("guard: several builders are all named", /Ask a builder \(frontend, java-backend\) to change code\./.test(reasonFor("crew-security", "Write", codeWrite, { builders: ["frontend", "java-backend"] })), reasonFor("crew-security", "Write", codeWrite, { builders: ["frontend", "java-backend"] }));
check("guard: a crew set up before builders were recorded gets a plain answer", /Ask a builder to change code\./.test(reasonFor("crew-security", "Write", codeWrite, { builders: undefined })), reasonFor("crew-security", "Write", codeWrite, { builders: undefined }));
const securityAgent = fs.readFileSync(path.join(root, ".claude/agents/crew/crew-security.md"), "utf8");
check("the security agent hands fixes to the crew's builder by name", /or the `crew-terraform-infra` agent\./.test(securityAgent) && !/the backend agent/.test(securityAgent), securityAgent.slice(-600));
check("guard: terraform state rm is blocked", bash("terraform state rm aws_s3_bucket.x") === "deny", "allowed");

// ---- the kit owns the agent, the team owns its Team notes
const agentFile = path.join(root, ".claude/agents/crew/crew-terraform-infra.md");
let agentNow = fs.readFileSync(agentFile, "utf8");
check("every agent has a Team notes section", /## Team notes\n\n<!-- crew:team-begin/.test(agentNow) && /<!-- crew:team-end -->/.test(agentNow), agentNow.slice(-800));
agentNow = agentNow.replace("None yet.\n<!-- crew:team-end -->", "- Plans are reviewed by the platform team.\n<!-- crew:team-end -->");
fs.writeFileSync(agentFile, agentNow);
const tplFile = path.join(kit, "crews/software/templates/agents/builder.md");
const tplBefore = fs.readFileSync(tplFile, "utf8");
try {
  fs.writeFileSync(tplFile, tplBefore.replace("## Output", "## Output\n\n- (new kit line)"));
  out = spawnSync("node", [setupJs, "apply", specFile, "--project", root], { encoding: "utf8" });
} finally {
  fs.writeFileSync(tplFile, tplBefore);
}
agentNow = fs.readFileSync(agentFile, "utf8");
check("an upgrade brings the kit's improvements and keeps the Team notes", /new kit line/.test(agentNow) && /Plans are reviewed by the platform team/.test(agentNow) && !fs.existsSync(agentFile + ".crew-bak"), out.stdout);
fs.writeFileSync(agentFile, agentNow.replace("## Output", "## Output\n\n- A rule written in the kit's part by mistake."));
out = spawnSync("node", [setupJs, "apply", specFile, "--project", root], { encoding: "utf8" });
const backupsDir = path.join(root, ".claude/crew/backups/.claude/agents/crew");
const backups = fs.existsSync(backupsDir) ? fs.readdirSync(backupsDir).filter((f) => f.startsWith("crew-terraform-infra.md.")) : [];
check("edits outside Team notes are saved in the crew's backups folder before the refresh, never next to the file", /saved in \.claude\/crew\/backups\//.test(out.stdout) && backups.length === 1 && /by mistake/.test(fs.readFileSync(path.join(backupsDir, backups[0]), "utf8")) && !/by mistake/.test(fs.readFileSync(agentFile, "utf8")) && /platform team/.test(fs.readFileSync(agentFile, "utf8")) && !fs.existsSync(agentFile + ".crew-bak"), out.stdout);
out = spawnSync("node", [setupJs, "apply", specFile, "--project", root], { encoding: "utf8" });
check("a second run changes nothing", /Nothing to change/.test(out.stdout), out.stdout);

// ---- knowledge: a crew brain is used as is; the team's other docs become sources
root = project("docs", {
  "svc/pom.xml": "<project><artifactId>svc</artifactId></project>",
  "docs/adr/0001-use-postgres.md": "# Use Postgres\n",
  "docs/adr/0002-orders-return-201.md": "# Orders return 201\n",
  "docs/runbooks/restart.md": "# Restart the service\n",
  "wiki/onboarding.md": "# Onboarding\n",
  "ARCHITECTURE.md": "# Architecture\n",
  "CHANGELOG.md": "# Changelog\n",
});
d = detect(root);
check("no crew brain yet: a new crew-knowledge folder", d.brain.dir === "crew-knowledge" && d.brain.adopt === false, JSON.stringify(d.brain));
const sourcePaths = d.docSources.map((x) => x.path);
check("the team's docs are found as sources, CHANGELOG left out", ["docs", "wiki", "ARCHITECTURE.md"].every((x) => sourcePaths.includes(x)) && !sourcePaths.includes("CHANGELOG.md"), JSON.stringify(d.docSources));
const docsSource = d.docSources.find((x) => x.path === "docs") || {};
check("a docs folder with ADRs is counted and marked as holding decisions", docsSource.pages === 3 && docsSource.decisions === true && docsSource.titles.includes("Use Postgres"), JSON.stringify(docsSource));
const kspec = { projectName: "docs", domain: "Test.", brainDir: d.brain.dir, adopt: false, crewHome: "workspace", codeRepos: [], roster: d.suggestedRoster, stack: d.stack, sources: d.docSources.filter((x) => x.path !== "wiki").map((x) => Object.assign({ note: x.path === "docs" ? "ADRs and runbooks" : "" }, x)), me: { id: "tess", name: "Tess" } };
const kfile = path.join(tmp, "docs-spec.json");
fs.writeFileSync(kfile, JSON.stringify(kspec));
spawnSync("node", [setupJs, "apply", kfile, "--project", root], { encoding: "utf8" });
const sourcesMd = fs.readFileSync(path.join(root, "crew-knowledge/current/sources.md"), "utf8");
check("setup writes the chosen sources into crew-knowledge, nothing into the team's docs", /\| `docs` \| ADRs and runbooks, decisions \| not yet/.test(sourcesMd) && !/`wiki`/.test(sourcesMd) && fs.readdirSync(path.join(root, "docs")).sort().join(",") === "adr,runbooks", sourcesMd);
root = project("brain-elsewhere", { "team-notes/START-HERE.md": "# Start\n", "team-notes/CURRENT-STATE.md": "# State\n", "docs/guide.md": "# Guide\n" });
d = detect(root);
check("a folder that is already a crew brain is used as it is", d.brain.dir === "team-notes" && d.brain.adopt === true && d.docSources.every((x) => !x.path.startsWith("team-notes")), JSON.stringify(d.brain) + JSON.stringify(d.docSources));

// ---- base branch: the remote's default branch, or the usual names when there is none
const { execFileSync } = require("child_process");
root = project("branches", { "svc/package.json": JSON.stringify({ dependencies: { express: "4" } }) });
const gitIn = (...args) => execFileSync("git", ["-C", path.join(root, "svc"), "-c", "user.email=sam@example.com", "-c", "user.name=Sam", ...args], { stdio: "ignore" });
gitIn("init", "-q", "-b", "main");
gitIn("commit", "-q", "--allow-empty", "-m", "init");
gitIn("branch", "develop");
const baseOf = () => (detect(root).repos.find((r) => r.path === "svc") || {}).baseBranch;
check("base branch: with no remote default, the integration branch", baseOf() === "develop", String(baseOf()));
gitIn("update-ref", "refs/remotes/origin/main", "HEAD");
gitIn("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
check("base branch: the remote's default branch wins", baseOf() === "main", String(baseOf()));

const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed.`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
