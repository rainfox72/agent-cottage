import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

export interface AttentionConfig {
  blocked_agent_timeout_ms: number;
  waiting_on_user_timeout_ms: number;
  orphaned_task_timeout_ms: number;
  stalled_handoff_timeout_ms: number;
  silent_cost_burn_window_ms: number;
  silent_cost_burn_min_rate: number;
  stuck_swarm_min_subs: number;
  stuck_swarm_timeout_ms: number;
  session_drift_timeout_ms: number;
  stalled_workflow_timeout_ms: number;
}

const DEFAULTS: AttentionConfig = {
  blocked_agent_timeout_ms: 30_000,
  waiting_on_user_timeout_ms: 60_000,
  orphaned_task_timeout_ms: 120_000,
  stalled_handoff_timeout_ms: 180_000,
  silent_cost_burn_window_ms: 300_000,
  silent_cost_burn_min_rate: 500,
  stuck_swarm_min_subs: 3,
  stuck_swarm_timeout_ms: 300_000,
  session_drift_timeout_ms: 600_000,
  stalled_workflow_timeout_ms: 900_000,
};

export function loadAttentionConfig(): AttentionConfig {
  try {
    const __dirname = dirname(fileURLToPath(import.meta.url));
    const configPath = resolve(__dirname, '../../config/attention.json');
    const raw = readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AttentionConfig>;
    return { ...DEFAULTS, ...parsed };
  } catch {
    return { ...DEFAULTS };
  }
}
