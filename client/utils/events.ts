import type { CanonicalEvent } from '@shared/types';

export const EVENT_CATEGORIES: Record<string, string[]> = {
  agent: ['agent.spawned', 'agent.status_changed', 'agent.archived'],
  task: ['task.created', 'task.assigned', 'task.status_changed', 'task.reassigned', 'task.completed'],
  workflow: ['workflow.started', 'workflow.status_changed', 'workflow.completed'],
  handoff: ['handoff.initiated', 'handoff.accepted'],
  role: ['role.assigned', 'role.unassigned'],
};

export function getEventCategory(type: string): string {
  for (const [cat, types] of Object.entries(EVENT_CATEGORIES)) {
    if (types.includes(type)) return cat;
  }
  return 'other';
}

export function getEventAgentId(event: CanonicalEvent): string | null {
  const p = event.payload as Record<string, unknown>;
  return (p.id as string) || (p.agentId as string) || (p.fromAgentId as string) || null;
}

export function getEventIdentity(agentId: string | null): string {
  if (!agentId) return 'system';
  if (agentId.startsWith('claude') || agentId === 'claude') return 'claude';
  if (agentId.startsWith('codex') || agentId === 'codex') return 'codex';
  if (agentId.startsWith('gemini') || agentId === 'gemini') return 'gemini';
  return 'claude';
}

/** Get CSS identity class for an agent ID or identity string */
export function getIdentityClass(id: string | undefined): string {
  if (!id) return '';
  if (id === 'claude' || id === 'codex' || id === 'gemini') return id;
  if (id.startsWith('claude')) return 'claude';
  if (id.startsWith('codex')) return 'codex';
  if (id.startsWith('gemini')) return 'gemini';
  return 'claude';
}

export function getEventSummary(event: CanonicalEvent): string {
  const p = event.payload as Record<string, unknown>;
  switch (event.type) {
    case 'agent.spawned': return `${p.name} spawned${p.parentId ? ` (sub of ${p.parentId})` : ''}`;
    case 'agent.status_changed': return `${p.id} → ${p.status}${p.displayActivity ? `: ${p.displayActivity}` : ''}`;
    case 'agent.archived': return `${p.id} archived: ${p.reason}`;
    case 'role.assigned': return `${p.agentId} assigned role: ${p.role}`;
    case 'role.unassigned': return `${p.agentId} unassigned from ${p.previousRole}`;
    case 'task.created': return `Task "${p.title}" created`;
    case 'task.assigned': return `Task ${p.taskId} → ${p.agentId}`;
    case 'task.status_changed': return `Task ${p.taskId} → ${p.status}`;
    case 'task.reassigned': return `Task ${p.taskId}: ${p.fromAgentId} → ${p.toAgentId}`;
    case 'task.completed': return `Task ${p.taskId} completed by ${p.agentId}`;
    case 'workflow.started': return `Workflow "${p.name}" started`;
    case 'workflow.completed': return `Workflow ${p.id} completed`;
    case 'workflow.status_changed': return `Workflow ${p.id} → ${p.status}`;
    case 'handoff.initiated': return `Handoff: ${p.fromAgentId} → ${p.toAgentId} (${p.reason})`;
    case 'handoff.accepted': return `Handoff accepted: ${p.fromAgentId} → ${p.toAgentId}`;
    default: return event.type;
  }
}

export function isActivityEvent(event: CanonicalEvent): boolean {
  return event.channel === 'activity';
}

export function isWorkflowEvent(event: CanonicalEvent): boolean {
  return event.channel === 'workflow';
}

/** Check if an event involves a specific agent */
export function eventInvolvesAgent(event: CanonicalEvent, agentId: string): boolean {
  const p = event.payload as Record<string, unknown>;
  return (
    p.id === agentId ||
    p.agentId === agentId ||
    p.fromAgentId === agentId ||
    p.toAgentId === agentId
  );
}

/** Check if an event involves a specific task */
export function eventInvolvesTask(event: CanonicalEvent, taskId: string): boolean {
  return event.taskId === taskId || (event.payload as Record<string, unknown>).taskId === taskId;
}
