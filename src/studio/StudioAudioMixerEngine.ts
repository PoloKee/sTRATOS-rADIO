import type { AudioMixerConfig, AudioTelemetry } from '../types/studio';

export const DEFAULT_MIXER_CONFIG: AudioMixerConfig = {
  micGain: 0.9,
  micMuted: false,
  musicGain: 0.72,
  musicMuted: false,
  videoDeckGain: 0.85,
  videoDeckMuted: false,
  guestsGain: 0.85,
  guestsMuted: false,
  sfxGain: 0.85,
  sfxMuted: false,
  masterGain: 0.92,
  crossfade: 0,
  eqLowDb: 1.5,
  eqMidDb: 0,
  eqHighDb: 1.0,
  compressorEnabled: true,
  limiterEnabled: true,
  autoDuckingEnabled: true,
  noiseSuppression: true,
  echoCancellation: true,
  autoGainControl: true,
  monoMode: false,
  cueMonitorEnabled: true,
};

class StudioAudioMixerEngine {
  private ctx: AudioContext | null = null;
  private micBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private videoBus: GainNode | null = null;
  private guestsBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private preMasterMix: GainNode | null = null;
  private eqLow: BiquadFilterNode | null = null;
  private eqMid: BiquadFilterNode | null = null;
  private eqHigh: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private masterOut: GainNode | null = null;
  private monitorOut: GainNode | null = null;
  private broadcastDest: MediaStreamAudioDestinationNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private micAnalyser: AnalyserNode | null = null;

  private micSource: MediaStreamAudioSourceNode | null = null;
  private musicAudioEl: HTMLAudioElement | null = null;
  private musicElSource: MediaElementAudioSourceNode | null = null;
  private videoElConnected = new WeakSet<HTMLVideoElement>();
  private guestSources = new Map<string, MediaStreamAudioSourceNode>();

  private config: AudioMixerConfig = { ...DEFAULT_MIXER_CONFIG };
  private telemetryTimer: number | null = null;
  private silenceCounterSec = 0;
  private lastTelemetry: AudioTelemetry = {
    peakDb: -48,
    rmsDb: -54,
    lufsApprox: -54,
    clipping: false,
    latencyMs: 0,
    silenceDetectedSec: 0,
  };

  public ensureInitialized(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.micBus = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.videoBus = this.ctx.createGain();
      this.guestsBus = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      this.duckGain = this.ctx.createGain();
      this.preMasterMix = this.ctx.createGain();

      this.eqLow = this.ctx.createBiquadFilter();
      this.eqLow.type = 'lowshelf';
      this.eqLow.frequency.value = 120;

      this.eqMid = this.ctx.createBiquadFilter();
      this.eqMid.type = 'peaking';
      this.eqMid.frequency.value = 1000;
      this.eqMid.Q.value = 1.0;

      this.eqHigh = this.ctx.createBiquadFilter();
      this.eqHigh.type = 'highshelf';
      this.eqHigh.frequency.value = 6500;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -1.5;
      this.limiter.knee.value = 0;
      this.limiter.ratio.value = 20;
      this.limiter.attack.value = 0.001;
      this.limiter.release.value = 0.05;

      this.masterOut = this.ctx.createGain();
      this.monitorOut = this.ctx.createGain();
      this.broadcastDest = this.ctx.createMediaStreamDestination();

      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 256;
      this.micAnalyser = this.ctx.createAnalyser();
      this.micAnalyser.fftSize = 256;

      // Wire buses -> duckGain (for music/video/sfx) & direct mic -> preMasterMix
      this.musicBus.connect(this.duckGain);
      this.videoBus.connect(this.duckGain);
      this.sfxBus.connect(this.duckGain);
      this.duckGain.connect(this.preMasterMix);

      this.micBus.connect(this.micAnalyser);
      this.micBus.connect(this.preMasterMix);
      this.guestsBus.connect(this.preMasterMix);

      // Master DSP Chain
      this.preMasterMix.connect(this.eqLow);
      this.eqLow.connect(this.eqMid);
      this.eqMid.connect(this.eqHigh);
      this.eqHigh.connect(this.compressor);
      this.compressor.connect(this.limiter);
      this.limiter.connect(this.masterOut);

      this.masterOut.connect(this.masterAnalyser);
      this.masterOut.connect(this.broadcastDest);
      this.masterOut.connect(this.monitorOut);
      this.monitorOut.connect(this.ctx.destination);

      this.applyConfig(this.config);
      this.startTelemetryLoop();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public applyConfig(next: AudioMixerConfig) {
    this.config = { ...next };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const musicCross = Math.cos(next.crossfade * Math.PI * 0.5);
    const videoCross = Math.sin(next.crossfade * Math.PI * 0.5);

    this.micBus?.gain.setTargetAtTime(next.micMuted ? 0 : next.micGain, now, 0.02);
    this.musicBus?.gain.setTargetAtTime(
      next.musicMuted ? 0 : next.musicGain * musicCross,
      now,
      0.02,
    );
    this.videoBus?.gain.setTargetAtTime(
      next.videoDeckMuted ? 0 : next.videoDeckGain * (0.35 + 0.65 * videoCross),
      now,
      0.02,
    );
    this.guestsBus?.gain.setTargetAtTime(next.guestsMuted ? 0 : next.guestsGain, now, 0.02);
    this.sfxBus?.gain.setTargetAtTime(next.sfxMuted ? 0 : next.sfxGain, now, 0.02);
    this.masterOut?.gain.setTargetAtTime(next.masterGain, now, 0.02);
    this.monitorOut?.gain.setTargetAtTime(next.cueMonitorEnabled ? 0.65 : 0, now, 0.02);

    if (this.eqLow) this.eqLow.gain.setTargetAtTime(next.eqLowDb, now, 0.02);
    if (this.eqMid) this.eqMid.gain.setTargetAtTime(next.eqMidDb, now, 0.02);
    if (this.eqHigh) this.eqHigh.gain.setTargetAtTime(next.eqHighDb, now, 0.02);

    if (this.compressor) {
      this.compressor.threshold.value = next.compressorEnabled ? -16 : 0;
      this.compressor.ratio.value = next.compressorEnabled ? 4 : 1;
    }
    if (this.limiter) {
      this.limiter.threshold.value = next.limiterEnabled ? -1.5 : 0;
      this.limiter.ratio.value = next.limiterEnabled ? 20 : 1;
    }
    if (this.masterOut) {
      this.masterOut.channelCount = next.monoMode ? 1 : 2;
    }
  }

  public attachMicrophoneStream(stream: MediaStream | null) {
    this.ensureInitialized();
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore
      }
      this.micSource = null;
    }
    if (stream && this.ctx && this.micBus && stream.getAudioTracks().length > 0) {
      this.micSource = this.ctx.createMediaStreamSource(stream);
      this.micSource.connect(this.micBus);
    }
  }

  public attachGuestStream(guestId: string, stream: MediaStream | null) {
    this.ensureInitialized();
    const existing = this.guestSources.get(guestId);
    if (existing) {
      try {
        existing.disconnect();
      } catch {
        // ignore
      }
      this.guestSources.delete(guestId);
    }
    if (stream && this.ctx && this.guestsBus && stream.getAudioTracks().length > 0) {
      const src = this.ctx.createMediaStreamSource(stream);
      src.connect(this.guestsBus);
      this.guestSources.set(guestId, src);
    }
  }

  public attachVideoDeckElement(videoEl: HTMLVideoElement | null) {
    if (!videoEl || this.videoElConnected.has(videoEl)) return;
    const ctx = this.ensureInitialized();
    if (!this.videoBus) return;
    try {
      const src = ctx.createMediaElementSource(videoEl);
      src.connect(this.videoBus);
      this.videoElConnected.add(videoEl);
    } catch {
      // Element already routed
    }
  }

  public playMusicDeckUrl(url: string) {
    const ctx = this.ensureInitialized();
    if (!this.musicBus) return;
    if (!this.musicAudioEl) {
      this.musicAudioEl = new Audio();
      this.musicAudioEl.crossOrigin = 'anonymous';
      this.musicElSource = ctx.createMediaElementSource(this.musicAudioEl);
      this.musicElSource.connect(this.musicBus);
    }
    this.musicAudioEl.src = url;
    this.musicAudioEl.currentTime = 0;
    void this.musicAudioEl.play();
  }

  public stopMusicDeck() {
    if (this.musicAudioEl) {
      this.musicAudioEl.pause();
    }
  }

  /**
   * Triggers a real synthesized soundboard cue or plays a supplied audio URL on the SFX bus
   */
  public triggerSoundboard(kind: 'station_id' | 'countdown_sting' | 'applause' | 'commercial_bed' | 'airhorn', audioUrl?: string | null) {
    const ctx = this.ensureInitialized();
    if (!this.sfxBus) return;
    if (audioUrl) {
      const el = new Audio(audioUrl);
      el.crossOrigin = 'anonymous';
      const src = ctx.createMediaElementSource(el);
      src.connect(this.sfxBus);
      void el.play();
      return;
    }

    const now = ctx.currentTime;
    if (kind === 'station_id' || kind === 'countdown_sting') {
      const freqs = kind === 'station_id' ? [261.63, 329.63, 392.0, 523.25] : [220, 293.66, 392, 587.33];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.09);
        g.gain.setValueAtTime(0.001, now + idx * 0.09);
        g.gain.linearRampToValueAtTime(0.24, now + idx * 0.09 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.55);
        osc.connect(g);
        g.connect(this.sfxBus!);
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.6);
      });
      return;
    }

    if (kind === 'airhorn') {
      [340, 425, 510].forEach((f) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.connect(g);
        g.connect(this.sfxBus!);
        osc.start(now);
        osc.stop(now + 0.45);
      });
      return;
    }

    // Filtered noise swell for applause or commercial bed
    const dur = kind === 'applause' ? 1.8 : 2.4;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = (Math.random() * 2 - 1) * 0.35;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = kind === 'applause' ? 1400 : 480;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);
    noise.start(now);
  }

  public getBroadcastAudioStream(): MediaStream | null {
    this.ensureInitialized();
    return this.broadcastDest?.stream || null;
  }

  public getMasterAnalyser(): AnalyserNode | null {
    return this.masterAnalyser;
  }

  public getTelemetry(): AudioTelemetry {
    return this.lastTelemetry;
  }

  private startTelemetryLoop() {
    if (this.telemetryTimer !== null) return;
    const masterData = new Float32Array(256);
    const micData = new Float32Array(256);

    this.telemetryTimer = window.setInterval(() => {
      if (!this.ctx || !this.masterAnalyser) return;
      this.masterAnalyser.getFloatTimeDomainData(masterData);

      let sumSq = 0;
      let peak = 0;
      for (let i = 0; i < masterData.length; i++) {
        const abs = Math.abs(masterData[i]);
        if (abs > peak) peak = abs;
        sumSq += masterData[i] * masterData[i];
      }
      const rms = Math.sqrt(sumSq / masterData.length);
      const peakDb = peak > 0.0001 ? Math.round(20 * Math.log10(peak) * 10) / 10 : -60;
      const rmsDb = rms > 0.0001 ? Math.round(20 * Math.log10(rms) * 10) / 10 : -64;

      if (rmsDb < -52) {
        this.silenceCounterSec += 0.12;
      } else {
        this.silenceCounterSec = 0;
      }

      // Auto-ducking when host mic exceeds speaking threshold
      if (this.micAnalyser && this.duckGain && this.config.autoDuckingEnabled && !this.config.micMuted) {
        this.micAnalyser.getFloatTimeDomainData(micData);
        let micPeak = 0;
        for (let i = 0; i < micData.length; i++) {
          const a = Math.abs(micData[i]);
          if (a > micPeak) micPeak = a;
        }
        const duckTarget = micPeak > 0.035 ? 0.28 : 1.0;
        this.duckGain.gain.setTargetAtTime(duckTarget, this.ctx.currentTime, 0.08);
      } else if (this.duckGain) {
        this.duckGain.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.12);
      }

      const latencySec = (this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0.015);
      this.lastTelemetry = {
        peakDb,
        rmsDb,
        lufsApprox: Math.round((rmsDb - 0.6) * 10) / 10,
        clipping: peak >= 0.985,
        latencyMs: Math.round(latencySec * 1000),
        silenceDetectedSec: Math.round(this.silenceCounterSec * 10) / 10,
      };
    }, 120);
  }
}

export const studioAudioMixer = new StudioAudioMixerEngine();
