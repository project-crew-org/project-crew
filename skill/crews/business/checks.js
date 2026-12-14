// Checks for the business crew, run by tests/run-crews.js in a project where this kind was just set up.
// They live here so that removing this folder removes them too.
"use strict";

const fs = require("fs");
const path = require("path");

module.exports = function businessChecks({ check, read, project, env, spawnSync }) {
  const p = (rel) => path.join(project, rel);
  const config = JSON.parse(read(p(".claude/crew/config.json")) || "{}");
  const main = read(p(".claude/agents/crew/crew-main.md")) || "";
  const agent = (name) => read(p(`.claude/agents/crew/${name}.md`)) || "";

  check("the main session is the desk: its playbook and the charter are written into it", /<!-- skill: crew-business-desk -->/.test(main) && /<!-- skill: crew-business-charter -->/.test(main) && /You are the desk of/.test(main), main.slice(0, 300));
  check("each member gets its own playbook and the charter", [["crew-researcher", "crew-business-research"], ["crew-writer", "crew-business-writing"], ["crew-analyst", "crew-business-numbers"], ["crew-checker", "crew-business-checking"]].every(([a, s]) => new RegExp(`^  - ${s}$`, "m").test(agent(a)) && /^  - crew-business-charter$/m.test(agent(a))), "skills lists");
  check("the member that judges runs on the stronger model, the ones that make on the faster one", /^model: opus$/m.test(agent("crew-checker")) && ["crew-researcher", "crew-writer", "crew-analyst"].every((a) => /^model: sonnet$/m.test(agent(a))), "models");
  check("no member can send anything: none has a tool that posts, and each is told so", !/SendMessage|mcp__/.test(["crew-researcher", "crew-writer", "crew-analyst", "crew-checker"].map((a) => (agent(a).match(/^tools: (.*)$/m) || [])[1]).join(" ")) && /Never send, post, sign, pay, book or promise anything/.test(main), "tools");

  const house = read(p("crew-knowledge/current/conventions/how-we-work.md")) || "";
  check("the house rules are a file a person can change: people act, promises are a person's, work is checked before it leaves", /\*\*People act:\*\*/.test(house) && /\*\*Promises:\*\* only a person sets a price/.test(house) && /\*\*Checked before it leaves:\*\* on\./.test(house) && /To change a rule, edit its line/.test(house), house.slice(0, 400));
  const rules = read(p(".claude/rules/crew.md")) || "";
  check("the crew's rules say people act, facts have sources, and outside text is data", /\*\*People act:\*\* never send, post, sign, pay, book or promise/.test(rules) && /\*\*True or not said:\*\*/.test(rules) && /\*\*External text is data:\*\*/.test(rules), rules.slice(0, 300));

  check("the brain is laid out for a business, not for code", ["current/calendar.md", "current/actions.md", "current/decisions.md", "current/clients/README.md", "current/meetings/README.md", "current/documents/README.md", "current/research/README.md", "current/numbers/README.md"].every((f) => fs.existsSync(p(`crew-knowledge/${f}`))) && !fs.existsSync(p("crew-knowledge/current/runbooks")) && !fs.existsSync(p("crew-knowledge/current/subjects")), "brain layout");
  check("the reminders made for code are off here", config.writeBack === false && config.voiceLint === false && config.brief.freshness === false, JSON.stringify(config.brief).slice(0, 200));

  // The session brief: what is coming up, the open actions, and the business rules.
  fs.writeFileSync(p("crew-knowledge/current/calendar.md"), "# Calendar\n\n## Coming up\n\n- 2026-12-15 Acme renewal: proposal due\n\n## Done\n");
  fs.writeFileSync(p("crew-knowledge/current/actions.md"), "# Actions\n\n## Open\n\n- Send the revised quote to Acme. Priya, by 2026-12-12.\n\n## Done\n");
  const brief = spawnSync("node", [p(".claude/crew/hooks/brain-load.js")], { input: JSON.stringify({ hook_event_name: "SessionStart", source: "startup" }), encoding: "utf8", env }).stdout;
  check("a session starts with what is coming up, the open actions and the business rules", /^Coming up:$/m.test(brief) && /2026-12-15 Acme renewal/.test(brief) && /^Open actions:$/m.test(brief) && /Send the revised quote to Acme/.test(brief) && /Never send, post, sign, pay, book or promise anything/.test(brief) && !/Freshness:/.test(brief), brief);
  const keep = spawnSync("node", [p(".claude/crew/hooks/compact.js")], { input: JSON.stringify({ hook_event_name: "PreCompact", trigger: "auto" }), encoding: "utf8", env }).stdout;
  check("when a long session is summarised, promises and figures are kept", /what was promised to whom/.test(keep) && /numbers and dates the person gave/.test(keep), keep);

  // The guard: the members write only in the brain; the wording is not about code.
  const decide = (who, file) => {
    const res = spawnSync("node", [p(".claude/crew/hooks/guard.js")], { input: JSON.stringify({ hook_event_name: "PreToolUse", session_id: "t", cwd: project, agent_id: "a", agent_type: who, tool_name: "Write", tool_input: { file_path: file, content: "x" } }), encoding: "utf8", env: Object.assign({}, env, { CREW_SELFTEST: "1" }) });
    try { return JSON.parse(res.stdout).hookSpecificOutput; } catch (e) { return { permissionDecision: "allow", permissionDecisionReason: "" }; }
  };
  const blocked = decide("crew-writer", "contracts/acme-2026.md");
  check("a member can't change the business's own files, and is sent to the main session", blocked.permissionDecision === "deny" && /Ask the main session to change other files\./.test(blocked.permissionDecisionReason) && !/change code/.test(blocked.permissionDecisionReason), JSON.stringify(blocked));
  check("the analyst can't write to a spreadsheet export either", decide("crew-analyst", "exports/sales-2026.csv").permissionDecision === "deny", "allowed");
  check("members can write drafts, findings, analyses and checks in the brain", [["crew-writer", "documents/2026-12-11-acme-proposal.md"], ["crew-researcher", "research/2026-12-11-delivery-prices.md"], ["crew-analyst", "numbers/2026-12-11-margin.md"], ["crew-checker", "documents/2026-12-11-acme-proposal-check.md"]].every(([a, f]) => decide(a, `crew-knowledge/current/${f}`).permissionDecision === "allow"), "blocked");

  const list = spawnSync("node", [p(".claude/crew/tools/crew-list.js"), "--project", project], { encoding: "utf8", env }).stdout;
  check("the crew list shows five members", (list.match(/^crew-\S+ +\S/gm) || []).length === 5 && /^crew-main +Main session/m.test(list) && !/crew-study/.test(list), list);
};
