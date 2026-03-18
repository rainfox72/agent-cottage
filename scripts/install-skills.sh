#!/usr/bin/env bash
# Install Agent Cottage skills into Claude Code
# Usage: ./scripts/install-skills.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
AGENT_COTTAGE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
SKILLS_DIR="$HOME/.claude/skills"

echo "Installing Agent Cottage skills..."
echo "  Agent Cottage dir: $AGENT_COTTAGE_DIR"
echo "  Skills target: $SKILLS_DIR"
echo ""

# Install each skill
for skill_dir in "$AGENT_COTTAGE_DIR/skills"/*/; do
  skill_name=$(basename "$skill_dir")
  target_dir="$SKILLS_DIR/$skill_name"

  mkdir -p "$target_dir"

  # Copy SKILL.md with path substitution
  sed "s|__AGENT_COTTAGE_DIR__|$AGENT_COTTAGE_DIR|g" "$skill_dir/SKILL.md" > "$target_dir/SKILL.md"

  # Copy any additional files (like references/)
  if [ -d "$skill_dir/references" ]; then
    cp -r "$skill_dir/references" "$target_dir/"
  fi

  echo "  installed: $skill_name"
done

echo ""
echo "Skills installed! Available slash commands:"
echo "  /agent-cottage        — Start monitoring session"
echo "  /agent-cottage-stop   — Stop monitoring"
echo ""
echo "Prerequisites:"
echo "  - Node.js (for running the server)"
echo "  - Claude Code CLI (for hooks)"
echo "  - Optional: Codex CLI, Gemini CLI (for multi-agent)"
echo ""
echo "Quick start:"
echo "  cd $AGENT_COTTAGE_DIR"
echo "  npm install"
echo "  npm run dev"
echo "  # Then in any Claude Code session:"
echo "  /agent-cottage"
