import express from 'express';
import { resolve } from 'path';
import { v4 as uuid } from 'uuid';
import { createServer } from 'http';
import { EventStore } from './events/store.js';
import { EventValidator } from './events/validator.js';
import { ProjectionEngine } from './projections/engine.js';
import { WsBroadcaster } from './broadcast/websocket.js';
import { NormalizerRegistry } from './normalizers/index.js';
import { SimulationEngine } from './simulation/engine.js';
import { createIngestRouter } from './routes/ingest.js';
import { createApiRouter } from './routes/api.js';
import { TranscriptIndexer } from './transcripts/indexer.js';
import { onTranscriptPath } from './normalizers/claude.js';

const app = express();
app.use(express.json());

const PORT = 3001;

// Core infrastructure
const dataDir = process.env.AGENT_COTTAGE_DATA_DIR || resolve(process.cwd(), 'data');
const store = new EventStore({ dataDir });
const validator = new EventValidator();
const projections = new ProjectionEngine();
const normalizers = new NormalizerRegistry();
const rawIngress: Array<{ receivedAt: number; source: string; payload: unknown }> = [];
const transcriptIndexer = new TranscriptIndexer();
// Wire transcript path from Claude normalizer to indexer
onTranscriptPath((path) => transcriptIndexer.setPath(path));

const server = createServer(app);

const broadcaster = new WsBroadcaster(server, () => ({
  ...projections.getFullState(),
}));

const simulation = new SimulationEngine(store, validator, projections, broadcaster);

// Routes
app.use(createIngestRouter({ store, validator, projections, broadcaster, normalizers, rawIngress }));
app.use(createApiRouter({ store, validator, projections, rawIngress, simulation, indexer: transcriptIndexer }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// ── Replay persisted events ──
const persisted = store.getPersistedEvents();
if (persisted.length > 0) {
  const replayStart = Date.now();
  let replayed = 0;
  for (const event of persisted) {
    validator.markSeen(event);
    store.append(event); // Rebuild in-memory buffer so /api/events works
    projections.apply(event);
    replayed++;
  }
  // Re-derive mode using current wall-clock time (not last event's timestamp)
  // so idle timeout is evaluated correctly after restart
  projections.session.refreshMode(Date.now());
  console.log(`[persistence] Replayed ${replayed} events in ${Date.now() - replayStart}ms (mode: ${projections.session.getState().mode})`);
}

// ── Ghost sub-agent auto-cleanup sweep ──
const STALE_THRESHOLD_MS = parseInt(process.env.AGENT_COTTAGE_STALE_THRESHOLD_MS || '') || 10 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 60_000;

const cleanupTimer = setInterval(() => {
  const now = Date.now();
  const active = projections.agents.getState().active;
  for (const [agentId, agent] of Object.entries(active)) {
    // Only auto-archive stale sub-agents — never primary agents
    if (agent.kind !== 'sub') continue;
    // Don't archive sub-agents that hold an active task or are blocked
    if (agent.currentTaskId || agent.status === 'blocked') continue;
    const age = now - agent.lastEventAt;
    if (age > STALE_THRESHOLD_MS) {
      const event = {
        eventId: uuid(),
        type: 'agent.archived' as const,
        timestamp: now,
        ingestedAt: now,
        source: 'manual' as const,
        schemaVersion: 1,
        payload: { id: agentId, reason: `Stale agent cleanup (${Math.round(age / 60000)}min idle)` },
      };
      // Use the same persist path as normal ingest (Codex safeguard)
      validator.markSeen(event);
      store.append(event, { persist: true });
      const projResult = projections.apply(event);
      broadcaster.broadcast(event, projResult);
      console.log(`[cleanup] Archived stale sub-agent: ${agentId} (${Math.round(age / 60000)}min idle)`);
    }
  }
}, CLEANUP_INTERVAL_MS);

const shutdown = () => { clearInterval(cleanupTimer); broadcaster.destroy(); server.close(); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, () => {
  console.log(`Agent Cottage backend running on http://localhost:${PORT}`);
});
