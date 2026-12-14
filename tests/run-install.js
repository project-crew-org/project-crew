#!/usr/bin/env node
// The npm package: what it ships, the installer command (npx project-crew), and updating a kit that was
// installed that way. Everything runs in a throwaway home folder, and nothing talks to the npm registry.
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const bin = path.join(root, "bin/project-crew.js");
const results = [];
const check = (name, ok, detail) => { results.push(Boolean(ok)); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + detail}`); };
const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return null; } };
const linkOf = (f) => { try { return fs.readlinkSync(f); } catch (e) { return null; } };
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "crew-install-")));

// ---- the package
const pkg = JSON.parse(read(path.join(root, "package.json")));
const kitVersion = read(path.join(root, "skill/VERSION")).trim();
check("the package has the kit's name and version, and one command", pkg.name === "project-crew" && pkg.version === kitVersion && pkg.bin["project-crew"] === "bin/project-crew.js" && fs.existsSync(bin), `${pkg.name} ${pkg.version} vs ${kitVersion}`);
check("the package ships only the kit, its docs and the installer", JSON.stringify(pkg.files) === '["bin/","skill/","docs/","CHANGELOG.md","README.md","LICENSE","NOTICE"]' && pkg.license === "Apache-2.0" && pkg.engines.node === ">=18" && !pkg.author && !pkg.dependencies, JSON.stringify(pkg.files));
const packed = spawnSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: root, encoding: "utf8" });
if (packed.status === 0) {
  const files = JSON.parse(packed.stdout)[0].files.map((f) => f.path);
  check("what npm would publish has the kit and nothing private", files.includes("skill/SKILL.md") && files.includes("bin/project-crew.js") && files.some((f) => /^skill\/crews\/[^/]+\/crew\.json$/.test(f)) && !files.some((f) => /^(private|tests)\//.test(f) || /CLAUDE\.local\.md|\.env/.test(f)), files.filter((f) => /^(private|tests)\//.test(f)).join(", "));
} else {
  console.log("SKIP  npm is not on this machine, so the packed file list was not checked");
}

// ---- the installer
const home = path.join(tmp, "home");
fs.mkdirSync(path.join(home, ".claude", "skills", "crew-mine"), { recursive: true });
const env = Object.assign({}, process.env, { HOME: home, CLAUDE_CONFIG_DIR: "", PROJECT_CREW_HOME: "" });
const cli = (...args) => { const r = spawnSync("node", [bin, ...args], { encoding: "utf8", env }); return { code: r.status, out: r.stdout + r.stderr }; };
const kitHome = path.join(home, ".project-crew");
const skills = path.join(home, ".claude", "skills");
const shared = fs.readdirSync(path.join(root, "skill/shortcuts")).sort();

let r = cli();
check("npx project-crew copies the kit into its own folder in the home folder", r.code === 0 && read(path.join(kitHome, "skill/SKILL.md")) === read(path.join(root, "skill/SKILL.md")) && JSON.parse(read(path.join(kitHome, "install.json"))).via === "npm" && Boolean(read(path.join(kitHome, "CHANGELOG.md"))), r.out);
check("the licence comes with the kit, and goes into a project with the crew's files", /Apache License\s+Version 2\.0/.test(read(path.join(kitHome, "LICENSE")) || "") && /Copyright 2026 The Project Crew authors/.test(read(path.join(kitHome, "NOTICE")) || "") && read(path.join(root, "LICENSE")).length > 11000 && /read\(path\.join\(KIT, "\.\.", f\)\)/.test(read(path.join(root, "skill/scripts/setup/crew-setup.js"))), "licence files");
check("it links the kit and the commands every crew shares, and no crew's own commands", linkOf(path.join(skills, "crew")) === path.join(kitHome, "skill") && shared.every((s) => linkOf(path.join(skills, s)) === path.join(kitHome, "skill/shortcuts", s)) && !fs.existsSync(path.join(skills, "crew-build")) && !fs.existsSync(path.join(skills, "crew-about")), fs.readdirSync(skills).join(", "));
check("it says what to do next", new RegExp(`Project Crew ${kitVersion.replace(/\./g, "\\.")} installed`).test(r.out) && /run \/crew-setup/.test(r.out), r.out);
check("the person's own crew- folder is left alone", fs.statSync(path.join(skills, "crew-mine")).isDirectory() && linkOf(path.join(skills, "crew-mine")) === null, "changed");
const setup = spawnSync("node", [path.join(skills, "crew/scripts/setup/detect-stack.js"), tmp], { encoding: "utf8", env });
check("the installed kit runs from there: it finds its kinds of crew", setup.status === 0 && JSON.parse(setup.stdout).crewTypes.length >= 1, setup.stdout.slice(0, 200) + setup.stderr);
r = cli("install");
check("running it again is safe", r.code === 0 && linkOf(path.join(skills, "crew")) === path.join(kitHome, "skill") && fs.readdirSync(skills).filter((d) => d.startsWith("crew")).length === shared.length + 2, r.out + fs.readdirSync(skills));
r = cli("check");
check("check says what is installed and how", new RegExp(`Project Crew ${kitVersion.replace(/\./g, "\\.")} \\(installed with npm\\)`).test(r.out), r.out);

// ---- someone who had a clone before
const cloneHome = path.join(tmp, "clone-home");
fs.mkdirSync(path.join(cloneHome, ".claude", "skills"), { recursive: true });
fs.symlinkSync(path.join(root, "skill"), path.join(cloneHome, ".claude", "skills", "crew"));
fs.symlinkSync(path.join(root, "skill/shortcuts/crew-gone"), path.join(cloneHome, ".claude", "skills", "crew-gone"));
r = spawnSync("node", [bin], { encoding: "utf8", env: Object.assign({}, env, { HOME: cloneHome }) });
check("a link to a clone is replaced, and the installer says so", r.status === 0 && /It now points to this kit/.test(r.stdout) && linkOf(path.join(cloneHome, ".claude/skills/crew")) === path.join(cloneHome, ".project-crew/skill"), r.stdout + r.stderr);
check("a link an older install left to a command that is gone is cleared", !fs.existsSync(path.join(cloneHome, ".claude/skills/crew-gone")) && linkOf(path.join(cloneHome, ".claude/skills/crew-gone")) === null, "still there");

// ---- things in the way
const blocked = path.join(tmp, "blocked-home");
fs.mkdirSync(path.join(blocked, ".claude", "skills", "crew"), { recursive: true });
r = spawnSync("node", [bin], { encoding: "utf8", env: Object.assign({}, env, { HOME: blocked }) });
check("a real folder named crew in the skills folder is not replaced", r.status === 1 && /already exists and isn't a link to this kit/.test(r.stderr) && fs.statSync(path.join(blocked, ".claude/skills/crew")).isDirectory(), r.stdout + r.stderr);
const taken = path.join(tmp, "taken-home");
fs.mkdirSync(path.join(taken, ".project-crew"), { recursive: true });
fs.writeFileSync(path.join(taken, ".project-crew/notes.txt"), "mine\n");
r = spawnSync("node", [bin], { encoding: "utf8", env: Object.assign({}, env, { HOME: taken }) });
check("a folder of the person's own with the kit's name is not overwritten", r.status === 1 && /wasn't made by this installer/.test(r.stderr) && read(path.join(taken, ".project-crew/notes.txt")) === "mine\n", r.stdout + r.stderr);

// ---- updating a kit that was installed with npm (npm and npx are stand-ins here)
const fakeNpm = path.join(tmp, "fake-npm.js");
fs.writeFileSync(fakeNpm, '#!/usr/bin/env node\nconsole.log(process.env.FAKE_LATEST || "0.0.0");\n', { mode: 0o755 });
const fakeNpx = path.join(tmp, "fake-npx.js");
fs.writeFileSync(fakeNpx, `#!/usr/bin/env node
const fs = require("fs"); const path = require("path");
const kit = process.env.PROJECT_CREW_HOME;
if (process.argv.slice(2).join(" ") !== "--yes project-crew@latest install" || !kit) { console.error("unexpected call: " + process.argv.slice(2).join(" ")); process.exit(1); }
fs.writeFileSync(path.join(kit, "skill/VERSION"), "9.9.0\\n");
fs.writeFileSync(path.join(kit, "CHANGELOG.md"), "# Changelog\\n\\n## 9.9.0\\n\\n- A made-up new thing.\\n\\n## ${kitVersion}\\n\\n- Older.\\n");
`, { mode: 0o755 });
const updater = path.join(kitHome, "skill/scripts/tools/kit-update.js");
const upd = (args, extra) => { const x = spawnSync("node", [updater, ...args], { encoding: "utf8", env: Object.assign({}, env, { CREW_NPM: fakeNpm, CREW_NPX: fakeNpx }, extra) }); return x.stdout + x.stderr; };
let out = upd(["check"], { FAKE_LATEST: kitVersion });
check("update check on an npm install: asks the registry, and says when it is up to date", /installed with npm/.test(out) && new RegExp(`Latest in the repository: ${kitVersion.replace(/\./g, "\\.")}`).test(out) && /The kit is up to date/.test(out), out);
out = upd(["check"], { FAKE_LATEST: "9.9.0" });
check("update check on an npm install: finds a newer version", /A newer kit is available: 9\.9\.0\./.test(out) && /What's new is listed after the update/.test(out), out);
out = upd(["pull"]);
check("update on an npm install: runs the package's installer and lists what is new", new RegExp(`Kit updated from ${kitVersion.replace(/\./g, "\\.")} to 9\\.9\\.0\\.`).test(out) && /- A made-up new thing\./.test(out) && !/- Older\./.test(out), out);

// ---- removing it
r = cli("uninstall");
check("uninstall removes the links and the kit's folder, and nothing of the person's", r.code === 0 && !fs.existsSync(kitHome) && linkOf(path.join(skills, "crew")) === null && !shared.some((s) => fs.existsSync(path.join(skills, s))) && fs.existsSync(path.join(skills, "crew-mine")), r.out + fs.readdirSync(skills));
r = cli("uninstall");
check("uninstall with nothing installed says so", r.code === 0 && /Nothing to remove/.test(r.out), r.out);

const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed.`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
