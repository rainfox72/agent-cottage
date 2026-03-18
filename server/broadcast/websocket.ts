import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import type { CanonicalEvent, WsBroadcastMessage, FullStateSnapshot, SessionState } from '../../shared/types.js';
import type { ProjectionResult } from '../projections/engine.js';

const PING_INTERVAL_MS = 30_000;

export class WsBroadcaster {
  private wss: WebSocketServer;
  private snapshotVersion = 0;
  private getFullState: () => Omit<FullStateSnapshot, 'snapshotVersion'>;
  private pingTimer: ReturnType<typeof setInterval> | null = null;

  constructor(server: Server, getFullState: () => Omit<FullStateSnapshot, 'snapshotVersion'>) {
    this.getFullState = getFullState;
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws) => {
      console.log('WebSocket client connected');
      const snapshot: FullStateSnapshot = {
        snapshotVersion: this.snapshotVersion,
        ...this.getFullState(),
      };
      ws.send(JSON.stringify({ type: 'snapshot', data: snapshot }));

      ws.on('close', () => {
        console.log('WebSocket client disconnected');
      });

      ws.on('pong', () => {
        // Connection is alive
      });
    });

    this.pingTimer = setInterval(() => {
      this.wss.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
          client.ping();
        }
      });
    }, PING_INTERVAL_MS);
  }

  broadcast(event: CanonicalEvent, projectionResult: ProjectionResult): void {
    if (projectionResult.sessionReset) {
      this.broadcastSnapshot();
      return;
    }

    this.snapshotVersion++;
    const message: WsBroadcastMessage = {
      snapshotVersion: this.snapshotVersion,
      event,
      projections: projectionResult.projections,
      session: projectionResult.session,
      attention: projectionResult.attention,
    };

    const data = JSON.stringify({ type: 'event', data: message });
    this.wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    });
  }

  getSnapshotVersion(): number {
    return this.snapshotVersion;
  }

  broadcastSnapshot(): void {
    this.snapshotVersion++;
    const snapshot: FullStateSnapshot = {
      snapshotVersion: this.snapshotVersion,
      ...this.getFullState(),
    };
    const data = JSON.stringify({ type: 'snapshot', data: snapshot });
    this.wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    });
  }

  resetVersion(): void {
    this.snapshotVersion = 0;
  }

  destroy(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }
}
