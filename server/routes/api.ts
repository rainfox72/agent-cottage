import { Router } from 'express';
import { execSync } from 'child_process';
import { EventStore } from '../events/store.js';
import { EventValidator } from '../events/validator.js';
import { ProjectionEngine } from '../projections/engine.js';
import type { SimulationEngine } from '../simulation/engine.js';
import { scanTranscriptTokens } from '../projections/tokenScanner.js';
import type { TranscriptIndexer } from '../transcripts/indexer.js';
import { linkEventToTranscript } from '../transcripts/linker.js';
import { SOURCE_CAPABILITIES } from '../../shared/capabilities.js';

export interface ApiDeps {
  store: EventStore;
  validator: EventValidator;
  projections: ProjectionEngine;
  rawIngress: Array<{ receivedAt: number; source: string; payload: unknown }>;
  simulation: SimulationEngine;
  indexer: TranscriptIndexer;
}

export function createApiRouter(deps: ApiDeps): Router {
  const router = Router();

  router.get('/api/state', (_req, res) => {
    res.json(deps.projections.getFullState());
  });

  router.get('/api/capabilities', (_req, res) => {
    res.json(SOURCE_CAPABILITIES);
  });

  router.get('/api/agents', (_req, res) => {
    res.json(deps.projections.agents.getState());
  });

  router.get('/api/tasks', (_req, res) => {
    res.json(deps.projections.tasks.getState());
  });

  router.get('/api/workflows', (_req, res) => {
    res.json(deps.projections.workflows.getState());
  });

  router.get('/api/attention', (_req, res) => {
    res.json(deps.projections.attention.getState());
  });

  router.get('/api/events', (req, res) => {
    const limit = Math.min(parseInt(req.query.limit as string) || 100, 1000);
    res.json(deps.store.getRecent(limit));
  });

  router.get('/api/tokens', (_req, res) => {
    // Merge projection-based tokens with transcript-scanned tokens
    const projectionTokens = deps.projections.getTokenState();
    const transcriptTokens = scanTranscriptTokens();

    // Use transcript tokens if they have data (more reliable), fall back to projection
    if (transcriptTokens.sessionTotal.total > 0) {
      res.json(transcriptTokens);
    } else {
      res.json(projectionTokens);
    }
  });

  // ── Phase 11: Transcript Inspector API ──

  router.get('/api/inspector/transcript', (req, res) => {
    const cursor = req.query.cursor as string | undefined;
    const limit = parseInt(req.query.limit as string) || 20;
    const result = deps.indexer.browse({ limit, cursor });
    res.json(result);
  });

  router.get('/api/inspector/search', (req, res) => {
    const q = req.query.q as string | undefined;
    const type = req.query.type as string | undefined;
    const cursor = req.query.cursor as string | undefined;
    const limit = parseInt(req.query.limit as string) || 20;
    if (!q) { res.json({ entries: [], total: 0 }); return; }
    const result = deps.indexer.search({ q, type: type as 'user' | 'assistant' | 'tool_use', limit, cursor });
    res.json(result);
  });

  router.get('/api/inspector/entry/:lineNumber', (req, res) => {
    const lineNumber = parseInt(req.params.lineNumber);
    const full = deps.indexer.getFullContent(lineNumber);
    if (full === null) { res.status(404).json({ error: 'Entry not found' }); return; }
    res.json({ lineNumber, fullContent: full });
  });

  router.get('/api/inspector/event/:eventId/context', (req, res) => {
    const eventId = req.params.eventId;
    const event = deps.store.getRecent(500).find(e => e.eventId === eventId);
    if (!event) { res.status(404).json({ error: 'Event not found' }); return; }
    const result = linkEventToTranscript(event, deps.indexer);
    res.json(result);
  });

  router.get('/api/errors', (_req, res) => {
    res.json(deps.validator.getDeadLetters());
  });

  router.get('/api/raw-ingress', (_req, res) => {
    res.json(deps.rawIngress);
  });

  // Simulation controls
  router.post('/api/simulate/start', (req, res) => {
    const scenario = req.body?.scenario as string | undefined;
    try {
      const result = deps.simulation.start(scenario);
      if ('error' in result) {
        res.status(409).json({ error: result.error });
        return;
      }
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/api/simulate/stop', (_req, res) => {
    deps.simulation.stop();
    res.json({ ok: true });
  });

  router.post('/api/simulate/pause', (_req, res) => {
    deps.simulation.pause();
    res.json({ ok: true });
  });

  router.post('/api/simulate/resume', (_req, res) => {
    deps.simulation.resume();
    res.json({ ok: true });
  });

  router.post('/api/simulate/step', (_req, res) => {
    const event = deps.simulation.step();
    res.json({ ok: true, event });
  });

  router.post('/api/simulate/reset', (_req, res) => {
    const result = deps.simulation.reset();
    if (!result.success) {
      res.status(409).json({ error: result.reason ?? 'Reset failed' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/api/simulate/status', (_req, res) => {
    res.json(deps.simulation.getStatus());
  });

  // Terminal focus — bring an agent's terminal to foreground (macOS only)
  router.post('/api/focus/:agentId', (req, res) => {
    const agentId = req.params.agentId;
    const agent = deps.projections.agents.getState().active[agentId];
    if (!agent) {
      res.status(404).json({ error: `Agent ${agentId} not found` });
      return;
    }

    if (process.platform !== 'darwin') {
      res.status(501).json({ error: 'Terminal focus only supported on macOS' });
      return;
    }

    // Best-effort: try iTerm2 first, fall back to Terminal.app
    const scripts = [
      `tell application "iTerm2" to activate`,
      `tell application "Terminal" to activate`,
    ];

    for (const script of scripts) {
      try {
        execSync(`osascript -e '${script}'`, { timeout: 2000, stdio: 'pipe' });
        res.json({ ok: true, focused: agentId });
        return;
      } catch {
        // Try next terminal
      }
    }

    res.status(404).json({ error: 'No supported terminal found (tried iTerm2, Terminal.app)' });
  });

  return router;
}
