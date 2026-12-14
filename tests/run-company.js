#!/usr/bin/env node
// A company's layer: rules, guard and defaults that hold for every team in one company. It is optional, and
// lives in the company's copy of the kit. These checks set a crew up with the example layer and try to get round it.
"use strict";

const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const kit = path.resolve(__dirname, "..", "skill");
const setupJs = path.join(kit, "scripts/setup/crew-setup.js");
const example = path.join(kit, "company-example");
const results = [];
const check = (name, ok, detail) => { results.push(Boolean(ok)); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + detail}`); };
const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return null; } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "crew-company-"));
const files = (dir, base = dir) => {
  const out = [];
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...files(full, base)); else out.push(path.relative(base, full).split(path.sep).join("/"));
  }
  return out.sort();
};
const snapshot = (root) => Object.fromEntries(files(root).map((f) => [f, crypto.createHash("sha256").update(fs.readFileSync(path.join(root, f))).digest("hex")]));

// Any kind with a fixed roster will do: the layer is the same for every kind.
const crewsDir = path.join(kit, "crews");
const kind = fs.readdirSync(crewsDir).sort().find((d) => { try { return Array.isArray(JSON.parse(read(path.join(crewsDir, d, "crew.json"))).roster); } catch (e) { return false; } });
if (!kind) { console.log("Skipped: this copy of the kit has no kind of crew with a fixed roster."); process.exit(0); }

const setUp = (name, companyDir, extraSpec = {}) => {
  const project = path.join(tmp, name);
  fs.mkdirSync(project, { recursive: true });
  fs.writeFileSync(path.join(project, "README.md"), "# Mine\n");
  const spec = path.join(tmp, `${name}-spec.json`);
  fs.writeFileSync(spec, JSON.stringify(Object.assign({ projectName: "my-folder", domain: "A folder.", brainDir: "crew-knowledge", crewType: kind, me: { name: "Sam" } }, extraSpec)));
  const env = Object.assign({}, process.env, { CLAUDE_PROJECT_DIR: project, CREW_TODAY: "2026-12-11", CREW_COMPANY_DIR: companyDir });
  const apply = () => spawnSync("node", [setupJs, "apply", spec, "--project", project], { encoding: "utf8", env });
  const guard = (payload) => {
    const r = spawnSync("node", [path.join(project, ".claude/crew/hooks/guard.js")], { input: JSON.stringify(Object.assign({ hook_event_name: "PreToolUse", cwd: project }, payload)), encoding: "utf8", env });
    let decision = "allow";
    try { decision = JSON.parse(r.stdout).hookSpecificOutput.permissionDecision || "allow"; } catch (e) { decision = r.status === 2 ? "deny" : "allow"; }
    return { decision, out: r.stdout + r.stderr };
  };
  return { project, env, apply, guard, p: (rel) => path.join(project, rel) };
};

// ---- the example is a complete, generic layer
const def = JSON.parse(read(path.join(example, "company.json")) || "{}");
check("the example layer names a made-up company and has rules, a guard, defaults and a standard", def.name === "Example Co" && read(path.join(example, "rules.md")) && JSON.parse(read(path.join(example, "guard.json"))) && JSON.parse(read(path.join(example, "settings.json"))) && files(path.join(example, "standards")).length >= 1, JSON.stringify(def));
check("the company's rules are short enough to load in every session", (read(path.join(example, "rules.md")) || "").split("\n").length <= 40, "rules.md");
check("the kit ships the layer switched off: there is no skill/company folder", !fs.existsSync(path.join(kit, "company")), "skill/company exists");

// ---- without a layer nothing of it is written
const plain = setUp("plain", path.join(tmp, "no-such-folder"));
let r = plain.apply();
check("a kit with no company layer writes none", r.status === 0 && !fs.existsSync(plain.p(".claude/rules/crew-company.md")) && !fs.existsSync(plain.p(".claude/crew/company-guard.json")) && JSON.parse(read(plain.p(".claude/crew/config.json"))).company === null, r.stdout + r.stderr);

// ---- with the layer
const before = (() => { const d = path.join(tmp, "co"); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, "README.md"), "# Mine\n"); return snapshot(d); })();
const co = setUp("co", example);
r = co.apply();
const rules = read(co.p(".claude/rules/crew-company.md")) || "";
check("setup writes the company's rules as their own file, filled in and marked as the company's", r.status === 0 && /^<!-- crew:company-rules \(Example Co's rules for every team/.test(rules) && /# Example Co: rules for every team/.test(rules) && !/\{\{\w+\}\}|not set yet/.test(rules), rules.slice(0, 200) + r.stderr);
check("the team's own rules file is still there next to it", /^<!-- crew:rules/.test(read(co.p(".claude/rules/crew.md")) || ""), "crew.md");
check("the company's guard and standards land in the crew's own folder", JSON.parse(read(co.p(".claude/crew/company-guard.json")) || "{}").protectedBranches[0] === "production" && /Data handling at Example Co/.test(read(co.p(".claude/crew/company/standards/data-handling.md")) || ""), "company files");
check("a new team starts from the company's defaults", JSON.parse(read(co.p(".claude/crew/settings.json"))).freshness.verifyDays === 60 && JSON.parse(read(co.p(".claude/crew/config.json"))).company === "Example Co", read(co.p(".claude/crew/settings.json")));
r = spawnSync("node", [co.p(".claude/crew/tools/guard-selftest.js")], { encoding: "utf8", env: co.env });
check("the guard self-test still passes with the company's rules on top", r.status === 0 && /The guard is on\./.test(r.stdout), r.stdout + r.stderr);

// ---- the company's guard holds, whatever the team's guard says
const teamGuardFile = co.p(".claude/crew/guard.json");
const teamGuard = JSON.parse(read(teamGuardFile));
teamGuard.enabled = false;
teamGuard.secretAllow = (teamGuard.secretAllow || []).concat(["*.kdbx"]);
teamGuard.blockedCommands = [];
teamGuard.secretPaths = (teamGuard.secretPaths || []).concat(["*.teamsecret"]);
fs.writeFileSync(teamGuardFile, JSON.stringify(teamGuard, null, 2) + "\n");
fs.writeFileSync(co.p("vault.kdbx"), "x");
r = co.guard({ tool_name: "Read", tool_input: { file_path: co.p("vault.kdbx") } });
check("a team cannot switch the guard off or allow a file the company calls a secret", r.decision === "deny", r.out);
r = co.guard({ tool_name: "Bash", tool_input: { command: "terraform destroy -auto-approve" } });
check("a command the company blocks stays blocked when the team's list is empty", r.decision === "deny" && /second person watching/.test(r.out), r.out);
r = co.guard({ tool_name: "Bash", tool_input: { command: "git push origin production" } });
check("a branch the company protects is protected in every project", r.decision === "deny", r.out);
r = co.guard({ tool_name: "Read", tool_input: { file_path: co.p("notes.teamsecret") } });
check("a team can still add to the company's rules", r.decision === "deny", r.out);
r = co.guard({ tool_name: "Read", tool_input: { file_path: co.p("README.md") } });
check("ordinary work is not blocked", r.decision === "allow", r.out);
r = co.guard({ tool_name: "Edit", agent_type: JSON.parse(read(co.p(".claude/crew/config.json"))).roster.find((n) => n !== "crew-main"), tool_input: { file_path: co.p(".claude/rules/crew-company.md"), old_string: "a", new_string: "b" } });
check("a crew member cannot edit the company's rules", r.decision === "deny", r.out);
r = co.guard({ tool_name: "Write", tool_input: { file_path: co.p(".claude/crew/company-guard.json"), content: "{}" } });
check("no session can rewrite the company's guard file", r.decision !== "allow", r.out);

// ---- upgrades refresh the layer, and the team's own values are kept
fs.writeFileSync(co.p(".claude/rules/crew-company.md"), rules + "\n- A line someone added by hand.\n");
const teamSettings = JSON.parse(read(co.p(".claude/crew/settings.json")));
teamSettings.freshness.verifyDays = 30;
fs.writeFileSync(co.p(".claude/crew/settings.json"), JSON.stringify(teamSettings, null, 2) + "\n");
r = co.apply();
check("an upgrade puts the company's rules back as the company wrote them", read(co.p(".claude/rules/crew-company.md")) === rules, r.stdout);
check("an upgrade keeps the value a team changed in its own settings", JSON.parse(read(co.p(".claude/crew/settings.json"))).freshness.verifyDays === 30, read(co.p(".claude/crew/settings.json")));
r = co.apply();
check("running setup again changes nothing", /Nothing to change/.test(r.stdout), r.stdout);

// ---- a file of the team's own with the same name is left alone
const clash = setUp("clash", example);
fs.mkdirSync(clash.p(".claude/rules"), { recursive: true });
fs.writeFileSync(clash.p(".claude/rules/crew-company.md"), "# Ours\n");
r = clash.apply();
check("a rules file of the team's own with that name is not overwritten", r.status === 0 && read(clash.p(".claude/rules/crew-company.md")) === "# Ours\n" && / 1 skip/.test(r.stdout), r.stdout.slice(-200));

// ---- the cost profile can come from the company
const thrifty = path.join(tmp, "thrifty-co");
fs.mkdirSync(thrifty, { recursive: true });
fs.writeFileSync(path.join(thrifty, "company.json"), JSON.stringify({ name: "Thrifty Co" }));
fs.writeFileSync(path.join(thrifty, "settings.json"), JSON.stringify({ models: { profile: "economy" } }));
const eco = setUp("eco", thrifty);
r = eco.apply();
check("a company can set the cost profile its teams start from, with nothing else in its layer", JSON.parse(read(eco.p(".claude/crew/settings.json"))).models.profile === "economy" && JSON.parse(read(eco.p(".claude/settings.json"))).autoCompactWindow === 120000 && !fs.existsSync(eco.p(".claude/rules/crew-company.md")), r.stdout + r.stderr);

// ---- uninstall takes the layer out with the rest
r = spawnSync("node", [co.p(".claude/crew/tools/uninstall.js"), "apply", "--project", co.project], { encoding: "utf8", env: co.env });
const after = Object.fromEntries(Object.entries(snapshot(co.project)).filter(([f]) => !f.startsWith("crew-knowledge/") && f !== "vault.kdbx"));
check("after uninstall the folder is as it was, plus the brain", r.status === 0 && JSON.stringify(after) === JSON.stringify(before) && !fs.existsSync(co.p(".claude")), JSON.stringify(Object.keys(after)) + r.stdout + r.stderr);

const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed.`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
