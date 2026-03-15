import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import type { CanonicalEvent, WsBroadcastMessage, FullStateSnapshot } from '../../shared/types.js';
import type { ProjectionResult } from '../projections/engine.js';

export class WsBroadcaster {
  private wss: WebSocketServer;
  private snapshotVersion = 0;
  private getFullState: () => Omit<FullStateSnapshot, 'snapshotVersion'>;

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
    });
  }

  broadcast(event: CanonicalEvent, projectionResult: ProjectionResult): void {
    this.snapshotVersion++;
    const message: WsBroadcastMessage = {
      snapshotVersion: this.snapshotVersion,
      event,
      projections: projectionResult.projections,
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
}
