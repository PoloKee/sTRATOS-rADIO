import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import type { BroadcastSession, GuestInvite, LiveChatMessage } from '../types/studio';
import { StudioRealtimeClient, type WsConnectionState } from '../studio/StudioRealtimeClient';

interface GuestGreenRoomViewProps {
  guestToken: string;
  onExitToSite: () => void;
}

export const GuestGreenRoomView: React.FC<GuestGreenRoomViewProps> = ({
  guestToken,
  onExitToSite,
}) => {
  const [invite, setInvite] = useState<GuestInvite | null>(null);
  const [session, setSession] = useState<BroadcastSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [guestNameInput, setGuestNameInput] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [submittingConsent, setSubmittingConsent] = useState(false);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [camActive, setCamActive] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [wsState, setWsState] = useState<WsConnectionState>('disconnected');
  const [backstageMessages, setBackstageMessages] = useState<LiveChatMessage[]>([]);
  const [stageFrameUrl, setStageFrameUrl] = useState<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const wsClientRef = useRef<StudioRealtimeClient | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);

  const loadInvite = useCallback(async () => {
    try {
      const res = await fetch(`/api/guest/${encodeURIComponent(guestToken)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Guest invite unavailable.');
      setInvite(json.invite as GuestInvite);
      setSession(json.session as BroadcastSession);
      setGuestNameInput(json.invite.guestName);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Green Room.');
    } finally {
      setLoading(false);
    }
  }, [guestToken]);

  useEffect(() => {
    void loadInvite();
  }, [loadInvite]);

  // WebSocket + WebRTC connection when consent is signed
  useEffect(() => {
    if (!invite || !invite.consentSigned) return;
    const stationId = session?.stationId || 1;
    const client = new StudioRealtimeClient({
      stationId,
      role: 'guest',
      mode: 'watch',
      displayName: invite.guestName,
      guestToken,
    });
    wsClientRef.current = client;

    const unsubState = client.onStateChange((s) => setWsState(s));
    const unsubEvent = client.onEvent(async (ev) => {
      if (ev.type === 'guest:updated') {
        const updated = ev.guest as GuestInvite | undefined;
        if (updated && updated.id === invite.id) setInvite(updated);
      } else if (ev.type === 'chat:backstage') {
        const m = ev.message as LiveChatMessage | undefined;
        if (m) setBackstageMessages((prev) => [...prev.slice(-29), m]);
      } else if (ev.type === 'program:frame' && typeof ev.dataUrl === 'string') {
        setStageFrameUrl(ev.dataUrl);
      } else if (ev.type === 'rtc:offer' && typeof ev.fromPeerId === 'string' && ev.sdp) {
        try {
          pcRef.current?.close();
          const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
          pcRef.current = pc;

          if (localStream) {
            localStream.getTracks().forEach((tr) => pc.addTrack(tr, localStream));
          }

          pc.onicecandidate = (e) => {
            if (e.candidate) {
              client.sendRtcSignal('rtc:ice', ev.fromPeerId as string, { candidate: e.candidate.toJSON() });
            }
          };

          await pc.setRemoteDescription(new RTCSessionDescription(ev.sdp as RTCSessionDescriptionInit));
          const ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          client.sendRtcSignal('rtc:answer', ev.fromPeerId, { sdp: pc.localDescription! });
        } catch {
          // Graceful handling if WebRTC negotiation fails
        }
      } else if (ev.type === 'rtc:ice' && ev.candidate && pcRef.current) {
        await pcRef.current.addIceCandidate(new RTCIceCandidate(ev.candidate as RTCIceCandidateInit)).catch(() => {});
      }
    });

    client.connect();
    return () => {
      unsubState();
      unsubEvent();
      client.disconnect();
      pcRef.current?.close();
    };
  }, [invite?.id, invite?.consentSigned, localStream, guestToken, session?.stationId]);

  const toggleDeviceCheck = async (wantCam: boolean, wantMic: boolean) => {
    if (localStream) {
      localStream.getTracks().forEach((t) => t.stop());
      setLocalStream(null);
      setCamActive(false);
      setMicActive(false);
      if (localVideoRef.current) localVideoRef.current.srcObject = null;
      if (!wantCam && !wantMic) return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: wantCam ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
        audio: wantMic ? { noiseSuppression: true, echoCancellation: true } : false,
      });
      setLocalStream(s);
      setCamActive(wantCam);
      setMicActive(wantMic);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = s;
        void localVideoRef.current.play();
      }
    } catch (err) {
      setError(err instanceof Error ? `Device permission required: ${err.message}` : 'Camera/mic blocked.');
    }
  };

  const handleSubmitConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentChecked) return;
    setSubmittingConsent(true);
    try {
      const res = await fetch(`/api/guest/${encodeURIComponent(guestToken)}/consent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestName: guestNameInput.trim(),
          consentSigned: true,
          cameraEnabled: camActive,
          micMuted: !micActive,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not record consent.');
      setInvite(json.invite as GuestInvite);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Consent error.');
    } finally {
      setSubmittingConsent(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#06080D] text-white flex items-center justify-center p-6">
        <div className="text-sm text-slate-300">Connecting to Virtual Green Room...</div>
      </div>
    );
  }

  if (error || !invite) {
    return (
      <div className="min-h-screen bg-[#06080D] text-white flex items-center justify-center p-6">
        <div className="console-panel max-w-md rounded-lg p-8 text-center space-y-4">
          <Lock className="mx-auto h-8 w-8 text-rose-400" />
          <h1 className="font-display text-3xl font-bold">Green Room Access Issue</h1>
          <p className="text-xs text-slate-300">{error || 'Invalid guest token.'}</p>
          <button
            type="button"
            onClick={onExitToSite}
            className="tactile-btn-primary rounded px-5 py-2 text-xs font-semibold text-white"
          >
            Return to Polo Energy Radio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#06080D] text-slate-100 p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="text-xs font-mono uppercase tracking-wider text-cyan-400">
              Polo Energy Virtual Green Room · {invite.roleLabel.toUpperCase()}
            </div>
            <h1 className="font-display text-3xl font-bold text-white mt-1">
              Welcome, {invite.guestName}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`rounded px-3 py-1.5 font-mono text-xs font-bold ${
                invite.status === 'on_air'
                  ? 'bg-red-600 text-white animate-pulse'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              }`}
            >
              {invite.status === 'on_air' ? '● YOU ARE ON AIR' : `STATUS: ${invite.status.toUpperCase()}`}
            </span>
            <button
              type="button"
              onClick={onExitToSite}
              className="tactile-btn rounded px-3.5 py-1.5 text-xs font-semibold text-slate-200"
            >
              Exit Studio
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Local Camera/Mic Check & Consent Gate */}
          <div className="console-panel rounded-lg p-5 lg:col-span-7 space-y-4">
            <div className="aspect-video overflow-hidden rounded border border-slate-800 bg-black flex items-center justify-center relative">
              <video ref={localVideoRef} muted playsInline className="h-full w-full object-cover" />
              {!camActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 text-xs">
                  <CameraOff className="h-8 w-8 mb-2" />
                  Camera preview off until you enable your webcam below
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void toggleDeviceCheck(!camActive, micActive)}
                className={`inline-flex items-center gap-1.5 rounded px-4 py-2 text-xs font-bold ${
                  camActive ? 'bg-emerald-600 text-white' : 'tactile-btn text-slate-200'
                }`}
              >
                {camActive ? <Camera className="h-3.5 w-3.5" /> : <CameraOff className="h-3.5 w-3.5" />}
                {camActive ? 'Camera Ready' : 'Enable Camera Preview'}
              </button>
              <button
                type="button"
                onClick={() => void toggleDeviceCheck(camActive, !micActive)}
                className={`inline-flex items-center gap-1.5 rounded px-4 py-2 text-xs font-bold ${
                  micActive ? 'bg-emerald-600 text-white' : 'tactile-btn text-slate-200'
                }`}
              >
                {micActive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                {micActive ? 'Microphone Ready' : 'Enable Microphone'}
              </button>
            </div>

            {!invite.consentSigned ? (
              <form onSubmit={handleSubmitConsent} className="console-well rounded-md p-4 space-y-3 border border-amber-500/40">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                  <ShieldCheck className="h-4 w-4" />
                  Explicit Broadcast &amp; Recording Consent Required
                </div>
                <input
                  type="text"
                  value={guestNameInput}
                  onChange={(e) => setGuestNameInput(e.target.value)}
                  placeholder="Confirm On-Screen Name"
                  className="w-full rounded bg-[#05080F] border border-slate-700 px-3 py-2 text-xs text-white"
                  required
                />
                <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    required
                  />
                  <span>
                    I grant Polo Energy Publishing Group permission to broadcast my live audio/video appearance and include it in authorized station recordings or replays.
                  </span>
                </label>
                <button
                  type="submit"
                  disabled={!consentChecked || submittingConsent}
                  className="tactile-btn-primary rounded px-5 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  {submittingConsent ? 'Signing...' : 'Sign Consent & Enter Green Room'}
                </button>
              </form>
            ) : (
              <div className="console-well rounded p-3 text-xs flex items-center justify-between border border-emerald-500/30">
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Consent Signed · Connected ({wsState.toUpperCase()})
                </span>
                <span className="text-slate-400">
                  {invite.status === 'on_air' ? 'Studio Director placed you LIVE' : 'Waiting for Studio Host to admit you'}
                </span>
              </div>
            )}
          </div>

          {/* Right Column: Live Studio Monitor + Backstage Notes */}
          <div className="space-y-4 lg:col-span-5">
            <div className="console-panel rounded-lg p-4 space-y-2">
              <div className="text-xs font-bold text-white flex items-center gap-2">
                <Radio className="h-4 w-4 text-blue-400" />
                Live Studio Program Feed
              </div>
              <div className="aspect-video overflow-hidden rounded border border-slate-800 bg-black flex items-center justify-center">
                {stageFrameUrl ? (
                  <img src={stageFrameUrl} alt="Studio Program Feed" className="h-full w-full object-contain" />
                ) : (
                  <span className="text-xs text-slate-500">Waiting for studio visual frame...</span>
                )}
              </div>
            </div>

            <div className="console-panel rounded-lg p-4 space-y-2">
              <div className="text-xs font-bold text-white flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-amber-400" />
                Private Backstage Producer Feed
              </div>
              <div className="max-h-44 space-y-1.5 overflow-y-auto text-xs">
                {backstageMessages.map((m) => (
                  <div key={m.id} className="console-well rounded p-2">
                    <span className="font-bold text-amber-300">{m.authorName}: </span>
                    <span className="text-slate-200">{m.message}</span>
                  </div>
                ))}
                {backstageMessages.length === 0 && (
                  <div className="text-slate-400">Studio producer messages will appear here privately.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
