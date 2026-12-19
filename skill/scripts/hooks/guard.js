#!/usr/bin/env node
// Project Crew guard (PreToolUse). Decides allow, ask or deny for file tools, shell commands and MCP calls,
// for the main session and every crew member. Fails closed: if it cannot decide, it blocks.
"use strict";

const path = require("path");
const os = require("os");
const { execFileSync } = require("child_process");
const C = require("../lib/common");

const FILE_TOOLS = new Set(["Read", "Edit", "Write", "MultiEdit", "NotebookEdit"]);
const WRITE_TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);
const READ_ONLY_COMMANDS = new Set(["ls", "stat", "test", "[", "file", "which", "type"]);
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
  secretAllow: [".env.example", ".env.sample", ".env.template", "*.pub"],
  selfProtectedPaths: [".claude/settings.json", ".claude/settings.local.json", ".claude/crew/**", ".mcp.json"],
  // Files that define the crew. Crew members can't change them; the main session asks the person first.
  crewDefinitionPaths: [".claude/agents/**", ".claude/skills/**", ".claude/rules/crew*.md"],
  agentRules: {},
  blockedCommands: [],
  // Commands that change a real environment. No crew agent runs them; a person does, outside the crew.
  deployCommands: ["kubectl apply", "kubectl create", "kubectl delete", "kubectl replace", "kubectl patch", "kubectl scale", "kubectl rollout", "kubectl set", "kubectl edit", "kubectl drain", "helm install", "helm upgrade", "helm rollback", "helm uninstall", "helm delete", "terraform apply", "terraform destroy", "terraform import", "tofu apply", "tofu destroy", "argocd app sync", "argocd app rollback", "argocd app delete", "spin pipeline execute", "gh workflow run", "gh release create", "mvn deploy", "mvnw deploy", "gradle publish", "gradlew publish", "npm publish", "docker push", "podman push"],
  mcp: { block: ["merge", "approve", "decline", "delete", "remove"], ask: ["create", "update", "add", "comment", "post", "edit", "transition", "assign", "upload", "put", "patch", "set", "move", "link", "publish", "write", "reply", "send", "forward", "respond"] },
};
// These defaults are what a project gets when its guard.json is missing or leaves a list out.
// They match templates/guard.json; tests/run-skills.js checks that they still do.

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
  }
  // The files that set the crew up for Codex are protected like the ones for Claude Code, also in a project
  // whose guard.json was written before Codex was supported.
  for (const p of [".codex/hooks.json", ".codex/config.toml", ".codex/rules/**"]) if (!(guard.selfProtectedPaths || []).includes(p)) guard.selfProtectedPaths = (guard.selfProtectedPaths || []).concat([p]);
  for (const p of [".codex/agents/crew-*.toml", ".agents/skills/crew-*/**"]) if (!(guard.crewDefinitionPaths || []).includes(p)) guard.crewDefinitionPaths = (guard.crewDefinitionPaths || []).concat([p]);
  // The company's rules file is one of the crew's definition files, also in a project whose guard.json is older.
  if (!(guard.crewDefinitionPaths || []).includes(".claude/rules/crew-company.md")) guard.crewDefinitionPaths = (guard.crewDefinitionPaths || []).concat([".claude/rules/crew-company.md"]);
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
  constructor(kind, reason, rule) {
    this.kind = kind;
    this.reason = reason;
    this.rule = rule;
  }
}
const deny = (reason, rule) => new Decision("deny", reason, rule);
const ask = (reason, rule) => new Decision("ask", reason, rule);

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
  if (agent === "main") return ask(`Crew guard: ${target} defines a crew agent or skill. Approve only if you want this change. /crew-setup is the usual way to change the crew.`, "crew-definition");
  return deny(`Blocked by crew guard: ${target} defines a crew agent or skill. Crew members don't change the crew; a person does, through /crew-setup.`, "crew-definition");
}

function checkFileTool(tool, input, cwd, guard, project, agent) {
  const target = input.file_path || input.notebook_path;
  if (!target) return null;
  const secret = isSecret(target, cwd, guard, project);
  if (secret) return deny(`Blocked by crew guard: ${path.basename(target)} looks like a secret (${secret}). Secrets stay out of the AI's context.`, "secret-file");
  if (WRITE_TOOLS.has(tool)) {
    const self = isSelfProtected(target, cwd, guard, project);
    if (self) return deny(`Blocked by crew guard: ${self} is crew or ${appOf(self)} settings. A person changes these, not an agent.`, "self-protect");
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

// Codex changes files with one "apply_patch" call. The patch names each file it adds, changes, deletes or
// moves. Each one is checked as a write. A patch whose files can't be read is blocked.
// Whose settings a protected file is, for the words of a block.
const appOf = (file) => (/(^|\/)\.(codex|agents)\//.test(String(file)) ? "Codex" : "Claude");

function patchTargets(text) {
  const out = [];
  for (const line of String(text || "").split("\n")) {
    const m = line.match(/^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+?)\s*$/);
    if (m) out.push(m[1]);
  }
  return out;
}

function checkPatch(input, cwd, guard, project, agent) {
  const targets = patchTargets(input.command || input.patch || input.input);
  if (!targets.length) return deny("Blocked by crew guard: this patch does not say which files it changes.", "guard-error");
  let asking = null;
  for (const t of targets) {
    const d = checkFileTool("Write", { file_path: t }, cwd, guard, project, agent);
    if (d && d.kind === "deny") return d;
    if (d && !asking) asking = d;
  }
  return asking;
}

function checkSearchTool(tool, input, cwd, guard, project) {
  if (input.path && isSecret(input.path, cwd, guard, project)) {
    return deny(`Blocked by crew guard: ${path.basename(input.path)} looks like a secret.`, "secret-file");
  }
  // Grep's pattern searches file contents; only its glob (and Glob's pattern) names files.
  const glob = tool === "Glob" ? input.pattern : input.glob;
  if (glob) {
    const asName = path.join(cwd, path.basename(String(glob).replace(/\*\*\//g, "")).replace(/[*?]/g, ""));
    if (/env|pem|key|credential|secret|p12|jks|netrc|id_/i.test(glob) && isSecret(asName, cwd, guard, project)) {
      return deny(`Blocked by crew guard: the search pattern ${glob} targets secret files.`, "secret-file");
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
      return deny("Blocked by crew guard: force push. History on shared branches is never rewritten by an agent.", "force-push");
    }
    if (flags.some((f) => f === "--mirror" || f === "--all")) {
      return deny("Blocked by crew guard: pushing all branches at once. Push one feature branch instead.", "push-all");
    }
    const refspecs = positional.slice(1);
    if (refspecs.some((r) => r.startsWith("+"))) {
      return deny("Blocked by crew guard: a + refspec is a force push.", "force-push");
    }
    const deleting = flags.includes("--delete") || shortFlags.includes("d");
    if (refspecs.length === 0) {
      const branch = currentBranch(dir);
      if (!branch) return deny("Blocked by crew guard: could not tell which branch this push targets. Name the branch explicitly.", "push-unknown");
      if (isProtectedBranch(branch, guard)) {
        return deny(`Blocked by crew guard: push to ${branch}. Push a feature branch and open a pull request.`, "protected-branch");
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
        const verb = deleting || spec.startsWith(":") ? "delete" : "push to";
        return deny(`Blocked by crew guard: ${verb} ${dst.replace(/^refs\/heads\//, "")}. Push a feature branch and open a pull request.`, "protected-branch");
      }
    }
    return null;
  }
  if (sub === "reset" && rest.includes("--hard")) {
    const branch = currentBranch(dir);
    if (!branch || isProtectedBranch(branch, guard)) {
      return deny(`Blocked by crew guard: git reset --hard on ${branch || "an unknown branch"}.`, "destructive-git");
    }
  }
  if (sub === "clean" && rest.some((a) => /^-[a-zA-Z]*f/.test(a)) && rest.some((a) => /^-[a-zA-Z]*[dxX]/.test(a))) {
    return deny("Blocked by crew guard: git clean with -d or -x deletes untracked work, including notes.", "destructive-git");
  }
  if (sub === "branch" && rest.some((a) => ["-D", "-d", "--delete"].includes(a))) {
    const target = rest.find((a) => !a.startsWith("-"));
    if (target && isProtectedBranch(target, guard)) {
      return deny(`Blocked by crew guard: deleting ${target}.`, "protected-branch");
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
    if (danger.has(abs) || path.basename(abs) === ".git" || t === ".." || t.startsWith("../..")) {
      return deny(`Blocked by crew guard: rm -r on "${t}" deletes the project, the brain or a repository.`, "destructive-rm");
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
  if (["check-ignore", "ls-files", "status"].includes(sub)) return true;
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
function substitutions(cmd) {
  const out = [];
  let quote = null;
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
      out.push(inner, ...substitutions(inner));
      i = j - 1;
      continue;
    }
    if (c === "`") {
      const j = cmd.indexOf("`", i + 1);
      if (j > i) { const inner = cmd.slice(i + 1, j); out.push(inner, ...substitutions(inner)); i = j; }
    }
  }
  return out;
}

function checkSegment(seg, cwd, guard, project, agent) {
  const words = stripWrappers(seg.words);
  const name = words.length ? path.basename(words[0]) : "";
  const args = words.slice(1);

  // Removing the crew is a person's decision. Showing the plan is fine for anyone; applying it is
  // blocked for crew members and asks the person in the main session.
  const uninstalls = words.some((w) => /(^|\/)uninstall\.js$/.test(w) && /crew/.test(path.resolve(cwd, C.expandHome(w))));
  if (uninstalls && words.includes("apply")) {
    if (agent === "main") return ask("Crew guard: this removes Project Crew from the project. Approve only if you want the crew gone. The brain stays.", "crew-uninstall");
    return deny("Blocked by crew guard: removing the crew is a person's decision. A person runs /crew-uninstall.", "crew-uninstall");
  }

  // A crew tool that changes something outside the folder (a calendar, for example). Reading with it is free,
  // a change asks the person first, and only the main session uses it.
  const toolAt = words.findIndex((w) => Object.prototype.hasOwnProperty.call(guard.toolAsk || {}, path.basename(w)));
  if (toolAt >= 0) {
    const tool = guard.toolAsk[path.basename(words[toolAt])] || {};
    const what = tool.what || "something outside this folder";
    if (agent !== "main") return deny(`Blocked by crew guard: only the main session uses ${what}. Give the main session what you found, and it will do it with the person.`, "crew-tool");
    const verb = words[toolAt + 1] || "";
    if ((tool.verbs || []).includes(verb)) return ask(`Crew guard: "${verb}" changes ${what}. Approve only if you asked for exactly this change.`, "crew-tool-write");
  }

  for (const rule of guard.blockedCommands || []) {
    if (matchesBlockedCommand(words, rule)) {
      return deny(`Blocked by crew guard: ${rule.command} is on this team's never-run list. ${rule.why || "A person runs it, outside the crew."}`.trim(), "team-blocked-command");
    }
  }

  for (const command of guard.deployCommands || []) {
    if (matchesBlockedCommand(words, { command })) {
      return deny(`Blocked by crew guard: ${command} changes a real environment. A person runs deploys, outside the crew. Write the steps in a release plan instead.`, "deploy-command");
    }
  }

  for (const r of seg.redirects) {
    if (isSecret(r.target, cwd, guard, project)) {
      return deny(`Blocked by crew guard: reading or writing ${r.target} through the shell. It looks like a secret.`, "secret-file");
    }
    if (r.op !== "<" && isSelfProtected(r.target, cwd, guard, project)) {
      return deny(`Blocked by crew guard: writing ${r.target}. A person changes crew and ${appOf(r.target)} settings.`, "self-protect");
    }
    if (r.op !== "<" && isCrewDefinition(r.target, cwd, guard, project)) return crewDefinitionDecision(r.target, agent);
  }

  if (name && !READ_ONLY_COMMANDS.has(name) && !(name === "git" && gitNamesPathOnly(args))) {
    for (const w of args) {
      for (const cand of wordPathCandidates(w)) {
        if (isSecret(cand, cwd, guard, project)) {
          return deny(`Blocked by crew guard: ${name} on ${cand}. It looks like a secret, and secrets stay out of the AI's context.`, "secret-file");
        }
      }
    }
  }

  const modifies = MODIFY_COMMANDS.has(name) || (name === "sed" && args.some((a) => /^-[a-zA-Z]*i/.test(a) || a.startsWith("--in-place"))) || (name === "perl" && args.some((a) => /^-[a-zA-Z]*i/.test(a)));
  if (modifies) {
    for (const w of args) {
      for (const cand of wordPathCandidates(w)) {
        if (isSelfProtected(cand, cwd, guard, project)) {
          return deny(`Blocked by crew guard: ${name} on ${cand}. A person changes crew and ${appOf(cand)} settings.`, "self-protect");
        }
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
    return deny("Blocked by crew guard: merging or approving a pull request is a person's decision.", "merge-approve");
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
  if (/\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z|da|k)?sh\b|\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(python3?|node|perl|ruby)\b/.test(cmd)) {
    return deny("Blocked by crew guard: piping a download into a shell runs code nobody reviewed.", "curl-pipe-shell");
  }
  // The command line itself, then every command the shell would run inside it: $( ... ) and backticks,
  // including the ones written inside double quotes.
  let asking = null;
  for (const line of [cmd].concat(substitutions(cmd))) {
    // Follow "cd" inside the command, so "cd docs; sed -i ... page.md" is checked against docs/page.md.
    let here = cwd;
    for (const seg of splitShell(line)) {
      const words = stripWrappers(seg.words);
      if (words[0] === "cd") {
        const to = words[1] && words[1] !== "-" ? words[1] : null;
        if (to) here = path.resolve(here, to.startsWith("~") ? path.join(os.homedir(), to.slice(1)) : to);
        continue;
      }
      const d = checkSegment(seg, here, guard, project, agent);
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
    return deny(`Blocked by crew guard: ${op} on ${server}. Merging, approving, declining and deleting are a person's decision.`, "mcp-block");
  }
  const askWord = words.find((w) => guard.mcp.ask.includes(w));
  if (askWord && !mcpWritesAllowed(project, agent, server)) {
    return deny(`Blocked by crew guard: ${op} changes ${server}, and the ${agent} member only reads. A person can turn writes on for this server in .claude/crew/settings.json (mcp.servers).`, "mcp-read-only");
  }
  if (askWord) {
    return ask(`Crew guard: ${op} changes ${server}. Approve only if you want the crew to make this change.`, "mcp-write");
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
  if (FILE_TOOLS.has(tool)) return checkFileTool(tool, input, cwd, guard, project, agent);
  if (tool === "Grep" || tool === "Glob") return checkSearchTool(tool, input, cwd, guard, project);
  if (tool === "Bash") return checkBash(input, cwd, guard, project, agent);
  if (tool === "apply_patch") return checkPatch(input, cwd, guard, project, agent);
  if (tool.startsWith("mcp__")) return checkMcp(tool, guard, agent, project);
  return null;
}

function target(payload) {
  const input = (payload && payload.tool_input) || {};
  return C.redact(input.file_path || input.notebook_path || input.command || input.path || input.pattern || (payload && payload.tool_name) || "", 200);
}

function emit(decision, payload, project) {
  // Codex has no way for a hook to ask the person: an "ask" is let through there. So under Codex a question
  // becomes a block, with words that say why and what the person can do.
  if (TOOL === "codex" && decision.kind === "ask") {
    decision = deny(`${decision.reason.replace(/^Crew guard: /, "Blocked by crew guard: ").replace(/ Approve only if[^.]*\./, "")} Codex cannot stop to ask you here, so the crew does not do this. If you want it done, do it yourself, outside the crew.`, decision.rule);
  }
  if (!process.env.CREW_SELFTEST) C.appendLine(C.auditFile(project), {
    ts: new Date().toISOString(),
    session: payload && payload.session_id,
    agent: C.agentOf(payload),
    event: decision.kind === "deny" ? "blocked" : "ask",
    tool: payload && payload.tool_name,
    target: target(payload),
    rule: decision.rule,
  });
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: decision.kind, permissionDecisionReason: decision.kind === "deny" ? `${decision.reason} Don't try another way to do this. Tell the person what was blocked and why you needed it.` : decision.reason },
  }));
}

async function main() {
  const { payload, error } = await C.readStdin();
  const project = C.projectDir(payload);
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
  patchTargets, decide, splitShell, stripWrappers, checkMcp, DEFAULT_GUARD };
