#!/usr/bin/env node
// Runs one command the guard wanted the person's yes for, in Codex.
// The guard starts it, never a person:  node --title=crew-guard-<rule> .claude/crew/tools/ask.js <id> '<command>'
// A rule in .codex/rules/crew.rules makes Codex show its own approval prompt before this starts, so by the time
// it runs the person has said yes. It checks that Codex really asked (the guard notes it when Codex is about to
// show the prompt). If there is no such note, it runs nothing, and says what it found to be the reason.
// The command after the id is there for the person to read in the prompt. What is run is the command as it was
// written, from the guard's record.
"use strict";

const path = require("path");
const { spawnSync } = require("child_process");
const C = require("../lib/common");

const project = path.resolve(__dirname, "..", "..", "..");
const id = process.argv[2] || "";
const stop = (msg) => { console.error(`Crew guard: ${msg}`); process.exit(1); };

const record = C.readAsk(project, id);
if (!record || typeof record.command !== "string") stop("no question is open for this command, so nothing was run. Run the command itself: the guard starts this tool when a yes is needed.");
if (!record.asked) {
  // Say what is actually wrong here, not one fixed piece of advice.
  let why = "Run node .claude/crew/tools/doctor.js to see what is wrong.";
  try { why = require("./doctor").whyNoPrompt(project); } catch (err) { /* the general advice stands */ }
  // Kept, so that the crew's check can say how often this happened and when.
  try { C.writeAsk(project, id, Object.assign({}, record, { refused: Date.now() })); } catch (err) { /* nothing more to do */ }
  stop(`Codex ran this without showing its approval prompt, so nothing was run. ${why}`);
}
if (Date.now() - Number(record.ts || 0) > 12 * 3600 * 1000) { C.removeAsk(project, id); stop("this question is too old, so nothing was run. Run the command again."); }

// The person said yes. The same question is not asked again for a while in this session.
C.removeAsk(project, id);
try { if (record.rule !== "ask-test") C.rememberApproval(project, record.session, record.key); } catch (err) { /* asking again next time is fine */ }
const r = spawnSync(process.env.SHELL || "/bin/sh", ["-c", record.command], { stdio: "inherit", cwd: record.cwd || process.cwd(), env: Object.assign({}, process.env, { CREW_ASKED: "1" }) });
const code = r.status === null ? 1 : r.status;
// The person's yes answers the guard's question. It does not lift Codex's sandbox: a command that needs the
// network, or to write outside the folder or into .git, can still be stopped by it. Say so, so that the next
// step is clear and nobody thinks the guard blocked it.
if (code !== 0 && (process.env.CODEX_SANDBOX || process.env.CODEX_SANDBOX_NETWORK_DISABLED)) {
  console.error("Crew guard: the person said yes to the guard's question, and the command was run. If it failed because of Codex's sandbox (no network, or a write outside this folder or into .git), run the same command again and ask Codex for permission to run it outside the sandbox. The guard will not ask again for a while.");
}
process.exit(code);
