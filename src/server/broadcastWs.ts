import type { Server as HttpServer } from 'http';
import crypto from 'crypto';
import { WebSocket, WebSocketServer } from 'ws';

export interface ConnectedPeer {
  peerId: string;
  ws: WebSocket;
  stationId: number;
  role: 'audience' | 'studio' | 'guest';
  mode: 'listen' | 'watch';
  displayName: string;
  guestToken?: string;
  lastMsgTs: number;
  msgCountWindow: number;
}

class BroadcastWebSocketHub {
  private wss: WebSocketServer | null = null;
  private peers = new Map<string, ConnectedPeer>();
  private latestFrameByStation = new Map<number, { dataUrl: string; ts: number; mode: string }>();

  public attach(server: HttpServer) {
    if (this.wss) return;
    this.wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (request, socket, head) => {
      const reqUrl = request.url || '';
      if (!reqUrl.startsWith('/ws/broadcast')) {
        // Leave Vite HMR and other upgrades untouched
        return;
      }
      this.wss!.handleUpgrade(request, socket, head, (ws) => {
        this.wss!.emit('connection', ws, request);
      });
    });

    this.wss.on('connection', (ws) => {
      const peerId = crypto.randomBytes(6).toString('hex');
      const peer: ConnectedPeer = {
        peerId,
        ws,
        stationId: 1,
        role: 'audience',
        mode: 'listen',
        displayName: 'Listener',
        lastMsgTs: 0,
        msgCountWindow: 0,
      };
      this.peers.set(peerId, peer);

      this.sendJson(ws, {
        type: 'connected',
        peerId,
        counts: this.getAudienceCounts(peer.stationId),
      });

      ws.on('message', (raw) => {
        try {
          const text = typeof raw === 'string' ? raw : raw.toString('utf8');
          if (text.length > 420_000) return;
          const msg = JSON.parse(text) as Record<string, unknown>;
          this.handleMessage(peer, msg);
        } catch {
          // Ignore malformed JSON frames
        }
      });

      ws.on('close', () => {
        const stationId = peer.stationId;
        this.peers.delete(peerId);
        this.broadcastToStation(stationId, {
          type: 'audience:counts',
          stationId,
          counts: this.getAudienceCounts(stationId),
        });
        if (peer.role === 'studio' || peer.role === 'guest') {
          this.broadcastToStation(stationId, {
            type: 'rtc:peer_left',
            peerId: peer.peerId,
            role: peer.role,
          });
        }
      });
    });
  }

  private sendJson(ws: WebSocket, payload: unknown) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  public getAudienceCounts(stationId?: number) {
    let listeners = 0;
    let viewers = 0;
    let studioCount = 0;
    let guestCount = 0;
    for (const p of this.peers.values()) {
      if (stationId && p.stationId !== stationId) continue;
      if (p.role === 'studio') studioCount += 1;
      else if (p.role === 'guest') guestCount += 1;
      else if (p.mode === 'watch') viewers += 1;
      else listeners += 1;
    }
    return { listeners, viewers, total: listeners + viewers, studioCount, guestCount };
  }

  public getConnectedPeersSummary(stationId: number) {
    const out: { peerId: string; role: string; mode: string; displayName: string; guestToken?: string }[] = [];
    for (const p of this.peers.values()) {
      if (p.stationId !== stationId) continue;
      out.push({
        peerId: p.peerId,
        role: p.role,
        mode: p.mode,
        displayName: p.displayName,
        guestToken: p.guestToken,
      });
    }
    return out;
  }

  public broadcastToStation(stationId: number, payload: unknown, rolesFilter?: ('audience' | 'studio' | 'guest')[]) {
    const encoded = JSON.stringify(payload);
    for (const p of this.peers.values()) {
      if (p.stationId !== stationId) continue;
      if (rolesFilter && !rolesFilter.includes(p.role)) continue;
      if (p.ws.readyState === WebSocket.OPEN) {
        p.ws.send(encoded);
      }
    }
  }

  private handleMessage(peer: ConnectedPeer, msg: Record<string, unknown>) {
    const type = typeof msg.type === 'string' ? msg.type : '';

    if (type === 'join') {
      const nextStation = Number(msg.stationId);
      if (Number.isInteger(nextStation) && nextStation > 0) {
        peer.stationId = nextStation;
      }
      const reqRole = msg.role;
      if (reqRole === 'studio' || reqRole === 'guest' || reqRole === 'audience') {
        peer.role = reqRole;
      }
      peer.mode = msg.mode === 'watch' ? 'watch' : 'listen';
      if (typeof msg.displayName === 'string' && msg.displayName.trim()) {
        peer.displayName = msg.displayName.trim().slice(0, 80);
      }
      if (typeof msg.guestToken === 'string' && msg.guestToken.trim()) {
        peer.guestToken = msg.guestToken.trim().slice(0, 120);
      }

      const counts = this.getAudienceCounts(peer.stationId);
      this.sendJson(peer.ws, {
        type: 'joined',
        peerId: peer.peerId,
        stationId: peer.stationId,
        counts,
        peers: this.getConnectedPeersSummary(peer.stationId),
        latestFrame: this.latestFrameByStation.get(peer.stationId) || null,
      });

      this.broadcastToStation(peer.stationId, {
        type: 'audience:counts',
        stationId: peer.stationId,
        counts,
      });

      if (peer.role === 'studio' || peer.role === 'guest') {
        this.broadcastToStation(peer.stationId, {
          type: 'rtc:peer_joined',
          peerId: peer.peerId,
          role: peer.role,
          displayName: peer.displayName,
          guestToken: peer.guestToken,
        });
      }
      return;
    }

    if (type === 'mode') {
      peer.mode = msg.mode === 'watch' ? 'watch' : 'listen';
      this.broadcastToStation(peer.stationId, {
        type: 'audience:counts',
        stationId: peer.stationId,
        counts: this.getAudienceCounts(peer.stationId),
      });
      return;
    }

    if (type === 'program:frame' && peer.role === 'studio') {
      const dataUrl = typeof msg.dataUrl === 'string' ? msg.dataUrl : '';
      if (!dataUrl.startsWith('data:image/')) return;
      const frame = {
        dataUrl,
        ts: Date.now(),
        mode: typeof msg.broadcastMode === 'string' ? msg.broadcastMode : 'live_video',
      };
      this.latestFrameByStation.set(peer.stationId, frame);
      this.broadcastToStation(
        peer.stationId,
        { type: 'program:frame', ...frame },
        ['audience', 'guest'],
      );
      return;
    }

    if (type === 'reaction') {
      const now = Date.now();
      if (now - peer.lastMsgTs < 650) return;
      peer.lastMsgTs = now;
      const emoji = typeof msg.emoji === 'string' ? msg.emoji.slice(0, 8) : 'FIRE';
      this.broadcastToStation(peer.stationId, {
        type: 'reaction:burst',
        emoji,
        senderName: peer.displayName,
        ts: now,
      });
      return;
    }

    if (type === 'rtc:offer' || type === 'rtc:answer' || type === 'rtc:ice') {
      const targetPeerId = typeof msg.targetPeerId === 'string' ? msg.targetPeerId : '';
      const target = this.peers.get(targetPeerId);
      if (!target || target.stationId !== peer.stationId) return;
      this.sendJson(target.ws, {
        type,
        fromPeerId: peer.peerId,
        fromRole: peer.role,
        fromName: peer.displayName,
        guestToken: peer.guestToken,
        sdp: msg.sdp,
        candidate: msg.candidate,
      });
      return;
    }

    if (type === 'ping') {
      this.sendJson(peer.ws, { type: 'pong', ts: Date.now() });
    }
  }
}

export const broadcastWsHub = new BroadcastWebSocketHub();
