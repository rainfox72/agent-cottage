import { Router } from 'express';
import { EventStore } from '../events/store.js';
import { EventValidator } from '../events/validator.js';
import { ProjectionEngine } from '../projections/engine.js';
import type { SimulationEngine } from '../simulation/engine.js';

export interface ApiDeps {
  store: EventStore;
  validator: EventValidator;
  projections: ProjectionEngine;
  rawIngress: Array<{ receivedAt: number; source: string; payload: unknown }>;
  simulation: SimulationEngine;
}

export function createApiRouter(deps: ApiDeps): Router {
  const router = Router();

  router.get('/api/state', (_req, res) => {
    res.json(deps.projections.getFullState());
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

  router.get('/api/events', (req, res) => {
    const limit = Math.min(parseInt(req.query.limit as string) || 100, 1000);
    res.json(deps.store.getRecent(limit));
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

  return router;
}
