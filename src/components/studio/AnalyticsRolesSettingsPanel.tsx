import React, { useState } from 'react';
import {
  Activity,
  AlertOctagon,
  BarChart3,
  Download,
  Lock,
  Save,
  Server,
  Shield,
  Users,
} from 'lucide-react';
import { ALL_STUDIO_CAPABILITIES, type BroadcastRoleDefinition } from '../../lib/studioRbac';
import type {
  BroadcastIncident,
  StudioCapability,
  StudioInfrastructureSettings,
} from '../../types/studio';

interface AnalyticsPayload {
  measuredOnline: { listeners: number; viewers: number; total: number; studioCount: number; guestCount: number };
  totalMeasuredSessions: number;
  uniqueAudience: number;
  peakAudience: number;
  avgDurationSec: number;
  totalBufferingEvents: number;
  totalCommercialImpressions: number;
  deviceBreakdown: { desktop: number; mobile: number; tablet: number };
  regionBreakdown: Record<string, number>;
}

interface AnalyticsRolesSettingsPanelProps {
  analytics: AnalyticsPayload;
  incidents: BroadcastIncident[];
  roles: BroadcastRoleDefinition[];
  infrastructure: StudioInfrastructureSettings;
  canManageRoles: boolean;
  canManageInfra: boolean;
  getAuthHeaders: () => Promise<Record<string, string>>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const AnalyticsRolesSettingsPanel: React.FC<AnalyticsRolesSettingsPanelProps> = ({
  analytics,
  incidents,
  roles,
  infrastructure,
  canManageRoles,
  canManageInfra,
  getAuthHeaders,
  onRefresh,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'analytics' | 'roles' | 'infra' | 'incidents'>('analytics');
  const [infraDraft, setInfraDraft] = useState<StudioInfrastructureSettings>(infrastructure);
  const [savingInfra, setSavingInfra] = useState(false);

  const handleExport = async (format: 'csv' | 'json') => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/studio/analytics/export?format=${format}`, { headers });
      if (!res.ok) throw new Error('Export permission denied or failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `polo-energy-broadcast-analytics.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      onToast(`Downloaded real analytics report (${format.toUpperCase()})`);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Export failed');
    }
  };

  const toggleRoleCapability = async (role: BroadcastRoleDefinition, cap: StudioCapability) => {
    if (!canManageRoles || role.roleKey === 'station_owner') return;
    const has = role.capabilities.includes(cap);
    const nextCaps = has
      ? role.capabilities.filter((c) => c !== cap)
      : [...role.capabilities, cap];
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/studio/roles/${role.roleKey}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ capabilities: nextCaps }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update role');
      await onRefresh();
      onToast(`Updated "${role.label}" permissions`);
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Role update failed');
    }
  };

  const handleSaveInfra = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInfra(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/studio/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(infraDraft),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save settings');
      await onRefresh();
      onToast('Saved RTMP / SRT / HLS / FFmpeg & Ollama Studio Infrastructure settings');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingInfra(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'analytics', label: 'Audience Analytics & Reports', icon: BarChart3 },
            { id: 'incidents', label: `Failover & Health Logs (${incidents.length})`, icon: AlertOctagon },
            { id: 'roles', label: '14-Role RBAC Matrix', icon: Users },
            { id: 'infra', label: 'RTMP / HLS / Ollama / Security', icon: Server },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as typeof subTab)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold ${
                  subTab === t.id
                    ? 'bg-blue-600 text-white'
                    : 'tactile-btn text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {subTab === 'analytics' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExport('csv')}
              className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-slate-200"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => void handleExport('json')}
              className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-slate-200"
            >
              <Download className="h-3.5 w-3.5 text-blue-400" /> Export JSON
            </button>
          </div>
        )}
      </div>

      {subTab === 'analytics' && (
        <div className="space-y-5">
          <div className="rounded-md border border-blue-500/30 bg-blue-950/20 px-4 py-2.5 text-xs text-blue-200">
            <strong>Real Measured Telemetry:</strong> Metrics below are computed strictly from live WebSocket connections and PostgreSQL <code>viewer_sessions</code> heartbeats (no fabricated viewer bots or estimated spikes).
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Live Listeners (WS)', val: analytics.measuredOnline.listeners },
              { label: 'Live Video Viewers (WS)', val: analytics.measuredOnline.viewers },
              { label: 'Unique Sessions (DB)', val: analytics.uniqueAudience },
              { label: 'Peak Concurrent', val: analytics.peakAudience },
              { label: 'Avg Watch/Listen (s)', val: analytics.avgDurationSec },
              { label: 'Commercial Impressions', val: analytics.totalCommercialImpressions },
            ].map((m) => (
              <div key={m.label} className="console-panel rounded-lg p-4">
                <div className="font-mono text-2xl font-bold text-white tabular-nums">{m.val}</div>
                <div className="mt-1 text-[11px] text-slate-400">{m.label}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="console-panel rounded-lg p-5 space-y-3">
              <h4 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Activity className="h-4 w-4 text-blue-400" /> Measured Device Breakdown
              </h4>
              <div className="space-y-2 text-xs font-mono">
                <div className="flex justify-between border-b border-slate-800 pb-1.5">
                  <span className="text-slate-300">Desktop Browsers</span>
                  <span className="text-white">{analytics.deviceBreakdown.desktop}</span>
                </div>
                <div className="flex justify-between border-b border-slate-800 pb-1.5">
                  <span className="text-slate-300">Mobile Devices</span>
                  <span className="text-white">{analytics.deviceBreakdown.mobile}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-300">Tablets</span>
                  <span className="text-white">{analytics.deviceBreakdown.tablet}</span>
                </div>
              </div>
            </div>

            <div className="console-panel rounded-lg p-5 space-y-3">
              <h4 className="font-display text-lg font-bold text-white">
                Connection Quality & Region Summary
              </h4>
              <div className="text-xs text-slate-300 space-y-1.5">
                <div className="flex justify-between font-mono border-b border-slate-800 pb-1.5">
                  <span>Recorded Buffering Events</span>
                  <span className="text-amber-300">{analytics.totalBufferingEvents}</span>
                </div>
                {Object.entries(analytics.regionBreakdown).length === 0 ? (
                  <p className="text-slate-400 pt-2">
                    Regional telemetry updates live as listeners/viewers join Watch Live.
                  </p>
                ) : (
                  Object.entries(analytics.regionBreakdown).map(([region, cnt]) => (
                    <div key={region} className="flex justify-between font-mono text-xs">
                      <span className="text-slate-300">{region}</span>
                      <span className="text-white">{cnt}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'incidents' && (
        <div className="console-panel rounded-lg p-5 space-y-3">
          <h4 className="font-display text-xl font-bold text-white">
            Automatic Failover & Signal Health Log
          </h4>
          {incidents.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Zero signal dropouts or failover events recorded. Broadcast stream nominal.
            </div>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {incidents.map((inc) => (
                <div
                  key={inc.id}
                  className="rounded border border-slate-800 bg-slate-900/60 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold uppercase text-amber-400">
                      {inc.incidentType} · {inc.severity}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {new Date(inc.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-white font-medium">{inc.summary}</div>
                  <div className="text-emerald-400">Auto-Action: {inc.autoActionTaken}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'roles' && (
        <div className="console-panel rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                <Shield className="h-5 w-5 text-amber-400" /> 14-Role Broadcast Access Control Matrix
              </h4>
              <p className="text-xs text-slate-400">
                Owner (`polo1energy@gmail.com`) retains top super-admin & verified artist ownership across every station and studio feature.
              </p>
            </div>
          </div>

          <div className="space-y-4 max-h-[540px] overflow-y-auto pr-1">
            {roles.map((r) => (
              <div key={r.roleKey} className="rounded-md border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white text-sm">{r.label}</span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] uppercase text-blue-300">
                        {r.tier}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{r.description}</p>
                  </div>
                  {r.roleKey === 'station_owner' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-amber-400">
                      <Lock className="h-3.5 w-3.5" /> Immutable Top Authority
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ALL_STUDIO_CAPABILITIES.map((cap) => {
                    const enabled = r.capabilities.includes(cap.key);
                    return (
                      <button
                        key={cap.key}
                        type="button"
                        disabled={!canManageRoles || r.roleKey === 'station_owner'}
                        onClick={() => void toggleRoleCapability(r, cap.key)}
                        className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                          enabled
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-slate-800 bg-slate-950 text-slate-500'
                        } disabled:cursor-default`}
                      >
                        {enabled ? '✓ ' : ''}
                        {cap.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'infra' && (
        <form onSubmit={handleSaveInfra} className="console-panel rounded-lg p-5 space-y-4 text-xs">
          <div className="border-b border-slate-800 pb-3">
            <h4 className="font-display text-2xl font-bold text-white">
              Broadcast Ingest, Encoder, Storage & Security Configuration
            </h4>
            <p className="text-slate-400">
              Configure external OBS / RTMP / SRT ingest, HLS CDN delivery, FFmpeg profile, Cloud Object Storage, and Ollama `qwen3.5` endpoint.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-300">RTMP Ingest Endpoint</label>
              <input
                type="text"
                value={infraDraft.rtmpIngestUrl}
                onChange={(e) => setInfraDraft({ ...infraDraft, rtmpIngestUrl: e.target.value })}
                className="console-well w-full rounded px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">SRT Low-Latency Ingest URL</label>
              <input
                type="text"
                value={infraDraft.srtIngestUrl}
                onChange={(e) => setInfraDraft({ ...infraDraft, srtIngestUrl: e.target.value })}
                className="console-well w-full rounded px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">HLS CDN Output Base URL</label>
              <input
                type="text"
                value={infraDraft.hlsOutputBaseUrl}
                onChange={(e) => setInfraDraft({ ...infraDraft, hlsOutputBaseUrl: e.target.value })}
                className="console-well w-full rounded px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">FFmpeg Transcoding Profile</label>
              <input
                type="text"
                value={infraDraft.ffmpegProfile}
                onChange={(e) => setInfraDraft({ ...infraDraft, ffmpegProfile: e.target.value })}
                className="console-well w-full rounded px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">Object Storage Provider</label>
              <select
                value={infraDraft.objectStorageProvider}
                onChange={(e) =>
                  setInfraDraft({
                    ...infraDraft,
                    objectStorageProvider: e.target.value as StudioInfrastructureSettings['objectStorageProvider'],
                  })
                }
                className="console-well w-full rounded px-3 py-2 text-white"
              >
                <option value="local_uploads" className="bg-slate-900">Local Studio Vault (/uploads)</option>
                <option value="cloudflare_r2" className="bg-slate-900">Cloudflare R2 + Stream</option>
                <option value="s3" className="bg-slate-900">Amazon S3</option>
                <option value="gcs" className="bg-slate-900">Google Cloud Storage</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">Storage Bucket Name</label>
              <input
                type="text"
                value={infraDraft.objectStorageBucket}
                onChange={(e) => setInfraDraft({ ...infraDraft, objectStorageBucket: e.target.value })}
                className="console-well w-full rounded px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">Ollama Base URL</label>
              <input
                type="text"
                value={infraDraft.ollamaBaseUrl}
                onChange={(e) => setInfraDraft({ ...infraDraft, ollamaBaseUrl: e.target.value })}
                className="console-well w-full rounded px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">Ollama Model Alias</label>
              <input
                type="text"
                value={infraDraft.ollamaModel}
                onChange={(e) => setInfraDraft({ ...infraDraft, ollamaModel: e.target.value })}
                className="console-well w-full rounded px-3 py-2 font-mono text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-2">
            <div>
              <label className="mb-1 block font-medium text-slate-300">Failover Delay Threshold (sec)</label>
              <input
                type="number"
                min={3}
                max={120}
                value={infraDraft.autoFailoverDelaySec}
                onChange={(e) => setInfraDraft({ ...infraDraft, autoFailoverDelaySec: Number(e.target.value) })}
                className="console-well w-full rounded px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">Max Chat Rate / Min</label>
              <input
                type="number"
                min={2}
                max={60}
                value={infraDraft.maxChatRatePerMinute}
                onChange={(e) => setInfraDraft({ ...infraDraft, maxChatRatePerMinute: Number(e.target.value) })}
                className="console-well w-full rounded px-3 py-2 font-mono text-white"
              />
            </div>
            <label className="flex items-center gap-2 pt-5 text-slate-200">
              <input
                type="checkbox"
                checked={infraDraft.requireMfaForAdmins}
                onChange={(e) => setInfraDraft({ ...infraDraft, requireMfaForAdmins: e.target.checked })}
              />
              Enforce MFA check policy for Studio Admins
            </label>
          </div>

          {canManageInfra && (
            <button
              type="submit"
              disabled={savingInfra}
              className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2.5 font-semibold text-white"
            >
              <Save className="h-4 w-4" />
              {savingInfra ? 'Saving...' : 'Save Studio Infrastructure Settings'}
            </button>
          )}
        </form>
      )}
    </div>
  );
};
