// Shared helpers for Project Crew hooks and tools. Node stdlib only.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

function readStdin() {
  return new Promise((resolve) => {
    let raw = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => (raw += chunk));
    process.stdin.on("end", () => {
      try {
        resolve({ payload: JSON.parse(raw || "{}"), raw });
      } catch (err) {
        resolve({ payload: null, raw, error: String(err) });
      }
    });
    process.stdin.on("error", (err) => resolve({ payload: null, raw, error: String(err) }));
  });
}

function projectDir(payload) {
  if (process.env.CLAUDE_PROJECT_DIR) return process.env.CLAUDE_PROJECT_DIR;
  // A tool that gives only the folder the session is in: the project is the nearest folder upward that has a crew.
  const start = (payload && payload.cwd) || process.cwd();
  for (let dir = path.resolve(start); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, ".claude", "crew", "config.json"))) return dir;
    if (dir === path.dirname(dir)) return start;
  }
}

function crewDir(project) {
  return path.join(project, ".claude", "crew");
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    return fallback;
  }
}

function loadConfig(project) {
  return readJson(path.join(crewDir(project), "config.json"), {});
}

// The crew's brain folder when a config or spec doesn't name one. Setup always writes "brainDir", so this
// only applies to a project whose config is missing or incomplete.
const DEFAULT_BRAIN_DIR = "crew-knowledge";

// The team's own settings (.claude/crew/settings.json). Setup creates the file once; upgrades only add new keys.
// Every reader gets these defaults for anything the file doesn't set.
const DEFAULT_SETTINGS = {
  guard: {
    // A yes to one of the guard's questions also covers the same question for this many minutes, in the same
    // session. 0: ask every time.
    rememberMinutes: 30,
  },
  freshness: {
    verifyDays: 90, // a section not verified for this many days counts as expired
    briefLines: 3, // at most this many freshness lines in the session brief
    minChangedFiles: 1, // a section is flagged when at least this many files it covers changed since it was verified
  },
  brief: {
    staleDays: 7, // CURRENT-STATE.md older than this gets a warning in the session brief
  },
  crew: {
    members: {}, // "<member>": false leaves a member out (takes effect after /crew-setup --upgrade)
  },
  models: {
    // Cost and speed. "balanced": each member runs on the model its job needs. "economy": the members that judge
    // and plan (opus) run on sonnet, and sessions are summarised sooner. "quality": the members that do the work
    // (sonnet) run on opus, and no session limits are set. Takes effect after /crew-setup --upgrade.
    profile: "balanced",
    members: {}, // "<member>": "opus" | "sonnet" | "haiku" | "inherit": one member's model, whatever the profile
  },
  session: {
    tune: true, // false: the kit sets no session limits in .claude/settings.json, only its hooks and the session agent
  },
  crewMain: {
    fullTools: false, // true: crew-main keeps every built-in tool (takes effect after /crew-setup --upgrade, in a new tab)
    // Built-in tools crew-main leaves out unless fullTools is true. Used rarely, and each costs 1,000 to 2,000 tokens a session.
    leaveOut: ["Monitor", "Workflow", "CronCreate", "CronDelete", "CronList", "ScheduleWakeup", "EnterWorktree", "ExitWorktree", "NotebookEdit", "ReportFindings"],
  },
  // Optional parts of this folder's kind of crew, by name: true or false. Setup fills in the ones this computer
  // can run. Takes effect after /crew-setup --upgrade.
  addons: {},
  mcp: {
    model: "haiku", // model for the crew-mcp-* members: they fetch and summarise
    servers: {}, // "<server>": { "use": "main" | "member" | "off", "writes": false }
  },
};

function mergeDefaults(defaults, given) {
  const out = {};
  for (const [k, v] of Object.entries(defaults)) {
    const g = given && given[k];
    out[k] = v && typeof v === "object" && !Array.isArray(v) ? mergeDefaults(v, g) : g !== undefined && g !== null && typeof g === typeof v ? g : v;
  }
  for (const [k, g] of Object.entries(given || {})) if (!(k in out)) out[k] = g;
  return out;
}

function loadSettings(project) {
  return mergeDefaults(DEFAULT_SETTINGS, readJson(path.join(crewDir(project), "settings.json"), {}));
}

// The local calendar day as YYYY-MM-DD (not UTC, so an evening entry doesn't land on tomorrow).
function today(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Who is acting: a crew member (subagent) or the main session.
// The agent the project's sessions start as (config "mainAgent", set by setup), or null.
// Hooks report its name as agent_type even for the main session, so it counts as "main".
let mainAgentCache;
function mainAgentOf(payload) {
  if (mainAgentCache === undefined) mainAgentCache = loadConfig(projectDir(payload)).mainAgent || null;
  return mainAgentCache;
}

function agentOf(payload) {
  if (payload && payload.agent_type && payload.agent_type === mainAgentOf(payload) && !payload.agent_id) return "main";
  if (payload && payload.agent_type) return payload.agent_type;
  if (payload && payload.agent_id) return "subagent";
  return "main";
}

const REDACTIONS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, "[private key]"],
  [/\b(authorization|proxy-authorization)\s*:\s*\S+(\s+\S+)?/gi, "$1: [redacted]"],
  [/\bbearer\s+[A-Za-z0-9._~+\/=-]{8,}/gi, "Bearer [redacted]"],
  [/(--?(?:password|passwd|token|secret|api[_-]?key|client[_-]?secret))(=|\s+)("[^"]*"|'[^']*'|\S+)/gi, "$1$2[redacted]"],
  [/(password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|client[_-]?secret)(\s*=)("[^"]*"|'[^']*'|[^\s,;&|]+)/gi, "$1$2[redacted]"],
  [/\b(password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|client[_-]?secret)(\s*:\s?)("[^"]*"|'[^']*'|[^\s,;&|]+)/gi, "$1$2[redacted]"],
  [/\bAKIA[0-9A-Z]{16}\b/g, "[aws key]"],
  [/\b(gh[pousr]_[A-Za-z0-9]{20,})\b/g, "[token]"],
  [/:\/\/([^\/\s:@]+):([^\/\s@]+)@/g, "://$1:[redacted]@"],
  [/\b[A-Za-z0-9+\/]{48,}={0,2}\b/g, "[long value]"],
];

function redact(text, max = 300) {
  let out = String(text == null ? "" : text);
  for (const [pattern, replacement] of REDACTIONS) out = out.replace(pattern, replacement);
  out = out.replace(/\s+/g, " ").trim();
  return out.length > max ? out.slice(0, max) + "..." : out;
}

function appendLine(file, obj) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify(obj) + "\n");
  } catch (err) {
    // Logging must never break a session.
  }
}

function auditFile(project, date = new Date()) {
  return path.join(crewDir(project), "audit", today(date) + ".jsonl");
}

function expandHome(p) {
  if (p === "~") return os.homedir();
  if (p.startsWith("~/")) return path.join(os.homedir(), p.slice(2));
  return p;
}

// Small glob to regex: ** any depth, * one segment, ? one char.
function globToRegex(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        const slashAfter = glob[i + 2] === "/";
        re += slashAfter ? "(?:.*/)?" : ".*";
        i += slashAfter ? 2 : 1;
      } else {
        re += "[^/]*";
      }
    } else if (c === "?") {
      re += "[^/]";
    } else if ("\\^$+.()|{}[]".includes(c)) {
      re += "\\" + c;
    } else {
      re += c;
    }
  }
  return new RegExp("^" + re + "$");
}

// Does an absolute path match a pattern? Patterns without "/" match the file name.
// Patterns starting with "~/" or "/" match absolute paths; others match the path relative to the project.
function matchPath(absPath, pattern, project) {
  const pat = expandHome(pattern);
  if (!pat.includes("/")) return globToRegex(pat).test(path.basename(absPath));
  if (path.isAbsolute(pat)) return globToRegex(pat).test(absPath);
  const rel = path.relative(project, absPath).split(path.sep).join("/");
  if (rel.startsWith("..")) return globToRegex("**/" + pat.replace(/^\*\*\//, "")).test(absPath);
  return globToRegex(pat).test(rel);
}

function matchAny(absPath, patterns, project) {
  return (patterns || []).find((p) => matchPath(absPath, p, project)) || null;
}

// Resolve a path the way the tool will see it, plus its real target if it is a symlink.
function resolvePaths(p, cwd) {
  const abs = path.resolve(cwd || process.cwd(), expandHome(String(p)));
  const out = [abs];
  try {
    const real = fs.realpathSync(abs);
    if (real !== abs) out.push(real);
  } catch (err) {
    // The file may not exist yet; the plain path is enough.
  }
  return out;
}

// ---------- the guard's questions ----------
// When the guard wants the person's yes, it keeps a small record of the question until it is answered, and it
// remembers a yes for a while so the same question is not asked again and again. Both live in the crew's
// state folder, which is never pushed.

const crypto = require("crypto");

function askId(text) {
  return crypto.createHash("sha256").update(String(text)).digest("hex").slice(0, 10);
}

// What identifies one tool call. The guard keys its question on it, and the hook that runs after the call
// finds the question again by it.
function callId(payload) {
  const input = (payload && payload.tool_input) || {};
  const what = input.file_path || input.notebook_path || input.command || input.path || input.pattern || "";
  return askId(JSON.stringify([payload && payload.session_id, payload && payload.tool_name, String(what)]));
}

function askFile(project, id) {
  return path.join(crewDir(project), "state", "asks", `${String(id).replace(/[^a-z0-9]/gi, "")}.json`);
}

function writeAsk(project, id, record) {
  const file = askFile(project, id);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // Questions that were never answered are thrown away after a day, so the folder stays small.
  try {
    for (const f of fs.readdirSync(path.dirname(file))) {
      const old = path.join(path.dirname(file), f);
      if (Date.now() - fs.statSync(old).mtimeMs > 24 * 3600 * 1000) fs.unlinkSync(old);
    }
  } catch (err) { /* tidying up is not worth failing for */ }
  fs.writeFileSync(file, JSON.stringify(record) + "\n");
}

function readAsk(project, id) {
  return readJson(askFile(project, id), null);
}

function removeAsk(project, id) {
  try { fs.unlinkSync(askFile(project, id)); } catch (err) { /* already gone */ }
}

function approvalsFile(project) {
  return path.join(crewDir(project), "state", "approvals.json");
}

// Did the person say yes to this question (rule and what it was about) a short while ago, in this session?
function approved(project, session, key) {
  const all = readJson(approvalsFile(project), {});
  const until = ((all || {})[String(session || "")] || {})[key];
  return typeof until === "number" && until > Date.now();
}

function rememberApproval(project, session, key) {
  const minutes = Number((loadSettings(project).guard || {}).rememberMinutes);
  if (!(minutes > 0) || !key) return;
  const file = approvalsFile(project);
  const all = readJson(file, {}) || {};
  const now = Date.now();
  // Answers that ran out are dropped, so the file stays small.
  for (const s of Object.keys(all)) {
    for (const k of Object.keys(all[s] || {})) if (!(all[s][k] > now)) delete all[s][k];
    if (!Object.keys(all[s] || {}).length) delete all[s];
  }
  const s = String(session || "");
  all[s] = Object.assign({}, all[s], { [key]: now + minutes * 60000 });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(all) + "\n");
}

module.exports = {
  askId,
  callId,
  writeAsk,
  readAsk,
  removeAsk,
  approved,
  rememberApproval,
  readStdin,
  projectDir,
  crewDir,
  readJson,
  loadConfig,
  DEFAULT_BRAIN_DIR,
  loadSettings,
  mainAgentOf,
  mergeDefaults,
  DEFAULT_SETTINGS,
  today,
  agentOf,
  redact,
  appendLine,
  auditFile,
  expandHome,
  globToRegex,
  matchPath,
  matchAny,
  resolvePaths,
};
