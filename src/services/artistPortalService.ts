import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';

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
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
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
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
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

function generateSafeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now()}_${rand}`;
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

/**
 * Syncs authenticated Google user profile to Firestore with PII isolated under /users/{uid}/private/info.
 */
export async function syncUserProfileToFirestore(user: User): Promise<void> {
  if (!user.emailVerified) return;

  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');

  try {
    const snap = await getDoc(userRef);
    const safeName = clampString(
      user.displayName || user.email?.split('@')[0] || 'Polo Energy Member',
      100,
    );
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: safeName,
        role: 'listener',
        bio: '',
        location: 'Global',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName: safeName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }

  if (user.email) {
    try {
      const privSnap = await getDoc(privateRef);
      if (!privSnap.exists()) {
        await setDoc(privateRef, {
          uid: user.uid,
          email: clampString(user.email, 160),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(privateRef, {
          email: clampString(user.email, 160),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/private/info`);
    }
  }
}

/**
 * Primary Artist Onboarding Method:
 * 1. Validates payload against firebase-blueprint.json bounds.
 * 2. Persists a real-time Artist Application & Registration document in Firestore (/artistApplications/{id}).
 * 3. Executes the Artist Membership Agreement and publishes the public Artist Directory profile.
 */
export async function applyAndRegisterArtist(
  input: ArtistApplicationInput,
  apiFetch: ApiFetchFn,
): Promise<{ applicationId: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Sign in with Google before applying as an artist.');
  }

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

  const applicationId = generateSafeDocId('artist_app');
  const docPath = `artistApplications/${applicationId}`;

  const firestorePayload: Record<string, unknown> = {
    uid: currentUser.uid,
    stageName,
    legalName,
    primaryGenres,
    region,
    bio,
    aiToolsStack,
    membershipAgreementSigned: true,
    legalSignature,
    status: 'pending_review',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (portfolioUrl) firestorePayload.portfolioUrl = portfolioUrl;
  if (socialHandle) firestorePayload.socialHandle = socialHandle;

  try {
    await setDoc(doc(db, 'artistApplications', applicationId), firestorePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }

  // Publish public artist directory profile & execute membership contract on the broadcast server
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

  return { applicationId };
}

/**
 * Primary Artist Music Submission Method:
 * 1. Validates track metadata, 100% royalty splits, rights clearances, and e-signature against blueprint bounds.
 * 2. Registers track, split sheet, and SHA-256 Broadcast License Certificate on the broadcast server (/api/tracks).
 * 3. Persists a real-time Firestore MusicSubmission record (/musicSubmissions/{id}) for instant tracking across devices.
 */
export async function submitMusicTrack(
  input: MusicSubmissionInput,
  apiFetch: ApiFetchFn,
): Promise<{ submissionId: string; contractHash: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Sign in with Google before submitting music.');
  }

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

  // 1. Register track + SHA-256 executed contract in broadcast catalog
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

  const contractHash = clampString(
    apiRes.signedAgreement?.contentHash ||
      (await computeSha256Hex(`${currentUser.uid}:${title}:${legalSignature}:${Date.now()}`)),
    128,
  );

  // 2. Persist real-time Firestore Music Submission record
  const submissionId = generateSafeDocId('music_sub');
  const docPath = `musicSubmissions/${submissionId}`;

  const firestorePayload: Record<string, unknown> = {
    uid: currentUser.uid,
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
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.producerName?.trim()) {
    firestorePayload.producerName = clampString(input.producerName, 100);
  }
  if (input.aiToolsUsed?.trim()) {
    firestorePayload.aiToolsUsed = clampString(input.aiToolsUsed, 300);
  }
  if (input.description?.trim()) {
    firestorePayload.description = clampString(input.description, 1500);
  }

  try {
    await setDoc(doc(db, 'musicSubmissions', submissionId), firestorePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }

  return { submissionId, contractHash };
}

/**
 * Real-time Firestore subscription to the signed-in artist's applications.
 */
export function subscribeToMyArtistApplications(
  uid: string,
  onData: (items: ArtistApplicationRecord[]) => void,
): Unsubscribe {
  const path = 'artistApplications';
  const q = query(collection(db, path), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ArtistApplicationRecord, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

/**
 * Real-time Firestore subscription to the signed-in artist's music submissions.
 */
export function subscribeToMyMusicSubmissions(
  uid: string,
  onData: (items: MusicSubmissionRecord[]) => void,
): Unsubscribe {
  const path = 'musicSubmissions';
  const q = query(collection(db, path), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<MusicSubmissionRecord, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

/**
 * Admin-only real-time subscription to all incoming artist applications.
 */
export function subscribeToAllArtistApplications(
  onData: (items: ArtistApplicationRecord[]) => void,
): Unsubscribe {
  const path = 'artistApplications';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const rows = snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ArtistApplicationRecord, 'id'>) }))
        .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

/**
 * Admin method to approve or reject an artist application in Firestore.
 */
export async function reviewArtistApplication(
  applicationId: string,
  status: 'approved' | 'rejected',
  reviewerNotes: string,
): Promise<void> {
  const path = `artistApplications/${applicationId}`;
  try {
    await updateDoc(doc(db, 'artistApplications', applicationId), {
      status,
      reviewerNotes: clampString(reviewerNotes, 600),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
