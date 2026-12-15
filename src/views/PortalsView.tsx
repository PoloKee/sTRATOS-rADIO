import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Disc3,
  Download,
  FileSignature,
  Heart,
  History,
  ListMusic,
  LogOut,
  Mic2,
  Play,
  Plus,
  Scale,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGmail } from '../context/GmailContext';
import { useRadio } from '../context/RadioContext';
import type { SignedAgreement } from '../types/radio';
import { AdminControlCenter } from '../components/AdminControlCenter';
import {
  applyAndRegisterArtist,
  submitMusicTrack,
  subscribeToMyArtistApplications,
  subscribeToMyMusicSubmissions,
  type ArtistApplicationRecord,
  type MusicSubmissionRecord,
} from '../services/artistPortalService';
import { DEFAULT_SITE_CMS_CONFIG } from '../lib/siteCmsDefaults';

interface SplitRow {
  collaboratorName: string;
  collaboratorEmail: string;
  role: string;
  splitPercent: number;
}

interface PortalsViewProps {
  initialTab?: string;
}

const ALL_MUSIC_GENRES: string[] = [
  'Afrobeats',
  'Alternative',
  'Amapiano',
  'Ambient',
  'Bass House',
  'Blues',
  'Boom Bap',
  'Bossa Nova',
  'Breakbeat',
  'Chillout',
  'Classical',
  'Country',
  'Cyberpunk',
  'Dance',
  'Dancehall',
  'Deep House',
  'Disco',
  'Drill',
  'Drum & Bass',
  'Dub',
  'Dubstep',
  'EDM',
  'Electro',
  'Electronic',
  'Emo',
  'Experimental',
  'Folk',
  'Funk',
  'Future Bass',
  'Gospel',
  'Grime',
  'Hard Rock',
  'Hardstyle',
  'Hip-Hop',
  'House',
  'Hyperpop',
  'Indie',
  'Indie Pop',
  'Indie Rock',
  'Industrial',
  'Instrumental',
  'Jazz',
  'J-Pop',
  'K-Pop',
  'Latin',
  'Lo-Fi',
  'Melodic Techno',
  'Metal',
  'Neo-Soul',
  'New Age',
  'Nu-Disco',
  'Nu-Jazz',
  'Opera',
  'Orchestral',
  'Phonk',
  'Pop',
  'Post-Rock',
  'Progressive House',
  'Psytrance',
  'Punk',
  'R&B',
  'Rap',
  'Reggae',
  'Reggaeton',
  'Rock',
  'Salsa',
  'Shoegaze',
  'Singer-Songwriter',
  'Ska',
  'Soul',
  'Soundtrack / Cinematic',
  'Spoken Word',
  'Synth-Pop',
  'Synthwave',
  'Tech House',
  'Techno',
  'Trance',
  'Trap',
  'Trip-Hop',
  'Tropical House',
  'UK Garage',
  'Vaporwave',
  'World',
];

const ALL_MUSIC_MOODS: string[] = [
  'Energetic',
  'Happy',
  'Groovy',
  'Mad',
  'Angry',
  'Aggressive',
  'Atmospheric',
  'Bittersweet',
  'Bold',
  'Bouncy',
  'Bright',
  'Brooding',
  'Calm',
  'Carefree',
  'Celebratory',
  'Chill',
  'Cinematic',
  'Confident',
  'Cozy',
  'Dark',
  'Defiant',
  'Dramatic',
  'Dreamy',
  'Driving',
  'Eerie',
  'Emotional',
  'Empowering',
  'Epic',
  'Ethereal',
  'Euphoric',
  'Fierce',
  'Focused',
  'Fun',
  'Funky',
  'Futuristic',
  'Gentle',
  'Gritty',
  'Haunting',
  'Heartbroken',
  'Heavy',
  'Heroic',
  'Hopeful',
  'Hype',
  'Hypnotic',
  'Inspiring',
  'Intense',
  'Intimate',
  'Joyful',
  'Kinetic',
  'Laid-Back',
  'Lively',
  'Lonely',
  'Meditative',
  'Melancholic',
  'Mellow',
  'Moody',
  'Motivational',
  'Mysterious',
  'Nocturnal',
  'Nostalgic',
  'Optimistic',
  'Party',
  'Passionate',
  'Peaceful',
  'Playful',
  'Powerful',
  'Psychedelic',
  'Raw',
  'Rebellious',
  'Reflective',
  'Relaxed',
  'Romantic',
  'Sad',
  'Sensual',
  'Serene',
  'Sexy',
  'Smooth',
  'Somber',
  'Soulful',
  'Spacey',
  'Spiritual',
  'Sultry',
  'Sunny',
  'Suspenseful',
  'Tense',
  'Trippy',
  'Triumphant',
  'Upbeat',
  'Uplifting',
  'Vibrant',
  'Warm',
  'Whimsical',
  'Wild',
  'Yearning',
];

const ALL_LANGUAGES: string[] = [
  'English',
  'Instrumental (No Vocals)',
  'Multi-Language',
  'Afrikaans',
  'Amharic',
  'Arabic',
  'Bengali',
  'Cantonese',
  'Czech',
  'Danish',
  'Dutch',
  'Filipino / Tagalog',
  'Finnish',
  'French',
  'German',
  'Greek',
  'Haitian Creole',
  'Hebrew',
  'Hindi',
  'Hungarian',
  'Igbo',
  'Indonesian',
  'Italian',
  'Jamaican Patois',
  'Japanese',
  'Korean',
  'Malay',
  'Mandarin Chinese',
  'Norwegian',
  'Persian / Farsi',
  'Pidgin English',
  'Polish',
  'Portuguese',
  'Punjabi',
  'Romanian',
  'Russian',
  'Spanish',
  'Swahili',
  'Swedish',
  'Tamil',
  'Telugu',
  'Thai',
  'Turkish',
  'Ukrainian',
  'Urdu',
  'Vietnamese',
  'Yoruba',
  'Zulu',
];

const ALL_MUSICAL_KEYS: string[] = [
  'C',
  'Cm',
  'C#',
  'C#m',
  'Db',
  'Dbm',
  'D',
  'Dm',
  'D#m',
  'Eb',
  'Ebm',
  'E',
  'Em',
  'F',
  'Fm',
  'F#',
  'F#m',
  'Gb',
  'G',
  'Gm',
  'G#m',
  'Ab',
  'Abm',
  'A',
  'Am',
  'A#m',
  'Bb',
  'Bbm',
  'B',
  'Bm',
];

const ALL_BPM_OPTIONS: number[] = Array.from({ length: 141 }, (_, i) => 60 + i);

const ALL_DURATION_OPTIONS: number[] = Array.from({ length: 115 }, (_, i) => 30 + i * 5);

function formatDurationOption(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')} (${sec}s)`;
}

interface TrackAnalysisResponse {
  recommendedStationIds: number[];
  primaryGenreNormalized: string;
  energyLevel: string;
  rotationTier: string;
  potentialDuplicate: boolean;
  rightsReviewNote: string;
  transparentRationale: string;
}

export const PortalsView: React.FC<PortalsViewProps> = ({ initialTab = 'listener' }) => {
  const { firebaseUser, authReady, authLoading, signInWithGoogle, logout } = useAuth();
  const { queueFormEmailToPoloEnergy } = useGmail();
  const { data, apiFetch, refreshData, playTrack, tuneStation, showToast } = useRadio();

  const [portalTab, setPortalTab] = useState<'listener' | 'artist' | 'producer' | 'admin'>(
    initialTab === 'artist' || initialTab === 'producer' || initialTab === 'admin'
      ? initialTab
      : 'listener',
  );
  const [artistSubTab, setArtistSubTab] = useState<'apply' | 'submit'>('apply');

  // Real-time Firestore records for the signed-in artist
  const [artistApps, setArtistApps] = useState<ArtistApplicationRecord[]>([]);
  const [firestoreSubmissions, setFirestoreSubmissions] = useState<MusicSubmissionRecord[]>([]);

  // Listener custom playlist state
  const [playlistName, setPlaylistName] = useState('');
  const [playlistDesc, setPlaylistDesc] = useState('');
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);

  // Artist application & registration state (Firestore + Directory + Membership Contract)
  const [artName, setArtName] = useState('');
  const [artLegalName, setArtLegalName] = useState('');
  const [artGenres, setArtGenres] = useState('Electronic, Synth-Pop');
  const [artRegion, setArtRegion] = useState('Global');
  const [artAiStack, setArtAiStack] = useState('Original Vocals + Licensed Neural Synthesis + Studio DAW Mastering');
  const [artPortfolioUrl, setArtPortfolioUrl] = useState('');
  const [artBio, setArtBio] = useState('');
  const [artUpcoming, setArtUpcoming] = useState('');
  const [artHandle, setArtHandle] = useState('');
  const [artAgreementSigned, setArtAgreementSigned] = useState(false);
  const [artSignature, setArtSignature] = useState('');
  const [savingArtist, setSavingArtist] = useState(false);

  // Structured Music Submission Form State
  const [subTitle, setSubTitle] = useState('');
  const [subArtist, setSubArtist] = useState('');
  const [subFeatured, setSubFeatured] = useState('');
  const [subProducer, setSubProducer] = useState('');
  const [subGenre, setSubGenre] = useState('Electronic');
  const [subSubgenre, setSubSubgenre] = useState('');
  const [subMood, setSubMood] = useState('Energetic');
  const [subLanguage, setSubLanguage] = useState('English');
  const [subReleaseDate, setSubReleaseDate] = useState('2026-12-01');
  const [subDuration, setSubDuration] = useState(210);
  const [subBpm, setSubBpm] = useState(124);
  const [subKey, setSubKey] = useState('Cm');
  const [subExplicit, setSubExplicit] = useState(false);
  const [subPremiere, setSubPremiere] = useState(false);
  const [subInstrumental, setSubInstrumental] = useState(false);
  const [subChannels, setSubChannels] = useState('AI Electronic Radio');
  const [subStationId, setSubStationId] = useState<string>('');
  const [subDesc, setSubDesc] = useState('');
  const [subLyrics, setSubLyrics] = useState('');
  const [subAiTools, setSubAiTools] = useState('Original Studio Mastering + Licensed Neural Synth');
  const [subAudioData, setSubAudioData] = useState<string | null>(null);
  const [subAudioFileName, setSubAudioFileName] = useState<string>('');
  const [subArtData, setSubArtData] = useState<string | null>(null);
  const [rightsOwnership, setRightsOwnership] = useState(false);
  const [rightsDistribution, setRightsDistribution] = useState(false);
  const [rightsSampleCleared, setRightsSampleCleared] = useState(false);
  const [rightsAiLicensed, setRightsAiLicensed] = useState(false);
  const [contractAccepted, setContractAccepted] = useState(false);
  const [legalSignature, setLegalSignature] = useState('');
  const [showFullUploadContract, setShowFullUploadContract] = useState(false);
  const [splitRows, setSplitRows] = useState<SplitRow[]>([
    { collaboratorName: '', collaboratorEmail: '', role: 'Primary Artist', splitPercent: 100 },
  ]);
  const [submittingTrack, setSubmittingTrack] = useState(false);

  // Quick account-level contract signing (Listener / Producer)
  const [quickSigningSlug, setQuickSigningSlug] = useState<string | null>(null);

  // Ollama (qwen3.5) AI Pre-Submission Analysis state
  const [analyzing, setAnalyzing] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<TrackAnalysisResponse | null>(null);
  const [aiAnalysisError, setAiAnalysisError] = useState<string | null>(null);

  // Producer portfolio state
  const [prodName, setProdName] = useState('');
  const [prodSpecialties, setProdSpecialties] = useState('Trap 808s, Spatial Mastering');
  const [prodDaw, setProdDaw] = useState('Ableton Live · Modular Rack');
  const [prodRegion, setProdRegion] = useState('Global');
  const [prodBio, setProdBio] = useState('');
  const [prodOpen, setProdOpen] = useState(true);
  const [savingProducer, setSavingProducer] = useState(false);

  const isAdmin =
    data?.user?.role === 'super_admin' ||
    data?.user?.role === 'admin' ||
    data?.user?.role === 'moderator';

  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setArtistApps([]);
      setFirestoreSubmissions([]);
      return;
    }
    const unsubApps = subscribeToMyArtistApplications(firebaseUser.uid, (rows) => {
      setArtistApps(rows);
    });
    const unsubSubs = subscribeToMyMusicSubmissions(firebaseUser.uid, (rows) => {
      setFirestoreSubmissions(rows);
    });
    return () => {
      unsubApps();
      unsubSubs();
    };
  }, [authReady, firebaseUser]);

  const uploadContractDoc = useMemo(
    () => (data?.legalDocuments || []).find((d) => d.slug === 'artist-music-upload-contract') || null,
    [data],
  );

  const splitTotal = useMemo(
    () => splitRows.reduce((acc, r) => acc + (Number(r.splitPercent) || 0), 0),
    [splitRows],
  );

  const mySubmissions = useMemo(() => {
    if (!data?.user) return [];
    return data.tracks.filter((t) => t.submittedByUid === data.user?.uid);
  }, [data]);

  const savedTracks = useMemo(() => {
    if (!data) return [];
    const ids = new Set(
      data.favorites.filter((f) => f.itemType === 'track').map((f) => f.itemId),
    );
    return data.tracks.filter((t) => ids.has(t.id));
  }, [data]);

  const savedStations = useMemo(() => {
    if (!data) return [];
    const ids = new Set(
      data.favorites.filter((f) => f.itemType === 'station').map((f) => f.itemId),
    );
    return data.stations.filter((s) => ids.has(s.id));
  }, [data]);

  const myPlaylists = useMemo(() => {
    if (!data?.user) return [];
    return data.playlists.filter((p) => p.userUid === data.user?.uid);
  }, [data]);

  const genreDropdownOptions = useMemo(() => {
    const set = new Set<string>(ALL_MUSIC_GENRES);
    for (const st of data?.stations || []) {
      if (st.genre?.trim()) set.add(st.genre.trim());
    }
    if (subGenre.trim()) set.add(subGenre.trim());
    if (subSubgenre.trim()) set.add(subSubgenre.trim());
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [data?.stations, subGenre, subSubgenre]);

  const moodDropdownOptions = useMemo(() => {
    const ordered: string[] = [...ALL_MUSIC_MOODS];
    const seen = new Set(ordered.map((m) => m.toLowerCase()));
    for (const st of data?.stations || []) {
      const m = st.mood?.trim();
      if (m && !seen.has(m.toLowerCase())) {
        seen.add(m.toLowerCase());
        ordered.push(m);
      }
    }
    if (subMood.trim() && !seen.has(subMood.trim().toLowerCase())) {
      ordered.unshift(subMood.trim());
    }
    return ordered;
  }, [data?.stations, subMood]);

  const languageDropdownOptions = useMemo(() => {
    const ordered: string[] = [...ALL_LANGUAGES];
    const seen = new Set(ordered.map((l) => l.toLowerCase()));
    for (const st of data?.stations || []) {
      const lang = st.language?.trim();
      if (lang && !seen.has(lang.toLowerCase())) {
        seen.add(lang.toLowerCase());
        ordered.push(lang);
      }
    }
    if (subLanguage.trim() && !seen.has(subLanguage.trim().toLowerCase())) {
      ordered.unshift(subLanguage.trim());
    }
    return ordered;
  }, [data?.stations, subLanguage]);

  const bpmDropdownOptions = useMemo(() => {
    const set = new Set<number>(ALL_BPM_OPTIONS);
    if (Number.isFinite(subBpm) && subBpm > 0) set.add(Math.round(subBpm));
    return Array.from(set).sort((a, b) => a - b);
  }, [subBpm]);

  const keyDropdownOptions = useMemo(() => {
    const list = [...ALL_MUSICAL_KEYS];
    if (subKey.trim() && !list.includes(subKey.trim())) {
      list.unshift(subKey.trim());
    }
    return list;
  }, [subKey]);

  const durationDropdownOptions = useMemo(() => {
    const set = new Set<number>(ALL_DURATION_OPTIONS);
    if (Number.isFinite(subDuration) && subDuration > 0) set.add(Math.round(subDuration));
    return Array.from(set).sort((a, b) => a - b);
  }, [subDuration]);

  const stationNamesList = useMemo(
    () => (data?.stations || []).map((st) => st.name),
    [data?.stations],
  );

  const handleFileToDataUrl = (
    file: File | undefined,
    maxBytes: number,
    onLoad: (dataUrl: string, name: string) => void,
  ) => {
    if (!file) return;
    if (file.size > maxBytes) {
      showToast(`File exceeds ${(maxBytes / (1024 * 1024)).toFixed(0)}MB upload limit.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoad(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyzeTrack = async () => {
    if (!subTitle.trim()) {
      showToast('Enter at least a track title and genre before running AI Programming Analysis.');
      return;
    }
    setAnalyzing(true);
    setAiAnalysisError(null);
    try {
      const res = await apiFetch<{ analysis: TrackAnalysisResponse }>('/api/ai/analyze-track', {
        method: 'POST',
        body: JSON.stringify({
          title: subTitle,
          artistName: subArtist || data?.user?.displayName || 'Independent Artist',
          genre: subGenre,
          subgenre: subSubgenre,
          mood: subMood,
          bpm: Number(subBpm),
          description: subDesc,
          lyrics: subLyrics,
          aiToolsUsed: subAiTools,
        }),
      });
      setAiAnalysis(res.analysis);
      if (res.analysis.recommendedStationIds.length > 0 && data) {
        const names = res.analysis.recommendedStationIds
          .map((id) => data.stations.find((s) => s.id === id)?.name)
          .filter(Boolean)
          .join(', ');
        if (names) setSubChannels(names);
        setSubStationId(String(res.analysis.recommendedStationIds[0]));
      }
    } catch (err: unknown) {
      setAiAnalysisError(
        err instanceof Error ? err.message : 'Unable to analyze track metadata.',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDownloadCertificate = (agreement: SignedAgreement) => {
    const doc = (data?.legalDocuments || []).find((d) => d.slug === agreement.documentSlug);
    const track = agreement.trackId
      ? (data?.tracks || []).find((t) => t.id === agreement.trackId)
      : null;
    const certText = [
      'POLO ENERGY AI RADIO PLATFORM — EXECUTED ELECTRONIC CONTRACT CERTIFICATE',
      '========================================================================',
      `Agreement: ${doc?.title || agreement.documentSlug}`,
      `Document Version: v${agreement.documentVersion}`,
      `Scope: ${agreement.agreementScope}`,
      track ? `Licensed Master Track: "${track.title}" by ${track.artistName} (Track #${track.id})` : '',
      `Executed Electronic Signature: ${agreement.signatureText}`,
      `Authenticated Account: ${agreement.signerName} <${agreement.signerEmail}>`,
      `Execution Timestamp (UTC): ${agreement.acceptedAt}`,
      `SHA-256 Verification Hash: ${agreement.contentHash}`,
      agreement.royaltySplitSummary ? `Royalty Split Sheet: ${agreement.royaltySplitSummary}` : '',
      agreement.aiDisclosureAttestation
        ? `AI Tools & Production Disclosure: ${agreement.aiDisclosureAttestation}`
        : '',
      '========================================================================',
      '',
      doc?.fullText || '',
    ]
      .filter(Boolean)
      .join('\n');

    const blob = new Blob([certText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `polo-energy-certificate-${agreement.documentSlug}-${agreement.id}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleQuickSign = async (
    slug: string,
    scope: 'account' | 'producer_portfolio' = 'account',
  ) => {
    const signer = data?.user?.displayName || firebaseUser?.displayName || firebaseUser?.email || 'Member';
    setQuickSigningSlug(slug);
    try {
      await apiFetch('/api/legal/sign', {
        method: 'POST',
        body: JSON.stringify({
          documentSlug: slug,
          signatureText: signer,
          agreementScope: scope,
        }),
      });
      showToast('Agreement signed and archived with SHA-256 verification.');
      await refreshData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to execute agreement.');
    } finally {
      setQuickSigningSlug(null);
    }
  };

  const handleSubmitTrack = async (status: 'draft' | 'submitted') => {
    if (!rightsOwnership || !rightsDistribution || !rightsSampleCleared || !rightsAiLicensed) {
      showToast('Please confirm all four mandatory rights and AI licensing declarations.');
      return;
    }
    if (!contractAccepted || legalSignature.trim().length < 2) {
      showToast(
        'Please accept the Artist Music Upload & Global Radio Broadcast License Agreement and type your full legal signature.',
      );
      return;
    }
    if (splitTotal !== 100) {
      showToast(`Collaborator royalty splits must total exactly 100% (currently ${splitTotal}%).`);
      return;
    }

    const effectiveArtist = subArtist.trim() || data?.user?.displayName || 'Independent Artist';
    const preparedSplits = splitRows.map((row, idx) => ({
      collaboratorName:
        row.collaboratorName.trim() ||
        (idx === 0 ? effectiveArtist : subProducer.trim() || `Collaborator ${idx + 1}`),
      collaboratorEmail: row.collaboratorEmail.trim() || undefined,
      role: row.role,
      splitPercent: Number(row.splitPercent),
    }));

    setSubmittingTrack(true);
    try {
      const result = await submitMusicTrack(
        {
          title: subTitle,
          artistName: effectiveArtist,
          featuredArtists: subFeatured || undefined,
          producerName: subProducer || undefined,
          stationId: subStationId ? Number(subStationId) : null,
          desiredChannels: subChannels,
          genre: subGenre,
          subgenre: subSubgenre || undefined,
          mood: subMood,
          language: subLanguage,
          releaseDate: subReleaseDate,
          durationSec: Number(subDuration),
          bpm: Number(subBpm),
          musicalKey: subKey,
          explicit: subExplicit,
          isPremiere: subPremiere,
          isInstrumental: subInstrumental,
          audioUrl: subAudioData,
          artworkUrl: subArtData,
          description: subDesc,
          lyrics: subLyrics || undefined,
          aiToolsUsed: subAiTools,
          rightsOwnership: true,
          rightsDistribution: true,
          rightsSampleCleared: true,
          rightsAiLicensed: true,
          contractAccepted: true,
          legalSignature: legalSignature.trim(),
          royaltySplits: preparedSplits,
          submissionStatus: status,
        },
        apiFetch,
      );
      const submittedTitle = subTitle;
      const submittedGenre = subGenre;
      const submittedChannels = subChannels;
      const submittedSignature = legalSignature.trim();

      setSubTitle('');
      setSubDesc('');
      setSubLyrics('');
      setSubAudioData(null);
      setSubAudioFileName('');
      setSubArtData(null);
      setAiAnalysis(null);
      setContractAccepted(false);
      setLegalSignature('');
      setSplitRows([
        { collaboratorName: '', collaboratorEmail: '', role: 'Primary Artist', splitPercent: 100 },
      ]);
      showToast(
        status === 'draft'
          ? `Draft saved (Ref ${result.submissionId.slice(-8)}) with signed Broadcast License.`
          : `Track submitted to Polo Energy AI Radio Platform (SHA ${result.contractHash.slice(0, 10)}).`,
      );
      await refreshData();
      await queueFormEmailToPoloEnergy({
        formType: 'Artist Music Submission & License Contract',
        subject: `[Polo Energy Music Submission] "${submittedTitle}" by ${effectiveArtist}`,
        senderEmail: firebaseUser?.email || null,
        fields: {
          'Submission Reference': result.submissionId,
          'Track Title': submittedTitle,
          'Artist Name': effectiveArtist,
          Genre: submittedGenre,
          'Target Channels': submittedChannels,
          'Submission Status': status,
          'Legal Signature': submittedSignature,
          'Contract SHA-256': result.contractHash,
          'Submitter Email': firebaseUser?.email || 'Authenticated Creator',
        },
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmittingTrack(false);
    }
  };

  const handleApplyAndRegisterArtist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!artAgreementSigned || artSignature.trim().length < 2) {
      showToast('Accept the Artist Membership Agreement and enter your full legal signature.');
      return;
    }
    setSavingArtist(true);
    try {
      const stageNameVal = artName.trim();
      const legalNameVal = artLegalName.trim();
      const genresVal = artGenres;
      const regionVal = artRegion;
      const bioVal = artBio;
      const aiStackVal = artAiStack;
      const portfolioVal = artPortfolioUrl;
      const sigVal = artSignature.trim();

      const { applicationId } = await applyAndRegisterArtist(
        {
          stageName: artName,
          legalName: artLegalName,
          primaryGenres: artGenres,
          region: artRegion,
          bio: artBio,
          aiToolsStack: artAiStack,
          portfolioUrl: artPortfolioUrl || undefined,
          socialHandle: artHandle || undefined,
          upcomingRelease: artUpcoming || undefined,
          membershipAgreementSigned: true,
          legalSignature: artSignature.trim(),
        },
        apiFetch,
      );
      setSubArtist(stageNameVal);
      setArtName('');
      setArtLegalName('');
      setArtBio('');
      setArtUpcoming('');
      setArtPortfolioUrl('');
      setArtAgreementSigned(false);
      setArtSignature('');
      showToast(
        `Artist application & registration submitted (${applicationId.slice(-8)}). You can now submit tracks!`,
      );
      setArtistSubTab('submit');
      await refreshData();
      await queueFormEmailToPoloEnergy({
        formType: 'Artist Application & Registration',
        subject: `[Polo Energy Artist Application] ${stageNameVal} (${genresVal})`,
        senderEmail: firebaseUser?.email || null,
        fields: {
          'Application ID': applicationId,
          'Stage Name': stageNameVal,
          'Legal Name': legalNameVal,
          'Primary Genres': genresVal,
          Region: regionVal,
          'AI Tools Stack': aiStackVal,
          'Portfolio URL': portfolioVal || 'None',
          Biography: bioVal,
          'Signed Legal Name': sigVal,
          'Account Email': firebaseUser?.email || 'Authenticated Artist',
        },
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to submit artist application.');
    } finally {
      setSavingArtist(false);
    }
  };

  const handleCreateProducer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProducer(true);
    try {
      const prodNameVal = prodName.trim();
      const prodSpecVal = prodSpecialties;
      const prodDawVal = prodDaw;
      const prodRegionVal = prodRegion;
      const prodBioVal = prodBio;

      await apiFetch('/api/producers', {
        method: 'POST',
        body: JSON.stringify({
          name: prodName,
          specialties: prodSpecialties,
          dawTools: prodDaw,
          region: prodRegion,
          bio: prodBio,
          openForCollab: prodOpen,
        }),
      });
      setProdName('');
      setProdBio('');
      showToast('Producer portfolio published to the Producer Directory.');
      await refreshData();
      await queueFormEmailToPoloEnergy({
        formType: 'Producer Portfolio Registration',
        subject: `[Polo Energy Producer Registration] ${prodNameVal}`,
        senderEmail: firebaseUser?.email || null,
        fields: {
          'Producer Name': prodNameVal,
          Specialties: prodSpecVal,
          'DAW & Tools': prodDawVal,
          Region: prodRegionVal,
          Biography: prodBioVal,
          'Open For Collaborations': prodOpen ? 'Yes' : 'No',
          'Account Email': firebaseUser?.email || 'Authenticated Producer',
        },
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to publish producer portfolio.');
    } finally {
      setSavingProducer(false);
    }
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingPlaylist(true);
    try {
      await apiFetch('/api/playlists', {
        method: 'POST',
        body: JSON.stringify({
          name: playlistName,
          description: playlistDesc,
          trackIds: savedTracks.slice(0, 8).map((t) => t.id),
        }),
      });
      setPlaylistName('');
      setPlaylistDesc('');
      showToast('Custom playlist created in your Listener Studio.');
      await refreshData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not create playlist.');
    } finally {
      setCreatingPlaylist(false);
    }
  };

  const handleMarkNotificationsRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      await refreshData();
    } catch {
      // ignore
    }
  };

  const cms = data?.siteConfig || DEFAULT_SITE_CMS_CONFIG;

  // Sign-In Gate when not authenticated
  if (!firebaseUser) {
    return (
      <div className="mx-auto max-w-[920px] px-5 py-16 pb-28 sm:px-8">
        <div className="console-panel-double rounded-lg p-8 sm:p-12 text-center space-y-5">
          <div className="text-xs font-medium text-blue-400">
            {cms.portalsPageEyebrow}
          </div>
          <h1 className="font-display text-4xl font-bold text-white sm:text-5xl">
            Sign In to {cms.brandName}
          </h1>
          <p className="mx-auto max-w-xl text-sm leading-relaxed text-slate-300">
            Sign in with Google to save stations and custom playlists, register verified Artist or Producer profiles, upload masters with rights documentation, track radio airplay, and access the Administrator Control Center.
          </p>
          <div className="pt-2">
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void signInWithGoogle()}
              className="tactile-btn-primary inline-flex items-center justify-center rounded-md px-7 py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {authLoading ? 'Authenticating...' : 'Continue with Google Sign-In'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1380px] space-y-8 px-5 py-10 pb-28 sm:px-8">
      {/* Portal Workspace Header */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="text-xs font-medium text-blue-400">
            {cms.portalsPageEyebrow} · {data?.user?.email || firebaseUser.email} · Role:{' '}
            <span className="capitalize">
              {data?.user?.role === 'super_admin'
                ? 'Top Admin (Super Admin) · Verified Artist'
                : data?.user?.role || 'listener'}
            </span>
          </div>
          <h1 className="mt-1 font-display text-4xl font-bold text-white sm:text-5xl">
            {portalTab === 'listener' && cms.portalsPageTitle}
            {portalTab === 'artist' && 'Artist Broadcast Portal'}
            {portalTab === 'producer' && 'Producer Studio Portal'}
            {portalTab === 'admin' && 'Administrator Control Center'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#0E131F] p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => setPortalTab('listener')}
              className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                portalTab === 'listener' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <ListMusic className="h-3.5 w-3.5" />
              Listener Studio
            </button>
            <button
              type="button"
              onClick={() => setPortalTab('artist')}
              className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                portalTab === 'artist' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Mic2 className="h-3.5 w-3.5" />
              Artist Portal
            </button>
            <button
              type="button"
              onClick={() => setPortalTab('producer')}
              className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                portalTab === 'producer' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              Producer Portal
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setPortalTab('admin')}
                className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  portalTab === 'admin' ? 'bg-violet-600 text-white' : 'text-violet-300 hover:text-white'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                Admin Command
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium text-slate-300 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* PORTAL 1: LISTENER STUDIO */}
      {portalTab === 'listener' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            {/* Saved Stations */}
            <div className="console-panel rounded-lg p-5">
              <h2 className="font-display text-2xl font-bold text-white">
                Favorite Radio Stations ({savedStations.length})
              </h2>
              {savedStations.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  Save any of the 46 channels in the Radio Directory for instant one-click tuning.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {savedStations.map((st) => (
                    <div
                      key={st.id}
                      className="console-well flex items-center justify-between rounded-md p-3"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate text-sm font-semibold text-white">{st.name}</div>
                        <div className="text-xs text-slate-400">{st.genre}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => tuneStation(st, true)}
                        className="tactile-btn-primary rounded-sm px-3 py-1.5 text-xs font-semibold text-white shrink-0"
                      >
                        Tune
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Saved Tracks */}
            <div className="console-panel rounded-lg p-5">
              <div className="flex items-center gap-2">
                <Heart className="h-4 w-4 text-rose-400" />
                <h2 className="font-display text-2xl font-bold text-white">
                  Saved Masters ({savedTracks.length})
                </h2>
              </div>
              {savedTracks.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  Click the heart button on any playing track to add it to your personal vault.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {savedTracks.map((tr) => (
                    <div
                      key={tr.id}
                      className="console-well flex items-center justify-between rounded-md px-3.5 py-2.5"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate text-sm font-semibold text-white">{tr.title}</div>
                        <div className="text-xs text-slate-400">
                          {tr.artistName} · {tr.genre}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => playTrack(tr)}
                        className="tactile-btn inline-flex h-8 w-8 items-center justify-center rounded-sm text-white shrink-0"
                        aria-label={`Play ${tr.title}`}
                      >
                        <Play className="h-3.5 w-3.5 ml-0.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Listening History */}
            <div className="console-panel rounded-lg p-5">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-blue-400" />
                <h2 className="font-display text-2xl font-bold text-white">
                  Recent Listening History
                </h2>
              </div>
              <div className="mt-3 space-y-1.5">
                {(data?.listeningHistory || []).slice(0, 8).map((h) => {
                  const tr = data?.tracks.find((t) => t.id === h.trackId);
                  const st = data?.stations.find((s) => s.id === h.stationId);
                  return (
                    <div
                      key={h.id}
                      className="flex items-center justify-between border-b border-slate-800/70 py-2 text-xs"
                    >
                      <span className="text-slate-200">
                        {tr ? `${tr.title} — ${tr.artistName}` : st?.name || 'Broadcast Stream'}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {new Date(h.playedAt).toLocaleTimeString()}
                      </span>
                    </div>
                  );
                })}
                {(data?.listeningHistory || []).length === 0 && (
                  <p className="text-xs text-slate-500">
                    Start streaming any station or track to populate your listening history.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Right: Notifications & Custom Playlist Builder */}
          <div className="space-y-6 lg:col-span-5">
            <div className="console-panel rounded-lg p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-blue-400" />
                  <h2 className="font-display text-2xl font-bold text-white">Notifications</h2>
                </div>
                {(data?.notifications || []).some((n) => !n.read) && (
                  <button
                    type="button"
                    onClick={() => void handleMarkNotificationsRead()}
                    className="text-xs font-medium text-blue-400 hover:text-blue-300"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="mt-3 space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {(data?.notifications || []).map((n) => (
                  <div
                    key={n.id}
                    className={`console-well rounded-md p-3 text-xs ${
                      n.read ? 'opacity-70' : 'border-blue-500/40'
                    }`}
                  >
                    <div className="font-semibold text-white">{n.title}</div>
                    <p className="mt-0.5 text-slate-400">{n.body}</p>
                  </div>
                ))}
                {(data?.notifications || []).length === 0 && (
                  <p className="text-xs text-slate-500">
                    Submission approvals, collaboration updates, and premiere alerts appear here.
                  </p>
                )}
              </div>
            </div>

            <form
              onSubmit={handleCreatePlaylist}
              className="console-panel-double rounded-lg p-5 space-y-3.5"
            >
              <h2 className="font-display text-2xl font-bold text-white">
                Create Custom Playlist
              </h2>
              <input
                type="text"
                required
                value={playlistName}
                onChange={(e) => setPlaylistName(e.target.value)}
                placeholder="Playlist title (e.g. Late Night Studio Cuts)"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
              <textarea
                rows={2}
                value={playlistDesc}
                onChange={(e) => setPlaylistDesc(e.target.value)}
                placeholder="Short description..."
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                disabled={creatingPlaylist}
                className="tactile-btn-primary w-full rounded-md py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {creatingPlaylist ? 'Saving...' : 'Save Custom Playlist'}
              </button>

              {myPlaylists.length > 0 && (
                <div className="border-t border-slate-800 pt-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-200">Your Playlists</div>
                  {myPlaylists.map((pl) => (
                    <div key={pl.id} className="text-xs text-slate-300">
                      • {pl.name}
                    </div>
                  ))}
                </div>
              )}
            </form>

            {/* Listener Legal Agreements & Privacy Receipts */}
            <div className="console-panel rounded-lg p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-blue-400" />
                <h2 className="font-display text-2xl font-bold text-white">
                  Listener Legal Agreements
                </h2>
              </div>
              <div className="space-y-2">
                {['listener-terms-of-service', 'privacy-data-policy'].map((slug) => {
                  const doc = (data?.legalDocuments || []).find((d) => d.slug === slug);
                  const signed = (data?.signedAgreements || []).find((s) => s.documentSlug === slug);
                  if (!doc) return null;
                  return (
                    <div
                      key={slug}
                      className="console-well flex flex-wrap items-center justify-between gap-2 rounded-md p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white">{doc.title}</div>
                        <div className="text-[11px] text-slate-400">
                          v{doc.version} · {signed ? `Signed (${signed.contentHash.slice(0, 10)})` : 'Pending acceptance'}
                        </div>
                      </div>
                      {signed ? (
                        <button
                          type="button"
                          onClick={() => handleDownloadCertificate(signed)}
                          className="tactile-btn inline-flex items-center gap-1 rounded-sm px-2.5 py-1 text-[11px] text-emerald-300"
                        >
                          <Download className="h-3 w-3" />
                          Receipt
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={quickSigningSlug === slug}
                          onClick={() => void handleQuickSign(slug, 'account')}
                          className="tactile-btn-primary rounded-sm px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                        >
                          {quickSigningSlug === slug ? 'Signing...' : 'Accept & Sign'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PORTAL 2: ARTIST PORTAL */}
      {portalTab === 'artist' && (
        <div className="space-y-6">
          {/* Artist Portal Primary Workflow Switcher */}
          <div className="console-panel flex flex-wrap items-center justify-between gap-4 rounded-lg p-4">
            <div>
              <div className="text-xs font-medium text-blue-400">
                Polo Energy AI Radio Platform · Artist Onboarding &amp; Music Distribution
              </div>
              <div className="mt-0.5 text-sm text-slate-300">
                Step 1: Apply &amp; register your verified artist credentials. Step 2: Submit original or AI-assisted masters for global radio rotation.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 rounded-md bg-[#06080D] p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => setArtistSubTab('apply')}
                className={`inline-flex items-center gap-1.5 rounded-sm px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                  artistSubTab === 'apply'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                1. Apply &amp; Register as Artist
              </button>
              <button
                type="button"
                onClick={() => setArtistSubTab('submit')}
                className={`inline-flex items-center gap-1.5 rounded-sm px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                  artistSubTab === 'submit'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                2. Submit Music for Broadcast
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Column: Active Artist Workflow (Apply/Register OR Submit Music) */}
            {artistSubTab === 'apply' ? (
              <form
                onSubmit={handleApplyAndRegisterArtist}
                className="console-panel-double rounded-lg p-6 lg:col-span-7 space-y-5 h-fit"
              >
                <div className="border-b border-slate-800 pb-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-blue-400">
                    <UserPlus className="h-4 w-4" />
                    Official Artist Application &amp; Directory Registration
                  </div>
                  <h2 className="mt-1 font-display text-3xl font-bold text-white">
                    Apply &amp; Register as a Polo Energy Artist
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    Your application is saved in real time for administrator verification, publishes your public artist profile to the Global Artist Directory, and records your signed Artist Membership Agreement.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">
                      Stage / Artist Name *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={artName}
                      onChange={(e) => setArtName(e.target.value)}
                      placeholder="e.g. NOVA PULSE"
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">
                      Full Legal Name *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={artLegalName}
                      onChange={(e) => setArtLegalName(e.target.value)}
                      placeholder={data?.user?.displayName || 'Legal Name for Rights Records'}
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">
                      Primary Genres *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={200}
                      value={artGenres}
                      onChange={(e) => setArtGenres(e.target.value)}
                      placeholder="Electronic, Synth-Pop, AI Soul"
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">
                      City / Region *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={artRegion}
                      onChange={(e) => setArtRegion(e.target.value)}
                      placeholder="Atlanta, US / Global"
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">
                      Portfolio / Demo URL (Optional)
                    </label>
                    <input
                      type="url"
                      maxLength={300}
                      value={artPortfolioUrl}
                      onChange={(e) => setArtPortfolioUrl(e.target.value)}
                      placeholder="https://your-music-portfolio.com"
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">
                      Social Handle (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={artHandle}
                      onChange={(e) => setArtHandle(e.target.value)}
                      placeholder="@yourartist"
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    AI &amp; Studio Production Stack Disclosure *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={300}
                    value={artAiStack}
                    onChange={(e) => setArtAiStack(e.target.value)}
                    placeholder="e.g. Ableton Live + Self-Trained Vocal Model + Analog Mastering"
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    Upcoming Release Announcement (Optional)
                  </label>
                  <input
                    type="text"
                    value={artUpcoming}
                    onChange={(e) => setArtUpcoming(e.target.value)}
                    placeholder="e.g. Debut EP 'Solar Frequency' — Releasing Dec 2026"
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">
                    Artist Biography &amp; Sonic Direction * (min 10 chars)
                  </label>
                  <textarea
                    rows={4}
                    required
                    minLength={10}
                    maxLength={1500}
                    value={artBio}
                    onChange={(e) => setArtBio(e.target.value)}
                    placeholder="Describe your musical background, vocal/AI workflow, and what listeners can expect on Polo Energy AI Radio Platform..."
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="console-well rounded-md p-4 space-y-3 border-blue-500/40">
                  <label className="flex items-start gap-2.5 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={artAgreementSigned}
                      onChange={(e) => setArtAgreementSigned(e.target.checked)}
                      className="mt-0.5 accent-blue-500"
                    />
                    <span>
                      I agree to the{' '}
                      <strong>Polo Energy AI Radio Platform Artist Membership &amp; Directory Charter</strong>, confirming accurate AI disclosure, zero unauthorized vocal cloning, and 100% artist ownership of masters.
                    </span>
                  </label>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">
                      Electronic Legal Signature *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={artSignature}
                      onChange={(e) => setArtSignature(e.target.value)}
                      placeholder={artLegalName || data?.user?.displayName || 'Type Full Legal Name'}
                      className="rounded-md border border-slate-700 bg-[#06080D] w-full px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingArtist}
                    className="tactile-btn-primary rounded-md px-6 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {savingArtist
                      ? 'Submitting Artist Application...'
                      : 'Submit Artist Application & Register Profile'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setArtistSubTab('submit')}
                    className="tactile-btn rounded-md px-4 py-2.5 text-xs font-medium text-slate-200"
                  >
                    Already Registered? Submit Music
                  </button>
                </div>
              </form>
            ) : (
              /* Structured Music Submission Workflow */
              <div className="console-panel-double rounded-lg p-6 lg:col-span-7 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-blue-400">
                      <Upload className="h-4 w-4" />
                      Structured Radio Submission &amp; Rights Clearance
                    </div>
                    <h2 className="mt-1 font-display text-3xl font-bold text-white">
                      Submit Music for Global Broadcast
                    </h2>
                  </div>

                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => void handleAnalyzeTrack()}
                    className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold text-blue-300 whitespace-nowrap disabled:opacity-60"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {analyzing ? 'Analyzing...' : 'AI Channel Matcher'}
                  </button>
                </div>

            {aiAnalysisError && (
              <div className="rounded-md border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
                {aiAnalysisError}
              </div>
            )}

            {aiAnalysis && (
              <div className="console-well rounded-md p-4 space-y-2 text-xs border-blue-500/40">
                <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-blue-300">
                  <span>AI Programming Pre-Check · Tier: {aiAnalysis.rotationTier}</span>
                  <span>Energy: {aiAnalysis.energyLevel}</span>
                </div>
                <p className="text-slate-200">{aiAnalysis.transparentRationale}</p>
                <p className="text-slate-400">Compliance Note: {aiAnalysis.rightsReviewNote}</p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Track Title *</label>
                <input
                  type="text"
                  required
                  value={subTitle}
                  onChange={(e) => setSubTitle(e.target.value)}
                  placeholder="e.g. Electric Horizon"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Primary Artist Name *</label>
                <input
                  type="text"
                  required
                  value={subArtist}
                  onChange={(e) => setSubArtist(e.target.value)}
                  placeholder={data?.user?.displayName || 'Your artist name'}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Featured Artists</label>
                <input
                  type="text"
                  value={subFeatured}
                  onChange={(e) => setSubFeatured(e.target.value)}
                  placeholder="Optional collaborators"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Producer Credit</label>
                <input
                  type="text"
                  value={subProducer}
                  onChange={(e) => setSubProducer(e.target.value)}
                  placeholder="e.g. KODA 808"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Primary Genre *</label>
                <select
                  required
                  aria-label="Primary Genre"
                  value={subGenre}
                  onChange={(e) => setSubGenre(e.target.value)}
                  className="console-well h-9 w-full rounded-md px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                >
                  {genreDropdownOptions.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Subgenre &amp; Mood</label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Subgenre"
                    value={subSubgenre}
                    onChange={(e) => setSubSubgenre(e.target.value)}
                    className="console-well h-9 w-full min-w-0 rounded-md px-2.5 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">Subgenre (Optional)</option>
                    {genreDropdownOptions.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Mood"
                    value={subMood}
                    onChange={(e) => setSubMood(e.target.value)}
                    className="console-well h-9 w-full min-w-0 rounded-md px-2.5 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  >
                    {moodDropdownOptions.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Language &amp; Release Date</label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Language"
                    value={subLanguage}
                    onChange={(e) => setSubLanguage(e.target.value)}
                    className="console-well h-9 w-full min-w-0 rounded-md px-2.5 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  >
                    {languageDropdownOptions.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    aria-label="Release Date"
                    value={subReleaseDate}
                    onChange={(e) => setSubReleaseDate(e.target.value)}
                    className="console-well h-9 w-full min-w-0 cursor-pointer rounded-md px-2.5 py-2 text-xs text-white [color-scheme:dark] focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">BPM / Key / Duration</label>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={subBpm}
                    onChange={(e) => setSubBpm(Number(e.target.value))}
                    className="console-well h-9 w-full min-w-0 rounded-md px-2 py-2 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
                    aria-label="BPM"
                  >
                    {bpmDropdownOptions.map((bpmVal) => (
                      <option key={bpmVal} value={bpmVal}>
                        {bpmVal} BPM
                      </option>
                    ))}
                  </select>
                  <select
                    value={subKey}
                    onChange={(e) => setSubKey(e.target.value)}
                    className="console-well h-9 w-full min-w-0 rounded-md px-2 py-2 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
                    aria-label="Musical Key"
                  >
                    {keyDropdownOptions.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                  <select
                    value={subDuration}
                    onChange={(e) => setSubDuration(Number(e.target.value))}
                    className="console-well h-9 w-full min-w-0 rounded-md px-2 py-2 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
                    aria-label="Duration"
                  >
                    {durationDropdownOptions.map((sec) => (
                      <option key={sec} value={sec}>
                        {formatDurationOption(sec)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Target Primary Station</label>
                <select
                  aria-label="Target Primary Station"
                  value={subStationId}
                  onChange={(e) => setSubStationId(e.target.value)}
                  className="console-well h-9 w-full rounded-md px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Auto-Match by Genre</option>
                  {(data?.stations || []).map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.genre})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Desired Radio Channels *</label>
                <select
                  required
                  aria-label="Desired Radio Channels"
                  value={subChannels}
                  onChange={(e) => setSubChannels(e.target.value)}
                  className="console-well h-9 w-full rounded-md px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                >
                  {subChannels &&
                    subChannels !== 'All Polo Energy Radio Channels' &&
                    !stationNamesList.includes(subChannels) && (
                      <option value={subChannels}>{subChannels}</option>
                    )}
                  <option value="All Polo Energy Radio Channels">
                    All Polo Energy Radio Channels ({(data?.stations || []).length} Stations)
                  </option>
                  {(data?.stations || []).map((st) => (
                    <option key={st.id} value={st.name}>
                      {st.name} — {st.genre} ({st.category === 'main' ? 'Main' : 'Specialty'})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Real File Uploads (Audio Master & Cover Artwork) */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="console-well rounded-md p-3 space-y-1.5">
                <label className="block text-xs font-medium text-slate-200">
                  Audio Master (.mp3 / .wav — optional, max 8MB)
                </label>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) =>
                    handleFileToDataUrl(e.target.files?.[0], 8 * 1024 * 1024, (url, name) => {
                      setSubAudioData(url);
                      setSubAudioFileName(name);
                    })
                  }
                  className="block w-full text-[11px] text-slate-400 file:mr-2 file:rounded-sm file:border-0 file:bg-slate-800 file:px-2.5 file:py-1 file:text-xs file:text-white"
                />
                {subAudioFileName && (
                  <div className="text-[11px] text-emerald-400 truncate">Loaded: {subAudioFileName}</div>
                )}
              </div>

              <div className="console-well rounded-md p-3 space-y-1.5">
                <label className="block text-xs font-medium text-slate-200">
                  Cover Artwork (.jpg / .png — optional, max 2MB)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    handleFileToDataUrl(e.target.files?.[0], 2 * 1024 * 1024, (url) => {
                      setSubArtData(url);
                    })
                  }
                  className="block w-full text-[11px] text-slate-400 file:mr-2 file:rounded-sm file:border-0 file:bg-slate-800 file:px-2.5 file:py-1 file:text-xs file:text-white"
                />
                {subArtData && (
                  <div className="text-[11px] text-emerald-400">Artwork image attached</div>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">
                AI Tools & Production Stack Declaration
              </label>
              <input
                type="text"
                value={subAiTools}
                onChange={(e) => setSubAiTools(e.target.value)}
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Song Description</label>
                <textarea
                  rows={3}
                  value={subDesc}
                  onChange={(e) => setSubDesc(e.target.value)}
                  placeholder="Story behind the track, mastering notes, and radio appeal..."
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Lyrics (Optional)</label>
                <textarea
                  rows={3}
                  value={subLyrics}
                  onChange={(e) => setSubLyrics(e.target.value)}
                  placeholder="Paste lyrics for programming review..."
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 text-xs text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={subExplicit}
                  onChange={(e) => setSubExplicit(e.target.checked)}
                  className="accent-blue-500"
                />
                Explicit Lyrics
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={subInstrumental}
                  onChange={(e) => setSubInstrumental(e.target.checked)}
                  className="accent-blue-500"
                />
                Instrumental / Beat
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={subPremiere}
                  onChange={(e) => setSubPremiere(e.target.checked)}
                  className="accent-blue-500"
                />
                Request Scheduled World Premiere
              </label>
            </div>

            {/* Collaborator Royalty Split Sheet (Totals 100%) */}
            <div className="console-well rounded-md p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-white">
                    Collaborator Royalty & Credit Split Sheet
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Recorded permanently alongside your broadcast license contract.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      splitTotal === 100 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    Total: {splitTotal}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSplitRows((prev) => [
                        ...prev,
                        {
                          collaboratorName: subProducer || '',
                          collaboratorEmail: '',
                          role: 'Producer',
                          splitPercent: Math.max(0, 100 - splitTotal),
                        },
                      ])
                    }
                    className="tactile-btn inline-flex items-center gap-1 rounded-sm px-2.5 py-1 text-[11px] text-blue-300"
                  >
                    <Plus className="h-3 w-3" />
                    Add Split
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {splitRows.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={row.collaboratorName}
                      onChange={(e) =>
                        setSplitRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, collaboratorName: e.target.value } : r,
                          ),
                        )
                      }
                      placeholder={
                        idx === 0
                          ? subArtist || data?.user?.displayName || 'Primary Artist'
                          : 'Collaborator / Producer Name'
                      }
                      className="col-span-5 rounded-sm border border-slate-700 bg-[#06080D] px-2.5 py-1.5 text-xs text-white"
                    />
                    <select
                      value={row.role}
                      onChange={(e) =>
                        setSplitRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, role: e.target.value } : r)),
                        )
                      }
                      className="col-span-4 rounded-sm border border-slate-700 bg-[#06080D] px-2 py-1.5 text-xs text-slate-200"
                    >
                      <option>Primary Artist</option>
                      <option>Producer</option>
                      <option>Vocalist</option>
                      <option>Songwriter</option>
                      <option>Rights Holder</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={row.splitPercent}
                      onChange={(e) =>
                        setSplitRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, splitPercent: Number(e.target.value) } : r,
                          ),
                        )
                      }
                      className="col-span-2 rounded-sm border border-slate-700 bg-[#06080D] px-2 py-1.5 font-mono text-xs text-white text-right"
                      aria-label="Split percentage"
                    />
                    <div className="col-span-1 flex justify-end">
                      {splitRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSplitRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-slate-500 hover:text-rose-400"
                          aria-label="Remove split row"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Mandatory Rights & Content Protection Declarations */}
            <div className="console-well rounded-md p-4 space-y-2.5">
              <div className="text-xs font-semibold text-white">
                Mandatory Music Rights & Licensing Declarations
              </div>
              {[
                {
                  checked: rightsOwnership,
                  set: setRightsOwnership,
                  text: 'I declare full master & composition ownership or verified authorization to submit this track.',
                },
                {
                  checked: rightsDistribution,
                  set: setRightsDistribution,
                  text: 'I grant Polo Energy AI Radio Platform non-exclusive global digital broadcast & promotional streaming authorization.',
                },
                {
                  checked: rightsSampleCleared,
                  set: setRightsSampleCleared,
                  text: 'All third-party samples, stems, and vocal/likeness permissions are legally cleared.',
                },
                {
                  checked: rightsAiLicensed,
                  set: setRightsAiLicensed,
                  text: 'All AI music/vocal synthesis tools used carry valid commercial broadcast licensing.',
                },
              ].map((item, idx) => (
                <label
                  key={idx}
                  className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => item.set(e.target.checked)}
                    className="mt-0.5 accent-blue-500"
                  />
                  <span>{item.text}</span>
                </label>
              ))}
            </div>

            {/* Binding Artist Music Upload & Global Radio Broadcast License Contract */}
            <div className="console-well rounded-md p-4 space-y-3 border-blue-500/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-300">
                  <FileSignature className="h-4 w-4" />
                  Artist Music Upload & Global Radio Broadcast License Contract (v
                  {uploadContractDoc?.version || '2026.2'})
                </div>
                <button
                  type="button"
                  onClick={() => setShowFullUploadContract((v) => !v)}
                  className="text-xs font-medium text-blue-400 hover:text-blue-300"
                >
                  {showFullUploadContract ? 'Hide Full Contract' : 'Read Full Contract Terms'}
                </button>
              </div>

              {showFullUploadContract && uploadContractDoc && (
                <div className="max-h-56 overflow-y-auto rounded-sm bg-[#05070C] p-3 border border-slate-800">
                  <pre className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-slate-300">
                    {uploadContractDoc.fullText}
                  </pre>
                </div>
              )}

              <label className="flex items-start gap-2.5 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={contractAccepted}
                  onChange={(e) => setContractAccepted(e.target.checked)}
                  className="mt-0.5 accent-blue-500"
                />
                <span>
                  I have read and agree to the{' '}
                  <strong>Artist Music Upload & Global Radio Broadcast License Agreement</strong>{' '}
                  (retaining 100% master ownership, granting non-exclusive global streaming rights, and warranting full AI/sample clearance).
                </span>
              </label>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">
                  Electronic Legal Signature (Type Full Legal Name) *
                </label>
                <input
                  type="text"
                  required
                  value={legalSignature}
                  onChange={(e) => setLegalSignature(e.target.value)}
                  placeholder={data?.user?.displayName || 'Full Legal Name'}
                  className="rounded-md border border-slate-700 bg-[#06080D] w-full px-3 py-2 text-xs text-white"
                />
                <div className="text-[11px] text-slate-500">
                  Upon submission, Polo Energy AI Radio Platform generates a tamper-evident SHA-256 execution certificate linked to this track and split sheet.
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={submittingTrack || !subTitle.trim()}
                onClick={() => void handleSubmitTrack('submitted')}
                className="tactile-btn-primary rounded-md px-6 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {submittingTrack ? 'Signing & Submitting...' : 'Sign Contract & Submit for Radio Review'}
              </button>
              <button
                type="button"
                disabled={submittingTrack || !subTitle.trim()}
                onClick={() => void handleSubmitTrack('draft')}
                className="tactile-btn rounded-md px-5 py-2.5 text-xs font-semibold text-slate-200 disabled:opacity-50"
              >
                Save as Draft
              </button>
            </div>
              </div>
            )}

            {/* Right Column: Live Artist Applications, Music Submissions & Certificates */}
            <div className="space-y-6 lg:col-span-5">
              {/* Real-time Firestore Artist Applications */}
              <div className="console-panel rounded-lg p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4 text-blue-400" />
                    <h3 className="font-display text-2xl font-bold text-white">
                      Your Artist Applications ({artistApps.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setArtistSubTab('apply')}
                    className="text-xs font-medium text-blue-400 hover:text-blue-300"
                  >
                    + New Application
                  </button>
                </div>
                <div className="mt-3 space-y-2.5">
                  {artistApps.map((app) => (
                    <div key={app.id} className="console-well rounded-md p-3.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{app.stageName}</span>
                        <span
                          className={`font-mono capitalize ${
                            app.status === 'approved'
                              ? 'text-emerald-400'
                              : app.status === 'rejected'
                                ? 'text-rose-400'
                                : 'text-blue-400'
                          }`}
                        >
                          {app.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="text-slate-400">
                        {app.primaryGenres} · {app.region}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        Signed: {app.legalSignature} · {app.aiToolsStack}
                      </div>
                      {app.reviewerNotes && (
                        <div className="text-[11px] text-slate-300">
                          Review Note: {app.reviewerNotes}
                        </div>
                      )}
                    </div>
                  ))}
                  {artistApps.length === 0 && (
                    <p className="text-xs text-slate-500">
                      Complete Step 1 to submit your official Polo Energy AI Radio Platform artist application and publish your directory profile.
                    </p>
                  )}
                </div>
              </div>

              {/* Real-time Firestore + Broadcast Track Submissions */}
              <div className="console-panel rounded-lg p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Disc3 className="h-4 w-4 text-blue-400" />
                    <h3 className="font-display text-2xl font-bold text-white">
                      Your Music Submissions ({Math.max(firestoreSubmissions.length, mySubmissions.length)})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setArtistSubTab('submit')}
                    className="text-xs font-medium text-blue-400 hover:text-blue-300"
                  >
                    + Submit Track
                  </button>
                </div>
                <div className="mt-3 space-y-2.5">
                  {firestoreSubmissions.map((sub) => (
                    <div key={sub.id} className="console-well rounded-md p-3.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{sub.title}</span>
                        <span className="font-mono capitalize text-blue-400">
                          {sub.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="text-slate-400">
                        {sub.artistName} · {sub.genre} · {sub.bpm} BPM · {sub.musicalKey}
                      </div>
                      <div className="font-mono text-[10px] text-emerald-400/90 truncate">
                        Contract SHA: {sub.contractHash.slice(0, 16)}…
                      </div>
                      {sub.reviewNotes && (
                        <div className="text-[11px] text-slate-300">
                          Reviewer Note: {sub.reviewNotes}
                        </div>
                      )}
                    </div>
                  ))}
                  {firestoreSubmissions.length === 0 &&
                    mySubmissions.map((tr) => (
                      <div key={tr.id} className="console-well rounded-md p-3.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white">{tr.title}</span>
                          <span className="font-mono capitalize text-blue-400">
                            {tr.submissionStatus.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-slate-400">
                          {tr.genre} · {tr.playsCount.toLocaleString()} plays ·{' '}
                          {tr.favoritesCount.toLocaleString()} saves
                        </div>
                        {tr.reviewNotes && (
                          <div className="text-[11px] text-slate-300">
                            Reviewer Note: {tr.reviewNotes}
                          </div>
                        )}
                      </div>
                    ))}
                  {firestoreSubmissions.length === 0 && mySubmissions.length === 0 && (
                    <p className="text-xs text-slate-500">
                      Tracks you submit appear here in real time with review status, SHA-256 contract verification, and airplay performance.
                    </p>
                  )}
                </div>
              </div>

              {/* Executed Contracts & SHA-256 Certificates */}
              <div className="console-panel rounded-lg p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <FileSignature className="h-4 w-4 text-emerald-400" />
                  <h3 className="font-display text-2xl font-bold text-white">
                    Executed Contracts &amp; Certificates ({data?.signedAgreements?.length || 0})
                  </h3>
                </div>
                {(data?.signedAgreements || []).length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Every music upload license and artist membership agreement you sign generates a downloadable SHA-256 certificate here.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {(data?.signedAgreements || []).map((sa) => (
                      <div
                        key={sa.id}
                        className="console-well flex flex-wrap items-center justify-between gap-2 rounded-md p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-white">
                            {sa.documentSlug.replace(/-/g, ' ')} (v{sa.documentVersion})
                          </div>
                          <div className="font-mono text-[10px] text-slate-400">
                            Signed: {sa.signatureText} · SHA {sa.contentHash.slice(0, 12)}
                          </div>
                          {sa.royaltySplitSummary && (
                            <div className="truncate text-[11px] text-slate-400">
                              {sa.royaltySplitSummary}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadCertificate(sa)}
                          className="tactile-btn inline-flex items-center gap-1 rounded-sm px-2.5 py-1 text-[11px] text-blue-300 shrink-0"
                        >
                          <Download className="h-3 w-3" />
                          Certificate
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PORTAL 3: PRODUCER PORTAL */}
      {portalTab === 'producer' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleCreateProducer}
            className="console-panel-double rounded-lg p-6 lg:col-span-6 space-y-4"
          >
            <div>
              <div className="text-xs font-medium text-violet-400">
                Polo Energy Producer Network · Credits &amp; Beat Licensing
              </div>
              <h2 className="mt-1 font-display text-3xl font-bold text-white">
                Publish Producer Portfolio
              </h2>
            </div>

            <input
              type="text"
              required
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="Producer / Studio Moniker"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              required
              value={prodSpecialties}
              onChange={(e) => setProdSpecialties(e.target.value)}
              placeholder="Specialties (e.g. Afrobeats, Trap 808s, Analog Mastering)"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={prodDaw}
                onChange={(e) => setProdDaw(e.target.value)}
                placeholder="DAW / Hardware / AI Tools"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                required
                value={prodRegion}
                onChange={(e) => setProdRegion(e.target.value)}
                placeholder="Location"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
            </div>
            <textarea
              rows={4}
              required
              value={prodBio}
              onChange={(e) => setProdBio(e.target.value)}
              placeholder="Describe your signature sound, mixing approach, and artist credits..."
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={prodOpen}
                onChange={(e) => setProdOpen(e.target.checked)}
                className="accent-violet-500"
              />
              Accepting new artist collaboration inquiries
            </label>
            <button
              type="submit"
              disabled={savingProducer}
              className="tactile-btn-primary w-full rounded-md py-2.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {savingProducer ? 'Publishing Portfolio...' : 'Publish Producer Portfolio'}
            </button>
          </form>

          <div className="space-y-6 lg:col-span-6">
            <div className="console-panel rounded-lg p-6 space-y-3">
              <h3 className="font-display text-2xl font-bold text-white">
                Submit Instrumentals to Producer Showcase
              </h3>
              <p className="text-xs leading-relaxed text-slate-400">
                Use the structured track uploader with the <strong>Instrumental / Beat</strong> box checked and target <strong>Producer Showcase</strong> to pitch your beats directly into 24/7 global producer airplay.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubInstrumental(true);
                  setSubChannels('Producer Showcase, AI Instrumental Radio');
                  setArtistSubTab('submit');
                  setPortalTab('artist');
                }}
                className="tactile-btn inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold text-white"
              >
                <Upload className="h-3.5 w-3.5 text-violet-400" />
                Upload Instrumental Master
              </button>
            </div>

            <div className="console-panel rounded-lg p-6 space-y-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <h3 className="font-display text-2xl font-bold text-white">
                  Sent Collaboration Inquiries ({data?.collabRequests.length || 0})
                </h3>
              </div>
              {(data?.collabRequests || []).length === 0 ? (
                <p className="text-xs text-slate-500">
                  Your active producer collaboration threads and beat lease inquiries appear here.
                </p>
              ) : (
                <div className="space-y-2">
                  {data?.collabRequests.map((req) => (
                    <div key={req.id} className="console-well rounded-md p-3 text-xs">
                      <div className="flex items-center justify-between font-semibold text-white">
                        <span>{req.projectTitle}</span>
                        <span className="font-mono capitalize text-violet-400">{req.status}</span>
                      </div>
                      <p className="mt-1 text-slate-400">{req.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Producer Collaboration Contract Card */}
            <div className="console-panel rounded-lg p-6 space-y-3">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-violet-400" />
                <h3 className="font-display text-2xl font-bold text-white">
                  Producer Collaboration Agreement
                </h3>
              </div>
              {(() => {
                const prodSigned = (data?.signedAgreements || []).find(
                  (s) => s.documentSlug === 'producer-collaboration-agreement',
                );
                return prodSigned ? (
                  <div className="console-well flex flex-wrap items-center justify-between gap-2 rounded-md p-3 text-xs">
                    <div>
                      <div className="font-semibold text-emerald-300">
                        Executed by {prodSigned.signatureText}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400">
                        v{prodSigned.documentVersion} · SHA {prodSigned.contentHash.slice(0, 14)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadCertificate(prodSigned)}
                      className="tactile-btn inline-flex items-center gap-1 rounded-sm px-3 py-1.5 text-[11px] text-blue-300"
                    >
                      <Download className="h-3 w-3" />
                      Download Certificate
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-xs text-slate-400">
                      Execute the Polo Energy AI Radio Platform Producer Portfolio, Beat Showcase &amp; Collaboration Agreement to verify your master-split protection and Producer Showcase eligibility.
                    </p>
                    <button
                      type="button"
                      disabled={quickSigningSlug === 'producer-collaboration-agreement'}
                      onClick={() =>
                        void handleQuickSign('producer-collaboration-agreement', 'producer_portfolio')
                      }
                      className="tactile-btn-primary rounded-md px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {quickSigningSlug === 'producer-collaboration-agreement'
                        ? 'Recording Signature...'
                        : 'Sign Producer Collaboration Agreement'}
                    </button>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* PORTAL 4: ADMINISTRATOR CONTROL CENTER */}
      {portalTab === 'admin' && isAdmin && <AdminControlCenter />}
    </div>
  );
};
