#!/usr/bin/env node
// Project Crew guard (PreToolUse). Decides allow, ask or block for file tools, shell commands and MCP calls,
// for the main session and every crew member. It asks far more than it blocks: a risky action goes to the person
// as a question, through the tool's own approval prompt, and runs when they say yes. It blocks what a crew
// member's job does not include and what the team put on its never-run list. If it cannot read a call, it blocks.
"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync } = require("child_process");
const C = require("../lib/common");
const X = require("../lib/codex");

const FILE_TOOLS = new Set(["Read", "Edit", "Write", "MultiEdit", "NotebookEdit"]);
const WRITE_TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);
const READ_ONLY_COMMANDS = new Set(["ls", "stat", "test", "[", "file", "which", "type"]);
// What a command does with a secret file decides whether the guard speaks up, not the fact that it names one.
// - It prints what is in the file (cat, head, awk ...), or searches it and prints the lines: the secret is shown.
// - It copies the file to a place with another kind of name, or packs it: the copy is no longer watched.
// - It sends the file somewhere (curl with @file).
// Everything else only uses the file, checks it or compares it without printing, and the guard says nothing:
// ssh -i key, docker --env-file .env, source .env, cmp -s, diff -q, grep -q, a checksum, ls, chmod, and a copy
// that keeps a secret's name (cp shared/.env releases/42/.env).
const PRINTS = new Set(["cat", "head", "tail", "less", "more", "bat", "nl", "tac", "rev", "awk", "gawk", "cut", "sort", "uniq", "tr", "strings", "xxd", "hexdump", "od", "base64", "comm", "paste", "join", "column", "fold", "jq", "yq"]);
const SEARCHES = new Set(["grep", "egrep", "fgrep", "rg", "ag", "ack"]);
const COPIES = new Set(["cp", "mv", "install", "ln"]);
const PACKS = new Set(["tar", "zip", "gzip", "bzip2", "xz", "7z"]);
// The last command of a pipeline that prints nothing of what it is fed: a count, a checksum, a yes or no.
const SILENT_SINKS = new Set(["wc", "md5", "md5sum", "sha1sum", "sha256sum", "sha512sum", "shasum", "cksum", "b2sum"]);
const quietSearch = (args) => args.some((a) => /^-[a-zA-Z]*[qclL]/.test(a) || /^--(quiet|silent|count|files-with-matches|files-without-match)$/.test(a));
const quietCompare = (name, args) => (name === "cmp" ? !args.some((a) => /^-[a-zA-Z]*[lb]/.test(a) || a === "--verbose" || a === "--print-bytes") : args.some((a) => /^-[a-zA-Z]*q/.test(a) || a === "--brief"));
const inPlace = (name, args) => (name === "sed" && args.some((a) => /^-[a-zA-Z]*i/.test(a) || a.startsWith("--in-place"))) || (name === "perl" && args.some((a) => /^-[a-zA-Z]*i/.test(a)));
// Does this command, as the end of a pipeline, print nothing of what comes in?
function silentSink(words) {
  const name = words.length ? path.basename(words[0]) : "";
  const args = words.slice(1);
  if (SILENT_SINKS.has(name)) return true;
  if (SEARCHES.has(name)) return quietSearch(args);
  if (name === "cmp" || name === "diff") return quietCompare(name, args);
  return args.includes("--password-stdin");
}
const MODIFY_COMMANDS = new Set(["rm", "mv", "cp", "tee", "truncate", "chmod", "chown", "ln", "install", "dd", "shred", "unlink"]);
// Redirect targets that write nothing anyone keeps.
const DISCARD_TARGETS = new Set(["/dev/null", "/dev/stdout", "/dev/stderr", "/dev/tty"]);

// The files a file-changing command would change. For sed and perl the first plain argument is the
// script (unless -e or -f gives it), and the rest are files. For the others, every plain argument counts.
function modifyTargets(name, args) {
  const plain = args.filter((a) => !a.startsWith("-"));
  if (name === "sed" || name === "perl") {
    // "-e script" leaves the script as the first plain argument; "--expression=script" doesn't.
    const scriptInOption = args.some((a) => a.startsWith("--expression=") || a.startsWith("--file="));
    return scriptInOption ? plain : plain.slice(1);
  }
  return plain;
}
const WRAPPERS = new Set(["timeout", "env", "nice", "nohup", "command", "sudo", "time", "exec", "stdbuf"]);
const MCP_READ_VERBS = new Set(["get", "list", "search", "read", "fetch", "find", "query", "describe", "view", "show", "browse", "lookup", "check", "count"]);

// The hook is started with "--tool codex" in a project used from Codex. Claude Code needs no flag.
const TOOL = (() => { const i = process.argv.indexOf("--tool"); return i >= 0 ? String(process.argv[i + 1] || "") : "claude"; })();

const DEFAULT_GUARD = {
  enabled: true,
  protectedBranches: ["main", "master", "develop", "release/*"],
  secretPaths: [".env", ".env.*", "*.pem", "*.key", "*.p12", "*.pfx", "*.jks", "*.keystore", "id_rsa*", "id_ed25519*", "id_ecdsa*", "credentials", "credentials.*", "*.credentials", "*-credentials.json", "*_credentials.json", ".netrc", ".git-credentials", "**/secrets/**", "~/.aws/**", "~/.ssh/**", "~/.m2/settings.xml", "~/.npmrc", "~/.docker/config.json"],
  secretAllow: [".env.example", ".env.sample", ".env.template", "*.pub", "~/.ssh/config", "~/.ssh/known_hosts", "~/.ssh/authorized_keys"],
  selfProtectedPaths: [".claude/settings.json", ".claude/settings.local.json", ".claude/crew/**", ".mcp.json"],
  // Files that define the crew. Crew members can't change them; the main session asks the person first.
  crewDefinitionPaths: [".claude/agents/**", ".claude/skills/**", ".claude/rules/crew*.md"],
  agentRules: {},
  blockedCommands: [],
  // Commands that change a real environment. The guard asks the person before one runs.
  deployCommands: ["kubectl apply", "kubectl create", "kubectl delete", "kubectl replace", "kubectl patch", "kubectl scale", "kubectl rollout", "kubectl set", "kubectl edit", "kubectl drain", "helm install", "helm upgrade", "helm rollback", "helm uninstall", "helm delete", "terraform apply", "terraform destroy", "terraform import", "tofu apply", "tofu destroy", "argocd app sync", "argocd app rollback", "argocd app delete", "spin pipeline execute", "gh workflow run", "gh release create", "mvn deploy", "mvnw deploy", "gradle publish", "gradlew publish", "npm publish", "docker push", "podman push"],
  mcp: { block: ["merge", "approve", "decline", "delete", "remove"], ask: ["create", "update", "add", "comment", "post", "edit", "transition", "assign", "upload", "put", "patch", "set", "move", "link", "publish", "write", "reply", "send", "forward", "respond"] },
};
// These defaults are what a project gets when its guard.json is missing or leaves a list out.
// They match templates/guard.json; tests/run-skills.js checks that they still do.

// What the guard does when one of its rules applies: "ask" the person, "block", or "allow" (the rule is off).
// A team changes any of them under "decisions" in guard.json; a company's copy can only make them stricter.
// Rules that are about a crew member's job (a reviewer does not change code) are not in this list: they block.
const DEFAULT_DECISIONS = {
  "secret-file": "ask",
  "self-protect": "ask",
  "crew-definition": "ask",
  "crew-uninstall": "ask",
  "crew-tool-write": "ask",
  "protected-branch": "ask",
  "force-push": "ask",
  "push-all": "ask",
  "push-unknown": "ask",
  "destructive-git": "ask",
  "destructive-rm": "ask",
  "deploy-command": "ask",
  "curl-pipe-shell": "ask",
  "merge-approve": "ask",
  "mcp-block": "ask",
  "mcp-write": "ask",
  "team-blocked-command": "block",
};
const STRICTNESS = ["allow", "ask", "block"];
const HOW_TO_SET = "node .claude/crew/tools/guard-set.js <rule> ask|block|allow";

function loadGuard(project) {
  const cfg = C.loadConfig(project);
  const guard = Object.assign({}, DEFAULT_GUARD, C.readJson(path.join(C.crewDir(project), "guard.json"), {}));
  const brainDir = cfg.brainDir || C.DEFAULT_BRAIN_DIR;
  const fill = (list) => (list || []).map((p) => p.split("{{brainDir}}").join(brainDir));
  const rules = {};
  for (const [agent, rule] of Object.entries(guard.agentRules || {})) {
    rules[agent] = Object.assign({}, rule, { writeOnly: rule.writeOnly ? fill(rule.writeOnly) : undefined });
  }
  guard.agentRules = rules;
  guard.brainDir = brainDir;
  // A company's rules, written by setup from the company's copy of the kit. They are added to the team's:
  // what the company blocks stays blocked, and a team can add to it but not take from it.
  const company = C.readJson(path.join(C.crewDir(project), "company-guard.json"), null);
  if (company && typeof company === "object") {
    const union = (a, b) => {
      const seen = new Set();
      return (Array.isArray(a) ? a : []).concat(Array.isArray(b) ? b : []).filter((x) => { const k = JSON.stringify(x); if (seen.has(k)) return false; seen.add(k); return true; });
    };
    for (const key of ["protectedBranches", "secretPaths", "selfProtectedPaths", "crewDefinitionPaths", "blockedCommands", "deployCommands"]) guard[key] = union(guard[key], company[key]);
    const mcp = guard.mcp || {};
    guard.mcp = { block: union(mcp.block, (company.mcp || {}).block), ask: union(mcp.ask, (company.mcp || {}).ask) };
    guard.enabled = true; // a team cannot switch off a guard its company turned on
    // The team's secretAllow cannot open a file the company calls a secret; only the company's own can.
    guard.companySecrets = { paths: Array.isArray(company.secretPaths) ? company.secretPaths : [], allow: union(DEFAULT_GUARD.secretAllow, company.secretAllow) };
    // What the company itself names is not a question for the team: it blocks.
    guard.companyBranches = Array.isArray(company.protectedBranches) ? company.protectedBranches : [];
    guard.companyMcpBlock = Array.isArray((company.mcp || {}).block) ? company.mcp.block : [];
    guard.companyDeploys = Array.isArray(company.deployCommands) ? company.deployCommands : [];
    guard.hasCompany = true;
  }
  // The files that set the crew up for Codex are protected like the ones for Claude Code, also in a project
  // whose guard.json was written before Codex was supported.
  for (const p of [".codex/hooks.json", ".codex/config.toml", ".codex/rules/**"]) if (!(guard.selfProtectedPaths || []).includes(p)) guard.selfProtectedPaths = (guard.selfProtectedPaths || []).concat([p]);
  for (const p of [".codex/agents/crew-*.toml", ".agents/skills/crew-*/**"]) if (!(guard.crewDefinitionPaths || []).includes(p)) guard.crewDefinitionPaths = (guard.crewDefinitionPaths || []).concat([p]);
  // The company's rules file is one of the crew's definition files, also in a project whose guard.json is older.
  if (!(guard.crewDefinitionPaths || []).includes(".claude/rules/crew-company.md")) guard.crewDefinitionPaths = (guard.crewDefinitionPaths || []).concat([".claude/rules/crew-company.md"]);
  // Files under ~/.ssh that hold no secret, also in a project whose guard.json was written before they were listed.
  for (const p of ["~/.ssh/config", "~/.ssh/known_hosts", "~/.ssh/authorized_keys"]) if (!(guard.secretAllow || []).includes(p)) guard.secretAllow = (guard.secretAllow || []).concat([p]);
  // What each rule does. The team's choices are laid over the defaults; the company's can only be stricter.
  const chosen = (o) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).filter(([, v]) => STRICTNESS.includes(v)));
  // A crew that is not for code never needs a password file or a key opened, so there the guard keeps them shut.
  const decisions = Object.assign({}, DEFAULT_DECISIONS, (cfg.crewType || "software") === "software" ? {} : { "secret-file": "block" }, chosen(guard.decisions));
  for (const [rule, level] of Object.entries(chosen(company && company.decisions))) {
    if (STRICTNESS.indexOf(level) > STRICTNESS.indexOf(decisions[rule] || "ask")) decisions[rule] = level;
  }
  guard.decisions = decisions;
  guard.builders = Array.isArray(cfg.builders) ? cfg.builders.filter((n) => typeof n === "string" && n) : [];
  guard.crewType = cfg.crewType || "software";
  // Crew tools that change something outside the folder, written into the config by setup.
  guard.toolAsk = cfg.toolAsk && typeof cfg.toolAsk === "object" ? cfg.toolAsk : {};
  return guard;
}

// Who a blocked crew member should hand a code change to: the crew's builders by name
// (config "builders", written by setup). A crew set up before that was recorded gets "a builder".
function builderText(guard) {
  const names = guard.builders || [];
  if (names.length === 1) return `the ${names[0]} agent`;
  if (names.length > 1) return `a builder (${names.join(", ")})`;
  // A crew that is not for code has no builders: the person's own session makes the change.
  return guard.crewType === "software" ? "a builder" : "the main session";
}

// ---------- decisions ----------

class Decision {
  constructor(kind, reason, rule, scope) {
    this.kind = kind;
    this.reason = reason;
    this.rule = rule;
    // What the question is about (a branch, a file, a command). A yes is remembered for the rule and this.
    this.scope = scope || "";
  }
}
const deny = (reason, rule) => new Decision("deny", reason, rule);
const ask = (reason, rule, scope) => new Decision("ask", reason, rule, scope);
// A rule applies; what happens next is the team's choice for that rule (see DEFAULT_DECISIONS).
// `what` is one plain sentence saying what the action is, with no verdict in it.
const flag = (rule, what, scope, company) => Object.assign(new Decision("flag", what, rule, scope), { company: Boolean(company) });

function settle(d, guard) {
  if (!d || d.kind !== "flag") return d;
  if (d.company) return new Decision("deny", `Blocked by crew guard: ${d.reason} This is the company's rule, and a team cannot change it.`, d.rule, d.scope);
  const level = (guard.decisions || DEFAULT_DECISIONS)[d.rule] || "ask";
  if (level === "allow") return null;
  if (level === "block") {
    const out = new Decision("deny", `Blocked by crew guard: ${d.reason}`, d.rule, d.scope);
    out.wayOut = true;
    return out;
  }
  return new Decision("ask", `Crew guard: ${d.reason} Approve only if you asked for it.`, d.rule, d.scope);
}

// ---------- paths ----------

function isSecret(p, cwd, guard, project) {
  for (const abs of C.resolvePaths(p, cwd)) {
    const cs = guard.companySecrets;
    const byCompany = cs && !C.matchAny(abs, cs.allow, project) ? C.matchAny(abs, cs.paths, project) : null;
    if (byCompany) return byCompany;
    if (C.matchAny(abs, guard.secretAllow, project)) continue;
    const hit = C.matchAny(abs, guard.secretPaths, project);
    if (hit) return hit;
  }
  return null;
}

function isCompanySecret(p, cwd, guard, project) {
  const cs = guard.companySecrets;
  if (!cs) return false;
  return C.resolvePaths(p, cwd).some((abs) => !C.matchAny(abs, cs.allow, project) && C.matchAny(abs, cs.paths, project));
}

function isSelfProtected(p, cwd, guard, project) {
  for (const abs of C.resolvePaths(p, cwd)) {
    const hit = C.matchAny(abs, guard.selfProtectedPaths, project);
    if (hit) return hit;
  }
  return null;
}

function isCrewDefinition(p, cwd, guard, project) {
  for (const abs of C.resolvePaths(p, cwd)) {
    const hit = C.matchAny(abs, guard.crewDefinitionPaths || [], project);
    if (hit) return hit;
  }
  return null;
}

// Changing what an agent is or may do is a person's call. Crew members are blocked; the main session asks.
function crewDefinitionDecision(target, agent) {
  if (agent === "main") return flag("crew-definition", `${target} defines a crew agent or skill. /crew-setup is the usual way to change the crew.`, target);
  return deny(`Blocked by crew guard: ${target} defines a crew agent or skill. Crew members don't change the crew; a person does, through /crew-setup.`, "crew-definition");
}

function checkFileTool(tool, input, cwd, guard, project, agent) {
  const target = input.file_path || input.notebook_path;
  if (!target) return null;
  // Writing a new secret file shows nothing: what goes in it came from the conversation. Reading or editing one does.
  const secret = tool === "Write" && !input.existing ? null : isSecret(target, cwd, guard, project);
  if (secret) return flag("secret-file", `${path.basename(target)} looks like a secret (${secret}). Opening it puts it in the AI's context.`, target, isCompanySecret(target, cwd, guard, project));
  if (WRITE_TOOLS.has(tool)) {
    const self = isSelfProtected(target, cwd, guard, project);
    if (self) return selfProtectDecision(self, agent);
    if (isCrewDefinition(target, cwd, guard, project)) return crewDefinitionDecision(target, agent);
    const agentRule = guard.agentRules[agent];
    if (agentRule && agentRule.writeOnly) {
      const abs = C.resolvePaths(target, cwd)[0];
      if (!C.matchAny(abs, agentRule.writeOnly, project)) {
        return deny(`Blocked by crew guard: the ${agent} agent can only write to ${agentRule.writeOnly.slice(0, 3).join(", ")}. Ask ${builderText(guard)} to change ${guard.crewType === "software" ? "code" : "other files"}. For a throwaway file, such as a script to try something out, use ${guard.brainDir}/scratch/.`, "agent-scope");
      }
    }
  }
  return null;
}

// The crew's own settings and the tool's. The main session may change them with the person's yes: that is how a
// rule that turned out wrong gets fixed. Crew members never do.
function selfProtectDecision(target, agent) {
  if (/company-guard\.json$|(^|\/)\.claude\/crew\/company(\/|$)/.test(String(target))) return deny(`Blocked by crew guard: ${target} is the company's layer. A team does not change it; the company's copy of the kit does.`, "self-protect");
  if (agent === "main") return flag("self-protect", `${target} is crew or ${appOf(target)} settings, which a person decides.`, target);
  return deny(`Blocked by crew guard: ${target} is crew or ${appOf(target)} settings. Crew members don't change these. Tell the main session what you need.`, "self-protect");
}

// Codex changes files with one "apply_patch" call. The patch names each file it adds, changes, deletes or
// moves. Each one is checked as a write. A patch whose files can't be read is blocked.
// Whose settings a protected file is, for the words of a block.
const appOf = (file) => (/(^|\/)\.(codex|agents)\//.test(String(file)) ? "Codex" : "Claude");

function patchChanges(text) {
  const out = [];
  for (const line of String(text || "").split("\n")) {
    const m = line.match(/^\*\*\* (Add File|Update File|Delete File|Move to): (.+?)\s*$/);
    if (m) out.push({ file: m[2], adds: m[1] === "Add File" });
  }
  return out;
}
const patchTargets = (text) => patchChanges(text).map((c) => c.file);

function checkPatch(input, cwd, guard, project, agent) {
  const changes = patchChanges(input.command || input.patch || input.input);
  if (!changes.length) return deny("Blocked by crew guard: this patch does not say which files it changes.", "guard-error");
  let asking = null;
  for (const c of changes) {
    const d = settle(checkFileTool("Write", { file_path: c.file, existing: !c.adds }, cwd, guard, project, agent), guard);
    if (d && d.kind === "deny") return d;
    if (d && !asking) asking = d;
  }
  return asking;
}

function checkSearchTool(tool, input, cwd, guard, project) {
  // Glob only lists file names. Grep reads what is in the files.
  if (tool === "Glob") return null;
  if (input.path && isSecret(input.path, cwd, guard, project)) {
    return flag("secret-file", `${path.basename(input.path)} looks like a secret. Searching it puts what it finds in the AI's context.`, input.path, isCompanySecret(input.path, cwd, guard, project));
  }
  // Grep's pattern searches file contents; only its glob (and Glob's pattern) names files.
  const glob = tool === "Glob" ? input.pattern : input.glob;
  if (glob) {
    const asName = path.join(cwd, path.basename(String(glob).replace(/\*\*\//g, "")).replace(/[*?]/g, ""));
    if (/env|pem|key|credential|secret|p12|jks|netrc|id_/i.test(glob) && isSecret(asName, cwd, guard, project)) {
      return flag("secret-file", `the search pattern ${glob} reads secret files.`, String(glob), isCompanySecret(asName, cwd, guard, project));
    }
  }
  return null;
}

// ---------- shell ----------

// Split a command line into segments of words, with redirect targets. Rough on purpose: a seatbelt, not a parser.
function splitShell(cmd) {
  const segments = [];
  let seg = { words: [], redirects: [] };
  let word = "";
  let quote = null;
  let pendingRedirect = null;
  const pushWord = () => {
    if (!word) return;
    if (pendingRedirect) {
      seg.redirects.push({ op: pendingRedirect, target: word });
      pendingRedirect = null;
    } else {
      seg.words.push(word);
    }
    word = "";
  };
  const endSegment = () => {
    pushWord();
    if (seg.words.length || seg.redirects.length) segments.push(seg);
    seg = { words: [], redirects: [] };
  };
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === "\\" && quote === '"' && i + 1 < cmd.length) word += cmd[++i];
      else word += c;
      continue;
    }
    if (c === "'" || c === '"') { quote = c; continue; }
    if (c === "\\" && i + 1 < cmd.length) { word += cmd[++i]; continue; }
    if (c === " " || c === "\t") { pushWord(); continue; }
    if (c === "\n" || c === ";" || c === "|" || c === "&") {
      if (c === "&" && cmd[i + 1] === ">") { pushWord(); pendingRedirect = ">"; i++; if (cmd[i + 1] === ">") i++; continue; }
      // "a | b": what a prints goes to b, not to the screen. ("a || b" is not a pipe.)
      if (c === "|" && cmd[i + 1] !== "|") { pushWord(); seg.pipe = true; }
      endSegment();
      if ((c === "|" || c === "&") && cmd[i + 1] === c) i++;
      continue;
    }
    if (c === ">" || c === "<") {
      if (/^\d$/.test(word)) word = "";
      pushWord();
      let op = c;
      if (cmd[i + 1] === ">") { op = ">>"; i++; }
      if (cmd[i + 1] === "&") { i++; continue; } // 2>&1 style: no file target
      pendingRedirect = op;
      continue;
    }
    if (c === "(" || c === ")" || c === "`") { pushWord(); continue; }
    if (c === "$" && cmd[i + 1] === "(") { pushWord(); i++; continue; }
    word += c;
  }
  endSegment();
  return segments;
}

// Drop env assignments and wrappers like `timeout 60` or `GIT_PAGER=cat git ...`.
function stripWrappers(words) {
  let w = words.slice();
  for (let guardLoops = 0; guardLoops < 10 && w.length; guardLoops++) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0])) { w.shift(); continue; }
    const name = path.basename(w[0]);
    if (!WRAPPERS.has(name)) break;
    w.shift();
    while (w.length && (w[0].startsWith("-") || /^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0]))) {
      const opt = w.shift();
      if (["-n", "-k", "-s", "-u", "--signal", "--kill-after"].includes(opt)) w.shift();
    }
    if (name === "timeout" && w.length && /^\d+(\.\d+)?[smhd]?$/.test(w[0])) w.shift();
  }
  return w;
}

function wordPathCandidates(word) {
  // A word with a space in it is a command for another machine (ssh host "cat .env") or a message, not a file here.
  if (/\s/.test(word)) return [];
  const out = [word];
  if (word.includes("=")) out.push(word.slice(word.indexOf("=") + 1));
  if (word.startsWith("@")) out.push(word.slice(1));
  if (word.includes(":") && !word.includes("://")) out.push(word.slice(word.lastIndexOf(":") + 1));
  return out.filter((p) => p && !p.startsWith("-") && !/^\$|^%/.test(p));
}

function currentBranch(dir) {
  // symbolic-ref also works on a repo with no commits yet; rev-parse covers a detached HEAD.
  for (const args of [["symbolic-ref", "--short", "HEAD"], ["rev-parse", "--abbrev-ref", "HEAD"]]) {
    try {
      const out = execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", timeout: 3000, stdio: ["ignore", "pipe", "ignore"] }).trim();
      if (out) return out;
    } catch (err) {
      // try the next form
    }
  }
  return null;
}

function isCompanyBranch(name, guard) {
  const branch = String(name || "").replace(/^refs\/heads\//, "");
  return (guard.companyBranches || []).some((p) => C.globToRegex(p).test(branch));
}

function isProtectedBranch(name, guard) {
  const branch = String(name || "").replace(/^refs\/heads\//, "");
  return guard.protectedBranches.some((p) => C.globToRegex(p).test(branch));
}

function checkGit(args, cwd, guard) {
  // Global options before the subcommand.
  let dir = cwd;
  let i = 0;
  while (i < args.length && args[i].startsWith("-")) {
    const opt = args[i];
    if (opt === "-C") { dir = path.resolve(dir, C.expandHome(args[i + 1] || ".")); i += 2; continue; }
    if (opt === "-c" || opt === "--git-dir" || opt === "--work-tree" || opt === "--namespace") { i += 2; continue; }
    i += 1;
  }
  const sub = args[i];
  const rest = args.slice(i + 1);
  if (!sub) return null;

  if (sub === "push") {
    const flags = rest.filter((a) => a.startsWith("-"));
    const positional = [];
    for (let j = 0; j < rest.length; j++) {
      const a = rest[j];
      if (a.startsWith("-")) {
        if (["-o", "--push-option", "--repo", "--receive-pack", "--exec"].includes(a)) j++;
        continue;
      }
      positional.push(a);
    }
    const shortFlags = flags.filter((f) => /^-[a-zA-Z]+$/.test(f)).join("");
    if (flags.some((f) => /^--force(-with-lease|-if-includes)?(=|$)/.test(f)) || shortFlags.includes("f")) {
      return flag("force-push", "this is a force push: it rewrites history on the remote.", "force");
    }
    if (flags.some((f) => f === "--mirror" || f === "--all")) {
      return flag("push-all", "this pushes all branches at once.", "all");
    }
    const refspecs = positional.slice(1);
    if (refspecs.some((r) => r.startsWith("+"))) {
      return flag("force-push", "a + refspec is a force push: it rewrites history on the remote.", "force");
    }
    const deleting = flags.includes("--delete") || shortFlags.includes("d");
    if (refspecs.length === 0) {
      const branch = currentBranch(dir);
      if (!branch) return flag("push-unknown", "the guard could not tell which branch this push goes to.", "unknown");
      if (isProtectedBranch(branch, guard)) {
        return flag("protected-branch", `this pushes to ${branch}, a protected branch.`, branch, isCompanyBranch(branch, guard));
      }
      return null;
    }
    for (const spec of refspecs) {
      let dst = spec.includes(":") ? spec.slice(spec.indexOf(":") + 1) : spec;
      if (dst === "HEAD" || dst === "") {
        if (spec.startsWith(":") || deleting) dst = spec.slice(1);
        else dst = currentBranch(dir) || "";
      }
      if (isProtectedBranch(dst, guard)) {
        const removes = deleting || spec.startsWith(":");
        const name = dst.replace(/^refs\/heads\//, "");
        return flag("protected-branch", removes ? `this deletes ${name}, a protected branch, on the remote.` : `this pushes to ${name}, a protected branch.`, removes ? `delete ${name}` : name, isCompanyBranch(name, guard));
      }
    }
    return null;
  }
  if (sub === "reset" && rest.includes("--hard")) {
    const branch = currentBranch(dir);
    if (!branch || isProtectedBranch(branch, guard)) {
      return flag("destructive-git", `git reset --hard on ${branch || "an unknown branch"} throws away commits and changes that are not saved elsewhere.`, `reset ${branch || ""}`);
    }
  }
  if (sub === "clean" && rest.some((a) => /^-[a-zA-Z]*f/.test(a)) && rest.some((a) => /^-[a-zA-Z]*[dxX]/.test(a))) {
    return flag("destructive-git", "git clean with -d or -x deletes untracked work, including notes.", "clean");
  }
  if (sub === "branch" && rest.some((a) => ["-D", "-d", "--delete"].includes(a))) {
    const target = rest.find((a) => !a.startsWith("-"));
    if (target && isProtectedBranch(target, guard)) {
      return flag("protected-branch", `this deletes ${target}, a protected branch.`, `delete ${target}`, isCompanyBranch(target, guard));
    }
  }
  return null;
}

function checkRm(args, cwd, guard, project) {
  const flags = args.filter((a) => a.startsWith("-")).join("");
  if (!/r|R|recursive/.test(flags)) return null;
  const home = os.homedir();
  const danger = new Set(["/", home, path.dirname(home), project, path.join(project, guard.brainDir)]);
  for (const t of args.filter((a) => !a.startsWith("-"))) {
    const abs = t === "*" || t === "." ? cwd : path.resolve(cwd, C.expandHome(t));
    // The project itself, the brain, a repository, or a folder the project is inside of.
    if (danger.has(abs) || path.basename(abs) === ".git" || (project + path.sep).startsWith(abs.replace(/\/+$/, "") + path.sep)) {
      return flag("destructive-rm", `rm -r on "${t}" deletes the project, the brain or a repository.`, t);
    }
  }
  return null;
}

// Team rules from guard.json "blockedCommands": [{ "command": "terraform apply", "why": "..." }].
// The first word must be the command; the other words must appear in order (flags in between are fine).
function matchesBlockedCommand(words, rule) {
  const want = String(rule.command || "").trim().split(/\s+/).filter(Boolean);
  if (!want.length || !words.length || path.basename(words[0]) !== want[0]) return false;
  let i = 1;
  for (const w of words.slice(1)) {
    if (i < want.length && (want[i] === "*" || w === want[i])) i++;
  }
  return i === want.length;
}

// git commands that only say something about a path (is it ignored, is it tracked, which commits touched it)
// never show what is in the file, so naming a secret file there is fine. Anything that can print or search
// the content (a patch, a pickaxe search, a line history) is not on this list.
const GIT_SHOWS_CONTENT = /^(-p|-u|--patch|-c|--cc|-U\d*|--unified|--word-diff|--color-words|-S|-G|--pickaxe|-L)/;
function gitNamesPathOnly(args) {
  const sub = args.find((a) => !a.startsWith("-"));
  if (["check-ignore", "ls-files", "status", "rm", "mv", "restore", "checkout", "update-index", "ls-tree", "check-attr"].includes(sub)) return true;
  if (sub === "diff") return args.some((a) => /^--(stat|shortstat|numstat|name-only|name-status|quiet)$/.test(a)) && !args.some((a) => GIT_SHOWS_CONTENT.test(a));
  if (sub === "log" || sub === "rev-list") return !args.some((a) => GIT_SHOWS_CONTENT.test(a));
  return false;
}

// "git tag" with no name only lists tags. It changes git state when it creates, moves, signs or deletes one.
function gitTagWrites(rest) {
  if (rest.some((a) => /^(-d|--delete|-a|--annotate|-s|--sign|-f|--force|-m|--message|-F|--file|-u|--local-user|-e|--edit)/.test(a))) return true;
  if (rest.some((a) => /^(-l|--list|-n\d*|--contains|--no-contains|--merged|--no-merged|--points-at|--sort|--format|--column|-v|--verify)/.test(a))) return false;
  return rest.some((a) => !a.startsWith("-"));
}

// The commands inside $( ... ) and backticks, wherever they are, double quotes included: the shell runs them all.
// Nothing inside single quotes is run, so that is left alone.
function substitutions(cmd, keptOuter) {
  const out = [];
  let quote = null;
  // The output of $( ... ) is kept, not printed, when it goes into a variable: X=$(...), export X=$(...),
  // export $(...). Reading a secret that way only uses it.
  const keptAt = (i) => Boolean(keptOuter) || /(?:^|[\s;&|(])(?:(?:export|declare|local|readonly|typeset)\s+(?:-\w+\s+)*)?[A-Za-z_][A-Za-z0-9_]*=["']?$/.test(cmd.slice(0, i)) || /(?:^|[\s;&|(])export\s+["']?$/.test(cmd.slice(0, i));
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (quote === "'") { if (c === "'") quote = null; continue; }
    if (c === "\\") { i++; continue; }
    if (c === "'" && quote === null) { quote = "'"; continue; }
    if (c === '"') { quote = quote === '"' ? null : '"'; continue; }
    if (c === "$" && cmd[i + 1] === "(" && cmd[i + 2] !== "(") {
      let depth = 1;
      let j = i + 2;
      for (; j < cmd.length && depth > 0; j++) { if (cmd[j] === "(") depth++; else if (cmd[j] === ")") depth--; }
      const inner = cmd.slice(i + 2, depth === 0 ? j - 1 : j);
      const kept = keptAt(i);
      out.push({ text: inner, kept }, ...substitutions(inner, kept));
      i = j - 1;
      continue;
    }
    if (c === "`") {
      const j = cmd.indexOf("`", i + 1);
      if (j > i) { const inner = cmd.slice(i + 1, j); const kept = keptAt(i); out.push({ text: inner, kept }, ...substitutions(inner, kept)); i = j; }
    }
  }
  return out;
}

// The same text with every $( ... ) and backtick part taken out. Each of those is checked as a command of its
// own, with what is known about where its output goes, so it must not be read again as words of the command
// around it.
function withoutSubstitutions(cmd) {
  let out = "";
  let quote = null;
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (quote === "'") { if (c === "'") quote = null; out += c; continue; }
    if (c === "\\") { out += c + (cmd[i + 1] || ""); i++; continue; }
    if (c === "'" && quote === null) { quote = "'"; out += c; continue; }
    if (c === '"') { quote = quote === '"' ? null : '"'; out += c; continue; }
    if (c === "$" && cmd[i + 1] === "(" && cmd[i + 2] !== "(") {
      let depth = 1;
      let j = i + 2;
      for (; j < cmd.length && depth > 0; j++) { if (cmd[j] === "(") depth++; else if (cmd[j] === ")") depth--; }
      out += "SUBST";
      i = j - 1;
      continue;
    }
    if (c === "`") {
      const j = cmd.indexOf("`", i + 1);
      if (j > i) { out += "SUBST"; i = j; continue; }
    }
    out += c;
  }
  return out;
}

// What a command does with a secret file it names, if anything the guard should speak up about.
// Returns { cand, what } or null.
function secretExposure(name, args, seg, cwd, guard, project) {
  const secretIn = (words) => {
    for (const w of words) for (const cand of wordPathCandidates(w)) if (isSecret(cand, cwd, guard, project)) return cand;
    return null;
  };
  if (name === "curl" || name === "wget") {
    const cand = secretIn(args.filter((w) => w.includes("@")).map((w) => w.slice(w.indexOf("@"))));
    return cand ? { cand, what: `${name} sends ${cand}, a file that looks like a secret.` } : null;
  }
  if (COPIES.has(name)) {
    const plain = args.filter((a) => !a.startsWith("-"));
    if (plain.length < 2) return null;
    const dest = plain[plain.length - 1];
    const cand = secretIn(plain.slice(0, -1));
    if (!cand) return null;
    // A copy that keeps a secret's name stays a secret the guard watches: releases/42/.env, .env.backup.
    // A folder, or a place named by a variable, keeps the file's own name.
    let folder = dest.endsWith("/") || dest.includes("$");
    if (!folder) { try { folder = fs.statSync(path.resolve(cwd, C.expandHome(dest))).isDirectory(); } catch (err) { folder = false; } }
    if (folder || isSecret(dest, cwd, guard, project)) return null;
    return { cand, what: `${name} puts ${cand}, a file that looks like a secret, at ${dest}, where the guard no longer watches it.` };
  }
  if (name === "dd") {
    const cand = secretIn(args.filter((a) => a.startsWith("if=")));
    const to = (args.find((a) => a.startsWith("of=")) || "").slice(3);
    if (!cand || (to && isSecret(to, cwd, guard, project))) return null;
    return { cand, what: `dd copies ${cand}, a file that looks like a secret, to ${to || "the screen"}.` };
  }
  if (PACKS.has(name)) {
    const cand = secretIn(args);
    return cand ? { cand, what: `${name} packs ${cand}, a file that looks like a secret, into an archive.` } : null;
  }
  if (name === "git") {
    if (gitNamesPathOnly(args)) return null;
    const cand = secretIn(args);
    return cand ? { cand, what: `git on ${cand} can show or commit a file that looks like a secret.` } : null;
  }
  let shows = PRINTS.has(name);
  if (SEARCHES.has(name)) shows = !quietSearch(args);
  if (name === "diff" || name === "cmp") shows = !quietCompare(name, args);
  if (name === "sed" || name === "perl") shows = name === "sed" && !inPlace(name, args);
  // Printed into a variable, into a pipe that ends in a count or a checksum, or to nowhere: nothing is shown.
  if (!shows || seg.silent) return null;
  const cand = secretIn(args);
  return cand ? { cand, what: `${name} on ${cand} shows a file that looks like a secret.` } : null;
}

function checkSegment(seg, cwd, guard, project, agent) {
  const words = stripWrappers(seg.words);
  const name = words.length ? path.basename(words[0]) : "";
  const args = words.slice(1);

  // Removing the crew is a person's decision. Showing the plan is fine for anyone; applying it is
  // blocked for crew members and asks the person in the main session.
  const uninstalls = words.some((w) => /(^|\/)uninstall\.js$/.test(w) && /crew/.test(path.resolve(cwd, C.expandHome(w))));
  if (uninstalls && words.includes("apply")) {
    if (agent === "main") return flag("crew-uninstall", "this removes Project Crew from the project. The brain stays.", "uninstall");
    return deny("Blocked by crew guard: removing the crew is a person's decision. A person runs /crew-uninstall.", "crew-uninstall");
  }

  // The live test of the approval prompt (doctor.js --ask). It is always a question, whatever the team set,
  // and nothing changes whichever way it is answered.
  if (words.some((w) => /(^|\/)doctor\.js$/.test(w)) && words.includes("--ask")) {
    return ask("Crew guard: this is a test of the approval prompt. Nothing changes whichever way you answer.", "ask-test", "doctor");
  }

  // The crew's tool for changing a guard rule. Looking is free; a change is the person's to approve.
  const setsGuard = words.findIndex((w) => /(^|\/)guard-set\.js$/.test(w));
  if (setsGuard >= 0 && words[setsGuard + 1] && words[setsGuard + 1] !== "list") {
    if (agent !== "main") return deny("Blocked by crew guard: crew members don't change the guard. Tell the main session what you need.", "self-protect");
    return flag("self-protect", `this changes the guard's rules: ${words.slice(setsGuard + 1, setsGuard + 3).join(" ")}.`, `guard-set ${words.slice(setsGuard + 1, setsGuard + 3).join(" ")}`);
  }

  // A crew tool that changes something outside the folder (a calendar, for example). Reading with it is free,
  // a change asks the person first, and only the main session uses it.
  const toolAt = words.findIndex((w) => Object.prototype.hasOwnProperty.call(guard.toolAsk || {}, path.basename(w)));
  if (toolAt >= 0) {
    const tool = guard.toolAsk[path.basename(words[toolAt])] || {};
    const what = tool.what || "something outside this folder";
    if (agent !== "main") return deny(`Blocked by crew guard: only the main session uses ${what}. Give the main session what you found, and it will do it with the person.`, "crew-tool");
    const verb = words[toolAt + 1] || "";
    if ((tool.verbs || []).includes(verb)) return flag("crew-tool-write", `"${verb}" changes ${what}.`, `${path.basename(words[toolAt])} ${verb}`);
  }

  for (const rule of guard.blockedCommands || []) {
    if (matchesBlockedCommand(words, rule)) {
      return flag("team-blocked-command", `${rule.command} is on this team's never-run list. ${rule.why || "A person runs it, outside the crew."}`.trim(), rule.command);
    }
  }

  // A dry run changes nothing, and neither does asking how a rollout is going.
  const onlyLooks = words.some((w) => /^--dry-run(=(?!false$|none$|off$|0$).*)?$/.test(w)) || (name === "kubectl" && args[0] === "rollout" && ["status", "history"].includes(args[1]));
  for (const command of onlyLooks ? [] : guard.deployCommands || []) {
    if (matchesBlockedCommand(words, { command })) {
      return flag("deploy-command", `${command} changes a real environment.`, command, (guard.companyDeploys || []).includes(command));
    }
  }

  for (const r of seg.redirects) {
    // Reading a secret into a command shows it; writing one shows nothing new.
    if (r.op === "<" && isSecret(r.target, cwd, guard, project)) {
      return flag("secret-file", `this reads ${r.target}, which looks like a secret, into a command.`, r.target, isCompanySecret(r.target, cwd, guard, project));
    }
    if (r.op !== "<" && isSelfProtected(r.target, cwd, guard, project)) return selfProtectDecision(r.target, agent);
    if (r.op !== "<" && isCrewDefinition(r.target, cwd, guard, project)) return crewDefinitionDecision(r.target, agent);
  }

  const exposed = name ? secretExposure(name, args, seg, cwd, guard, project) : null;
  if (exposed) return flag("secret-file", exposed.what, exposed.cand, isCompanySecret(exposed.cand, cwd, guard, project));

  const modifies = MODIFY_COMMANDS.has(name) || inPlace(name, args);
  if (modifies) {
    for (const w of args) {
      for (const cand of wordPathCandidates(w)) {
        if (isSelfProtected(cand, cwd, guard, project)) return selfProtectDecision(cand, agent);
        if (isCrewDefinition(cand, cwd, guard, project)) return crewDefinitionDecision(cand, agent);
      }
    }
  }

  if (name === "git") {
    const d = checkGit(args, cwd, guard);
    if (d) return d;
  }
  if (name === "rm") {
    const d = checkRm(args, cwd, guard, project);
    if (d) return d;
  }
  if (name === "gh" && args[0] === "pr" && (args[1] === "merge" || (args[1] === "review" && args.includes("--approve")))) {
    return flag("merge-approve", "this merges or approves a pull request.", `pr ${args[1]}`);
  }

  const agentRule = guard.agentRules[agent];
  if (agentRule && agentRule.writeOnly) {
    const gitSub = name === "git" ? args.find((a) => !a.startsWith("-")) : null;
    const gitWrite = Boolean(gitSub) && (["commit", "push", "merge", "rebase", "reset", "checkout", "switch", "cherry-pick", "revert"].includes(gitSub) || (gitSub === "tag" && gitTagWrites(args.slice(args.indexOf(gitSub) + 1))));
    const inScope = (p) => C.matchAny(C.resolvePaths(p, cwd)[0], agentRule.writeOnly, project);
    const outsideRedirect = seg.redirects.some((r) => r.op !== "<" && !DISCARD_TARGETS.has(r.target) && !/^&\d*-?$/.test(r.target) && !inScope(r.target));
    // A file-changing command is fine when every file it names is inside the agent's own area.
    let outsideModify = false;
    if (modifies) {
      const targets = modifyTargets(name, args);
      outsideModify = targets.length === 0 || targets.some((t) => !inScope(t));
    }
    if (outsideModify || gitWrite || outsideRedirect) {
      const shown = C.redact([name].concat(args.slice(0, 2)).join(" "), 60);
      return deny(`Blocked by crew guard: \`${shown}\` changes ${guard.crewType === "software" ? "code or git state" : "files outside its own area"}, and the ${agent} agent doesn't. Hand this to ${builderText(guard)}.`, "agent-scope");
    }
  }
  return null;
}

function checkBash(input, cwd, guard, project, agent) {
  const cmd = String(input.command || "");
  // A download piped into a shell, or into an interpreter that is given nothing else to run, is run as code.
  // "curl ... | python3 -m json.tool" or "| node -e ..." only reads the download as data: that is fine.
  let piped = null;
  if (/\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z|da|k)?sh\b|\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(python3?|node|perl|ruby)\s*(-\s*)?($|[|;&)\n])/.test(cmd)) {
    piped = settle(flag("curl-pipe-shell", "this pipes a download into a shell, which runs code nobody reviewed.", "pipe"), guard);
    if (piped && piped.kind === "deny") return piped;
  }
  // The command line itself, then every command the shell would run inside it: $( ... ) and backticks,
  // including the ones written inside double quotes.
  let asking = piped;
  for (const line of [{ text: cmd, kept: false }].concat(substitutions(cmd))) {
    // Follow "cd" inside the command, so "cd docs; sed -i ... page.md" is checked against docs/page.md.
    let here = cwd;
    const segs = splitShell(withoutSubstitutions(line.text));
    segs.forEach((seg, i) => {
      // Where does what this command prints go? Into a variable, to nowhere, or down a pipe that ends in a
      // command printing none of it: then nothing is shown.
      let end = i;
      while (segs[end].pipe && end + 1 < segs.length) end++;
      seg.silent = line.kept || seg.redirects.some((r) => r.op.startsWith(">") && r.target === "/dev/null") || (end > i && silentSink(stripWrappers(segs[end].words)));
    });
    for (const seg of segs) {
      const words = stripWrappers(seg.words);
      if (words[0] === "cd") {
        const to = words[1] && words[1] !== "-" ? words[1] : null;
        if (to) here = path.resolve(here, to.startsWith("~") ? path.join(os.homedir(), to.slice(1)) : to);
        continue;
      }
      const d = settle(checkSegment(seg, here, guard, project, agent), guard);
      // A block anywhere in the command wins over a question about one part of it.
      if (d && d.kind === "deny") return d;
      if (d && !asking) asking = d;
    }
  }
  return asking;
}

// ---------- MCP ----------

// crew-mcp-* members read for the crew. They write only where the team turned writes on for that server.
function mcpWritesAllowed(project, agent, server) {
  if (!/^crew-mcp-/.test(agent || "")) return true;
  const s = (C.loadSettings(project).mcp.servers || {})[server];
  return Boolean(s && s.writes === true);
}

function checkMcp(toolName, guard, agent, project) {
  const parts = toolName.split("__");
  const server = parts[1] || "";
  const op = parts.slice(2).join("_");
  const words = op.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase().split(/[_\-.]+/).filter(Boolean);
  if (!words.length) return null;
  if (MCP_READ_VERBS.has(words[0])) return null;
  const blockWord = words.find((w) => guard.mcp.block.includes(w));
  if (blockWord) {
    return flag("mcp-block", `${op} on ${server} merges, approves, declines or deletes something there.`, `${server} ${op}`, (guard.companyMcpBlock || []).includes(blockWord));
  }
  const askWord = words.find((w) => guard.mcp.ask.includes(w));
  if (askWord && !mcpWritesAllowed(project, agent, server)) {
    return deny(`Blocked by crew guard: ${op} changes ${server}, and the ${agent} member only reads. A person can turn writes on for this server in .claude/crew/settings.json (mcp.servers).`, "mcp-read-only");
  }
  if (askWord) {
    return flag("mcp-write", `${op} changes ${server}.`, `${server} ${op}`);
  }
  return null;
}

// ---------- main ----------

function decide(payload, project) {
  const guard = loadGuard(project);
  if (guard.enabled === false) return null;
  const tool = payload.tool_name || "";
  const input = payload.tool_input || {};
  const cwd = payload.cwd || project;
  const agent = C.agentOf(payload);
  // A file tool that writes over a file that is there counts as an edit of it.
  const isThere = (p) => { try { return Boolean(p) && fs.existsSync(path.resolve(cwd, C.expandHome(String(p)))); } catch (err) { return true; } };
  if (FILE_TOOLS.has(tool)) return settle(checkFileTool(tool, tool === "Write" ? Object.assign({}, input, { existing: isThere(input.file_path) }) : input, cwd, guard, project, agent), guard);
  if (tool === "Grep" || tool === "Glob") return settle(checkSearchTool(tool, input, cwd, guard, project), guard);
  if (tool === "Bash") return checkBash(input, cwd, guard, project, agent);
  if (tool === "apply_patch") return checkPatch(input, cwd, guard, project, agent);
  if (tool.startsWith("mcp__")) return settle(checkMcp(tool, guard, agent, project), guard);
  return null;
}

function target(payload) {
  const input = (payload && payload.tool_input) || {};
  return C.redact(input.file_path || input.notebook_path || input.command || input.path || input.pattern || (payload && payload.tool_name) || "", 200);
}

// The key a yes is remembered under: the rule and what the question was about.
const approvalKey = (decision) => `${decision.rule}:${decision.scope || ""}`;

function audit(payload, project, event, rule) {
  if (process.env.CREW_SELFTEST) return;
  C.appendLine(C.auditFile(project), {
    ts: new Date().toISOString(),
    session: payload && payload.session_id,
    agent: C.agentOf(payload),
    event,
    tool: payload && payload.tool_name,
    target: target(payload),
    rule,
  });
}

// ---------- handing a question to Codex ----------
// Codex asks the person before a command that one of its rules marks "prompt". It finds the command by reading
// the shell line, and it can only read a plain line: a program name and arguments that are bare words or
// single-quoted text. The usual way to write a quote inside single quotes ('it'\''s') is more than it reads:
// it then takes the line for something it does not know, matches no rule, and runs it without asking. So the
// line handed over is kept plain. The command is there for the person to read, with every single quote shown as
// a lookalike character; what is run afterwards is the command as it was written, taken from the guard's record.
const PLAIN_WORD = /^[A-Za-z0-9_\/.:=@%+,-]+$/;
const SHOWN_LIMIT = 4000;
function shownCommand(command) {
  let s = String(command).replace(/'/g, "\u02bc").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ");
  if (s.length > SHOWN_LIMIT) s = `${s.slice(0, SHOWN_LIMIT)} ... (${s.length - SHOWN_LIMIT} more characters)`;
  return `'${s}'`;
}
// The line Codex is given in place of the command, or null when it cannot be written plainly.
function handoff(project, cwd, rule, id, command) {
  const tool = path.relative(cwd, path.join(C.crewDir(project), "tools", "ask.js")) || "ask.js";
  if (tool.includes("'")) return null;
  return `node --title=${X.askTitle(rule)} ${PLAIN_WORD.test(tool) ? tool : `'${tool}'`} ${id} ${shownCommand(command)}`;
}
// Is this a line Codex can read: bare words and single-quoted texts, nothing else?
function isPlainLine(line) {
  let rest = String(line);
  while (rest.length) {
    const m = rest.match(/^(?:[A-Za-z0-9_\/.:=@%+,-]+|'[^']*')(?: +|$)/);
    if (!m) return false;
    rest = rest.slice(m[0].length);
  }
  return true;
}

function answer(permissionDecision, reason, more) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: Object.assign({ hookEventName: "PreToolUse", permissionDecision, permissionDecisionReason: reason }, more || {}) }));
}

function emit(decision, payload, project) {
  const session = payload && payload.session_id;
  const cwd = (payload && payload.cwd) || project;
  if (decision.kind === "ask") {
    // A yes given a short while ago to the same question, in this session, still counts. The test of the
    // prompt itself is asked every time.
    if (decision.rule !== "ask-test" && C.approved(project, session, approvalKey(decision))) return;
    const record = { rule: decision.rule, key: approvalKey(decision), session, ts: Date.now(), cwd, mode: payload.permission_mode || null };
    if (TOOL !== "codex") {
      // Claude Code asks the person itself. The record lets the hook that runs after the call remember the yes.
      if (!process.env.CREW_SELFTEST) C.writeAsk(project, C.callId(payload), record);
      audit(payload, project, "ask", decision.rule);
      return answer("ask", decision.reason);
    }
    // Codex. A hook cannot ask there, but Codex asks by itself before a command that one of its rules names.
    // Setup wrote such rules (.codex/rules/crew.rules), so a shell command that needs a yes is handed to a small
    // tool those rules name: Codex shows its own approval prompt, and the tool runs the command after a yes.
    if (payload.permission_mode === "bypassPermissions") {
      // The person started Codex with every approval switched off. There is nobody to ask, and they said so.
      audit(payload, project, "allowed-unasked", decision.rule);
      return;
    }
    if (payload.tool_name === "Bash") {
      const command = String((payload.tool_input || {}).command || "");
      const id = C.askId(JSON.stringify([session, command, Date.now()]));
      const wrapped = handoff(project, cwd, decision.rule, id, command);
      if (wrapped && isPlainLine(wrapped)) {
        C.writeAsk(project, id, Object.assign(record, { command }));
        audit(payload, project, "ask", decision.rule);
        return answer("allow", decision.reason, { updatedInput: Object.assign({}, payload.tool_input, { command: wrapped }) });
      }
      // The folder's own path has a quote in it, so no plain line can name the crew's tool. Say so, not "blocked".
      decision = deny(`Crew guard: ${decision.reason.replace(/^Crew guard: /, "")} The guard cannot hand this question to Codex from here, because the path of this folder has a quote character in it. Run the command from the project's own folder, or tell the person.`, decision.rule);
      decision.plain = true;
      audit(payload, project, "blocked", decision.rule);
      return answer("deny", decision.reason);
    }
    // Codex asks about shell commands only. A file change is sent back to be made as one, and then it is asked.
    const what = decision.reason.replace(/^Crew guard: /, "").replace(/ Approve only if you asked for it\.$/, "");
    if (payload.tool_name === "apply_patch") {
      const guardFile = /guard\.json/.test(String((payload.tool_input || {}).command || "")) && decision.rule === "self-protect";
      decision = deny(`Crew guard: this is not blocked. It needs the person's yes, and Codex can only ask them about a shell command, not about a patch. ${what} ${guardFile ? `To change what a guard rule does, run this now: ${HOW_TO_SET} ("list" in place of the rule shows them all).` : "Make this same change now with one shell command that names the file (a redirect, cp, tee or sed -i)."} Codex will ask the person, and the change is made when they say yes. Doing it this way is what the guard wants, not a way around it.`, decision.rule);
      decision.plain = true;
    } else {
      decision = deny(`Blocked by crew guard: ${what} The guard has no way to put a question about this kind of tool call to the person in Codex. If they want Codex's own approvals to decide these, run: node .claude/crew/tools/guard-set.js ${decision.rule} allow`, decision.rule);
      decision.plain = true;
    }
  }
  audit(payload, project, "blocked", decision.rule);
  const tail = decision.plain ? "" : ` Don't try another way to do this. Tell the person what was blocked and why you needed it.${decision.wayOut ? ` If they want it allowed, they can tell you to change the rule: ${HOW_TO_SET}. The guard asks them before that change is made.` : ""}`;
  answer("deny", decision.reason + tail);
}

// Codex runs this when it is about to show its own approval prompt. For one of the guard's questions, that is
// the proof the person was asked: the tool that runs the command afterwards checks for it. Nothing is answered
// here, so Codex shows the prompt as usual.
function noteAsked(payload, project) {
  const command = String(((payload && payload.tool_input) || {}).command || "");
  const m = command.match(/--title=crew-guard-[a-z-]+ \S*ask\.js'? ([a-f0-9]{6,})\b/);
  if (!m) return;
  const record = C.readAsk(project, m[1]);
  if (record) C.writeAsk(project, m[1], Object.assign(record, { asked: Date.now() }));
}

async function main() {
  const { payload, error } = await C.readStdin();
  const project = C.projectDir(payload);
  if (payload && payload.hook_event_name === "PermissionRequest") {
    try { noteAsked(payload, project); } catch (err) { /* the tool then refuses to run, which is the safe side */ }
    return;
  }
  if (!payload) {
    emit(deny(`Crew guard could not read the tool call (${error}). Blocked to be safe.`, "guard-error"), payload, project);
    return;
  }
  let decision;
  try {
    decision = decide(payload, project);
  } catch (err) {
    decision = deny(`Crew guard error, blocked to be safe: ${err.message}`, "guard-error");
  }
  if (decision) emit(decision, payload, project);
}

if (require.main === module) main();

module.exports = {
  DEFAULT_DECISIONS,
  settle,
  handoff,
  isPlainLine,
  shownCommand,
  patchTargets, decide, splitShell, stripWrappers, checkMcp, DEFAULT_GUARD };
