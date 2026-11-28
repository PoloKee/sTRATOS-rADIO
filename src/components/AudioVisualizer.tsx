import React, { useEffect, useRef } from 'react';
import { radioAudioEngine } from '../audio/RadioAudioEngine';
import type { VisualizerStyle } from '../context/RadioContext';

interface AudioVisualizerProps {
  styleMode: VisualizerStyle;
  accentColor?: string;
  isPlaying: boolean;
  height?: number;
  className?: string;
}

/**
 * Real-time Web Audio AnalyserNode FFT visualizer supporting:
 * - Equalizer Bars
 * - Frequency Spectrum Ribbon
 * - Time-Domain Oscilloscope Waveform
 * - Circular Radial Spectrum
 */
export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({
  styleMode,
  accentColor = '#3B82F6',
  isPlaying,
  height = 96,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(120, Math.floor(rect.width));
      const h = Math.max(40, Math.floor(rect.height));

      if (canvas.width !== width * dpr || canvas.height !== h * dpr) {
        canvas.width = width * dpr;
        canvas.height = h * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, h);

      // Subtle reference calibration grid inside recessed console well
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(width, h / 2);
      ctx.stroke();

      const analyser = radioAudioEngine.getAnalyser();
      const bufferLen = analyser ? analyser.frequencyBinCount : 64;
      const freqData = new Uint8Array(bufferLen);
      const timeData = new Uint8Array(bufferLen);

      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);
      } else {
        timeData.fill(128);
      }

      if (styleMode === 'bars') {
        const barCount = Math.min(48, Math.floor(width / 8));
        const step = Math.max(1, Math.floor(bufferLen / barCount));
        const barW = width / barCount;

        for (let i = 0; i < barCount; i++) {
          const val = freqData[i * step] / 255;
          const barH = Math.max(3, val * (h - 10));
          const x = i * barW + 1.5;
          const y = h - barH - 2;

          const grad = ctx.createLinearGradient(0, h, 0, y);
          grad.addColorStop(0, `${accentColor}99`);
          grad.addColorStop(0.7, accentColor);
          grad.addColorStop(1, '#E2E8F0');
          ctx.fillStyle = isPlaying ? grad : 'rgba(148, 163, 184, 0.16)';
          ctx.fillRect(x, y, Math.max(2, barW - 3), barH);
        }
      } else if (styleMode === 'spectrum') {
        ctx.beginPath();
        ctx.moveTo(0, h);
        const points = 64;
        for (let i = 0; i < points; i++) {
          const idx = Math.floor((i / points) * (bufferLen * 0.75));
          const val = freqData[idx] / 255;
          const x = (i / (points - 1)) * width;
          const y = h - val * (h - 12) - 4;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(width, h);
        ctx.closePath();

        const fillGrad = ctx.createLinearGradient(0, 0, 0, h);
        fillGrad.addColorStop(0, `${accentColor}75`);
        fillGrad.addColorStop(1, `${accentColor}08`);
        ctx.fillStyle = fillGrad;
        ctx.fill();

        ctx.strokeStyle = isPlaying ? accentColor : 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (styleMode === 'waveform') {
        ctx.beginPath();
        for (let i = 0; i < bufferLen; i++) {
          const v = timeData[i] / 128.0;
          const y = (v * h) / 2;
          const x = (i / (bufferLen - 1)) * width;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = isPlaying ? accentColor : 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (styleMode === 'circular') {
        const cx = width / 2;
        const cy = h / 2;
        const baseR = Math.min(width, h) * 0.27;
        const spokes = 56;

        ctx.beginPath();
        ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.lineWidth = 1;
        ctx.stroke();

        for (let i = 0; i < spokes; i++) {
          const angle = (i / spokes) * Math.PI * 2 - Math.PI / 2;
          const val = freqData[i % bufferLen] / 255;
          const len = isPlaying ? 4 + val * baseR * 0.85 : 3;
          const x1 = cx + Math.cos(angle) * (baseR + 2);
          const y1 = cy + Math.sin(angle) * (baseR + 2);
          const x2 = cx + Math.cos(angle) * (baseR + 2 + len);
          const y2 = cy + Math.sin(angle) * (baseR + 2 + len);

          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = val > 0.62 ? '#E2E8F0' : accentColor;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [styleMode, accentColor, isPlaying]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height }}
      className={`block w-full ${className}`}
      aria-label="Live broadcast audio spectrum visualizer"
    />
  );
};
