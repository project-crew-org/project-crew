// Checks for the personal crew, run by tests/run-crews.js in a project where this kind was just set up.
// They live here so that removing this folder removes them too.
"use strict";

const fs = require("fs");
const path = require("path");

module.exports = function personalChecks({ check, read, project, env, spawnSync }) {
  const p = (rel) => path.join(project, rel);
  const config = JSON.parse(read(p(".claude/crew/config.json")) || "{}");
  const main = read(p(".claude/agents/crew/crew-main.md")) || "";
  const agent = (name) => read(p(`.claude/agents/crew/${name}.md`)) || "";

  check("the main session is the personal helper: its playbook and the charter are written into it", /<!-- skill: crew-personal-helper -->/.test(main) && /<!-- skill: crew-personal-charter -->/.test(main) && /You are the personal helper in/.test(main), main.slice(0, 300));
  check("the two members get their own playbook and the charter", [["crew-researcher", "crew-personal-finding"], ["crew-writer", "crew-personal-writing"]].every(([a, s]) => new RegExp(`^  - ${s}$`, "m").test(agent(a)) && /^  - crew-personal-charter$/m.test(agent(a))), "skills lists");
  check("only the main session can reach the calendar and mail: no member has a connector, a shell or a way to send", ["crew-researcher", "crew-writer"].every((a) => !/Bash|mcp__|SendMessage/.test((agent(a).match(/^tools: (.*)$/m) || [])[1] || "Bash")) && !/^tools:/m.test(main.split("\n---\n")[0]), "tools");
  check("the helper knows how to use a calendar and mail, and where to stop", /## Calendar and mail/.test(main) && /Send an email only after the person said yes to the exact text/.test(main) && /No code is written in this folder/.test(main) && /Never buy, book, pay or sign anything/.test(main), "main");

  const house = read(p("crew-knowledge/current/conventions/house-rules.md")) || "";
  check("the house rules: secrets are never kept, family and health are kept by default, in a file the person can change", /## What the crew never keeps/.test(house) && /Passwords, PINs and security answers/.test(house) && /\*\*About family and friends:\*\* what you tell it, in that person's file/.test(house) && /\*\*Health:\*\* visits, dates and allergies you mention\. On\./.test(house) && /To let the crew keep less, edit the line/.test(house), house.slice(0, 500));
  check("the house rules say what the crew may do with the calendar and mail", /## Calendar and mail/.test(house) && /\*\*Calendar changes:\*\* only the exact change you asked for/.test(house) && /It sends only after you say yes to the exact text/.test(house) && /Keep this folder private/.test(house), "calendar and mail");
  const rules = read(p(".claude/rules/crew.md")) || "";
  check("the crew's rules put the person's picture, the calendar and privacy in every session", /\*\*Know who it is about:\*\*/.test(rules) && /\*\*Calendar and mail:\*\*/.test(rules) && /\*\*Private:\*\* never write down a password, a PIN, a card number/.test(rules) && /\*\*No code here:\*\*/.test(rules), rules.slice(0, 300));

  check("the brain has a place for the person, each of their people, their work, assets and places", ["current/me.md", "current/people/README.md", "current/work/README.md", "current/assets.md", "current/places.md", "current/calendar.md", "current/todo.md", "current/plans/README.md", "current/notes/README.md"].every((f) => fs.existsSync(p(`crew-knowledge/${f}`))) && !fs.existsSync(p("crew-knowledge/current/people.md")) && !fs.existsSync(p("crew-knowledge/current/decisions")), "brain layout");
  check("a person is a file with the same parts each time", /## School or work/.test(read(p("crew-knowledge/current/people/README.md")) || "") && /## Health/.test(read(p("crew-knowledge/current/people/README.md")) || "") && /## Ideas/.test(read(p("crew-knowledge/current/work/README.md")) || ""), "shapes");
  check("the reminders made for code are off here", config.writeBack === false && config.voiceLint === false && config.brief.freshness === false, JSON.stringify(config.brief).slice(0, 200));

  // The session brief: what is coming up, what is still to do, and the rules about dates and privacy.
  fs.writeFileSync(p("crew-knowledge/current/calendar.md"), "# Calendar\n\n## Coming up\n\n- 2026-12-15 Car insurance runs out: compare and renew\n\n## Every year\n\n## Done\n");
  fs.writeFileSync(p("crew-knowledge/current/todo.md"), "# To do\n\n## Open\n\n- Send the signed form back to the school, by 2026-12-12\n\n## Done\n");
  const brief = spawnSync("node", [p(".claude/crew/hooks/brain-load.js")], { input: JSON.stringify({ hook_event_name: "SessionStart", source: "startup" }), encoding: "utf8", env }).stdout;
  check("a session starts with what is coming up, what is still to do and the rules about dates and privacy", /^Coming up:$/m.test(brief) && /2026-12-15 Car insurance runs out/.test(brief) && /^To do:$/m.test(brief) && /look in the person's calendar when this session has one/.test(brief) && /Never write down a password, a PIN, a card number/.test(brief) && !/Freshness:/.test(brief) && !/push, commit/.test(brief), brief);

  // The guard.
  const decide = (who, tool, input) => {
    const res = spawnSync("node", [p(".claude/crew/hooks/guard.js")], { input: JSON.stringify(Object.assign({ hook_event_name: "PreToolUse", session_id: "t", cwd: project, tool_name: tool, tool_input: input }, who ? { agent_id: "a", agent_type: who } : {})), encoding: "utf8", env: Object.assign({}, env, { CREW_SELFTEST: "1" }) });
    try { return JSON.parse(res.stdout).hookSpecificOutput; } catch (e) { return { permissionDecision: "allow", permissionDecisionReason: "" }; }
  };
  const blocked = decide("crew-writer", "Write", { file_path: "letters-to-send/landlord.md", content: "x" });
  check("a member can't change the person's own files, and is sent to the main session", blocked.permissionDecision === "deny" && /Ask the main session to change other files\./.test(blocked.permissionDecisionReason) && !/change code/.test(blocked.permissionDecisionReason), JSON.stringify(blocked));
  check("members can write drafts and findings in the brain", decide("crew-writer", "Write", { file_path: "crew-knowledge/current/letters/2026-12-11-landlord.md", content: "x" }).permissionDecision === "allow" && decide("crew-researcher", "Write", { file_path: "crew-knowledge/current/findings/2026-12-11-saturday-outing.md", content: "x" }).permissionDecision === "allow", "blocked");
  check("a file of passwords is closed to the main session and to members", decide(null, "Read", { file_path: "passwords.txt" }).permissionDecision === "deny" && decide("crew-researcher", "Read", { file_path: "private/passwords/bank.txt" }).permissionDecision === "deny", "readable");
  // The person's own connectors: reading is free, every change asks first, nothing is refused outright.
  const mcp = (op) => decide(null, `mcp__calendar__${op}`, {}).permissionDecision;
  const mail = (op) => decide(null, `mcp__mail__${op}`, {}).permissionDecision;
  check("reading the calendar and mail needs no question", mcp("list_events") === "allow" && mcp("search_events") === "allow" && mail("get_thread") === "allow" && mail("search_threads") === "allow", `${mcp("list_events")} ${mail("get_thread")}`);
  check("every change to the calendar asks the person first, removing included", mcp("create_event") === "ask" && mcp("update_event") === "ask" && mcp("delete_event") === "ask" && mcp("respond_to_event") === "ask", `${mcp("create_event")} ${mcp("delete_event")} ${mcp("respond_to_event")}`);
  check("a draft, a sent, a forwarded or a binned email asks the person first", mail("create_draft") === "ask" && mail("send_message") === "ask" && mail("reply") === "ask" && mail("forward") === "ask" && mail("trash_message") === "ask", `${mail("create_draft")} ${mail("send_message")} ${mail("trash_message")}`);

  const list = spawnSync("node", [p(".claude/crew/tools/crew-list.js"), "--project", project], { encoding: "utf8", env }).stdout;
  check("the crew list shows three members", (list.match(/^crew-\S+ +\S/gm) || []).length === 3 && /^crew-main +Main session/m.test(list) && !/crew-study/.test(list), list);
};
