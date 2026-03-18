---
name: multi-agent-orchestrator
description: MUST use whenever the user asks to route, dispatch, or coordinate tasks across multiple AI agents (Codex, Gemini, Claude). Triggers on phrases like "use the best agent", "which agent should handle", "dispatch this to", "route this to", "best tool for this", "multi-agent", "coordinate between", or any request involving agent selection or task delegation without naming a specific agent. Also MUST trigger when the user gives a compound task that should be split across agents (e.g., "review code AND write documentation"). If the user asks who should handle something, or wants to leverage multiple agents in parallel, consult this skill immediately — do not make routing decisions without it.
---

# Multi-Agent Orchestrator

> This skill is installed by running `scripts/install-skills.sh` from the Agent Cottage repo.

Route tasks to the best available agent (Claude, Codex, or Gemini) based on configurable preferences, then dispatch via the appropriate per-tool skill.

## Routing Flow

```
1. Parse task type from user request
2. Check for user override ("use Codex for this")
3. Read routing config for preferred agent
4. Check agent availability
5. Show dispatch plan (unless bypass permissions)
6. Invoke per-tool skill (codex-agent or gemini-agent)
7. Collect and present results
```

### Step 1: Identify task type

Map the user's request to one of these capabilities:

| Capability | Signals |
|-----------|---------|
| `coding` | "write", "implement", "create", "build", "add feature" |
| `code-review` | "review", "check", "audit", "look at", "find bugs" |
| `planning` | "plan", "design", "architect", "break down" |
| `debugging` | "debug", "fix", "why is this broken", "error" |
| `testing` | "test", "write tests", "coverage", "spec" |
| `ui-design` | "design UI", "mockup", "wireframe", "layout" |
| `content-writing` | "write docs", "documentation", "blog post", "copy" |

### Step 2: User override

If the user explicitly names an agent, skip the routing table and use that agent directly. "Use Codex to review this" -> Codex, regardless of config.

### Step 3: Read routing config

Look for `configs/multi-agent-routing.yaml` in the project root. If not found, use these defaults:

```yaml
# Default routing (used when no config file exists)
coding: claude > codex > gemini
code-review: codex > gemini > claude
planning: claude > gemini
debugging: claude > codex
testing: codex > claude > gemini
ui-design: gemini > claude
content-writing: gemini > claude
```

If the config file exists, each capability has a `preferred` agent and a `fallback` list. This file should be committed to version control — if it has been modified unexpectedly, warn the user before proceeding.

If the preferred agent is `claude`, handle the task directly — no dispatch needed.

### Step 4: Check availability

For external agents (codex, gemini), check in order:
1. MCP tools available? -> Use MCP
2. CLI installed (`which codex` / `which gemini`)? -> Use CLI
3. Neither? -> Try next agent in fallback list
4. All fallbacks exhausted? -> Claude handles it natively

### Step 5: Confirm dispatch

In **normal permission mode**, show the user what you're about to do. The prompt must be displayed **verbatim and in full** in a code block — never summarize, truncate, or paraphrase it. If the prompt is long, display it completely and note the length:

```
Dispatching to [agent] via [MCP/CLI]:
  Task: [description]
  Working dir: [current directory]
  Prompt (shown in full):
```
```
[exact prompt to send — verbatim, unmodified]
```
```
  Approve?
```

In **bypass permission mode**, dispatch directly without confirmation.

### Step 6: Invoke per-tool skill

- For Codex -> invoke the `codex-agent` skill
- For Gemini -> invoke the `gemini-agent` skill
- For Claude -> handle directly (no skill needed)

### Step 7: Present results

After the dispatched agent completes:
- Summarize what the agent did
- Show any file changes or outputs
- Verify results are correct before continuing

## Multi-Task Dispatch

If a request contains multiple independent sub-tasks for different agents:

1. Break the request into sub-tasks
2. Show the full dispatch plan (which agent gets which sub-task)
3. Execute sequentially by default; parallel if tasks are independent and user approves
4. Collect all results and present a unified summary

**Example:** "Write API docs and review the auth module"
-> Sub-task 1: content-writing -> Gemini
-> Sub-task 2: code-review -> Codex

## Discussion Mode (Multi-Round Convergence)

When the user says **"discuss"**, **"discuss with codex/gemini"**, or **"have them discuss"**, this triggers a multi-round discussion loop — NOT a single dispatch.

**"Discuss" means: dispatch to all agents, collect responses, share each agent's ideas with the others, repeat until convergence, then present a unified summary to the user.**

### Discussion Protocol

```
Round 1 — Independent proposals (parallel):
  1. Prepare context briefing (project status, files to read, the question)
  2. Dispatch to Codex AND Gemini in parallel (run_in_background: true)
  3. Collect both responses
  4. Claude synthesizes: identify agreements, disagreements, gaps

Round 2 — Cross-pollination (parallel):
  1. Share Round 1 results with BOTH agents
  2. Include: "Here's what the other agent proposed. Here's where you agree/disagree."
  3. Ask each to revise their position given the other's input
  4. Dispatch to both in parallel
  5. Collect responses
  6. Claude synthesizes: identify convergence

Round 3+ — Convergence (if needed):
  1. Only if significant disagreements remain
  2. Share the specific disagreement and ask for final position
  3. Max 3 rounds — if still divergent, present both positions to user

Final — Present to user:
  1. "All three agents agree on: [X]"
  2. "Remaining disagreements: [Y] — here are both positions"
  3. "My recommendation: [Z]"
```

### Key Rules for Discussion Mode

- **ALWAYS include context briefing** — agents have NO memory (see codex-agent and gemini-agent Context Briefing sections)
- **Share previous round results** — each round's prompt must include what the other agents said
- **Claude participates** — you are the third voice, not just a relay. Form your own opinion and include it.
- **Parallel dispatch** — use `run_in_background: true` for both agents in each round
- **Convergence, not consensus** — the goal is to find the best answer, not force agreement. If agents disagree for good reasons, present both positions.
- **Synthesize after each round** — don't just forward raw responses. Extract the key points, agreements, and disagreements.

### Discussion Triggers

| User says | Action |
|-----------|--------|
| "discuss with codex and gemini" | Full discussion loop (all 3 agents) |
| "ask codex and gemini" | Single dispatch to both (NOT discussion) |
| "have them discuss" | Full discussion loop |
| "get their opinions" | Single dispatch to both |
| "discuss this idea" | Full discussion loop |
| "let's brainstorm with all three" | Full discussion loop |

### Context Briefing Reminder

**Both Codex and Gemini run in stateless exec mode.** They have ZERO memory of any previous conversation, dispatch, or discussion round. Every prompt — including Round 2 and Round 3 — must include:
1. Project identity and current status
2. Files to read
3. What the other agents said in previous rounds
4. What specifically to respond to

This is the most common mistake: assuming they remember Round 1 when dispatching Round 2. They don't.

## Security

All dispatches inherit the security constraints from the per-tool skills:
- No secrets or env vars in prompts
- No file deletion commands
- Working directory only
- No `danger-full-access` sandbox mode
- Permission level mirrors Claude Code's current mode
