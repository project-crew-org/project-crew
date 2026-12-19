#!/usr/bin/env bash
# Install Project Crew for this user: links the kit's skill into ~/.claude/skills/crew.
#   ./install.sh            install, or update the link
#   ./install.sh --check    show what's installed
#   ./install.sh --uninstall
set -euo pipefail

KIT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILL_SRC="$KIT/skill"
SKILLS_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills"
TARGET="$SKILLS_DIR/crew"
SHORTCUTS="$SKILL_SRC/shortcuts"
VERSION="$(cat "$SKILL_SRC/VERSION" 2>/dev/null || echo unknown)"

case "${1:-}" in
  --uninstall)
    for s in "$SHORTCUTS"/crew-*; do
      link="$SKILLS_DIR/$(basename "$s")"
      if [ -L "$link" ] && [ "$(readlink "$link")" = "$s" ]; then rm "$link"; fi
    done
    if [ -L "$TARGET" ] && [ "$(readlink "$TARGET")" = "$SKILL_SRC" ]; then
      command -v node >/dev/null && node "$SKILL_SRC/scripts/tools/codex-user.js" uninstall
      rm "$TARGET"
      echo "Removed $TARGET. Projects keep their own copy of the hooks in .claude/crew/."
    else
      echo "Nothing to remove: $TARGET isn't a link to this kit."
    fi
    exit 0 ;;
  --check)
    if [ -L "$TARGET" ]; then
      echo "$TARGET -> $(readlink "$TARGET") (kit version $VERSION)"
      linked=0; for s in "$SHORTCUTS"/crew-*; do [ -L "$SKILLS_DIR/$(basename "$s")" ] && linked=$((linked + 1)); done
      echo "Commands: $linked of $(ls -d "$SHORTCUTS"/crew-* | wc -l | tr -d ' ') linked (type /crew- to see them)"
    else echo "Not installed."; fi
    exit 0 ;;
  "") ;;
  *) echo "Usage: ./install.sh [--check|--uninstall]"; exit 2 ;;
esac

command -v node >/dev/null || { echo "Project Crew needs Node.js 18 or newer on PATH."; exit 1; }
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 18 ] || { echo "Project Crew needs Node.js 18 or newer (found $(node -v))."; exit 1; }

mkdir -p "$SKILLS_DIR"
if [ -e "$TARGET" ] && [ ! -L "$TARGET" ]; then
  echo "$TARGET already exists and isn't a link to this kit. Move it away first, then run this again."
  exit 1
fi
if [ -L "$TARGET" ] && [ "$(readlink "$TARGET")" != "$SKILL_SRC" ]; then
  echo "$TARGET points to $(readlink "$TARGET"). Replacing it with this kit."
fi
ln -sfn "$SKILL_SRC" "$TARGET"
# The commands every crew shares (/crew-setup, /crew-list, /crew-help ...). The commands of one kind of crew
# are added to a project by /crew-setup, so a folder only shows the commands of its own crew.
for s in "$SHORTCUTS"/crew-*; do
  link="$SKILLS_DIR/$(basename "$s")"
  if [ -e "$link" ] && [ ! -L "$link" ]; then echo "Skipped $link: it exists and isn't a link to this kit."; continue; fi
  ln -sfn "$s" "$link"
done
# A link an older install left behind, to a command that now comes with the project's crew.
for link in "$SKILLS_DIR"/crew-*; do
  [ -L "$link" ] || continue
  case "$(readlink "$link")" in "$SKILL_SRC"/*) [ -e "$link" ] || rm "$link" ;; esac
done
chmod +x "$SKILL_SRC"/scripts/hooks/*.js "$SKILL_SRC"/scripts/tools/*.js "$SKILL_SRC"/scripts/setup/*.js 2>/dev/null || true
echo "Project Crew $VERSION installed: $TARGET -> $SKILL_SRC"
# The same commands for Codex, when Codex is on this computer.
node "$SKILL_SRC/scripts/tools/codex-user.js" install
echo "Next: open a Claude session in a project and run /crew-setup. It adds the commands for that project's crew."
