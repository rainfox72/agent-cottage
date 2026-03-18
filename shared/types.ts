import type { AttentionItem } from './attention.js';

// ── Event Types ──

export type EventSource = 'claude' | 'codex' | 'gemini' | 'simulate' | 'manual';

export type EventType =
  | 'agent.spawned' | 'agent.status_changed' | 'agent.archived'
  | 'role.assigned' | 'role.unassigned'
  | 'task.created' | 'task.assigned' | 'task.status_changed' | 'task.reassigned' | 'task.completed'
  | 'workflow.started' | 'workflow.status_changed' | 'workflow.completed'
  | 'handoff.initiated' | 'handoff.accepted';

export type AgentKind = 'primary' | 'sub';
export type AgentStatus = 'idle' | 'typing' | 'reading' | 'waiting' | 'blocked';
export type AgentIdentity = 'claude' | 'codex' | 'gemini' | string;
export type TaskStatus = 'pending' | 'in_progress' | 'done' | 'blocked';
export type WorkflowStatus = 'active' | 'paused' | 'completed';
export type EventChannel = 'activity' | 'workflow';

export interface CanonicalEvent {
  eventId: string;
  type: EventType;
  timestamp: number;
  ingestedAt: number;
  source: EventSource;
  sourceEventId?: string;
  sourceEventType?: string;
  correlationId?: string;
  sessionId?: string;
  workflowId?: string;
  taskId?: string;
  schemaVersion: number;
  payload: Record<string, unknown>;
  channel?: EventChannel;
  tokenUsage?: TokenUsage;
}

// ── Token Analytics ──

export interface TokenUsage {
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  totalTokens?: number;
  model?: string;
}

// ── Typed Payloads ──

export interface AgentSpawnedPayload {
  id: string;
  name: string;
  kind: AgentKind;
  parentId?: string;
}

export interface AgentStatusChangedPayload {
  id: string;
  status: AgentStatus;
  displayActivity?: string;
  blockedReason?: string;
}

export interface AgentArchivedPayload {
  id: string;
  reason: string;
}

export interface RoleAssignedPayload {
  agentId: string;
  role: string;
  workflowId: string;
}

export interface RoleUnassignedPayload {
  agentId: string;
  previousRole: string;
  workflowId: string;
}

export interface TaskCreatedPayload {
  id: string;
  title: string;
  workflowId: string;
}

export interface TaskAssignedPayload {
  taskId: string;
  agentId: string;
}

export interface TaskStatusChangedPayload {
  taskId: string;
  status: TaskStatus;
}

export interface TaskReassignedPayload {
  taskId: string;
  fromAgentId: string;
  toAgentId: string;
  reason?: string;
}

export interface TaskCompletedPayload {
  taskId: string;
  agentId: string;
}

export interface WorkflowStartedPayload {
  id: string;
  name: string;
}

export interface WorkflowStatusChangedPayload {
  id: string;
  status: WorkflowStatus;
}

export interface WorkflowCompletedPayload {
  id: string;
}

export interface HandoffInitiatedPayload {
  fromAgentId: string;
  toAgentId: string;
  taskId: string;
  reason: string;
}

export interface HandoffAcceptedPayload {
  fromAgentId: string;
  toAgentId: string;
  taskId: string;
}

// ── Projection Types ──

export interface AgentState {
  id: string;
  name: string;
  kind: AgentKind;
  identity: AgentIdentity;
  status: AgentStatus;
  currentRole?: string;
  currentTaskId?: string;
  displayActivity?: string;
  blockedReason?: string;
  parentId?: string;
  childIds: string[];
  sessionId?: string;
  spawnedAt: number;
  lastEventAt: number;
  workflowId?: string;
}

export interface ArchivedAgentState extends AgentState {
  archivedAt: number;
  archiveReason: string;
}

export interface AgentProjection {
  active: Record<string, AgentState>;
  archived: Record<string, ArchivedAgentState>;
}

export interface TaskState {
  id: string;
  title: string;
  status: TaskStatus;
  assigneeId?: string;
  workflowId?: string;
  handoffHistory: Array<{ from: string; to: string; at: number }>;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
}

export interface TaskProjection {
  tasks: Record<string, TaskState>;
}

export interface WorkflowState {
  id: string;
  name: string;
  status: WorkflowStatus;
  agentIds: string[];
  taskIds: string[];
  startedAt: number;
  lastEventAt: number;
  completedAt?: number;
}

export interface WorkflowProjection {
  workflows: Record<string, WorkflowState>;
}

export interface TimelineProjection {
  events: CanonicalEvent[];
}

export interface SessionState {
  sessionId: string | null;
  mode: 'live' | 'demo' | 'idle';
  lastActivityEventAt: number | null;
  lastWorkflowEventAt: number | null;
  activeAgentSources: Record<string, EventSource>;
  startedAt: number | null;
}

// ── WebSocket Messages ──

export interface WsBroadcastMessage {
  snapshotVersion: number;
  event: CanonicalEvent;
  projections: {
    agents?: AgentProjection;
    tasks?: TaskProjection;
    workflows?: WorkflowProjection;
  };
  session?: SessionState;
  attention?: AttentionItem[];
}

export interface FullStateSnapshot {
  snapshotVersion: number;
  agents: AgentProjection;
  tasks: TaskProjection;
  workflows: WorkflowProjection;
  timeline: CanonicalEvent[];
  session: SessionState;
  attention?: AttentionItem[];
}
