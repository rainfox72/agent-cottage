import { useOfficeStore } from './state';

let ws: WebSocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let shouldReconnect = true;

function getWsUrl(): string {
  // In dev, connect directly to backend; in prod, use same host
  if (import.meta.env.DEV) {
    return 'ws://localhost:3001/ws';
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function connectWebSocket(): void {
  shouldReconnect = true;
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    return;
  }

  const store = useOfficeStore.getState();
  ws = new WebSocket(getWsUrl());

  ws.onopen = () => {
    console.log('[ws] Connected');
    store.setConnected(true);
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  ws.onmessage = (evt) => {
    try {
      const msg = JSON.parse(evt.data as string);
      if (msg.type === 'ping') {
        // Server-side ping received — connection is alive
        return;
      }
      const store = useOfficeStore.getState();
      if (msg.type === 'snapshot') {
        store.setFullState(msg.data);
      } else if (msg.type === 'event') {
        store.applyEvent(msg.data);
      }
    } catch (err) {
      console.warn('[ws] Failed to parse message:', err);
    }
  };

  ws.onclose = () => {
    useOfficeStore.getState().setConnected(false);
    ws = null;
    if (shouldReconnect) {
      console.log('[ws] Disconnected, reconnecting in 2s...');
      reconnectTimer = setTimeout(connectWebSocket, 2000);
    }
  };

  ws.onerror = (err) => {
    console.warn('[ws] Error:', err);
    ws?.close();
  };
}

export function disconnectWebSocket(): void {
  shouldReconnect = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (ws) {
    ws.close();
    ws = null;
  }
}
