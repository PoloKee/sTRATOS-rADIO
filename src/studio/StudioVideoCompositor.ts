import type {
  BroadcastMode,
  BroadcastScene,
  BroadcastStatus,
  CountdownEntry,
  CountdownShow,
  SceneLayer,
  SegmentTemplate,
  TransitionType,
} from '../types/studio';
import { studioAudioMixer } from './StudioAudioMixerEngine';

export interface CompositorRenderState {
  mode: BroadcastMode;
  status: BroadcastStatus;
  stationName: string;
  showTitle: string;
  hostName: string;
  nowPlayingTitle: string;
  nowPlayingArtist: string;
  nowPlayingArtworkUrl: string | null;
  scene: BroadcastScene | null;
  segmentTemplate: SegmentTemplate | null;
  countdownShow: CountdownShow | null;
  countdownEntry: CountdownEntry | null;
  cameraVideoEl: HTMLVideoElement | null;
  guestVideoEls: { name: string; videoEl: HTMLVideoElement }[];
  deckVideoEl: HTMLVideoElement | null;
  screenVideoEl: HTMLVideoElement | null;
  cameraEnabled: boolean;
  backgroundEffect: 'none' | 'blur' | 'dim_studio' | 'navy_virtual';
  aiAvatarEnabled: boolean;
  pinnedChatText?: string;
  livePollSummary?: string;
  transitionType: TransitionType;
  transitionAlpha: number; // 0 -> 1 during scene swap
}

const imageCache = new Map<string, HTMLImageElement>();

function loadCachedImage(url: string | null | undefined): HTMLImageElement | null {
  if (!url) return null;
  const cached = imageCache.get(url);
  if (cached) return cached.complete && cached.naturalWidth > 0 ? cached : null;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url;
  imageCache.set(url, img);
  return null;
}

export function drawSceneToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: CompositorRenderState,
  timeSec: number,
) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // 1. Base Backdrop
  const baseBg = state.scene?.backgroundColor || '#070B14';
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, baseBg);
  grad.addColorStop(1, '#04060A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle broadcast grid accent
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  // Transition progress scaling / fade
  if (state.transitionAlpha < 1) {
    ctx.globalAlpha = Math.max(0.2, state.transitionAlpha);
    if (state.transitionType === 'zoom') {
      const s = 0.94 + 0.06 * state.transitionAlpha;
      ctx.translate(width * (1 - s) * 0.5, height * (1 - s) * 0.5);
      ctx.scale(s, s);
    } else if (state.transitionType === 'slide') {
      ctx.translate((1 - state.transitionAlpha) * width * 0.12, 0);
    }
  }

  const layers: SceneLayer[] = [...(state.scene?.layers || [])].sort(
    (a, b) => (a.zIndex ?? 1) - (b.zIndex ?? 1),
  );

  // Fetch audio analyser frequency bars
  const analyser = studioAudioMixer.getMasterAnalyser();
  const freqData = new Uint8Array(64);
  if (analyser) {
    analyser.getByteFrequencyData(freqData);
  }

  for (const layer of layers) {
    if (!layer.visible) continue;
    const lx = (layer.x / 100) * width;
    const ly = (layer.y / 100) * height;
    const lw = (layer.width / 100) * width;
    const lh = (layer.height / 100) * height;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity ?? 1));
    ctx.beginPath();
    ctx.rect(lx, ly, lw, lh);
    ctx.clip();

    if (layer.layerType === 'camera') {
      if (state.cameraEnabled && state.cameraVideoEl && state.cameraVideoEl.readyState >= 2 && state.mode !== 'audio_only' && state.mode !== 'faceless') {
        if (state.backgroundEffect === 'blur') {
          ctx.filter = 'blur(4px) saturate(1.1)';
        } else if (state.backgroundEffect === 'dim_studio') {
          ctx.filter = 'brightness(0.78) contrast(1.12)';
        } else if (state.backgroundEffect === 'navy_virtual') {
          ctx.filter = 'contrast(1.08) hue-rotate(-6deg)';
        }
        ctx.drawImage(state.cameraVideoEl, lx, ly, lw, lh);
        ctx.filter = 'none';
      } else {
        // Automatic Fallback Card when camera is disabled or audio-only
        ctx.fillStyle = '#0D1424';
        ctx.fillRect(lx, ly, lw, lh);
        const art = loadCachedImage(state.nowPlayingArtworkUrl);
        if (art) {
          ctx.globalAlpha = 0.25;
          ctx.drawImage(art, lx, ly, lw, lh);
          ctx.globalAlpha = layer.opacity ?? 1;
        }
        ctx.fillStyle = '#E2E8F0';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          state.mode === 'faceless'
            ? 'FACELESS BROADCAST ENGINE'
            : state.mode === 'audio_only'
              ? 'AUDIO-ONLY RADIO STREAM ACTIVE'
              : 'STUDIO CAMERA STANDBY · AUDIO LIVE',
          lx + lw / 2,
          ly + lh / 2,
        );
        ctx.font = '14px monospace';
        ctx.fillStyle = '#94A3B8';
        ctx.fillText(`${state.nowPlayingTitle} — ${state.nowPlayingArtist}`, lx + lw / 2, ly + lh / 2 + 28);
        ctx.textAlign = 'left';
      }
    } else if (layer.layerType === 'guest_camera') {
      const firstGuest = state.guestVideoEls[0];
      if (firstGuest && firstGuest.videoEl.readyState >= 2) {
        ctx.drawImage(firstGuest.videoEl, lx, ly, lw, lh);
        ctx.fillStyle = 'rgba(6, 8, 13, 0.78)';
        ctx.fillRect(lx, ly + lh - 32, lw, 32);
        ctx.fillStyle = '#FACC15';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(`GUEST ON AIR: ${firstGuest.name}`, lx + 12, ly + lh - 11);
      } else {
        ctx.fillStyle = '#111827';
        ctx.fillRect(lx, ly, lw, lh);
        ctx.strokeStyle = '#334155';
        ctx.strokeRect(lx + 1, ly + 1, lw - 2, lh - 2);
        ctx.fillStyle = '#94A3B8';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('REMOTE GUEST GREEN ROOM', lx + lw / 2, ly + lh / 2 - 6);
        ctx.font = '12px sans-serif';
        ctx.fillText('Approve a remote guest to stage to appear here', lx + lw / 2, ly + lh / 2 + 16);
        ctx.textAlign = 'left';
      }
    } else if (layer.layerType === 'video_deck') {
      if (state.deckVideoEl && state.deckVideoEl.readyState >= 2) {
        ctx.drawImage(state.deckVideoEl, lx, ly, lw, lh);
      } else {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(lx, ly, lw, lh);
        ctx.fillStyle = '#CBD5E1';
        ctx.font = 'bold 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('VIDEO PLAYBACK DECK READY', lx + lw / 2, ly + lh / 2);
        ctx.textAlign = 'left';
      }
    } else if (layer.layerType === 'screen_share') {
      if (state.screenVideoEl && state.screenVideoEl.readyState >= 2) {
        ctx.drawImage(state.screenVideoEl, lx, ly, lw, lh);
      }
    } else if (layer.layerType === 'artwork') {
      const art = loadCachedImage(state.countdownEntry?.artworkUrl || state.nowPlayingArtworkUrl);
      if (art) {
        ctx.drawImage(art, lx, ly, lw, lh);
      } else {
        ctx.fillStyle = '#131B2E';
        ctx.fillRect(lx, ly, lw, lh);
        ctx.strokeStyle = layer.accentColor || '#3B82F6';
        ctx.lineWidth = 2;
        ctx.strokeRect(lx + 1, ly + 1, lw - 2, lh - 2);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(state.nowPlayingTitle.slice(0, 26), lx + 14, ly + lh / 2);
      }
    } else if (layer.layerType === 'visualizer') {
      ctx.fillStyle = 'rgba(8, 12, 22, 0.72)';
      ctx.fillRect(lx, ly, lw, lh);
      const barCount = 36;
      const barW = lw / barCount;
      const accent = layer.accentColor || '#3B82F6';
      for (let i = 0; i < barCount; i++) {
        const fftVal = analyser ? freqData[i % freqData.length] / 255 : 0.14 + 0.12 * Math.sin(timeSec * 3.5 + i * 0.4);
        const barH = Math.max(4, fftVal * (lh - 16));
        ctx.fillStyle = accent;
        ctx.fillRect(lx + i * barW + 2, ly + lh - barH - 6, Math.max(3, barW - 4), barH);
      }
    } else if (layer.layerType === 'ai_avatar' && state.aiAvatarEnabled) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(lx, ly, lw, lh);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.strokeRect(lx + 1, ly + 1, lw - 2, lh - 2);
      const pulse = 18 + Math.sin(timeSec * 5) * 6;
      ctx.beginPath();
      ctx.arc(lx + lw / 2, ly + lh * 0.42, pulse, 0, Math.PI * 2);
      ctx.fillStyle = '#38BDF8';
      ctx.fill();
      ctx.fillStyle = '#E0F2FE';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('AI VIRTUAL PRESENTER (DISCLOSED)', lx + lw / 2, ly + lh - 12);
      ctx.textAlign = 'left';
    } else if (layer.layerType === 'countdown_card') {
      const entry = state.countdownEntry;
      ctx.fillStyle = 'rgba(12, 14, 22, 0.92)';
      ctx.fillRect(lx, ly, lw, lh);
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2;
      ctx.strokeRect(lx + 2, ly + 2, lw - 4, lh - 4);
      ctx.fillStyle = '#FACC15';
      ctx.font = 'bold 42px sans-serif';
      ctx.fillText(`#${entry?.position ?? 10}`, lx + 20, ly + 56);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(entry?.trackTitle || state.nowPlayingTitle, lx + 20, ly + 104);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '16px sans-serif';
      ctx.fillText(entry?.artistName || state.nowPlayingArtist, lx + 20, ly + 132);
      const chartNote = entry?.isNewEntry
        ? 'NEW ENTRY'
        : entry?.prevPosition
          ? `LAST WEEK #${entry.prevPosition} · ${entry.weeksOnChart} WKS ON CHART`
          : 'POLO ENERGY CHART';
      ctx.fillStyle = '#FACC15';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(chartNote, lx + 20, ly + lh - 22);
    } else if (layer.layerType === 'lower_third') {
      ctx.fillStyle = 'rgba(9, 13, 22, 0.92)';
      ctx.fillRect(lx, ly, lw, lh);
      ctx.fillStyle = layer.accentColor || '#FACC15';
      ctx.fillRect(lx, ly, 6, lh);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText(layer.textContent || state.showTitle, lx + 16, ly + lh * 0.44);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '13px sans-serif';
      ctx.fillText(
        `${state.hostName} · ${state.nowPlayingTitle} (${state.nowPlayingArtist})`,
        lx + 16,
        ly + lh * 0.78,
      );
    } else if (layer.layerType === 'ticker') {
      ctx.fillStyle = layer.accentColor || '#1D4ED8';
      ctx.fillRect(lx, ly, lw, lh);
      const msg = layer.textContent || 'POLO ENERGY GLOBAL BROADCAST NETWORK';
      const speedPx = (timeSec * 65) % (lw + msg.length * 9);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(msg, lx + lw - speedPx, ly + lh * 0.65);
    } else if (layer.layerType === 'clock') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(lx, ly, lw, lh);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 14px monospace';
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      ctx.fillText(timeStr, lx + 10, ly + lh * 0.68);
    } else if (layer.layerType === 'logo') {
      ctx.fillStyle = 'rgba(6, 8, 13, 0.82)';
      ctx.fillRect(lx, ly, lw, lh);
      ctx.strokeStyle = state.status === 'live' ? '#DC2626' : '#3B82F6';
      ctx.lineWidth = 2;
      ctx.strokeRect(lx + 1, ly + 1, lw - 2, lh - 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(
        state.status === 'live' ? '● ON AIR · POLO TV' : 'POLO ENERGY TV',
        lx + 8,
        ly + lh * 0.65,
      );
    } else if (layer.layerType === 'text_banner') {
      ctx.fillStyle = 'rgba(10, 15, 28, 0.9)';
      ctx.fillRect(lx, ly, lw, lh);
      ctx.strokeStyle = layer.accentColor || '#3B82F6';
      ctx.lineWidth = 2;
      ctx.strokeRect(lx + 1, ly + 1, lw - 2, lh - 2);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(layer.textContent || state.showTitle, lx + lw / 2, ly + lh / 2 + 6);
      ctx.textAlign = 'left';
    } else if (layer.layerType === 'poll_overlay' && state.livePollSummary) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(lx, ly, lw, lh);
      ctx.fillStyle = '#60A5FA';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('LIVE AUDIENCE POLL', lx + 10, ly + 22);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '13px sans-serif';
      ctx.fillText(state.livePollSummary.slice(0, 60), lx + 10, ly + 48);
    }

    ctx.restore();
  }

  // Render active Segment Template Overlays if selected
  if (state.segmentTemplate && state.segmentTemplate.elements.length > 0) {
    for (const el of state.segmentTemplate.elements) {
      if (!el.visible) continue;
      const ex = (el.x / 100) * width;
      const ey = (el.y / 100) * height;
      const ew = (el.width / 100) * width;
      const eh = (el.height / 100) * height;
      ctx.save();
      ctx.globalAlpha = Math.max(0.2, Math.min(1, el.opacity ?? 0.92));
      if (el.type === 'transparent_overlay') {
        ctx.strokeStyle = el.accentColor || '#3B82F6';
        ctx.lineWidth = 3;
        ctx.strokeRect(ex, ey, ew, eh);
      } else {
        ctx.fillStyle = el.bgColor || 'rgba(15,23,42,0.88)';
        ctx.fillRect(ex, ey, ew, eh);
        ctx.fillStyle = el.accentColor || '#3B82F6';
        ctx.fillRect(ex, ey, 4, eh);
        ctx.fillStyle = el.textColor || '#FFFFFF';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(el.text, ex + 10, ey + eh * 0.62);
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

export class StudioMediaRecorderController {
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private replayRingChunks: { ts: number; blob: Blob }[] = [];
  private startTimeMs = 0;

  public startRecording(
    canvas: HTMLCanvasElement,
    mode: 'full_show' | 'audio_only' | 'video' | 'segment',
    onChunkReady?: () => void,
  ): boolean {
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      return false;
    }

    const audioStream = studioAudioMixer.getBroadcastAudioStream();
    const streamsToCombine: MediaStreamTrack[] = [];
    if (mode !== 'audio_only') {
      const videoStream = canvas.captureStream(30);
      streamsToCombine.push(...videoStream.getVideoTracks());
    }
    if (audioStream) {
      streamsToCombine.push(...audioStream.getAudioTracks());
    }

    if (streamsToCombine.length === 0) return false;
    const combined = new MediaStream(streamsToCombine);
    const mimeType =
      mode === 'audio_only'
        ? MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : ''
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
          ? 'video/webm;codecs=vp8,opus'
          : MediaRecorder.isTypeSupported('video/webm')
            ? 'video/webm'
            : '';

    this.recordedChunks = [];
    this.replayRingChunks = [];
    this.startTimeMs = Date.now();
    this.mediaRecorder = mimeType
      ? new MediaRecorder(combined, { mimeType })
      : new MediaRecorder(combined);

    this.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.recordedChunks.push(ev.data);
        const now = Date.now();
        this.replayRingChunks.push({ ts: now, blob: ev.data });
        // Keep last 30 seconds in rolling instant replay ring buffer
        this.replayRingChunks = this.replayRingChunks.filter((c) => now - c.ts <= 30_000);
        if (onChunkReady) onChunkReady();
      }
    };

    this.mediaRecorder.start(2000);
    return true;
  }

  public stopRecording(): Promise<{ blobUrl: string; durationSec: number; mimeType: string } | null> {
    return new Promise((resolve) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        resolve(null);
        return;
      }
      const durationSec = Math.max(1, Math.round((Date.now() - this.startTimeMs) / 1000));
      const mime = this.mediaRecorder.mimeType || 'video/webm';
      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: mime });
        const blobUrl = URL.createObjectURL(blob);
        resolve({ blobUrl, durationSec, mimeType: mime });
      };
      this.mediaRecorder.stop();
    });
  }

  public exportInstantReplay(): { blobUrl: string; durationSec: number } | null {
    if (this.replayRingChunks.length === 0) return null;
    const mime = this.mediaRecorder?.mimeType || 'video/webm';
    const blob = new Blob(
      this.replayRingChunks.map((c) => c.blob),
      { type: mime },
    );
    return {
      blobUrl: URL.createObjectURL(blob),
      durationSec: Math.min(30, this.replayRingChunks.length * 2),
    };
  }
}
