export type WsConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface StudioWsJoinOptions {
  stationId: number;
  role: 'audience' | 'studio' | 'guest';
  mode: 'listen' | 'watch';
  displayName: string;
  guestToken?: string;
}

export class StudioRealtimeClient {
  private ws: WebSocket | null = null;
  private peerId: string | null = null;
  private joinOpts: StudioWsJoinOptions;
  private listeners = new Set<(event: Record<string, unknown>) => void>();
  private stateListeners = new Set<(state: WsConnectionState) => void>();
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private retryAttempt = 0;
  private intentionallyClosed = false;
  private state: WsConnectionState = 'disconnected';

  constructor(opts: StudioWsJoinOptions) {
    this.joinOpts = opts;
  }

  public getState(): WsConnectionState {
    return this.state;
  }

  public getPeerId(): string | null {
    return this.peerId;
  }

  private setState(next: WsConnectionState) {
    this.state = next;
    this.stateListeners.forEach((cb) => cb(next));
  }

  public onEvent(cb: (event: Record<string, unknown>) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public onStateChange(cb: (state: WsConnectionState) => void): () => void {
    this.stateListeners.add(cb);
    return () => this.stateListeners.delete(cb);
  }

  public connect() {
    this.intentionallyClosed = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/broadcast`;
    this.setState(this.retryAttempt > 0 ? 'reconnecting' : 'connecting');

    try {
      this.ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      this.retryAttempt = 0;
      this.setState('connected');
      this.send({
        type: 'join',
        ...this.joinOpts,
      });
      if (this.pingTimer) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        this.send({ type: 'ping' });
      }, 20_000);
    };

    this.ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as Record<string, unknown>;
        if ((msg.type === 'connected' || msg.type === 'joined') && typeof msg.peerId === 'string') {
          this.peerId = msg.peerId;
        }
        this.listeners.forEach((cb) => cb(msg));
      } catch {
        // Ignore malformed packets
      }
    };

    this.ws.onclose = () => {
      if (this.pingTimer) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (!this.intentionallyClosed) {
        this.scheduleReconnect();
      } else {
        this.setState('disconnected');
      }
    };

    this.ws.onerror = () => {
      // Handled by onclose reconnect loop
    };
  }

  private scheduleReconnect() {
    if (this.intentionallyClosed) return;
    this.setState('reconnecting');
    const delayMs = Math.min(12_000, 900 * Math.pow(1.6, this.retryAttempt));
    this.retryAttempt += 1;
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = window.setTimeout(() => {
      this.connect();
    }, delayMs);
  }

  public updateMode(mode: 'listen' | 'watch') {
    this.joinOpts.mode = mode;
    this.send({ type: 'mode', mode });
  }

  public sendProgramFrame(dataUrl: string, broadcastMode: string) {
    this.send({ type: 'program:frame', dataUrl, broadcastMode });
  }

  public sendReaction(emoji: string) {
    this.send({ type: 'reaction', emoji });
  }

  public sendRtcSignal(
    type: 'rtc:offer' | 'rtc:answer' | 'rtc:ice',
    targetPeerId: string,
    payload: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit },
  ) {
    this.send({ type, targetPeerId, ...payload });
  }

  public send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public disconnect() {
    this.intentionallyClosed = true;
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    if (this.pingTimer) window.clearInterval(this.pingTimer);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.setState('disconnected');
  }
}
