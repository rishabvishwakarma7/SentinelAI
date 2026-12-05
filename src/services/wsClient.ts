export type LiveTransportMode = 'ws' | 'sse' | 'offline';

export interface WsServerMessage {
  type: string;
  orgId?: string;
  timestamp: string;
  payload: unknown;
}

export class SentinelWsClient {
  private ws: WebSocket | null = null;
  private sse: EventSource | null = null;
  private orgId: string = 'org-demo-default';
  private reconnectTimer: number | null = null;
  private wsTimeoutTimer: number | null = null;
  private closedManually = false;
  private listeners = new Set<(msg: WsServerMessage) => void>();
  private statusListeners = new Set<(connected: boolean) => void>();
  private transportListeners = new Set<(mode: LiveTransportMode) => void>();
  public isConnected = false;
  public transportMode: LiveTransportMode = 'offline';

  connect(orgId: string) {
    this.orgId = orgId;
    this.closedManually = false;
    this.clearTimers();
    this.openSocket();
  }

  private clearTimers() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.wsTimeoutTimer !== null) {
      window.clearTimeout(this.wsTimeoutTimer);
      this.wsTimeoutTimer = null;
    }
  }

  private setConnectionState(connected: boolean, mode: LiveTransportMode) {
    const statusChanged = this.isConnected !== connected;
    const modeChanged = this.transportMode !== mode;
    this.isConnected = connected;
    this.transportMode = mode;
    if (statusChanged) {
      for (const cb of this.statusListeners) {
        cb(connected);
      }
    }
    if (modeChanged) {
      for (const cb of this.transportListeners) {
        cb(mode);
      }
    }
  }

  private emitMessage(parsed: WsServerMessage) {
    for (const listener of this.listeners) {
      listener(parsed);
    }
  }

  private openSocket() {
    if (this.closedManually) return;
    if (
      (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) ||
      (this.sse && this.sse.readyState !== EventSource.CLOSED)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      this.openSseFallback();
      return;
    }

    this.ws = socket;
    let opened = false;

    this.wsTimeoutTimer = window.setTimeout(() => {
      if (this.ws === socket && !opened && !this.closedManually) {
        try {
          socket.close();
        } catch {
          // ignore
        }
        this.ws = null;
        this.openSseFallback();
      }
    }, 2500);

    socket.onopen = () => {
      if (this.ws !== socket || this.closedManually) {
        socket.close();
        return;
      }
      opened = true;
      if (this.wsTimeoutTimer !== null) {
        window.clearTimeout(this.wsTimeoutTimer);
        this.wsTimeoutTimer = null;
      }
      this.closeSse();
      this.setConnectionState(true, 'ws');
      socket.send(JSON.stringify({ type: 'subscribe', orgId: this.orgId }));
    };

    socket.onmessage = (event) => {
      if (this.ws !== socket) return;
      try {
        const parsed = JSON.parse(String(event.data)) as WsServerMessage;
        this.emitMessage(parsed);
      } catch {
        // Ignore invalid WS frames
      }
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      this.ws = null;
      if (this.wsTimeoutTimer !== null) {
        window.clearTimeout(this.wsTimeoutTimer);
        this.wsTimeoutTimer = null;
      }
      if (this.closedManually) {
        this.setConnectionState(false, 'offline');
        return;
      }
      if (!opened) {
        // Reverse proxy or iframe likely blocks WebSocket upgrade; fall back to HTTPS SSE stream
        this.openSseFallback();
      } else {
        this.setConnectionState(false, 'offline');
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), 4000);
      }
    };

    socket.onerror = () => {
      if (this.ws !== socket) return;
      try {
        socket.close();
      } catch {
        // ignore
      }
    };
  }

  private closeSse() {
    if (this.sse) {
      this.sse.close();
      this.sse = null;
    }
  }

  private openSseFallback() {
    if (this.closedManually || typeof EventSource === 'undefined') {
      this.setConnectionState(false, 'offline');
      return;
    }
    this.closeSse();

    const url = `/api/stream?orgId=${encodeURIComponent(this.orgId)}`;
    const source = new EventSource(url, { withCredentials: true });
    this.sse = source;

    source.onopen = () => {
      if (this.sse !== source || this.closedManually) {
        source.close();
        return;
      }
      this.setConnectionState(true, 'sse');
    };

    source.onmessage = (event) => {
      if (this.sse !== source) return;
      if (!this.isConnected) {
        this.setConnectionState(true, 'sse');
      }
      try {
        const parsed = JSON.parse(String(event.data)) as WsServerMessage;
        this.emitMessage(parsed);
      } catch {
        // Ignore malformed SSE payload
      }
    };

    source.onerror = () => {
      if (this.sse !== source) return;
      if (this.closedManually) {
        this.closeSse();
        this.setConnectionState(false, 'offline');
        return;
      }
      if (source.readyState === EventSource.CLOSED) {
        this.closeSse();
        this.setConnectionState(false, 'offline');
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), 5000);
      }
    };
  }

  subscribeOrg(orgId: string) {
    const changed = this.orgId !== orgId;
    this.orgId = orgId;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'subscribe', orgId }));
    } else if (changed && this.sse) {
      this.openSseFallback();
    }
  }

  onMessage(cb: (msg: WsServerMessage) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  onStatusChange(cb: (connected: boolean) => void): () => void {
    this.statusListeners.add(cb);
    cb(this.isConnected);
    return () => this.statusListeners.delete(cb);
  }

  onTransportChange(cb: (mode: LiveTransportMode) => void): () => void {
    this.transportListeners.add(cb);
    cb(this.transportMode);
    return () => this.transportListeners.delete(cb);
  }

  disconnect() {
    this.closedManually = true;
    this.clearTimers();
    if (this.ws) {
      const s = this.ws;
      this.ws = null;
      try {
        s.close();
      } catch {
        // ignore
      }
    }
    this.closeSse();
    this.setConnectionState(false, 'offline');
  }
}

export const sentinelWs = new SentinelWsClient();
