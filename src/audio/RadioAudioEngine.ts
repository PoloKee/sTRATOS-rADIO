/**
 * Polo Energy AI Radio Platform — Dual-Source Real-Time Web Audio Broadcast Engine
 *
 * Streams genuine real-time audio routed through a live AudioContext, DynamicsCompressor,
 * Master GainNode, and AnalyserNode (FFT 256) powering all visualizers.
 * - Plays uploaded audio tracks natively via HTMLAudioElement -> MediaElementAudioSourceNode
 * - Synthesizes genre-accurate, key-aware multi-stem continuous radio streams for all 46 stations
 */

const KEY_ROOT_MIDI: Record<string, number> = {
  C: 48,
  Cm: 48,
  'C#m': 49,
  Db: 49,
  D: 50,
  Dm: 50,
  Eb: 51,
  Ebm: 51,
  E: 52,
  Em: 52,
  F: 53,
  Fm: 53,
  'F#m': 54,
  G: 55,
  Gm: 55,
  Ab: 56,
  A: 57,
  Am: 57,
  Bb: 58,
  Bm: 59,
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface BroadcastTrackSpec {
  id: number;
  title: string;
  bpm: number;
  musicalKey: string;
  synthPreset: string;
  audioUrl?: string | null;
  durationSec: number;
}

class RadioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;

  private isPlaying = false;
  private volume = 0.72;
  private muted = false;
  private currentSpec: BroadcastTrackSpec | null = null;

  private stepIndex = 0;
  private nextStepTime = 0;
  private schedulerTimer: number | null = null;

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.8;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      // Build reusable filtered noise buffer for hi-hats & snares
      const sampleRate = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sampleRate * 1.5, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.02,
      );
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.02,
      );
    }
  }

  public start(spec: BroadcastTrackSpec) {
    this.ensureContext();
    this.stopInternal();
    this.currentSpec = spec;
    this.isPlaying = true;
    this.stepIndex = 0;

    if (spec.audioUrl) {
      this.startUploadedAudio(spec.audioUrl);
      return;
    }

    if (!this.ctx) return;
    this.nextStepTime = this.ctx.currentTime + 0.04;
    this.schedulerTimer = window.setInterval(() => this.schedulerTick(), 30);
  }

  private startUploadedAudio(url: string) {
    if (!this.ctx || !this.compressor) return;
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.crossOrigin = 'anonymous';
      this.mediaSource = this.ctx.createMediaElementSource(this.audioEl);
      this.mediaSource.connect(this.compressor);
    }
    this.audioEl.src = url;
    this.audioEl.currentTime = 0;
    this.audioEl.play().catch(() => {
      // Fallback to broadcast synthesis if external audio blocked
      if (this.ctx && this.isPlaying) {
        this.nextStepTime = this.ctx.currentTime + 0.04;
        this.schedulerTimer = window.setInterval(() => this.schedulerTick(), 30);
      }
    });
  }

  public stop() {
    this.isPlaying = false;
    this.stopInternal();
  }

  private stopInternal() {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
    }
  }

  private schedulerTick() {
    if (!this.isPlaying || !this.ctx || !this.currentSpec) return;
    const bpm = Math.max(62, Math.min(176, this.currentSpec.bpm || 120));
    const stepDuration = 60 / bpm / 4; // 16th note

    while (this.nextStepTime < this.ctx.currentTime + 0.14) {
      this.scheduleStep(this.stepIndex, this.nextStepTime, stepDuration, this.currentSpec);
      this.nextStepTime += stepDuration;
      this.stepIndex = (this.stepIndex + 1) % 64;
    }
  }

  private scheduleStep(
    step: number,
    time: number,
    stepDur: number,
    spec: BroadcastTrackSpec,
  ) {
    if (!this.ctx || !this.compressor) return;
    const preset = spec.synthPreset || 'electronic';
    const root = KEY_ROOT_MIDI[spec.musicalKey] ?? 48;
    const isMinor = spec.musicalKey.includes('m');
    const scale = isMinor ? [0, 2, 3, 5, 7, 8, 10, 12] : [0, 2, 4, 5, 7, 9, 11, 12];
    const bar = Math.floor(step / 16) % 4;
    const beatStep = step % 16;
    const seed = (spec.id * 7) % 5;

    const progressions = [
      [0, 5, 3, 4],
      [0, 3, 5, 4],
      [0, 4, 5, 2],
      [0, 5, 2, 6],
      [0, 2, 5, 4],
    ];
    const chordDeg = progressions[seed][bar];
    const chordRoot = root + scale[chordDeg % scale.length];

    // 1. Drums & Percussive Groove
    if (preset === 'electronic' || preset === 'pop') {
      if (beatStep % 4 === 0) this.triggerKick(time, 0.58, 125, 44, 0.24);
      if (beatStep === 4 || beatStep === 12) this.triggerSnare(time, 0.22, 0.14);
      if (beatStep % 2 === 1) this.triggerHat(time, beatStep % 4 === 2 ? 0.12 : 0.06, 0.05);
    } else if (preset === 'hiphop') {
      if (beatStep === 0 || beatStep === 7 || beatStep === 10) {
        this.triggerKick(time, 0.72, 110, 36, 0.42);
      }
      if (beatStep === 4 || beatStep === 12) this.triggerSnare(time, 0.3, 0.16);
      if (beatStep % 2 === 0 || (bar === 3 && beatStep > 11)) {
        this.triggerHat(time, 0.08, 0.035);
      }
    } else if (preset === 'lofi') {
      if (beatStep === 0 || beatStep === 10) this.triggerKick(time, 0.44, 90, 42, 0.26);
      if (beatStep === 4 || beatStep === 12) this.triggerSnare(time, 0.14, 0.09);
      if (beatStep % 4 === 2) this.triggerHat(time, 0.045, 0.04);
    } else if (preset === 'afro') {
      if (beatStep === 0 || beatStep === 6 || beatStep === 10) {
        this.triggerKick(time, 0.62, 118, 46, 0.26);
      }
      if (beatStep === 3 || beatStep === 11 || beatStep === 14) {
        this.triggerLogDrum(time, midiToFreq(chordRoot - 12), 0.34);
      }
      if (beatStep % 2 === 0) this.triggerHat(time, 0.05, 0.03);
    } else if (preset === 'rock') {
      if (beatStep === 0 || beatStep === 8 || beatStep === 10) {
        this.triggerKick(time, 0.6, 130, 48, 0.2);
      }
      if (beatStep === 4 || beatStep === 12) this.triggerSnare(time, 0.32, 0.18);
      if (beatStep % 2 === 0) this.triggerHat(time, 0.09, 0.06);
    }

    // 2. Bassline
    if (preset === 'ambient') {
      if (beatStep === 0) {
        this.triggerPad(time, [chordRoot - 12, chordRoot, chordRoot + (isMinor ? 3 : 4), chordRoot + 7], stepDur * 16, 0.13);
      }
    } else {
      const bassStepMatch =
        preset === 'hiphop'
          ? beatStep === 0 || beatStep === 10
          : preset === 'electronic'
            ? beatStep % 2 === 1
            : beatStep === 0 || beatStep === 6 || beatStep === 8;

      if (bassStepMatch) {
        this.triggerBass(
          time,
          midiToFreq(chordRoot - 12),
          stepDur * (preset === 'hiphop' ? 3.5 : 1.6),
          preset === 'rock' ? 'sawtooth' : preset === 'lofi' ? 'sine' : 'triangle',
          preset === 'lofi' ? 0.26 : 0.3,
        );
      }
    }

    // 3. Harmonic Chords / Pad Layer
    if (beatStep === 0 || (preset === 'lofi' && beatStep === 9)) {
      const chordNotes = [
        chordRoot + 12,
        chordRoot + 12 + (isMinor ? 3 : 4),
        chordRoot + 19,
        chordRoot + 22,
      ];
      this.triggerPad(
        time,
        chordNotes,
        stepDur * (preset === 'lofi' ? 7.5 : 12),
        preset === 'lofi' ? 0.1 : 0.085,
      );
    }

    // 4. Melodic Lead / Arpeggio Pluck
    const arpPattern = [0, 2, 4, 7, 4, 2, 5, 3];
    const shouldPluck =
      preset === 'ambient'
        ? beatStep % 4 === 0
        : preset === 'lofi'
          ? beatStep === 2 || beatStep === 6 || beatStep === 14
          : beatStep % 2 === 0 && ((step + seed) % 3 !== 2);

    if (shouldPluck) {
      const idx = (Math.floor(step / 2) + seed) % arpPattern.length;
      const semi = scale[arpPattern[idx] % scale.length];
      const leadMidi = root + 24 + semi;
      this.triggerPluck(
        time,
        midiToFreq(leadMidi),
        stepDur * (preset === 'ambient' ? 5 : 2.2),
        preset === 'rock' ? 'sawtooth' : 'triangle',
        preset === 'ambient' ? 0.07 : 0.085,
      );
    }
  }

  private triggerKick(
    time: number,
    gainPeak: number,
    startFreq: number,
    endFreq: number,
    dur: number,
  ) {
    if (!this.ctx || !this.compressor) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(endFreq, time + 0.08);
    gain.gain.setValueAtTime(gainPeak, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private triggerLogDrum(time: number, freq: number, gainPeak: number) {
    if (!this.ctx || !this.compressor) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 2.1, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.045);
    gain.gain.setValueAtTime(gainPeak, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(time);
    osc.stop(time + 0.24);
  }

  private triggerSnare(time: number, gainPeak: number, dur: number) {
    if (!this.ctx || !this.compressor || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    filter.Q.value = 0.9;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  private triggerHat(time: number, gainPeak: number, dur: number) {
    if (!this.ctx || !this.compressor || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7200;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  private triggerBass(
    time: number,
    freq: number,
    dur: number,
    type: OscillatorType,
    gainPeak: number,
  ) {
    if (!this.ctx || !this.compressor) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, time);
    filter.frequency.exponentialRampToValueAtTime(160, time + dur);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainPeak, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  private triggerPad(time: number, midiNotes: number[], dur: number, gainPerVoice: number) {
    if (!this.ctx || !this.compressor) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, time);
    filter.frequency.exponentialRampToValueAtTime(620, time + dur);
    filter.connect(this.compressor);

    for (const midi of midiNotes) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), time);
      osc.detune.value = (Math.random() - 0.5) * 10;
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(gainPerVoice, time + Math.min(0.28, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.04);
    }
  }

  private triggerPluck(
    time: number,
    freq: number,
    dur: number,
    type: OscillatorType,
    gainPeak: number,
  ) {
    if (!this.ctx || !this.compressor) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, time);
    filter.frequency.exponentialRampToValueAtTime(480, time + dur);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainPeak, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }
}

export const radioAudioEngine = new RadioAudioEngine();
