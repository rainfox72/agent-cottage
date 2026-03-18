import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import type { CanonicalEvent, EventSource } from '../../shared/types.js';
import { EventStore } from '../events/store.js';
import { EventValidator } from '../events/validator.js';
import { ProjectionEngine } from '../projections/engine.js';
import { WsBroadcaster } from '../broadcast/websocket.js';
import type { NormalizerRegistry } from '../normalizers/index.js';

const MAX_RAW_INGRESS = 200;

export interface IngestDeps {
  store: EventStore;
  validator: EventValidator;
  projections: ProjectionEngine;
  broadcaster: WsBroadcaster;
  normalizers: NormalizerRegistry;
  rawIngress: Array<{ receivedAt: number; source: string; payload: unknown }>;
}

export function createIngestRouter(deps: IngestDeps): Router {
  const router = Router();

  function processEvent(event: CanonicalEvent): { success: boolean; errors?: string[] } {
    const result = deps.validator.validate(event);
    if (!result.valid) {
      deps.validator.addDeadLetter(event, result.errors!);
      return { success: false, errors: result.errors };
    }
    deps.validator.markSeen(event);
    deps.store.append(event, { persist: event.source !== 'simulate' });
    const projResult = deps.projections.apply(event);
    deps.broadcaster.broadcast(event, projResult);
    return { success: true };
  }

  // Manual event injection (must be before :source param route)
  router.post('/ingest/manual', (req, res) => {
    const body = req.body;
    const event: CanonicalEvent = {
      eventId: body.eventId || uuid(),
      type: body.type,
      timestamp: body.timestamp || Date.now(),
      ingestedAt: Date.now(),
      source: 'manual',
      channel: 'workflow' as const,
      sourceEventId: body.sourceEventId,
      correlationId: body.correlationId,
      sessionId: body.sessionId,
      workflowId: body.workflowId,
      taskId: body.taskId,
      schemaVersion: body.schemaVersion || 1,
      payload: body.payload || {},
    };

    // Guard: manual archive_agent must target a valid sub-agent
    if (event.type === 'agent.archived') {
      const targetId = (event.payload as { id?: string }).id;
      if (targetId) {
        const agentState = deps.projections.agents.getState();
        const agent = agentState.active[targetId];
        if (!agent) {
          res.status(400).json({ error: `Agent "${targetId}" not found or already archived` });
          return;
        }
        if (agent.kind !== 'sub') {
          res.status(400).json({ error: 'Cannot manually archive a primary agent' });
          return;
        }
        if (agent.status === 'blocked') {
          res.status(400).json({ error: 'Cannot archive a blocked agent — resolve the block first' });
          return;
        }
        // Block if agent is actively working (not idle)
        if (agent.status !== 'idle') {
          res.status(400).json({ error: `Cannot archive agent while status is "${agent.status}" — must be idle` });
          return;
        }
        // Block if agent has been active recently (must be idle >10min)
        const idleMs = Date.now() - agent.lastEventAt;
        if (idleMs < 10 * 60 * 1000) {
          const idleSec = Math.round(idleMs / 1000);
          res.status(400).json({ error: `Agent was active ${idleSec}s ago — must be idle for >10 minutes` });
          return;
        }
        // Check if agent is assigned to an active task
        if (agent.currentTaskId) {
          const taskState = deps.projections.tasks.getState();
          const task = taskState.tasks[agent.currentTaskId];
          if (task && task.status === 'in_progress') {
            res.status(400).json({ error: `Agent is assigned to active task "${task.title}"` });
            return;
          }
        }
      }
    }

    const result = processEvent(event);
    if (!result.success) {
      res.status(400).json({ error: 'Validation failed', errors: result.errors });
    } else {
      res.json({ ok: true, eventId: event.eventId });
    }
  });

  // Simulation event injection
  router.post('/ingest/simulate', (req, res) => {
    const body = req.body;
    const event: CanonicalEvent = {
      eventId: body.eventId || uuid(),
      type: body.type,
      timestamp: body.timestamp || Date.now(),
      ingestedAt: Date.now(),
      source: 'simulate',
      channel: 'workflow' as const,
      sourceEventId: body.sourceEventId,
      correlationId: body.correlationId,
      sessionId: body.sessionId,
      workflowId: body.workflowId,
      taskId: body.taskId,
      schemaVersion: body.schemaVersion || 1,
      payload: body.payload || {},
    };

    const result = processEvent(event);
    if (!result.success) {
      res.status(400).json({ error: 'Validation failed', errors: result.errors });
    } else {
      res.json({ ok: true, eventId: event.eventId });
    }
  });

  // Raw source ingestion (claude/codex/gemini) — must be after /manual and /simulate
  router.post('/ingest/:source', (req, res) => {
    const source = req.params.source as string;
    if (!['claude', 'codex', 'gemini'].includes(source)) {
      res.status(400).json({ error: `Unknown source: ${source}` });
      return;
    }

    deps.rawIngress.push({ receivedAt: Date.now(), source, payload: req.body });
    if (deps.rawIngress.length > MAX_RAW_INGRESS) {
      deps.rawIngress.shift();
    }

    const events = deps.normalizers.normalize(source as EventSource, req.body);
    const results = events.map(e => processEvent(e));
    const failed = results.filter(r => !r.success);

    if (failed.length > 0) {
      res.status(207).json({ processed: results.length, failed: failed.length, errors: failed.map(f => f.errors) });
    } else {
      res.json({ processed: results.length });
    }
  });

  return router;
}
