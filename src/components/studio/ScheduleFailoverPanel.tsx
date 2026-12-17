import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  Clock,
  ListChecks,
  Play,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import type { BroadcastSchedule, Station } from '../../types/radio';
import type { BroadcastMode, RundownSegment, ShowRundown } from '../../types/studio';

const BLOCK_TYPES = [
  { value: 'ai_rotation', label: 'Automated Music Rotation' },
  { value: 'live_video', label: 'Live Video Radio Show' },
  { value: 'tv_show', label: 'Television Show' },
  { value: 'countdown', label: 'Music Countdown Show' },
  { value: 'interview', label: 'Guest Interview Segment' },
  { value: 'live_premiere', label: 'Music Premiere' },
  { value: 'commercial_break', label: 'Commercial Break Block' },
  { value: 'pre_recorded', label: 'Pre-Recorded Episode' },
  { value: 'special_event', label: 'Special Network Event' },
  { value: 'overnight_auto', label: 'Overnight Automated Broadcast' },
];

interface ScheduleFailoverPanelProps {
  stations: Station[];
  schedules: BroadcastSchedule[];
  rundowns: ShowRundown[];
  activeRundownSegmentId: number | null;
  getAuthHeaders: () => Promise<Record<string, string>>;
  onRefresh: () => Promise<void>;
  onActivateRundownSegment: (rundownId: number, seg: RundownSegment) => Promise<void>;
  onToast: (msg: string) => void;
}

export const ScheduleFailoverPanel: React.FC<ScheduleFailoverPanelProps> = ({
  stations,
  schedules,
  rundowns,
  activeRundownSegmentId,
  getAuthHeaders,
  onRefresh,
  onActivateRundownSegment,
  onToast,
}) => {
  const [stationId, setStationId] = useState<number>(stations[0]?.id || 1);
  const [title, setTitle] = useState('');
  const [hostName, setHostName] = useState('Polo Energy Host');
  const [blockType, setBlockType] = useState('tv_show');
  const [mode, setMode] = useState<BroadcastMode>('tv_show');
  const [start, setStart] = useState('2026-12-20T20:00');
  const [end, setEnd] = useState('2026-12-20T22:00');
  const [recurrence, setRecurrence] = useState<'once' | 'daily' | 'weekdays' | 'weekly'>('weekly');
  const [timezone, setTimezone] = useState('America/New_York');
  const [backupTitle, setBackupTitle] = useState('AI Top 40 Continuous Automated Rotation');
  const [failoverEnabled, setFailoverEnabled] = useState(true);

  const [newRdTitle, setNewRdTitle] = useState('');
  const [newRdSegTitle, setNewRdSegTitle] = useState('Opening Welcome & Station ID');
  const [newRdSegScript, setNewRdSegScript] = useState('');

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/studio/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          stationId,
          title,
          hostName,
          blockType,
          mode,
          scheduledStart: start,
          scheduledEnd: end,
          recurrenceRule: recurrence,
          timezone,
          backupProgramTitle: backupTitle,
          failoverEnabled,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not schedule program');
      setTitle('');
      await onRefresh();
      onToast('Program scheduled with automated failover protection');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Schedule error');
    }
  };

  const handleCreateRundown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRdTitle.trim()) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/studio/rundowns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          title: newRdTitle,
          hostName,
          stationId,
          segments: [
            {
              title: newRdSegTitle,
              segmentType: 'intro',
              durationSec: 180,
              teleprompterScript:
                newRdSegScript || `Welcome to ${newRdTitle} on Polo Energy Broadcast Network.`,
              autoAdvance: false,
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save rundown');
      setNewRdTitle('');
      setNewRdSegScript('');
      await onRefresh();
      onToast('Show rundown created and synced with Teleprompter');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Rundown creation failed');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Program Scheduler with Conflict Detection & Failover */}
      <div className="space-y-5 lg:col-span-6">
        <div className="console-panel rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 className="font-display text-2xl font-bold text-white">
                Program Calendar & Auto-Failover
              </h3>
              <p className="text-xs text-slate-400">
                Checks time overlaps automatically and assigns backup automated programming
              </p>
            </div>
            <Calendar className="h-5 w-5 text-blue-400" />
          </div>

          <form onSubmit={handleCreateSchedule} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-slate-300">Station / Channel</label>
                <select
                  value={stationId}
                  onChange={(e) => setStationId(Number(e.target.value))}
                  className="console-well w-full rounded px-2.5 py-2 text-white"
                >
                  {stations.map((s) => (
                    <option key={s.id} value={s.id} className="bg-slate-900">
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-300">Broadcast Mode</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as BroadcastMode)}
                  className="console-well w-full rounded px-2.5 py-2 text-white"
                >
                  <option value="tv_show" className="bg-slate-900">Television Show</option>
                  <option value="live_video" className="bg-slate-900">Live Video Radio</option>
                  <option value="audio_only" className="bg-slate-900">Audio-Only Radio</option>
                  <option value="faceless" className="bg-slate-900">Faceless Visual</option>
                  <option value="automated" className="bg-slate-900">Automated Broadcast</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-slate-300">Program Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Saturday Night TV Countdown"
                  className="console-well w-full rounded px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-300">Block Type</label>
                <select
                  value={blockType}
                  onChange={(e) => setBlockType(e.target.value)}
                  className="console-well w-full rounded px-2.5 py-2 text-white"
                >
                  {BLOCK_TYPES.map((b) => (
                    <option key={b.value} value={b.value} className="bg-slate-900">
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-slate-300">Start Date & Time</label>
                <input
                  type="datetime-local"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  className="console-well w-full rounded px-2.5 py-2 text-white font-mono"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-300">End Date & Time</label>
                <input
                  type="datetime-local"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                  className="console-well w-full rounded px-2.5 py-2 text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block font-medium text-slate-300">Host</label>
                <input
                  type="text"
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  className="console-well w-full rounded px-2.5 py-2 text-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-300">Recurrence</label>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as typeof recurrence)}
                  className="console-well w-full rounded px-2 py-2 text-white"
                >
                  <option value="once" className="bg-slate-900">One-Time</option>
                  <option value="daily" className="bg-slate-900">Daily</option>
                  <option value="weekdays" className="bg-slate-900">Weekdays</option>
                  <option value="weekly" className="bg-slate-900">Weekly</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-300">Timezone</label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="console-well w-full rounded px-2 py-2 text-white"
                >
                  <option value="UTC" className="bg-slate-900">UTC</option>
                  <option value="America/New_York" className="bg-slate-900">US Eastern</option>
                  <option value="America/Los_Angeles" className="bg-slate-900">US Pacific</option>
                  <option value="Europe/London" className="bg-slate-900">London</option>
                  <option value="Asia/Tokyo" className="bg-slate-900">Tokyo</option>
                </select>
              </div>
            </div>

            <div className="console-well rounded p-3 space-y-2">
              <label className="flex items-center gap-2 font-semibold text-emerald-400">
                <input
                  type="checkbox"
                  checked={failoverEnabled}
                  onChange={(e) => setFailoverEnabled(e.target.checked)}
                />
                <ShieldCheck className="h-4 w-4" />
                Auto-switch to approved backup program if host is unavailable
              </label>
              <input
                type="text"
                value={backupTitle}
                onChange={(e) => setBackupTitle(e.target.value)}
                placeholder="Backup Automated Program Name"
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
              />
            </div>

            <button
              type="submit"
              className="tactile-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-md py-2.5 font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Add to Broadcast Schedule
            </button>
          </form>
        </div>

        {/* Upcoming Scheduled Blocks */}
        <div className="console-panel rounded-lg p-5 space-y-3">
          <h4 className="font-display text-xl font-bold text-white">Upcoming Scheduled Blocks</h4>
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {schedules.map((sch) => (
              <div
                key={sch.id}
                className="rounded-md border border-slate-800 bg-slate-900/60 p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">{sch.title}</span>
                  <span className="rounded bg-blue-600/20 px-2 py-0.5 font-mono text-[10px] text-blue-300">
                    {sch.blockType}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 font-mono">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {sch.scheduledStart} → {sch.scheduledEnd}
                  </span>
                  <span>Host: {sch.hostName}</span>
                </div>
                {sch.policySummary && (
                  <div className="text-[11px] text-slate-400">{sch.policySummary}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Visual Timed Show Rundown Engine */}
      <div className="space-y-5 lg:col-span-6">
        <div className="console-panel rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 className="font-display text-2xl font-bold text-white">
                Visual Timed Show Rundown
              </h3>
              <p className="text-xs text-slate-400">
                Drive scenes, countdown segments, and live teleprompter cues directly
              </p>
            </div>
            <ListChecks className="h-5 w-5 text-amber-400" />
          </div>

          <div className="space-y-4 max-h-[430px] overflow-y-auto pr-1">
            {rundowns.map((rd) => (
              <div
                key={rd.id}
                className="rounded-md border border-slate-800 bg-slate-900/50 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-white text-sm">{rd.title}</div>
                    <div className="text-[11px] text-slate-400">Host: {rd.hostName}</div>
                  </div>
                  <span className="font-mono text-[10px] uppercase text-emerald-400">
                    {rd.segments?.length || 0} segments
                  </span>
                </div>

                <div className="space-y-2">
                  {(rd.segments || []).map((seg, idx) => {
                    const isCueActive = activeRundownSegmentId === seg.id;
                    return (
                      <div
                        key={seg.id}
                        className={`flex items-center justify-between gap-3 rounded border p-2.5 text-xs ${
                          isCueActive
                            ? 'border-blue-500 bg-blue-600/15'
                            : 'border-slate-800 bg-slate-950/70'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-400">0{idx + 1}</span>
                            <span className="font-semibold text-white truncate">{seg.title}</span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                              {seg.segmentType}
                            </span>
                          </div>
                          {seg.teleprompterScript && (
                            <p className="mt-1 truncate text-[11px] text-slate-400">
                              {seg.teleprompterScript}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {Math.floor(seg.durationSec / 60)}m {seg.durationSec % 60}s
                          </span>
                          <button
                            type="button"
                            onClick={() => void onActivateRundownSegment(rd.id, seg)}
                            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold ${
                              isCueActive
                                ? 'bg-blue-600 text-white'
                                : 'tactile-btn text-slate-200'
                            }`}
                          >
                            <Play className="h-3 w-3" /> {isCueActive ? 'Active' : 'Cue Segment'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Quick Create Rundown */}
          <form onSubmit={handleCreateRundown} className="console-well rounded-md p-4 space-y-2.5 text-xs">
            <div className="font-semibold text-white flex items-center gap-1.5">
              <ChevronRight className="h-4 w-4 text-blue-400" /> Quick Create Show Rundown
            </div>
            <input
              type="text"
              required
              value={newRdTitle}
              onChange={(e) => setNewRdTitle(e.target.value)}
              placeholder="Rundown Show Title..."
              className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
            />
            <input
              type="text"
              value={newRdSegTitle}
              onChange={(e) => setNewRdSegTitle(e.target.value)}
              placeholder="Opening Segment Title"
              className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
            />
            <textarea
              rows={2}
              value={newRdSegScript}
              onChange={(e) => setNewRdSegScript(e.target.value)}
              placeholder="Teleprompter script for opening segment..."
              className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
            />
            <button
              type="submit"
              className="tactile-btn inline-flex items-center gap-1.5 rounded px-3.5 py-1.5 font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Save Rundown
            </button>
          </form>

          <div className="flex items-start gap-2 rounded border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
            <span>
              Automated Failover Policy: If live camera drops, video transitions to station artwork while preserving audio continuity. If all live broadcasters disconnect past the threshold, the scheduled backup automated block takes air cleanly.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
