export type AttentionKind =
  | 'blocked_agent' | 'waiting_on_user' | 'orphaned_task'
  | 'stalled_handoff' | 'silent_cost_burn' | 'stuck_swarm'
  | 'session_drift' | 'stalled_workflow';

export interface AttentionAction {
  label: string;
  actionType: 'focus_terminal' | 'archive_agent' | 'open_transcript'
            | 'select_task' | 'select_workflow';
  targetId: string;
}

export interface AttentionItem {
  id: string;
  kind: AttentionKind;
  severity: 'critical' | 'warning' | 'info';
  agentId?: string;
  taskId?: string;
  workflowId?: string;
  summary: string;
  evidence: string;
  firstSeenAt: number;
  sourceConfidence: 'exact' | 'inferred';
  actions: AttentionAction[];
}
