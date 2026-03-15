import express from 'express';
import { resolve } from 'path';
import { createServer } from 'http';
import { EventStore } from './events/store.js';
import { EventValidator } from './events/validator.js';
import { ProjectionEngine } from './projections/engine.js';
import { WsBroadcaster } from './broadcast/websocket.js';
import { NormalizerRegistry } from './normalizers/index.js';
import { SimulationEngine } from './simulation/engine.js';
import { createIngestRouter } from './routes/ingest.js';
import { createApiRouter } from './routes/api.js';

const app = express();
app.use(express.json());

const PORT = 3001;

// Core infrastructure
const dataDir = process.env.AGENT_OFFICE_DATA_DIR || resolve(process.cwd(), 'data');
const store = new EventStore({ dataDir });
const validator = new EventValidator();
const projections = new ProjectionEngine();
const normalizers = new NormalizerRegistry();
const rawIngress: Array<{ receivedAt: number; source: string; payload: unknown }> = [];

const server = createServer(app);

const broadcaster = new WsBroadcaster(server, () => ({
  ...projections.getFullState(),
}));

const simulation = new SimulationEngine(store, validator, projections, broadcaster);

// Routes
app.use(createIngestRouter({ store, validator, projections, broadcaster, normalizers, rawIngress }));
app.use(createApiRouter({ store, validator, projections, rawIngress, simulation }));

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

const shutdown = () => { broadcaster.destroy(); server.close(); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, () => {
  console.log(`Agent Office backend running on http://localhost:${PORT}`);
});
