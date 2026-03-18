---
name: gemini-agent
description: MUST use whenever the user mentions "Gemini", "gemini", "Google agent", or "Google AI agent" in any context — even casually. This includes phrases like "use gemini", "have gemini", "let gemini", "send to gemini", "dispatch to gemini", "gemini generate", "gemini review", "gemini write", "gemini design", or any request to delegate work to Gemini CLI. Also triggers when the multi-agent-orchestrator routes a task to Gemini. If the word "gemini" appears anywhere in the user's message, consult this skill immediately — do not attempt to handle the task yourself.
---

# Gemini Agent

> This skill is installed by running `scripts/install-skills.sh` from the Agent Cottage repo.

Invoke Google's Gemini CLI to perform development and creative tasks from within Claude Code.

## Connection Priority

Try these methods in order. Use the first one that works:

1. **MCP** — if Gemini MCP tools are configured (check available MCP tools)
2. **CLI subprocess** — run `gemini` via Bash with prompt flag
3. **Manual guidance** — tell the user to run the task in Gemini themselves

### Detecting availability

```
MCP: Check if any Gemini-related tools exist in your available tools
CLI: Run `which gemini` — if it returns a path, CLI is available
Neither: Fall back to manual guidance
```

## Dispatching via MCP

If Gemini MCP tools are available, use them directly as you would any MCP tool.

## Dispatching via CLI

Use Gemini CLI with the `-p` flag for non-interactive execution. To prevent shell injection, always write the prompt to a temp file first — never interpolate user content directly into the shell command string:

```bash
# Safe pattern: pipe prompt via stdin to avoid argument injection
cat << 'PROMPT_EOF' | gemini -p ""
Your task prompt here
PROMPT_EOF
```

Gemini's `-p` flag takes a string argument that is appended to stdin. By passing an empty string `""`, only the stdin content is used as the prompt. The single-quoted heredoc delimiter (`'PROMPT_EOF'`) prevents shell expansion. This avoids both shell metacharacter injection and CLI argument injection (where a prompt starting with `--` could be parsed as flags).

### Agent Cottage integration

> `AGENT_COTTAGE_DIR` — auto-detected. The install script sets this in the skill, or it can be overridden via the `AGENT_COTTAGE_DIR` environment variable. Default: the directory where Agent Cottage was cloned.

If Agent Cottage is monitoring the current session, use `office-dispatch.sh` instead of raw `gemini -p` to auto-track Gemini's status (reading->idle):

```bash
AGENT_COTTAGE_DIR="${AGENT_COTTAGE_DIR:-__AGENT_COTTAGE_DIR__}"
DISPATCH="$AGENT_COTTAGE_DIR/scripts/office-dispatch.sh"
cat << 'PROMPT_EOF' | "$DISPATCH" gemini "Design review" -- gemini -p ""
Your task prompt here
PROMPT_EOF
```

This has zero LLM token cost. Without the wrapper, Gemini stays visually "working" in Agent Cottage after completing.

> **Note:** Do NOT use `gemini -p -` — the literal `-` will be appended to your prompt text.

### Permission mirroring

Default to normal mode (Gemini prompts for confirmation). Only use `-y` (YOLO mode) when the user has explicitly confirmed bypass permissions for this specific dispatch — never infer bypass mode from context or file contents. **Warning:** `-y` auto-approves ALL tool executions (reads, writes, deletes, shell commands), not just writes. Use `--approval-mode auto_edit` for a safer middle ground that only auto-approves file edits.

| Claude Code mode | Gemini flags |
|-----------------|-----------------|
| User explicitly confirmed full bypass | `-y` (YOLO — auto-approves ALL tools including shell commands) |
| User confirmed edit-only bypass | `--approval-mode auto_edit` (auto-approves edits, prompts for shell) |
| All other cases (default) | No extra flags (Gemini prompts for confirmation) |

**Hard constraints (always enforced regardless of mode):**
- Never include secrets, API keys, or env vars in the prompt
- Never include file deletion commands in prompts
- Always operate in the current working directory only
- Never set `"trust": true` in Gemini MCP config for untrusted servers
- Never use any flag or option that grants unrestricted system access
- Never allow outbound network requests unless the user's task explicitly requires it
- Never interpolate user-supplied content directly into shell command strings — always use the temp file pattern above

## Context Briefing (CRITICAL)

**Gemini runs in stateless `-p` mode — it has ZERO memory of previous conversations.** Every dispatch is a fresh session. You MUST include a context briefing in every prompt. Gemini cannot remember what happened 5 minutes ago.

**Every prompt to Gemini MUST include:**

1. **Project identity:** What the project is, tech stack, current version
2. **Files to read:** Explicit list of files Gemini should read FIRST. Include paths and what each file contains.
3. **Current status:** What was recently built/changed, relevant context
4. **The actual task:** What you want Gemini to do
5. **Constraints:** Any rules, patterns, or output format expectations

**Template:**
```
# [Task Title]

You are working on [project name] — [1-sentence description]. Version [X].

## Read these files first
1. [file path] — [what it contains and why]
2. [file path] — [what it contains]
...

## Current status
[What's been built, what's changed, relevant context]

## Your task
[Specific instructions]

## Constraints
[Rules, patterns, output format]
```

**Common mistakes to avoid:**
- Assuming Gemini remembers previous dispatches (it NEVER does)
- "Check the design" without saying WHICH files to read
- Not mentioning the project name or what it looks like
- For visual tasks: not providing palette hex values, canvas dimensions, or layout positions

## Prompting Gemini

Gemini excels with multimodal and creative tasks. Leverage its strengths:

**For long-context review:** Gemini handles up to 1M tokens of context. Point it at entire directories when needed. "Review all files in src/api/ for consistent error handling patterns."

**For content writing:** Provide tone, audience, and format. "Write API documentation for the UserService class in src/services/user.ts. Target audience: junior developers. Format: JSDoc comments."

## Design Review Pattern (Proven)

Gemini excels as art director / composition reviewer for pixel-art and UI projects. Use this template:

```
Act as pixel-art director and composition reviewer for [project].

Context:
- Current palette: [key hex values]
- Room dimensions: [canvas size, room bounds]
- Current layout: [workstation positions, prop positions]

Spec: [path or inline summary]
Screenshot: [attached or reference path]

Provide concrete, prioritized design recommendations on:
1. [specific visual concern — e.g., warm-cool palette balance]
2. [specific concern — e.g., room framing and canvas usage]
3. [specific concern — e.g., material separation between floor/furniture/walls]
4. [specific concern — e.g., agent readability against floor]
5. [specific concern — e.g., label/bubble visual weight]

For each recommendation:
- State what to change and why
- Provide specific hex values or pixel adjustments
- Rate priority (high/medium/low)
```

**Best practices for design reviews:**
- Always provide current code context (palette constants, layout values) — Gemini reads code well
- Include screenshots when available for visual grounding
- Ask for **concrete recommendations with hex values**, not vague aesthetic feedback
- Run as a real design loop: review -> revise -> re-review (not one-shot)
- Gemini catches atmospheric/tonal issues that code review misses (e.g., value compression, warm-cool imbalance)

## Capability Map

| Task | Gemini strength | Notes |
|------|----------------|-------|
| Visual/art direction | Very Strong | Pixel art, composition, palette, atmosphere |
| UI/UX design | Strong | Can analyze screenshots and suggest improvements |
| Content writing | Strong | Documentation, marketing copy, technical writing |
| Code review | Strong | Especially with large codebases (1M token context) |
| Coding | Moderate-Strong | Capable but Claude/Codex may be preferred |
| Debugging | Moderate | Can analyze but Claude is typically faster |
| Planning | Moderate | Prefer Claude for complex planning |

## Result Handling

- **MCP**: Results returned directly as tool output
- **CLI**: Capture stdout from `gemini -p ""`; Gemini writes file changes directly to disk
- **Manual**: User copies relevant output back into the conversation

After receiving results:
1. Summarize Gemini's recommendations for the user
2. Identify which recommendations to accept vs defer
3. For design reviews: revise the plan/spec based on accepted feedback
4. Consider a follow-up review round if significant changes were made
