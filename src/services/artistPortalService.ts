// Artist portal records served by this app's Express + PostgreSQL API.
// Lists refresh by polling (15s); ownership and admin rules are enforced
// server-side, never trusted from the client.
import { getSessionToken, sessionAuthHeaders } from '../lib/session';

export interface ArtistApplicationRecord {
  id: string;
  uid: string;
  stageName: string;
  legalName: string;
  primaryGenres: string;
  region: string;
  bio: string;
  aiToolsStack: string;
  portfolioUrl?: string;
  socialHandle?: string;
  membershipAgreementSigned: boolean;
  legalSignature: string;
  status: 'pending_review' | 'approved' | 'rejected';
  reviewerNotes?: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ArtistApplicationInput {
  stageName: string;
  legalName: string;
  primaryGenres: string;
  region: string;
  bio: string;
  aiToolsStack: string;
  portfolioUrl?: string;
  socialHandle?: string;
  upcomingRelease?: string;
  membershipAgreementSigned: boolean;
  legalSignature: string;
}

export interface MusicSubmissionRecord {
  id: string;
  uid: string;
  title: string;
  artistName: string;
  producerName?: string;
  genre: string;
  mood: string;
  bpm: number;
  musicalKey: string;
  desiredChannels: string;
  releaseDate: string;
  aiToolsUsed?: string;
  description?: string;
  explicit: boolean;
  isInstrumental: boolean;
  isPremiere: boolean;
  rightsOwnership: boolean;
  rightsDistribution: boolean;
  rightsSampleCleared: boolean;
  rightsAiLicensed: boolean;
  contractAccepted: boolean;
  legalSignature: string;
  royaltySplitSummary: string;
  contractHash: string;
  status: 'draft' | 'submitted' | 'under_review' | 'approved' | 'broadcasting' | 'rejected' | 'archived';
  reviewNotes?: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface RoyaltySplitEntry {
  collaboratorName: string;
  collaboratorEmail?: string;
  role: string;
  splitPercent: number;
}

export interface MusicSubmissionInput {
  title: string;
  artistName: string;
  featuredArtists?: string;
  producerName?: string;
  stationId: number | null;
  desiredChannels: string;
  genre: string;
  subgenre?: string;
  mood: string;
  language: string;
  releaseDate: string;
  durationSec: number;
  bpm: number;
  musicalKey: string;
  explicit: boolean;
  isInstrumental: boolean;
  isPremiere: boolean;
  audioUrl: string | null;
  artworkUrl: string | null;
  description?: string;
  lyrics?: string;
  aiToolsUsed?: string;
  rightsOwnership: true;
  rightsDistribution: true;
  rightsSampleCleared: true;
  rightsAiLicensed: true;
  contractAccepted: true;
  legalSignature: string;
  royaltySplits: RoyaltySplitEntry[];
  submissionStatus: 'draft' | 'submitted';
}

type ApiFetchFn = <T>(url: string, options?: RequestInit) => Promise<T>;

function clampString(value: string, max: number): string {
  return value.trim().slice(0, max);
}

async function computeSha256Hex(input: string): Promise<string> {
  const hashBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...sessionAuthHeaders(),
      ...(options?.headers || {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
  return data;
}

/** Poll an owner/admin-scoped endpoint; returns an unsubscribe function. */
function poll<T>(load: () => Promise<T>, onData: (items: T) => void): () => void {
  let stopped = false;
  const run = async () => {
    try {
      const items = await load();
      if (!stopped) onData(items);
    } catch (err) {
      console.error('Artist portal refresh failed:', err);
    }
  };
  void run();
  const timer = window.setInterval(() => void run(), 15000);
  return () => {
    stopped = true;
    window.clearInterval(timer);
  };
}

/**
 * Artist onboarding: saves the application to PostgreSQL via the API,
 * publishes the public artist directory profile, and executes the
 * Artist Membership Agreement.
 */
export async function applyAndRegisterArtist(
  input: ArtistApplicationInput,
  apiFetch: ApiFetchFn,
): Promise<{ applicationId: string }> {
  if (!getSessionToken()) throw new Error('Sign in before applying as an artist.');

  const stageName = clampString(input.stageName, 100);
  const legalName = clampString(input.legalName, 120);
  const primaryGenres = clampString(input.primaryGenres, 200);
  const region = clampString(input.region, 100);
  const bio = clampString(input.bio, 1500);
  const aiToolsStack = clampString(input.aiToolsStack, 300);
  const legalSignature = clampString(input.legalSignature, 120);
  const portfolioUrl = input.portfolioUrl ? clampString(input.portfolioUrl, 300) : '';
  const socialHandle = input.socialHandle ? clampString(input.socialHandle, 120) : '';

  if (stageName.length < 2 || legalName.length < 2) {
    throw new Error('Enter both your stage name and full legal name.');
  }
  if (bio.length < 10) throw new Error('Artist biography must be at least 10 characters.');
  if (!input.membershipAgreementSigned || legalSignature.length < 2) {
    throw new Error('Accept the Artist Membership Agreement and enter your full legal signature.');
  }

  const { application } = await apiJson<{ application: ArtistApplicationRecord }>(
    '/api/artist-applications',
    {
      method: 'POST',
      body: JSON.stringify({
        stageName,
        legalName,
        primaryGenres,
        region,
        bio,
        aiToolsStack,
        membershipAgreementSigned: true,
        legalSignature,
        ...(portfolioUrl ? { portfolioUrl } : {}),
        ...(socialHandle ? { socialHandle } : {}),
      }),
    },
  );

  await apiFetch('/api/artists', {
    method: 'POST',
    body: JSON.stringify({
      name: stageName,
      genres: primaryGenres,
      region,
      bio,
      upcomingRelease: input.upcomingRelease?.trim() || undefined,
      socialHandle: socialHandle || undefined,
    }),
  });

  await apiFetch('/api/legal/sign', {
    method: 'POST',
    body: JSON.stringify({
      documentSlug: 'artist-membership-agreement',
      signatureText: legalSignature,
      agreementScope: 'account',
      aiDisclosureAttestation: aiToolsStack,
    }),
  });

  return { applicationId: application.id };
}

/**
 * Music submission: registers the track, split sheet, and signed broadcast
 * license on the server (/api/tracks), then saves the submission record
 * to PostgreSQL for tracking.
 */
export async function submitMusicTrack(
  input: MusicSubmissionInput,
  apiFetch: ApiFetchFn,
): Promise<{ submissionId: string; contractHash: string }> {
  if (!getSessionToken()) throw new Error('Sign in before submitting music.');

  const totalPct = input.royaltySplits.reduce((acc, s) => acc + Number(s.splitPercent || 0), 0);
  if (totalPct !== 100) {
    throw new Error(`Collaborator royalty splits must total exactly 100% (currently ${totalPct}%).`);
  }

  const title = clampString(input.title, 120);
  const artistName = clampString(input.artistName, 100);
  const genre = clampString(input.genre, 80);
  const mood = clampString(input.mood, 60);
  const desiredChannels = clampString(input.desiredChannels, 260);
  const releaseDate = clampString(input.releaseDate, 30);
  const musicalKey = clampString(input.musicalKey || 'Cm', 12);
  const legalSignature = clampString(input.legalSignature, 120);
  const bpm = Math.max(40, Math.min(240, Math.round(Number(input.bpm) || 120)));

  if (title.length < 2 || artistName.length < 2 || legalSignature.length < 2) {
    throw new Error('Enter track title, artist name, and electronic legal signature.');
  }

  const apiRes = await apiFetch<{
    track: { id: number };
    signedAgreement?: { contentHash?: string } | null;
  }>('/api/tracks', {
    method: 'POST',
    body: JSON.stringify({
      ...input,
      title,
      artistName,
      genre,
      mood,
      bpm,
      musicalKey,
      desiredChannels,
      releaseDate,
      legalSignature,
    }),
  });

  const royaltySplitSummary = clampString(
    input.royaltySplits.map((s) => `${s.collaboratorName} (${s.role}): ${s.splitPercent}%`).join(' | '),
    500,
  );
  // Prefer the server's signed-agreement hash; if the contract template
  // was not seeded, fall back to a client SHA-256 of the signing details
  // (same behavior as before the migration).
  const contractHash = clampString(
    apiRes.signedAgreement?.contentHash ||
      (await computeSha256Hex(`${apiRes.track.id}:${title}:${legalSignature}:${Date.now()}`)),
    128,
  );

  const { submission } = await apiJson<{ submission: MusicSubmissionRecord }>(
    '/api/music-submissions',
    {
      method: 'POST',
      body: JSON.stringify({
        title,
        artistName,
        genre,
        mood,
        bpm,
        musicalKey,
        desiredChannels,
        releaseDate,
        explicit: Boolean(input.explicit),
        isInstrumental: Boolean(input.isInstrumental),
        isPremiere: Boolean(input.isPremiere),
        rightsOwnership: true,
        rightsDistribution: true,
        rightsSampleCleared: true,
        rightsAiLicensed: true,
        contractAccepted: true,
        legalSignature,
        royaltySplitSummary,
        contractHash,
        status: input.submissionStatus,
        ...(input.producerName?.trim()
          ? { producerName: clampString(input.producerName, 100) }
          : {}),
        ...(input.aiToolsUsed?.trim()
          ? { aiToolsUsed: clampString(input.aiToolsUsed, 300) }
          : {}),
        ...(input.description?.trim()
          ? { description: clampString(input.description, 1500) }
          : {}),
      }),
    },
  );

  return { submissionId: submission.id, contractHash };
}

export function subscribeToMyArtistApplications(
  _uid: string,
  onData: (items: ArtistApplicationRecord[]) => void,
): () => void {
  return poll(
    async () =>
      (await apiJson<{ applications: ArtistApplicationRecord[] }>('/api/artist-applications/mine'))
        .applications,
    onData,
  );
}

export function subscribeToMyMusicSubmissions(
  _uid: string,
  onData: (items: MusicSubmissionRecord[]) => void,
): () => void {
  return poll(
    async () =>
      (await apiJson<{ submissions: MusicSubmissionRecord[] }>('/api/music-submissions/mine'))
        .submissions,
    onData,
  );
}

export function subscribeToAllArtistApplications(
  onData: (items: ArtistApplicationRecord[]) => void,
): () => void {
  return poll(
    async () =>
      (await apiJson<{ applications: ArtistApplicationRecord[] }>('/api/admin/artist-applications'))
        .applications,
    onData,
  );
}

export async function reviewArtistApplication(
  applicationId: string,
  status: 'approved' | 'rejected',
  reviewerNotes: string,
): Promise<void> {
  await apiJson(`/api/admin/artist-applications/${encodeURIComponent(applicationId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reviewerNotes: clampString(reviewerNotes, 600) }),
  });
}
