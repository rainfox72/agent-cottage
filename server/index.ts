import express from 'express';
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
const store = new EventStore();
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

const shutdown = () => { broadcaster.destroy(); server.close(); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, () => {
  console.log(`Agent Office backend running on http://localhost:${PORT}`);
});
