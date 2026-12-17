export interface ArtistApplicationRecord {
  id: number;
  uid: string;
  stageName: string;
  legalName: string;
  primaryGenres: string;
  region: string;
  bio: string;
  aiToolsStack: string;
  portfolioUrl?: string | null;
  socialHandle?: string | null;
  membershipAgreementSigned: boolean;
  legalSignature: string;
  status: 'pending_review' | 'approved' | 'rejected';
  reviewerNotes?: string | null;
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
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const hashBuf = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `pe_${Date.now().toString(16)}`;
}

export async function applyAndRegisterArtist(
  input: ArtistApplicationInput,
  apiFetch: ApiFetchFn,
): Promise<{ applicationId: string }> {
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
  if (bio.length < 10) {
    throw new Error('Artist biography must be at least 10 characters.');
  }
  if (!input.membershipAgreementSigned || legalSignature.length < 2) {
    throw new Error('Accept the Artist Membership Agreement and enter your full legal signature.');
  }

  const appRes = await apiFetch<{ application: ArtistApplicationRecord }>('/api/artist-applications', {
    method: 'POST',
    body: JSON.stringify({
      stageName,
      legalName,
      primaryGenres,
      region,
      bio,
      aiToolsStack,
      portfolioUrl: portfolioUrl || undefined,
      socialHandle: socialHandle || undefined,
      membershipAgreementSigned: true,
      legalSignature,
    }),
  });

  // Publish public artist directory profile & execute membership contract in PostgreSQL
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

  return { applicationId: String(appRes.application.id) };
}

export async function submitMusicTrack(
  input: MusicSubmissionInput,
  apiFetch: ApiFetchFn,
): Promise<{ submissionId: string; contractHash: string }> {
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

  const contractHash = clampString(
    apiRes.signedAgreement?.contentHash ||
      (await computeSha256Hex(`${title}:${artistName}:${legalSignature}:${Date.now()}`)),
    128,
  );

  return {
    submissionId: `track_${apiRes.track.id}`,
    contractHash,
  };
}

export async function fetchMyArtistApplications(
  apiFetch: ApiFetchFn,
): Promise<ArtistApplicationRecord[]> {
  const res = await apiFetch<{ applications: ArtistApplicationRecord[] }>(
    '/api/artist-applications/mine',
  );
  return res.applications || [];
}

export async function fetchAllArtistApplications(
  apiFetch: ApiFetchFn,
): Promise<ArtistApplicationRecord[]> {
  const res = await apiFetch<{ applications: ArtistApplicationRecord[] }>(
    '/api/admin/artist-applications',
  );
  return res.applications || [];
}

export async function reviewArtistApplication(
  applicationId: number | string,
  status: 'approved' | 'rejected',
  reviewerNotes: string,
  apiFetch: ApiFetchFn,
): Promise<ArtistApplicationRecord> {
  const res = await apiFetch<{ application: ArtistApplicationRecord }>(
    `/api/admin/artist-applications/${applicationId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        reviewerNotes: clampString(reviewerNotes, 600),
      }),
    },
  );
  return res.application;
}
