// What is particular to Codex. Claude Code and Codex read a crew from different places and in different
// formats; the brain, the guard's rules and the crew's own folder are the same for both.
"use strict";

// A hook command that works from any folder inside the project: it walks up to the folder that has the crew.
function hookCommand(script, args) {
  const find = 'd="$PWD"; while [ ! -f "$d/.claude/crew/hooks/' + script + '" ] && [ "$d" != "/" ]; do d="$(dirname "$d")"; done; ';
  return find + 'node "$d/.claude/crew/hooks/' + script + '"' + (args ? " " + args : "");
}

// The crew's hooks for .codex/hooks.json. Codex uses the same event names as Claude Code.
function hooks() {
  const one = (script, args) => [{ hooks: [{ type: "command", command: hookCommand(script, args) }] }];
  return {
    SessionStart: one("brain-load.js", "--tool codex"),
    PreToolUse: one("guard.js", "--tool codex"),
    // Runs when Codex is about to show its own approval prompt: the guard notes that the person was asked.
    PermissionRequest: one("guard.js", "--tool codex"),
    PostToolUse: one("audit.js"),
    // When a turn ends with changes the brain has no record of yet, the crew asks once for one line.
    Stop: one("writeback.js"),
  };
}

const frontmatterOf = (text) => ((String(text).match(/^---\n([\s\S]*?)\n---\n/) || [])[1] || "");
const bodyOf = (text) => String(text).replace(/^---\n[\s\S]*?\n---\n/, "");
const field = (fm, key) => ((fm.match(new RegExp(`^${key}:\\s*(.*)$`, "m")) || [])[1] || "").trim();
const unquote = (s) => { try { return /^".*"$/.test(s) ? JSON.parse(s) : s; } catch (e) { return s; } };

// Words the kit's files use for Claude Code's own tools, said once for Codex.
const NOTES = [
  "Those files were first written for Claude Code. In Codex they mean:",
  "- \"AskUserQuestion\": ask in plain text, then stop and wait for the answer.",
  "- \"the Agent tool\": start the named crew member as a subagent. The members are in `.codex/agents/`.",
  "- \"the Skill tool\": use the named skill.",
  "- A command written as `/crew-name`: here it is the skill `$crew-name`.",
  "- \"Quit Claude Code and open it again\": quit Codex and open it again.",
  "- Where a step says the guard asks the person: under Codex the guard blocks instead. Say what was blocked and what the person can do themselves.",
  "- The crew's setup, update and uninstall write into `.codex/` or outside this folder, and Codex's sandbox stops that (\"operation not permitted\"). Run that one command with a request to run it outside the sandbox, and tell the person why. If you cannot ask, give the person the exact command to run in a terminal.",
].join("\n");

// A command's entry for Codex, made from its entry for Claude Code. `commandFile` is the path of the command's
// own instructions inside the kit, for example "crews/software/commands/build.md".
function shortcut(claudeShortcut, commandFile) {
  const fm = frontmatterOf(claudeShortcut);
  const name = field(fm, "name");
  const description = unquote(field(fm, "description"));
  const command = name.replace(/^crew-/, "");
  return [
    "---",
    `name: ${name}`,
    `description: ${JSON.stringify(description)}`,
    "---",
    "",
    `This is the Project Crew command \`${command}\`, used from Codex. Its input is whatever the person wrote with it.`,
    "",
    `1. Read \`~/.claude/skills/crew/SKILL.md\` for the rules every command follows. In its step 5, when the folder has no crew yet and this command is \`setup\`, carry on.`,
    `2. Read \`~/.claude/skills/crew/${commandFile}\` and follow it.`,
    command === "setup" ? "3. You are Codex, so the setup spec gets `\"tools\": [\"codex\"]`. If `.claude/crew/config.json` already lists other tools, the script keeps them. If the folder has a crew whose `tools` does not list `codex`, it was set up from another tool: this is an upgrade that adds Codex, then a join." : "",
    "",
    NOTES,
    "",
  ].filter((l, i, all) => !(l === "" && all[i - 1] === "")).join("\n");
}

// Only a person calls a command; the model does not pick it by itself.
const SHORTCUT_POLICY = "policy:\n  allow_implicit_invocation: false\n";

// A skill for Codex: the same text, with only the two fields Codex knows in its header.
function skill(claudeSkill) {
  const fm = frontmatterOf(claudeSkill);
  return `---\nname: ${field(fm, "name")}\ndescription: ${JSON.stringify(unquote(field(fm, "description")))}\n---\n${bodyOf(claudeSkill)}`;
}

// How much thinking a member gets, from the model its job was designed for.
function effortFor(model) {
  return { opus: "high", sonnet: "medium", haiku: "low" }[String(model || "").toLowerCase()] || null;
}

// A crew member for Codex: one TOML file. `markdown` is the member's file as written for Claude Code, with its
// always-loaded skills already written into the text, because Codex has no list of skills to preload.
function agent(markdown, source) {
  const fm = frontmatterOf(markdown);
  const name = field(fm, "name");
  const description = unquote(field(fm, "description"));
  const effort = effortFor(field(fm, "model"));
  const body = bodyOf(markdown)
    .split("load it with the Skill tool when you need it").join("use it as a skill when you need it")
    .split("'''").join("' ' '")
    .trim();
  return [
    `# crew:agent. A Project Crew member for Codex, written from ${source}. Every setup and upgrade rewrites this file.`,
    "# The team's own rules for this member are the Team notes in that file: change them there, then run the crew's update.",
    `name = ${JSON.stringify(name)}`,
    `description = ${JSON.stringify(description)}`,
    effort ? `model_reasoning_effort = ${JSON.stringify(effort)}` : null,
    "developer_instructions = '''",
    body,
    "'''",
    "",
  ].filter((l) => l !== null).join("\n");
}

// ---- Questions for the person, shown by Codex itself.
// A hook cannot ask in Codex, but Codex asks before any command that one of its rules marks "prompt". The guard
// hands a command that needs a yes to the crew's ask tool, started as "node --title=crew-guard-<rule> ...". These
// rules match that start, so Codex shows its own approval prompt, with these words, wherever the person is
// working: in the terminal, in the app, or on a phone connected to it.
const ASK_WORDS = {
  "deploy-command": "this changes a real environment",
  "protected-branch": "this pushes to, or deletes, a protected branch",
  "force-push": "this is a force push, which rewrites history on the remote",
  "push-all": "this pushes all branches at once",
  "push-unknown": "the guard could not tell which branch this push goes to",
  "destructive-git": "this throws away commits or untracked work",
  "destructive-rm": "this deletes the project, the brain or a repository",
  "secret-file": "this shows or sends a file that looks like a secret",
  "self-protect": "this changes the crew's own settings or the guard",
  "crew-definition": "this changes a crew agent or skill",
  "crew-uninstall": "this removes Project Crew from the project",
  "crew-tool-write": "this changes something outside this folder",
  "curl-pipe-shell": "this runs a download as code",
  "merge-approve": "this merges or approves a pull request",
  "ask": "the crew's guard wants your yes for this",
};
const askTitle = (rule) => `crew-guard-${Object.prototype.hasOwnProperty.call(ASK_WORDS, rule) ? rule : "ask"}`;

function rules() {
  const head = [
    "# Project Crew: the guard's questions, asked by Codex itself. Setup writes this file and every upgrade",
    "# rewrites it. Which actions need a yes is decided in .claude/crew/guard.json, not here.",
    "",
  ];
  const body = Object.entries(ASK_WORDS).map(([rule, words]) => [
    "prefix_rule(",
    `    pattern = ["node", "--title=${askTitle(rule)}"],`,
    '    decision = "prompt",',
    `    justification = ${JSON.stringify(`Crew guard: ${words}. Say yes only if you asked for it.`)},`,
    ")",
    "",
  ].join("\n"));
  return head.join("\n") + body.join("\n");
}

// Codex runs commands in a sandbox that does not let them write into .codex/. A setup or an uninstall started from
// Codex would stop half way, so the script finds out first, before it writes anything, and says what to do.
// `paths` are the project-relative paths it is about to write or remove.
function checkWritable(project, paths) {
  const fs = require("fs");
  const path = require("path");
  const tops = [...new Set(paths.map((p) => String(p).split(/[\\/]/)[0]).filter((t) => t === ".codex" || t === ".agents"))];
  for (const top of tops) {
    const dir = path.join(project, top);
    const made = !fs.existsSync(dir);
    const probe = path.join(dir, `.crew-write-test-${process.pid}`);
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(probe, "");
      fs.unlinkSync(probe);
      if (made) fs.rmdirSync(dir);
    } catch (e) {
      if (!["EPERM", "EACCES", "EROFS"].includes(e.code)) throw e;
      throw new Error(`this command is not allowed to write into ${top}/ (${e.code}), so nothing was changed. Codex's sandbox protects that folder. If you are Codex, run this same command again and ask the person to approve running it outside the sandbox. Or the person runs it themselves in a terminal.`);
    }
  }
}

module.exports = { checkWritable, rules, askTitle, ASK_WORDS, hooks, hookCommand, shortcut, skill, agent, effortFor, bodyOf, frontmatterOf, SHORTCUT_POLICY, NOTES };
