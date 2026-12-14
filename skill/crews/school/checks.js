// Checks for the school study crew, run by tests/run-crews.js in a project where this kind was just set up.
// They live here so that removing this folder removes them too.
"use strict";

const fs = require("fs");
const path = require("path");

module.exports = function schoolChecks({ check, read, project, env, spawnSync }) {
  const p = (rel) => path.join(project, rel);
  const config = JSON.parse(read(p(".claude/crew/config.json")) || "{}");
  const main = read(p(".claude/agents/crew/crew-main.md")) || "";

  check("the main session is the tutor: the tutoring skill is written into it", /<!-- skill: crew-tutoring -->/.test(main) && /<!-- skill: crew-study-charter -->/.test(main) && /You are the study partner/.test(main), main.slice(0, 300));
  check("the two members get their own playbook", /^  - crew-study-materials$/m.test(read(p(".claude/agents/crew/crew-materials.md")) || "") && /^  - crew-practice$/m.test(read(p(".claude/agents/crew/crew-examiner.md")) || ""), "skills lists");

  const house = read(p("crew-knowledge/current/conventions/how-we-study.md")) || "";
  check("the house rules are a file a person can change, and they start as chosen: finished work allowed, direct answers", /\*\*Finished work:\*\* allowed\./.test(house) && /\*\*Hints first:\*\* off\./.test(house) && /To change a rule, edit its line/.test(house), house.slice(0, 400));
  check("the crew's rules send every member to the house rules, and set English with other languages on request", /how-we-study\.md` says what kind of help is allowed/.test(read(p(".claude/rules/crew.md")) || "") && /English, unless the student asks for another language/.test(read(p(".claude/rules/crew.md")) || ""), "rules");

  check("the brain is laid out for study, not for code", ["current/calendar.md", "current/mistakes.md", "current/subjects/README.md", "current/materials/README.md", "current/practice/README.md"].every((f) => fs.existsSync(p(`crew-knowledge/${f}`))) && !fs.existsSync(p("crew-knowledge/current/decisions")) && !fs.existsSync(p("crew-knowledge/current/runbooks")), "brain layout");
  check("the reminders made for code are off here", config.writeBack === false && config.voiceLint === false && config.brief.freshness === false, JSON.stringify(config.brief).slice(0, 200));

  // The session brief: study rules, what is coming up, and nothing about comparing notes with code.
  fs.writeFileSync(p("crew-knowledge/current/calendar.md"), "# Calendar\n\n## Coming up\n\n- 2026-12-15 Maths: test on quadratic equations\n- 2026-12-18 History: essay due\n\n## Done\n");
  const brief = spawnSync("node", [p(".claude/crew/hooks/brain-load.js")], { input: JSON.stringify({ hook_event_name: "SessionStart", source: "startup" }), encoding: "utf8", env }).stdout;
  check("a session starts with what is coming up and the study rules", /^Coming up:$/m.test(brief) && /2026-12-15 Maths: test on quadratic equations/.test(brief) && /1\. Use English, unless the student asks for another language/.test(brief) && !/Freshness:/.test(brief) && !/push, commit/.test(brief), brief);

  // The guard: the two members write only in the brain; the wording is not about code.
  const decide = (agent, file) => {
    const res = spawnSync("node", [p(".claude/crew/hooks/guard.js")], { input: JSON.stringify({ hook_event_name: "PreToolUse", session_id: "t", cwd: project, agent_id: "a", agent_type: agent, tool_name: "Write", tool_input: { file_path: file, content: "x" } }), encoding: "utf8", env: Object.assign({}, env, { CREW_SELFTEST: "1" }) });
    try { return JSON.parse(res.stdout).hookSpecificOutput; } catch (e) { return { permissionDecision: "allow", permissionDecisionReason: "" }; }
  };
  const blocked = decide("crew-materials", "essay.md");
  check("a member can't change the student's own files, and is sent to the main session", blocked.permissionDecision === "deny" && /Ask the main session to change other files\./.test(blocked.permissionDecisionReason) && !/change code/.test(blocked.permissionDecisionReason), JSON.stringify(blocked));
  check("a member can write materials and practice in the brain", decide("crew-materials", "crew-knowledge/current/materials/maths/quadratics-summary.md").permissionDecision === "allow" && decide("crew-examiner", "crew-knowledge/current/practice/2026-12-11-maths-quadratics.md").permissionDecision === "allow", "blocked");

  const list = spawnSync("node", [p(".claude/crew/tools/crew-list.js"), "--project", project], { encoding: "utf8", env }).stdout;
  check("the crew list shows three members", (list.match(/^crew-\S+ +\S/gm) || []).length === 3 && /^crew-main +Main session/m.test(list) && !/crew-study/.test(list), list);
};
