import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  FileCheck,
  PlusCircle,
  Radio,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useRadio } from '../context/RadioContext';
import type {
  AuditLogItem,
  PromotionCampaign,
  Station,
  Track,
  UserProfile,
} from '../types/radio';

interface AdminOverviewData {
  metrics: {
    totalUsers: number;
    totalArtists: number;
    totalProducers: number;
    totalSubmissions: number;
    activeChannels: number;
    tracksInRotation: number;
    liveListeners: number;
    totalPlays: number;
    pendingApprovals: number;
  };
  users: UserProfile[];
  tracks: Track[];
  stations: Station[];
  promotions: PromotionCampaign[];
  auditLogs: AuditLogItem[];
}

interface AiScheduleResult {
  blockTitle: string;
  policySummary: string;
  emergingRatioPercent: number;
  slots: {
    slotTime: string;
    trackId: number;
    title: string;
    artistName: string;
    selectionReason: string;
  }[];
}

export const AdminControlCenter: React.FC = () => {
  const { apiFetch, refreshData, showToast, playTrack, tuneStation } = useRadio();
  const [adminData, setAdminData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<
    'overview' | 'music' | 'stations' | 'programming' | 'users' | 'audit'
  >('overview');

  // New station form
  const [stName, setStName] = useState('');
  const [stCategory, setStCategory] = useState<'main' | 'specialty'>('specialty');
  const [stGenre, setStGenre] = useState('');
  const [stMood, setStMood] = useState('Kinetic');
  const [stEnergy, setStEnergy] = useState<'Chill' | 'Mid-Tempo' | 'High Energy' | 'Peak'>('High Energy');
  const [stRegion, setStRegion] = useState('Global');
  const [stAccent, setStAccent] = useState('#3B82F6');
  const [stBpm, setStBpm] = useState(122);
  const [stPreset, setStPreset] = useState<'electronic' | 'hiphop' | 'lofi' | 'pop' | 'rock' | 'afro' | 'ambient'>('electronic');
  const [stDescription, setStDescription] = useState('');
  const [creatingStation, setCreatingStation] = useState(false);

  // AI Programming Engine state
  const [progStationId, setProgStationId] = useState<string>('');
  const [progMode, setProgMode] = useState('Continuous Rotation');
  const [progLoading, setProgLoading] = useState(false);
  const [progError, setProgError] = useState<string | null>(null);
  const [aiSchedule, setAiSchedule] = useState<AiScheduleResult | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdminOverviewData>('/api/admin/overview');
      setAdminData(res);
      if (!progStationId && res.stations.length > 0) {
        setProgStationId(String(res.stations[0].id));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load Admin Command Center.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, progStationId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleTrackStatus = async (
    trackId: number,
    submissionStatus: string,
    stationId?: number | null,
    reviewNotes?: string,
  ) => {
    try {
      await apiFetch(`/api/admin/tracks/${trackId}`, {
        method: 'PATCH',
        body: JSON.stringify({ submissionStatus, stationId, reviewNotes }),
      });
      showToast(`Track status updated to ${submissionStatus.replace('_', ' ')}`);
      await Promise.all([loadOverview(), refreshData()]);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update track.');
    }
  };

  const handleCreateStation = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingStation(true);
    try {
      const res = await apiFetch<{ station: Station }>('/api/admin/stations', {
        method: 'POST',
        body: JSON.stringify({
          name: stName,
          category: stCategory,
          genre: stGenre,
          mood: stMood,
          energy: stEnergy,
          region: stRegion,
          accentColor: stAccent,
          bpmBase: Number(stBpm),
          synthPreset: stPreset,
          description: stDescription,
        }),
      });
      setStName('');
      setStGenre('');
      setStDescription('');
      showToast(`Station "${res.station.name}" launched live across STRATOS RADIO.`);
      await Promise.all([loadOverview(), refreshData()]);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to launch station.');
    } finally {
      setCreatingStation(false);
    }
  };

  const handleToggleStationStatus = async (station: Station, nextStatus: string) => {
    try {
      await apiFetch(`/api/admin/stations/${station.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast(`${station.name} status set to ${nextStatus}`);
      await Promise.all([loadOverview(), refreshData()]);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update station.');
    }
  };

  const handleUpdateUser = async (
    userId: number,
    payload: { role?: string; suspended?: boolean; verified?: boolean },
  ) => {
    try {
      await apiFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      showToast('User permissions updated.');
      await loadOverview();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update user.');
    }
  };

  const handlePromotionStatus = async (id: number, status: string) => {
    try {
      await apiFetch(`/api/admin/promotions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`Promotion campaign marked ${status}.`);
      await loadOverview();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update campaign.');
    }
  };

  const handleGenerateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!progStationId) return;
    setProgLoading(true);
    setProgError(null);
    try {
      const res = await apiFetch<{ schedule: AiScheduleResult }>('/api/admin/ai-schedule', {
        method: 'POST',
        body: JSON.stringify({
          stationId: Number(progStationId),
          programmingMode: progMode,
        }),
      });
      setAiSchedule(res.schedule);
      showToast(`AI schedule generated: "${res.schedule.blockTitle}"`);
      await loadOverview();
    } catch (err: unknown) {
      setProgError(err instanceof Error ? err.message : 'AI programming engine error.');
    } finally {
      setProgLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="console-panel rounded-lg p-8 text-sm text-slate-400">
        Loading Administrator Command Center...
      </div>
    );
  }

  if (error || !adminData) {
    return (
      <div className="console-panel rounded-lg p-8 space-y-3">
        <div className="flex items-center gap-2 text-rose-400 text-sm font-semibold">
          <ShieldAlert className="h-5 w-5" />
          Administrator Access Restricted
        </div>
        <p className="text-xs text-slate-400">
          {error || 'Sign in with an administrator account to manage stations, music approvals, users, and audit logs.'}
        </p>
      </div>
    );
  }

  const m = adminData.metrics;

  return (
    <div className="space-y-6">
      {/* Admin Sub-Tabs */}
      <div className="console-panel flex flex-wrap items-center justify-between gap-3 rounded-lg p-3">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#06080D] p-1 border border-slate-800">
          {(
            [
              { id: 'overview', label: 'Network Overview' },
              { id: 'music', label: `Submissions & Rights (${m.pendingApprovals} pending)` },
              { id: 'stations', label: `Stations (${adminData.stations.length})` },
              { id: 'programming', label: 'AI Programming Engine' },
              { id: 'users', label: `Users & Promos (${adminData.users.length})` },
              { id: 'audit', label: 'Audit Logs' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`rounded-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                section === item.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: NETWORK OVERVIEW */}
      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              { label: 'Active Broadcast Channels', value: m.activeChannels },
              { label: 'Concurrent Live Listeners', value: m.liveListeners.toLocaleString() },
              { label: 'Tracks in Live Rotation', value: m.tracksInRotation },
              { label: 'Pending Review Queue', value: m.pendingApprovals },
              { label: 'Registered Artists', value: m.totalArtists },
              { label: 'Registered Producers', value: m.totalProducers },
              { label: 'Authenticated Accounts', value: m.totalUsers },
              { label: 'Total Network Plays', value: m.totalPlays.toLocaleString() },
            ].map((stat) => (
              <div key={stat.label} className="console-panel rounded-lg p-4">
                <div className="font-mono text-2xl font-semibold text-white tabular-nums">
                  {stat.value}
                </div>
                <div className="mt-1 text-xs text-slate-400">{stat.label}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="console-panel rounded-lg p-5">
              <h3 className="font-display text-2xl font-bold text-white">
                Pending Music Approvals
              </h3>
              <div className="mt-3 space-y-2.5">
                {adminData.tracks
                  .filter((t) => ['submitted', 'under_review', 'draft'].includes(t.submissionStatus))
                  .map((tr) => (
                    <div
                      key={tr.id}
                      className="console-well flex flex-wrap items-center justify-between gap-3 rounded-md p-3.5"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-white">{tr.title}</div>
                        <div className="text-xs text-slate-400">
                          {tr.artistName} · {tr.genre} · {tr.submissionStatus.replace('_', ' ')}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleTrackStatus(tr.id, 'broadcasting', tr.stationId, 'Approved for live broadcast rotation')}
                          className="tactile-btn-primary inline-flex items-center gap-1 rounded-sm px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve & Air
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTrackStatus(tr.id, 'rejected', tr.stationId, 'Did not meet broadcast mastering or rights standard')}
                          className="tactile-btn inline-flex items-center gap-1 rounded-sm px-2.5 py-1.5 text-xs text-rose-300"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                {adminData.tracks.filter((t) => ['submitted', 'under_review', 'draft'].includes(t.submissionStatus)).length === 0 && (
                  <p className="text-xs text-slate-500">All artist submissions have been processed.</p>
                )}
              </div>
            </div>

            <div className="console-panel rounded-lg p-5">
              <h3 className="font-display text-2xl font-bold text-white">
                Recent Administrative Audit Trail
              </h3>
              <div className="mt-3 space-y-2">
                {adminData.auditLogs.slice(0, 6).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-3 border-b border-slate-800/70 pb-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-200">{log.action}</div>
                      <div className="text-slate-400">{log.details}</div>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 shrink-0">
                      {log.actorEmail.split('@')[0]}
                    </span>
                  </div>
                ))}
                {adminData.auditLogs.length === 0 && (
                  <p className="text-xs text-slate-500">
                    Audit actions appear here as administrators review music, create channels, or update roles.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: MUSIC SUBMISSIONS & RIGHTS MANAGEMENT */}
      {section === 'music' && (
        <div className="console-panel overflow-x-auto rounded-lg">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-3.5 pl-5 pr-3">Track & Artist</th>
                <th className="px-3 py-3.5">Genre / Channels</th>
                <th className="px-3 py-3.5">Rights & AI Declaration</th>
                <th className="px-3 py-3.5">Status</th>
                <th className="py-3.5 pl-3 pr-5 text-right">Workflow Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {adminData.tracks.map((tr) => (
                <tr key={tr.id} className="hover:bg-slate-800/30">
                  <td className="py-3 pl-5 pr-3">
                    <div className="font-semibold text-white">{tr.title}</div>
                    <div className="text-slate-400">
                      {tr.artistName} · {tr.bpm} BPM · {tr.releaseDate}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-slate-300">
                    <div>{tr.genre}</div>
                    <div className="text-[11px] text-slate-500 max-w-[200px] truncate">
                      {tr.desiredChannels || 'Auto-assigned'}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-1.5 text-emerald-400">
                      <FileCheck className="h-3.5 w-3.5" />
                      {tr.rightsOwnership && tr.rightsDistribution && tr.rightsSampleCleared
                        ? 'Ownership & Clearances Signed'
                        : 'Incomplete Rights'}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                      {tr.aiToolsUsed || 'Standard Master'}
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono capitalize text-blue-300">
                    {tr.submissionStatus.replace('_', ' ')}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => playTrack(tr)}
                        className="tactile-btn rounded-sm px-2.5 py-1 text-[11px] text-slate-200"
                      >
                        Audition
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTrackStatus(tr.id, 'broadcasting', tr.stationId, 'Cleared for broadcast rotation')}
                        className="tactile-btn-primary rounded-sm px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        Broadcast
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTrackStatus(tr.id, 'scheduled', tr.stationId, 'Scheduled for upcoming block')}
                        className="tactile-btn rounded-sm px-2.5 py-1 text-[11px] text-slate-200"
                      >
                        Schedule
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTrackStatus(tr.id, 'archived', tr.stationId, 'Removed / archived by rights review')}
                        className="tactile-btn rounded-sm px-2.5 py-1 text-[11px] text-rose-300"
                      >
                        Takedown
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* SECTION 3: DYNAMIC RADIO STATION BUILDER & MANAGEMENT */}
      {section === 'stations' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateStation}
            className="console-panel-double rounded-lg p-5 lg:col-span-5 h-fit space-y-3.5"
          >
            <div className="flex items-center gap-2 text-blue-400 text-xs font-semibold">
              <PlusCircle className="h-4 w-4" />
              Launch New Station (Zero-Code Channel Creation)
            </div>
            <input
              type="text"
              required
              value={stName}
              onChange={(e) => setStName(e.target.value)}
              placeholder="Station Name (e.g. AI Synthwave Tokyo)"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={stGenre}
                onChange={(e) => setStGenre(e.target.value)}
                placeholder="Genre (e.g. Synthwave)"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                required
                value={stMood}
                onChange={(e) => setStMood(e.target.value)}
                placeholder="Mood (e.g. Nocturnal)"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={stCategory}
                onChange={(e) => setStCategory(e.target.value as 'main' | 'specialty')}
                className="console-well w-full rounded-md px-3 py-2 text-xs text-slate-200"
              >
                <option value="main">Main Music Channel</option>
                <option value="specialty">Specialty Station</option>
              </select>
              <select
                value={stEnergy}
                onChange={(e) => setStEnergy(e.target.value as 'Chill' | 'Mid-Tempo' | 'High Energy' | 'Peak')}
                className="console-well w-full rounded-md px-3 py-2 text-xs text-slate-200"
              >
                <option value="Chill">Chill</option>
                <option value="Mid-Tempo">Mid-Tempo</option>
                <option value="High Energy">High Energy</option>
                <option value="Peak">Peak</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <input
                type="number"
                min={60}
                max={190}
                value={stBpm}
                onChange={(e) => setStBpm(Number(e.target.value))}
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white font-mono"
                aria-label="Station base BPM"
              />
              <select
                value={stPreset}
                onChange={(e) => setStPreset(e.target.value as typeof stPreset)}
                className="console-well w-full rounded-md px-2 py-2 text-xs text-slate-200"
              >
                <option value="electronic">Electronic Audio</option>
                <option value="hiphop">Hip-Hop / 808</option>
                <option value="lofi">Lo-Fi / Rhodes</option>
                <option value="pop">Pop / Synth</option>
                <option value="afro">Afrobeats</option>
                <option value="rock">Rock / Alt</option>
                <option value="ambient">Ambient / Score</option>
              </select>
              <input
                type="color"
                value={stAccent}
                onChange={(e) => setStAccent(e.target.value)}
                aria-label="Station accent color"
                className="h-9 w-full rounded-md border border-slate-700 bg-[#070A11] p-1"
              />
            </div>
            <input
              type="text"
              value={stRegion}
              onChange={(e) => setStRegion(e.target.value)}
              placeholder="Region (Global, Europe, Asia-Pacific...)"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <textarea
              rows={3}
              required
              value={stDescription}
              onChange={(e) => setStDescription(e.target.value)}
              placeholder="Station broadcast identity and rotation description..."
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              disabled={creatingStation}
              className="tactile-btn-primary w-full rounded-md py-2.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {creatingStation ? 'Provisioning Stream...' : 'Launch Live Radio Channel'}
            </button>
          </form>

          <div className="console-panel rounded-lg p-5 lg:col-span-7">
            <h3 className="font-display text-2xl font-bold text-white">
              Active Network Channels ({adminData.stations.length})
            </h3>
            <div className="mt-4 max-h-[540px] space-y-2 overflow-y-auto pr-1">
              {adminData.stations.map((st) => (
                <div
                  key={st.id}
                  className="console-well flex flex-wrap items-center justify-between gap-3 rounded-md px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-semibold text-white">
                      <span
                        className="h-2 w-2 rounded-xs shrink-0"
                        style={{ backgroundColor: st.accentColor }}
                      />
                      <span className="truncate">{st.name}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {st.genre} · {st.programmingMode} · {st.listenersCount.toLocaleString()} live
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => tuneStation(st, true)}
                      className="tactile-btn inline-flex items-center gap-1 rounded-sm px-2.5 py-1 text-[11px] text-slate-200"
                    >
                      <Radio className="h-3 w-3" />
                      Monitor
                    </button>
                    <select
                      aria-label={`Status for ${st.name}`}
                      value={st.status}
                      onChange={(e) => void handleToggleStationStatus(st, e.target.value)}
                      className="rounded-sm border border-slate-700 bg-[#06080D] px-2 py-1 text-[11px] text-slate-200"
                    >
                      <option value="live">Live</option>
                      <option value="scheduled">Scheduled</option>
                      <option value="maintenance">Maintenance</option>
                      <option value="disabled">Disabled</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: AI RADIO PROGRAMMING ENGINE */}
      {section === 'programming' && (
        <div className="console-panel-double rounded-lg p-6 space-y-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-blue-400">
              <Sparkles className="h-4 w-4" />
              STRATOS AI Radio Programming Engine (Fair & Transparent Rotation)
            </div>
            <h3 className="mt-1 font-display text-3xl font-bold text-white">
              Generate Balanced Station Programming Block
            </h3>
            <p className="mt-1 text-sm text-slate-400">
              Automatically sequences approved tracks by BPM flow, prevents back-to-back artist repetition, and guarantees emerging artist representation without undisclosed pay-to-play bias.
            </p>
          </div>

          <form onSubmit={handleGenerateSchedule} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <select
              value={progStationId}
              onChange={(e) => setProgStationId(e.target.value)}
              className="console-well rounded-md px-3 py-2.5 text-xs text-white"
            >
              {adminData.stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.genre})
                </option>
              ))}
            </select>

            <select
              value={progMode}
              onChange={(e) => setProgMode(e.target.value)}
              className="console-well rounded-md px-3 py-2.5 text-xs text-white"
            >
              <option>Continuous Rotation</option>
              <option>Curated Programming</option>
              <option>Trending Music</option>
              <option>New Releases</option>
              <option>Artist Spotlight</option>
              <option>Producer Spotlight</option>
              <option>Special Events</option>
              <option>Scheduled Shows</option>
            </select>

            <button
              type="submit"
              disabled={progLoading}
              className="tactile-btn-primary inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              {progLoading ? 'Generating Fair Schedule...' : 'Generate AI Schedule'}
            </button>
          </form>

          {progError && (
            <div className="rounded-md border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
              {progError}
            </div>
          )}

          {aiSchedule && (
            <div className="console-well rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <h4 className="font-display text-2xl font-bold text-white">
                    {aiSchedule.blockTitle}
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-300">{aiSchedule.policySummary}</p>
                </div>
                <div className="font-mono text-xs text-emerald-400 tabular-nums">
                  {aiSchedule.emergingRatioPercent}% Emerging Artist Share
                </div>
              </div>

              <div className="space-y-2">
                {aiSchedule.slots.map((slot, i) => (
                  <div
                    key={`${slot.trackId}-${i}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-[#0B0F18] px-3.5 py-2.5 border border-slate-800/80 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-blue-400 tabular-nums shrink-0">
                        {slot.slotTime}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-white">
                          {slot.title} — {slot.artistName}
                        </div>
                        <div className="text-[11px] text-slate-400">{slot.selectionReason}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 5: USERS & PROMOTION CAMPAIGNS */}
      {section === 'users' && (
        <div className="space-y-6">
          <div className="console-panel overflow-x-auto rounded-lg p-5">
            <div className="mb-4 flex items-center gap-2">
              <Users className="h-4 w-4 text-blue-400" />
              <h3 className="font-display text-2xl font-bold text-white">
                User Roles & Access Control
              </h3>
            </div>
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5">Member</th>
                  <th className="py-2.5">Email</th>
                  <th className="py-2.5">Role</th>
                  <th className="py-2.5 text-right">Governance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {adminData.users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 font-semibold text-white">{u.displayName}</td>
                    <td className="py-2.5 font-mono text-slate-400">{u.email}</td>
                    <td className="py-2.5">
                      <select
                        value={u.role}
                        onChange={(e) => void handleUpdateUser(u.id, { role: e.target.value })}
                        className="rounded-sm border border-slate-700 bg-[#06080D] px-2 py-1 text-slate-200"
                      >
                        <option value="listener">Listener</option>
                        <option value="artist">Artist</option>
                        <option value="producer">Producer</option>
                        <option value="moderator">Moderator</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => void handleUpdateUser(u.id, { suspended: !u.suspended })}
                        className={`tactile-btn rounded-sm px-3 py-1 text-[11px] ${
                          u.suspended ? 'text-emerald-400' : 'text-rose-300'
                        }`}
                      >
                        {u.suspended ? 'Restore Account' : 'Suspend'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="console-panel rounded-lg p-5">
            <h3 className="font-display text-2xl font-bold text-white">
              Sponsored Promotion Campaigns ({adminData.promotions.length})
            </h3>
            <div className="mt-3 space-y-2">
              {adminData.promotions.map((p) => (
                <div
                  key={p.id}
                  className="console-well flex flex-wrap items-center justify-between gap-3 rounded-md p-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">
                      {p.artistName} — {p.packageType} (${p.priceUsd})
                    </div>
                    <div className="text-slate-400">{p.notes || 'Standard campaign'}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-blue-400 capitalize">
                      {p.status.replace('_', ' ')}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handlePromotionStatus(p.id, 'active')}
                      className="tactile-btn-primary rounded-sm px-2.5 py-1 text-[11px] text-white"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePromotionStatus(p.id, 'rejected')}
                      className="tactile-btn rounded-sm px-2.5 py-1 text-[11px] text-rose-300"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
              {adminData.promotions.length === 0 && (
                <p className="text-xs text-slate-500">No promotional campaign orders submitted yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 6: AUDIT LOGS */}
      {section === 'audit' && (
        <div className="console-panel overflow-x-auto rounded-lg p-5">
          <h3 className="mb-4 font-display text-2xl font-bold text-white">
            Immutable Administrative Audit Log
          </h3>
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5">Action</th>
                <th className="py-2.5">Actor</th>
                <th className="py-2.5">Entity</th>
                <th className="py-2.5">Details</th>
                <th className="py-2.5 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {adminData.auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 font-mono text-blue-300">{log.action}</td>
                  <td className="py-2.5 text-slate-300">{log.actorEmail}</td>
                  <td className="py-2.5 text-slate-400">
                    {log.entityType} #{log.entityId}
                  </td>
                  <td className="py-2.5 text-slate-300">{log.details}</td>
                  <td className="py-2.5 text-right font-mono text-slate-500 tabular-nums">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
