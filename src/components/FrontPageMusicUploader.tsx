import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Image as ImageIcon,
  Mail,
  Music,
  Pause,
  Play,
  Upload,
  Youtube,
} from 'lucide-react';
import { useRadio } from '../context/RadioContext';
import { useAuth } from '../context/AuthContext';
import { useEmail } from '../context/EmailContext';
import type { FrontpageUpload, Track } from '../types/radio';
import { POLO_ENERGY_EMAIL } from '../services/emailService';

function parseYouTubeId(url: string): string | null {
  const trimmed = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
    /^([A-Za-z0-9_-]{11})$/,
  ];
  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match?.[1]) return match[1];
  }
  return null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export const FrontPageMusicUploader: React.FC = () => {
  const { data, apiFetch, refreshData, playTrack, togglePlayPause, currentTrack, isPlaying, showToast } =
    useRadio();
  const { currentUser } = useAuth();
  const { queueFormEmailToPoloEnergy } = useEmail();

  const [title, setTitle] = useState('');
  const [artistName, setArtistName] = useState('');
  const [genre, setGenre] = useState('AI Electronic');
  const [bpm, setBpm] = useState(122);
  const [description, setDescription] = useState('');
  const [submitterEmail, setSubmitterEmail] = useState('');

  // Audio source: uploaded file or direct URL
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [audioFileName, setAudioFileName] = useState<string>('');
  const [audioExternalUrl, setAudioExternalUrl] = useState('');

  // Visual Box: Picture OR YouTube Video Link
  const [visualType, setVisualType] = useState<'image' | 'youtube'>('image');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageExternalUrl, setImageExternalUrl] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<number | null>(null);

  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const previewYouTubeId = useMemo(() => parseYouTubeId(youtubeUrl), [youtubeUrl]);
  const previewImageSrc = imageDataUrl || imageExternalUrl.trim() || null;

  const uploads = data?.frontpageUploads || [];

  const handleAudioFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setError('Audio file must be 20MB or smaller for instant front-page upload.');
      return;
    }
    setError(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setAudioDataUrl(dataUrl);
      setAudioFileName(file.name);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to read audio file.');
    }
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setError('Cover image must be 8MB or smaller.');
      return;
    }
    setError(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setImageDataUrl(dataUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to read image file.');
    }
  };

  const handlePlayUpload = async (item: FrontpageUpload) => {
    const syntheticTrackId = 900000 + item.id;
    const isSame = currentTrack?.id === syntheticTrackId;
    if (isSame && isPlaying) {
      togglePlayPause();
      return;
    }

    const playableTrack: Track = {
      id: syntheticTrackId,
      title: item.title,
      artistId: null,
      artistName: item.artistName,
      featuredArtists: null,
      producerId: null,
      producerName: null,
      stationId: data?.stations[0]?.id ?? null,
      desiredChannels: 'Front Page Live Showcase',
      genre: item.genre,
      subgenre: null,
      mood: 'Front Page Showcase',
      language: 'English',
      releaseDate: item.createdAt?.slice(0, 10) || '2026-12-12',
      durationSec: 210,
      bpm: item.bpm || 120,
      musicalKey: 'Cm',
      explicit: false,
      audioUrl: item.audioUrl,
      artworkUrl: item.coverImageUrl,
      description: item.description,
      lyrics: null,
      isInstrumental: false,
      isPremiere: true,
      isEditorPick: true,
      isPromoted: false,
      submissionStatus: 'broadcasting',
      reviewNotes: null,
      rightsOwnership: true,
      rightsDistribution: true,
      rightsSampleCleared: true,
      rightsAiLicensed: true,
      aiToolsUsed: null,
      playsCount: item.playsCount,
      favoritesCount: 0,
      submittedByUid: item.submittedByUid,
    };

    playTrack(playableTrack);
    showToast(
      item.audioUrl
        ? `Playing uploaded audio master: "${item.title}" by ${item.artistName}`
        : `Playing front-page broadcast stream: "${item.title}" by ${item.artistName}`,
    );

    void apiFetch(`/api/frontpage-uploads/${item.id}/play`, { method: 'POST' })
      .then(() => refreshData())
      .catch(() => {});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!title.trim() || !artistName.trim()) {
      setError('Enter both Track Title and Artist Name.');
      return;
    }

    if (visualType === 'youtube' && !previewYouTubeId) {
      setError('Enter a valid YouTube video URL (youtube.com/watch?v=... or youtu.be/...).');
      return;
    }

    setSubmitting(true);
    try {
      const finalAudio = audioDataUrl || audioExternalUrl.trim() || null;
      const finalImage = visualType === 'image' ? imageDataUrl || imageExternalUrl.trim() || null : null;

      const res = await apiFetch<{ upload: FrontpageUpload }>('/api/frontpage-uploads', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          artistName: artistName.trim(),
          genre,
          bpm: Number(bpm) || 120,
          description: description.trim() || undefined,
          audioUrl: finalAudio,
          visualType,
          coverImageUrl: finalImage,
          youtubeUrl: visualType === 'youtube' ? youtubeUrl.trim() : null,
          submittedByEmail: submitterEmail.trim() || currentUser?.email || '',
        }),
      });

      await refreshData();
      setSuccessMsg(
        `"${res.upload.title}" is now live on the Front Page! Ready to play immediately and dispatch to ${POLO_ENERGY_EMAIL}.`,
      );

      // Route submission to POLO1ENERGY@GMAIL.COM with user confirmation modal
      await queueFormEmailToPoloEnergy({
        formType: 'Front-Page Music & Visual Upload',
        subject: `[Polo Energy Front-Page Upload] "${res.upload.title}" by ${res.upload.artistName}`,
        senderEmail: submitterEmail.trim() || currentUser?.email || null,
        fields: {
          'Track Title': res.upload.title,
          'Artist Name': res.upload.artistName,
          Genre: res.upload.genre,
          BPM: res.upload.bpm,
          'Visual Box Type': res.upload.visualType === 'youtube' ? 'YouTube Video Embed' : 'Cover Picture',
          'YouTube Link': res.upload.youtubeUrl || 'None',
          'Audio Stream Hosted At': res.upload.audioUrl || 'Broadcast Synth Fallback / YouTube Audio',
          Description: res.upload.description || 'None provided',
          'Submitter Email': submitterEmail.trim() || currentUser?.email || 'Guest',
        },
      });

      // Reset inputs
      setTitle('');
      setArtistName('');
      setDescription('');
      setAudioDataUrl(null);
      setAudioFileName('');
      setAudioExternalUrl('');
      setImageDataUrl(null);
      setImageExternalUrl('');
      setYoutubeUrl('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to upload track to front page.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="frontpage-music-uploader" className="mx-auto max-w-[1380px] px-5 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-400">
            Front-Page Direct Broadcast Console · SQL Connected
          </div>
          <h2 className="mt-1 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Upload &amp; Play Music on the Front Page
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Upload your audio file (MP3, WAV, OGG, M4A) or stream URL, load a cover picture OR paste a YouTube video link into the Visual Box, and broadcast live right here. Every submission is saved to SQL and routed to{' '}
            <span className="font-mono text-blue-300">{POLO_ENERGY_EMAIL}</span>.
          </p>
        </div>
      </div>

      <div className="mt-7 grid grid-cols-1 gap-7 lg:grid-cols-12">
        {/* Left: Upload & Visual Box Console */}
        <form
          onSubmit={handleSubmit}
          className="console-panel-double rounded-lg p-6 lg:col-span-6 space-y-5"
        >
          {/* Interactive Visual Box (Picture OR YouTube Video) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Visual Box (Picture or YouTube Video)
              </span>
              <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#0A0F1A] p-1">
                <button
                  type="button"
                  onClick={() => setVisualType('image')}
                  className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1 text-xs font-semibold transition-colors ${
                    visualType === 'image'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  Load Picture
                </button>
                <button
                  type="button"
                  onClick={() => setVisualType('youtube')}
                  className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1 text-xs font-semibold transition-colors ${
                    visualType === 'youtube'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Youtube className="h-3.5 w-3.5" />
                  YouTube Link
                </button>
              </div>
            </div>

            {/* Live Preview Frame */}
            <div className="console-well relative aspect-video w-full overflow-hidden rounded-md border border-slate-700/80">
              {visualType === 'youtube' ? (
                previewYouTubeId ? (
                  <iframe
                    src={`https://www.youtube.com/embed/${previewYouTubeId}`}
                    title="YouTube Music Video Preview"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="h-full w-full border-0"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center p-6 text-center text-slate-400">
                    <Youtube className="h-10 w-10 text-rose-500/80" />
                    <p className="mt-2 text-xs font-medium text-slate-300">
                      Paste a YouTube link below to preview &amp; embed your video in this Visual Box
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      Supports youtube.com/watch?v=... · youtu.be/... · youtube.com/shorts/...
                    </p>
                  </div>
                )
              ) : previewImageSrc ? (
                <img
                  src={previewImageSrc}
                  alt="Uploaded visual preview"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center p-6 text-center text-slate-400">
                  <ImageIcon className="h-10 w-10 text-blue-400/80" />
                  <p className="mt-2 text-xs font-medium text-slate-300">
                    Load cover art or an artist photo into this Visual Box
                  </p>
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="tactile-btn mt-3 inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    <Upload className="h-3.5 w-3.5 text-blue-400" />
                    Choose Picture File
                  </button>
                </div>
              )}
            </div>

            {visualType === 'image' ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="tactile-btn sm:col-span-5 inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-slate-100"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-blue-400" />
                  {imageDataUrl ? 'Change Picture' : 'Upload Picture'}
                </button>
                <input
                  type="url"
                  value={imageExternalUrl}
                  onChange={(e) => {
                    setImageExternalUrl(e.target.value);
                    if (e.target.value) setImageDataUrl(null);
                  }}
                  placeholder="Or paste an image URL (https://...)"
                  className="console-well sm:col-span-7 rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
              </div>
            ) : (
              <input
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="Paste YouTube link (e.g., https://www.youtube.com/watch?v=dQw4w9WgXcQ)"
                className="console-well w-full rounded-md px-3 py-2.5 text-xs text-white placeholder:text-slate-500"
              />
            )}
          </div>

          {/* Audio Master Upload */}
          <div className="space-y-2 border-t border-slate-800/80 pt-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Audio Track File (Plays Live on Front Page)
              </label>
              {audioFileName && (
                <span className="font-mono text-[11px] text-emerald-400 truncate max-w-[200px]">
                  Loaded: {audioFileName}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                ref={audioInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac"
                onChange={handleAudioFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => audioInputRef.current?.click()}
                className="tactile-btn sm:col-span-5 inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-white"
              >
                <Music className="h-3.5 w-3.5 text-violet-400" />
                {audioFileName ? 'Replace Audio File' : 'Select MP3 / WAV'}
              </button>
              <input
                type="url"
                value={audioExternalUrl}
                onChange={(e) => {
                  setAudioExternalUrl(e.target.value);
                  if (e.target.value) {
                    setAudioDataUrl(null);
                    setAudioFileName('');
                  }
                }}
                placeholder="Or paste direct MP3/WAV stream URL"
                className="console-well sm:col-span-7 rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Track Metadata */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Track Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Neon Pulse Anthem"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Artist Name *</label>
              <input
                type="text"
                required
                value={artistName}
                onChange={(e) => setArtistName(e.target.value)}
                placeholder="Your AI Artist or Stage Name"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Genre</label>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="console-well w-full rounded-md px-3 py-2 text-xs text-slate-200"
              >
                <option>AI Electronic</option>
                <option>AI Hip-Hop / Trap</option>
                <option>AI R&amp;B / Soul</option>
                <option>AI Pop / Top 40</option>
                <option>AI Lo-Fi / Ambient</option>
                <option>AI Afrobeats / Latin</option>
                <option>AI Rock / Alternative</option>
                <option>Producer Instrumental</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">Your Email (for receipt)</label>
              <input
                type="email"
                value={submitterEmail}
                onChange={(e) => setSubmitterEmail(e.target.value)}
                placeholder={currentUser?.email || 'artist@example.com'}
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-3">
              <label className="text-xs font-medium text-slate-300">BPM</label>
              <input
                type="number"
                min={50}
                max={220}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
                className="console-well w-full rounded-md px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div className="space-y-1 sm:col-span-9">
              <label className="text-xs font-medium text-slate-300">Track Notes / AI Tools Used</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell listeners about your track, vocals, or production setup..."
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-md border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2 rounded-md border border-emerald-500/40 bg-emerald-950/25 p-3 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="tactile-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-md px-5 py-3 text-xs font-semibold text-white disabled:opacity-60"
          >
            <Upload className="h-4 w-4" />
            {submitting
              ? 'Uploading to SQL & Front Page...'
              : 'Publish to Front Page Player & Send to POLO1ENERGY@GMAIL.COM'}
          </button>

          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-blue-400" />
              Form copy is logged to SQL and emailed (when SMTP is configured) to {POLO_ENERGY_EMAIL}
            </span>
            <span className="font-mono text-slate-500">SQL Backed</span>
          </div>
        </form>

        {/* Right: Front-Page Live Showcase Feed */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-2xl font-bold text-white">
              Live Front-Page Uploads ({uploads.length})
            </h3>
            <span className="font-mono text-xs text-blue-400">Instant Playback</span>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {uploads.slice(0, 4).map((item) => {
              const syntheticId = 900000 + item.id;
              const playingThis = currentTrack?.id === syntheticId && isPlaying;
              const showEmbed = item.visualType === 'youtube' && item.youtubeVideoId && activeVideoId === item.id;

              return (
                <div
                  key={item.id}
                  className="console-panel overflow-hidden rounded-lg transition-colors hover:border-slate-600/80"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12">
                    {/* Visual Box Display */}
                    <div className="relative aspect-video sm:aspect-auto sm:col-span-5 bg-[#090D16] border-b sm:border-b-0 sm:border-r border-slate-800">
                      {showEmbed && item.youtubeVideoId ? (
                        <iframe
                          src={`https://www.youtube.com/embed/${item.youtubeVideoId}?autoplay=1`}
                          title={item.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="h-full w-full min-h-[160px] border-0"
                        />
                      ) : (
                        <>
                          {item.coverImageUrl ? (
                            <img
                              src={item.coverImageUrl}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="h-full w-full min-h-[160px] object-cover"
                            />
                          ) : (
                            <div className="flex h-full min-h-[160px] items-center justify-center bg-gradient-to-br from-blue-950/60 to-violet-950/60">
                              <Music className="h-10 w-10 text-blue-400/70" />
                            </div>
                          )}
                          {item.visualType === 'youtube' && item.youtubeVideoId && (
                            <button
                              type="button"
                              onClick={() => setActiveVideoId(item.id)}
                              className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-white transition-colors hover:bg-black/40"
                            >
                              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-600 shadow-lg">
                                <Youtube className="h-5 w-5" />
                              </span>
                              <span className="mt-1.5 text-[11px] font-semibold">
                                Play YouTube Video
                              </span>
                            </button>
                          )}
                        </>
                      )}
                    </div>

                    {/* Track Controls & Metadata */}
                    <div className="flex flex-col justify-between p-4 sm:col-span-7">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                          <span className="text-blue-400 font-medium">{item.genre}</span>
                          <span className="font-mono tabular-nums">
                            {item.bpm} BPM · {item.playsCount.toLocaleString()} plays
                          </span>
                        </div>
                        <h4 className="mt-1 truncate font-display text-2xl font-bold text-white">
                          {item.title}
                        </h4>
                        <div className="text-xs font-medium text-slate-300">{item.artistName}</div>
                        {item.description && (
                          <p className="mt-2 line-clamp-2 text-xs text-slate-400">
                            {item.description}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
                        <button
                          type="button"
                          onClick={() => void handlePlayUpload(item)}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold ${
                            playingThis
                              ? 'tactile-btn-primary text-white'
                              : 'tactile-btn text-slate-100'
                          }`}
                        >
                          {playingThis ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                          {playingThis
                            ? 'Playing Live'
                            : item.audioUrl
                              ? 'Play Uploaded Audio'
                              : 'Play on Radio Deck'}
                        </button>

                        {item.visualType === 'youtube' && item.youtubeVideoId && (
                          <button
                            type="button"
                            onClick={() =>
                              setActiveVideoId(activeVideoId === item.id ? null : item.id)
                            }
                            className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-rose-300"
                          >
                            <Youtube className="h-3.5 w-3.5" />
                            {showEmbed ? 'Close Video' : 'Watch YouTube'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
