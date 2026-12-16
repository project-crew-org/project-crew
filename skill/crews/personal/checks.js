// Checks for the personal crew, run by tests/run-crews.js in a project where this kind was just set up.
// They live here so that removing this folder removes them too.
"use strict";

const fs = require("fs");
const path = require("path");

module.exports = function personalChecks({ check, read, project, env, spawnSync, tmp, setupJs, dir }) {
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

  // ---- the Apple Calendar add-on, in a folder of its own
  check("with no add-on, the crew has no calendar tool and the guard has nothing extra to ask about", !fs.existsSync(p(".claude/crew/tools/apple-calendar.swift")) && !fs.existsSync(p(".claude/skills/crew-apple-calendar")) && JSON.stringify(config.toolAsk) === "{}" && !fs.existsSync(p("crew-knowledge/current/conventions/calendar.md")), JSON.stringify(config.addons));
  const cal = path.join(tmp, "personal-with-calendar");
  fs.mkdirSync(cal, { recursive: true });
  const calSpec = path.join(tmp, "personal-with-calendar-spec.json");
  fs.writeFileSync(calSpec, JSON.stringify({ projectName: "my-life", domain: "My life.", brainDir: "crew-knowledge", crewType: "personal", me: { name: "Sam" } }));
  const on = Object.assign({}, env, { CLAUDE_PROJECT_DIR: cal, CREW_ADDONS: "apple-calendar" });
  const c = (rel) => path.join(cal, rel);
  let r = spawnSync("node", [setupJs, "plan", calSpec, "--project", cal], { encoding: "utf8", env: on });
  check("on a computer that can run it, the plan says Apple Calendar is included and how to leave it out", /- Apple Calendar on this Mac is included: the crew reads it to answer you, and asks you before every change\. Say "without Apple Calendar" to leave it out\./.test(r.stdout), r.stdout.slice(-700));
  r = spawnSync("node", [setupJs, "apply", calSpec, "--project", cal], { encoding: "utf8", env: on });
  const calConfig = JSON.parse(read(c(".claude/crew/config.json")) || "{}");
  const calMain = read(c(".claude/agents/crew/crew-main.md")) || "";
  check("setup adds the calendar tool, its skill and the person's settings file", r.status === 0 && fs.existsSync(c(".claude/crew/tools/apple-calendar.swift")) && /^name: crew-apple-calendar$/m.test(read(c(".claude/skills/crew-apple-calendar/SKILL.md")) || "") && /Calendar for new events/.test(read(c("crew-knowledge/current/conventions/calendar.md")) || "") && JSON.parse(read(c(".claude/crew/settings.json"))).addons["apple-calendar"] === true, r.stdout.slice(-300));
  check("the main session is told about the skill, and loads it only when needed", /- `crew-apple-calendar` \(load it with the Skill tool when you need it\)/.test(calMain) && !/<!-- skill: crew-apple-calendar -->/.test(calMain) && !/crew-apple-calendar/.test(read(c(".claude/agents/crew/crew-researcher.md")) || ""), "main agent");
  check("the skill's files have no placeholder left and no evals", !/\{\{\w+\}\}|not set yet/.test(read(c(".claude/skills/crew-apple-calendar/SKILL.md"))) && !fs.existsSync(c(".claude/skills/crew-apple-calendar/evals.md")), "skill");
  check("the guard is told which words of the tool change the calendar", JSON.stringify(calConfig.toolAsk) === '{"apple-calendar.swift":{"verbs":["add","change","remove"],"what":"your Apple Calendar"}}' && JSON.stringify(calConfig.addons) === '["apple-calendar"]', JSON.stringify(calConfig.toolAsk));
  const bash = (who, command) => {
    const res = spawnSync("node", [c(".claude/crew/hooks/guard.js")], { input: JSON.stringify(Object.assign({ hook_event_name: "PreToolUse", session_id: "t", cwd: cal, tool_name: "Bash", tool_input: { command } }, who ? { agent_id: "a", agent_type: who } : {})), encoding: "utf8", env: Object.assign({}, on, { CREW_SELFTEST: "1" }) });
    try { return JSON.parse(res.stdout).hookSpecificOutput; } catch (e) { return { permissionDecision: "allow", permissionDecisionReason: "" }; }
  };
  const tool = "swift .claude/crew/tools/apple-calendar.swift";
  check("reading the calendar needs no question", bash(null, `${tool} list --days 3`).permissionDecision === "allow" && bash(null, `${tool} search "dentist"`).permissionDecision === "allow" && bash(null, `${tool} calendars`).permissionDecision === "allow", "asked or blocked");
  const adding = bash(null, `${tool} add --title "Dentist" --start "2026-12-17 16:00"`);
  check("adding, changing and removing each ask the person first", adding.permissionDecision === "ask" && /"add" changes your Apple Calendar\. Approve only if you asked for exactly this change\./.test(adding.permissionDecisionReason) && bash(null, `${tool} change --match Dentist --on 2026-12-17 --minutes 30`).permissionDecision === "ask" && bash(null, `cd .claude/crew/tools && swift apple-calendar.swift remove --match Dentist --on 2026-12-17`).permissionDecision === "ask", JSON.stringify(adding));
  check("a change hidden inside another command still asks", bash(null, `echo "$(${tool} remove --match a --on 2026-12-17)"`).permissionDecision === "ask", "not asked");
  check("a blocked command next to a calendar change is still blocked", bash(null, `${tool} add --title x --start "2026-12-17 16:00"; rm -rf crew-knowledge`).permissionDecision === "deny", "not blocked");
  const member = bash("crew-researcher", `${tool} list`);
  check("a crew member cannot use the calendar at all", member.permissionDecision === "deny" && /only the main session uses your Apple Calendar/.test(member.permissionDecisionReason), JSON.stringify(member));
  r = spawnSync("node", [c(".claude/crew/tools/guard-selftest.js")], { encoding: "utf8", env: on });
  check("the guard self-test passes with the add-on", r.status === 0 && /The guard is on\./.test(r.stdout), r.stdout + r.stderr);
  r = spawnSync("node", [setupJs, "apply", calSpec, "--project", cal], { encoding: "utf8", env: on });
  check("running setup again with the add-on changes nothing", /Nothing to change/.test(r.stdout), r.stdout.slice(-300));
  // A person switches it off: the tool and the skill go, and the settings file of theirs stays.
  const teamFile = c(".claude/crew/settings.json");
  const team = JSON.parse(read(teamFile));
  team.addons["apple-calendar"] = false;
  fs.writeFileSync(teamFile, JSON.stringify(team, null, 2) + "\n");
  r = spawnSync("node", [setupJs, "apply", calSpec, "--project", cal], { encoding: "utf8", env: on });
  check("switched off in the settings: the tool and the skill are taken out, and the person's choices stay", r.status === 0 && !fs.existsSync(c(".claude/crew/tools/apple-calendar.swift")) && !fs.existsSync(c(".claude/skills/crew-apple-calendar")) && JSON.stringify(JSON.parse(read(c(".claude/crew/config.json"))).toolAsk) === "{}" && !/- `crew-apple-calendar` \(load it/.test(read(c(".claude/agents/crew/crew-main.md"))) && fs.existsSync(c("crew-knowledge/current/conventions/calendar.md")), r.stdout.slice(-400));
  // Said no at setup, on a computer that could run it.
  const no = path.join(tmp, "personal-no-calendar");
  fs.mkdirSync(no, { recursive: true });
  const noSpec = path.join(tmp, "personal-no-calendar-spec.json");
  fs.writeFileSync(noSpec, JSON.stringify({ projectName: "my-life", domain: "My life.", brainDir: "crew-knowledge", crewType: "personal", me: { name: "Sam" }, addons: { "apple-calendar": false } }));
  r = spawnSync("node", [setupJs, "apply", noSpec, "--project", no], { encoding: "utf8", env: Object.assign({}, on, { CLAUDE_PROJECT_DIR: no }) });
  check("a person who says no at setup gets none of it, and the answer is remembered", r.status === 0 && !fs.existsSync(path.join(no, ".claude/crew/tools/apple-calendar.swift")) && JSON.parse(read(path.join(no, ".claude/crew/settings.json"))).addons["apple-calendar"] === false && !/Apple Calendar/.test(r.stdout), r.stdout.slice(-300));
  // The tool itself: it must compile. A computer without a working Swift cannot say, so it is skipped there.
  const swiftFile = path.join(dir, "addons/apple-calendar/tools/apple-calendar.swift");
  const source = read(swiftFile) || "";
  check("the calendar tool reads with three commands and changes with three, and never uses the network", ["calendars", "list", "search", "add", "change", "remove"].every((v) => new RegExp(`case "${v}"|"${v}"`).test(source)) && !/URLSession|http:|https:|Process\(/.test(source) && !/[\u2013\u2014\u2018\u2019\u201c\u201d]/.test(source), "source");
  if (process.platform === "darwin") {
    const probe = spawnSync("swift", ["-e", "import EventKit"], { encoding: "utf8", timeout: 120000 });
    if (probe.status === 0) {
      const tc = spawnSync("swiftc", ["-typecheck", "-module-name", "main", swiftFile], { encoding: "utf8", timeout: 240000 });
      check("the calendar tool compiles", tc.status === 0 && !/error:/.test(tc.stderr), tc.stderr.slice(0, 600));
      const help = spawnSync("swift", [swiftFile, "nonsense"], { encoding: "utf8", timeout: 240000 });
      check("the calendar tool refuses a command it does not know, before it asks for the calendar", help.status === 2 && /Unknown command "nonsense"/.test(help.stdout), help.stdout + help.stderr.slice(0, 300));
    } else {
      console.log("SKIP  personal: this Mac's Swift tools cannot build, so the calendar tool was not compiled here");
    }
  }

  const list = spawnSync("node", [p(".claude/crew/tools/crew-list.js"), "--project", project], { encoding: "utf8", env }).stdout;
  check("the crew list shows three members", (list.match(/^crew-\S+ +\S/gm) || []).length === 3 && /^crew-main +Main session/m.test(list) && !/crew-study/.test(list), list);
};
