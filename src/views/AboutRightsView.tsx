import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSignature,
  FileText,
  Globe,
  Radio,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { LegalDocument, NavSection, SignedAgreement } from '../types/radio';
import { useAuth } from '../context/AuthContext';
import { useGmail } from '../context/GmailContext';
import { useRadio } from '../context/RadioContext';
import { POLO_ENERGY_EMAIL } from '../services/gmailService';
import { DEFAULT_SITE_CMS_CONFIG } from '../lib/siteCmsDefaults';

interface AboutRightsViewProps {
  onNavigate: (section: NavSection, subTab?: string) => void;
}

const AUDIENCE_FILTERS = [
  { id: 'all', label: 'All Contracts (9)' },
  { id: 'artists', label: 'Artists & Uploads' },
  { id: 'producers', label: 'Producers' },
  { id: 'listeners', label: 'Listeners & Privacy' },
  { id: 'platform', label: 'DMCA, AI & Sponsorships' },
] as const;

function matchesAudienceFilter(doc: LegalDocument, filter: string): boolean {
  if (filter === 'all') return true;
  if (filter === 'artists') {
    return doc.category === 'artist_upload' || doc.category === 'artist_platform' || doc.category === 'awards_rules';
  }
  if (filter === 'producers') {
    return doc.category === 'producer_collab' || doc.category === 'artist_upload';
  }
  if (filter === 'listeners') {
    return doc.category === 'listener_terms' || doc.category === 'privacy_data';
  }
  if (filter === 'platform') {
    return (
      doc.category === 'dmca_rights' ||
      doc.category === 'ai_disclosure' ||
      doc.category === 'promotion_sponsorship' ||
      doc.category === 'awards_rules'
    );
  }
  return true;
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const AboutRightsView: React.FC<AboutRightsViewProps> = ({ onNavigate }) => {
  const { firebaseUser, signInWithGoogle } = useAuth();
  const { queueFormEmailToPoloEnergy } = useGmail();
  const { data, apiFetch, refreshData, showToast } = useRadio();

  const [audienceFilter, setAudienceFilter] = useState<string>('all');
  const [selectedSlug, setSelectedSlug] = useState<string>('artist-music-upload-contract');
  const [signatureInput, setSignatureInput] = useState('');
  const [signing, setSigning] = useState(false);

  // DMCA / Copyright Dispute state
  const [disputeTrackId, setDisputeTrackId] = useState<string>('');
  const [disputeTrackTitle, setDisputeTrackTitle] = useState('');
  const [claimantName, setClaimantName] = useState('');
  const [claimantEmail, setClaimantEmail] = useState('');
  const [disputeType, setDisputeType] = useState<
    'copyright_infringement' | 'unauthorized_sample' | 'vocal_likeness' | 'ai_license_violation' | 'ownership_dispute'
  >('copyright_infringement');
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [submittingDispute, setSubmittingDispute] = useState(false);
  const [disputeSubmitted, setDisputeSubmitted] = useState(false);

  // Network Contact Inquiry state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactTopic, setContactTopic] = useState('Partnerships & Syndication');
  const [contactMessage, setContactMessage] = useState('');
  const [submittingInquiry, setSubmittingInquiry] = useState(false);
  const [sent, setSent] = useState(false);

  const legalDocs = useMemo(() => data?.legalDocuments || [], [data]);
  const signedAgreements = useMemo(() => data?.signedAgreements || [], [data]);

  const filteredDocs = useMemo(
    () => legalDocs.filter((d) => matchesAudienceFilter(d, audienceFilter)),
    [legalDocs, audienceFilter],
  );

  const activeDoc = useMemo(() => {
    return (
      filteredDocs.find((d) => d.slug === selectedSlug) ||
      legalDocs.find((d) => d.slug === selectedSlug) ||
      filteredDocs[0] ||
      legalDocs[0] ||
      null
    );
  }, [filteredDocs, legalDocs, selectedSlug]);

  const activeDocSignedRecord: SignedAgreement | undefined = useMemo(() => {
    if (!activeDoc) return undefined;
    return signedAgreements.find((sa) => sa.documentSlug === activeDoc.slug);
  }, [activeDoc, signedAgreements]);

  const handleSignDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoc || !signatureInput.trim()) return;
    setSigning(true);
    try {
      await apiFetch('/api/legal/sign', {
        method: 'POST',
        body: JSON.stringify({
          documentSlug: activeDoc.slug,
          signatureText: signatureInput.trim(),
          agreementScope:
            activeDoc.category === 'producer_collab'
              ? 'producer_portfolio'
              : activeDoc.category === 'promotion_sponsorship'
                ? 'promotion_campaign'
                : 'account',
        }),
      });
      const signedName = signatureInput.trim();
      setSignatureInput('');
      showToast(`Electronically signed "${activeDoc.title}" with SHA-256 verification.`);
      await refreshData();
      await queueFormEmailToPoloEnergy({
        formType: 'Executed Legal Contract Signature',
        subject: `[Polo Energy Legal E-Sign] ${activeDoc.title} — ${signedName}`,
        senderEmail: firebaseUser?.email || null,
        fields: {
          Document: activeDoc.title,
          Version: activeDoc.version,
          'Signed Legal Name': signedName,
          'Signer Email': firebaseUser?.email || 'Authenticated User',
        },
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to execute electronic signature.');
    } finally {
      setSigning(false);
    }
  };

  const handleDownloadContract = (doc: LegalDocument, signed?: SignedAgreement) => {
    const header = [
      'POLO ENERGY PUBLISHING GROUP — SOLE OWNER & OPERATOR OF POLO ENERGY AI RADIO PLATFORM',
      `DOCUMENT: ${doc.title}`,
      `VERSION: ${doc.version} | EFFECTIVE: ${doc.effectiveDate}`,
      `APPLIES TO: ${doc.appliesTo}`,
      signed
        ? [
            '----------------------------------------------------------------',
            'ELECTRONIC EXECUTION CERTIFICATE',
            `Executed By: ${signed.signatureText} (${signed.signerEmail})`,
            `Accepted Timestamp (UTC): ${signed.acceptedAt}`,
            `SHA-256 Tamper-Evident Receipt: ${signed.contentHash}`,
            signed.royaltySplitSummary ? `Royalty Splits: ${signed.royaltySplitSummary}` : '',
            '----------------------------------------------------------------',
          ]
            .filter(Boolean)
            .join('\n')
        : 'STATUS: Reference Agreement Copy (Not Yet Executed)',
      '',
      doc.fullText,
      '',
      '© 2026 Polo Energy Publishing Group. Sole owner and operator of Polo Energy AI Radio Platform.',
    ].join('\n');

    downloadTextFile(`${doc.slug}-v${doc.version}.txt`, header);
  };

  const handleDisputeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingDispute(true);
    try {
      const selectedTrack = data?.tracks.find((t) => String(t.id) === disputeTrackId);
      const trackNameVal = disputeTrackTitle.trim() || selectedTrack?.title || 'Unspecified Track';
      const claimantNameVal = claimantName.trim();
      const claimantEmailVal = claimantEmail.trim();
      const disputeTypeVal = disputeType;
      const evidenceVal = evidenceSummary.trim();

      await apiFetch('/api/disputes', {
        method: 'POST',
        body: JSON.stringify({
          trackId: selectedTrack ? selectedTrack.id : null,
          trackTitle: trackNameVal,
          claimantName: claimantNameVal,
          claimantEmail: claimantEmailVal,
          disputeType: disputeTypeVal,
          evidenceSummary: evidenceVal,
        }),
      });
      setDisputeSubmitted(true);
      setDisputeTrackId('');
      setDisputeTrackTitle('');
      setClaimantName('');
      setClaimantEmail('');
      setEvidenceSummary('');
      showToast('Formal DMCA / Rights dispute logged with Polo Energy Compliance.');
      await queueFormEmailToPoloEnergy({
        formType: 'DMCA / Copyright & Rights Dispute Notice',
        subject: `[Polo Energy Rights Dispute] ${trackNameVal} (${disputeTypeVal})`,
        senderEmail: claimantEmailVal,
        fields: {
          'Track Under Dispute': trackNameVal,
          'Claimant Name': claimantNameVal,
          'Claimant Email': claimantEmailVal,
          'Dispute Category': disputeTypeVal,
          'Evidence Summary': evidenceVal,
        },
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to log rights dispute.');
    } finally {
      setSubmittingDispute(false);
    }
  };

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingInquiry(true);
    try {
      const nameVal = contactName.trim();
      const emailVal = contactEmail.trim();
      const topicVal = contactTopic;
      const msgVal = contactMessage.trim();

      await apiFetch('/api/inquiries', {
        method: 'POST',
        body: JSON.stringify({
          fullName: nameVal,
          email: emailVal,
          topic: topicVal,
          message: msgVal,
        }),
      });
      setSent(true);
      setContactName('');
      setContactEmail('');
      setContactMessage('');
      showToast('Inquiry persisted to Polo Energy Network Operations.');
      await queueFormEmailToPoloEnergy({
        formType: 'Network Partnership & Rights Inquiry',
        subject: `[Polo Energy Inquiry] ${topicVal} — ${nameVal}`,
        senderEmail: emailVal,
        fields: {
          'Full Name': nameVal,
          Email: emailVal,
          Topic: topicVal,
          Message: msgVal,
        },
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not submit inquiry.');
    } finally {
      setSubmittingInquiry(false);
    }
  };

  const cms = data?.siteConfig || DEFAULT_SITE_CMS_CONFIG;

  return (
    <div className="mx-auto max-w-[1380px] space-y-12 px-5 py-10 pb-28 sm:px-8">
      {/* Header */}
      <div className="max-w-3xl">
        <div className="text-xs font-medium text-blue-400">
          {cms.brandName} · Global Broadcast Charter &amp; Rights Ledger
        </div>
        <h1 className="mt-2 font-display text-4xl font-bold text-white sm:text-5xl">
          {cms.aboutPageTitle}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-300">
          {cms.aboutPageSubtitle}
        </p>
      </div>

      {/* Mission Pillars */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <div className="console-panel rounded-lg p-6">
          <Radio className="h-5 w-5 text-blue-400" />
          <h2 className="mt-3 font-display text-2xl font-bold text-white">
            01. Transparent Rotation
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Every channel publishes its exact established-to-emerging rotation balance (standard 60/40) and repeat-prevention interval. Paid promotions are contractually separated from organic airplay.
          </p>
        </div>

        <div className="console-panel rounded-lg p-6">
          <ShieldCheck className="h-5 w-5 text-violet-400" />
          <h2 className="mt-3 font-display text-2xl font-bold text-white">
            02. Verified E-Signature Ledger
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Artists retain 100% ownership of their masters while granting non-exclusive broadcast rights. Each executed contract generates a permanent SHA-256 certificate linked to the track and royalty split sheet.
          </p>
        </div>

        <div className="console-panel rounded-lg p-6">
          <Globe className="h-5 w-5 text-blue-400" />
          <h2 className="mt-3 font-display text-2xl font-bold text-white">
            03. Creator & Listener Safeguards
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Dedicated agreements cover listener streaming rights, privacy controls, unauthorized vocal-likeness protection, commercial sync offers, and formal copyright takedown workflows.
          </p>
        </div>
      </div>

      {/* INTERACTIVE LEGAL CONTRACT LIBRARY & E-SIGNER */}
      <section className="console-panel-double rounded-lg p-6 sm:p-7 space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-slate-800 pb-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-blue-400">
              <Scale className="h-4 w-4" />
              Complete Network Contract Repository ({legalDocs.length} Active Agreements)
            </div>
            <h2 className="mt-1 font-display text-3xl font-bold text-white">
              Contracts for Artists, Producers, Listeners & Partners
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#06080D] p-1 border border-slate-800">
            {AUDIENCE_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setAudienceFilter(f.id)}
                className={`rounded-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  audienceFilter === f.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Contract Index */}
          <div className="space-y-2 lg:col-span-4 max-h-[640px] overflow-y-auto pr-1">
            {filteredDocs.map((doc) => {
              const isSelected = activeDoc?.slug === doc.slug;
              const isSigned = signedAgreements.some((s) => s.documentSlug === doc.slug);
              return (
                <button
                  key={doc.slug}
                  type="button"
                  onClick={() => setSelectedSlug(doc.slug)}
                  className={`w-full rounded-md border p-3.5 text-left transition-colors ${
                    isSelected
                      ? 'border-blue-500/80 bg-blue-950/25'
                      : 'border-slate-800/90 bg-[#080B12] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-white leading-snug">
                      {doc.title}
                    </span>
                    {isSigned && (
                      <CheckCircle2
                        className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5"
                        aria-label="Executed"
                      />
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="truncate pr-2">{doc.appliesTo}</span>
                    <span className="font-mono text-slate-500 shrink-0">v{doc.version}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Contract Reader & Electronic Execution */}
          <div className="lg:col-span-8 space-y-4">
            {activeDoc ? (
              <>
                <div className="console-well rounded-md p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-blue-400">
                        <FileText className="h-3.5 w-3.5" />
                        <span>
                          Version {activeDoc.version} · Effective {activeDoc.effectiveDate} · Applies to:{' '}
                          {activeDoc.appliesTo}
                        </span>
                      </div>
                      <h3 className="mt-1 font-display text-2xl font-bold text-white">
                        {activeDoc.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                        {activeDoc.summary}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDownloadContract(activeDoc, activeDocSignedRecord)}
                        className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold text-slate-200 whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {activeDocSignedRecord ? 'Download Signed Copy' : 'Download (.txt)'}
                      </button>
                      {activeDoc.slug === 'artist-music-upload-contract' && (
                        <button
                          type="button"
                          onClick={() => onNavigate('portals', 'artist')}
                          className="tactile-btn-primary rounded-md px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
                        >
                          Upload Music & Sign
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Full Legal Text */}
                  <div className="max-h-[340px] overflow-y-auto rounded-sm bg-[#05070C] p-4 border border-slate-800/80">
                    <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-300">
                      {activeDoc.fullText}
                    </pre>
                  </div>

                  {/* Electronic Execution Panel */}
                  <div className="border-t border-slate-800 pt-4">
                    {activeDocSignedRecord ? (
                      <div className="rounded-md border border-emerald-500/35 bg-emerald-950/20 p-4 text-xs space-y-1.5">
                        <div className="flex items-center gap-2 font-semibold text-emerald-300">
                          <CheckCircle2 className="h-4 w-4" />
                          Agreement Electronically Executed & Archived
                        </div>
                        <div className="text-slate-300">
                          Signed by <strong className="text-white">{activeDocSignedRecord.signatureText}</strong>{' '}
                          ({activeDocSignedRecord.signerEmail}) on{' '}
                          <span className="font-mono tabular-nums">
                            {new Date(activeDocSignedRecord.acceptedAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-slate-400 break-all">
                          SHA-256 Receipt: {activeDocSignedRecord.contentHash}
                        </div>
                      </div>
                    ) : firebaseUser ? (
                      <form
                        onSubmit={handleSignDocument}
                        className="flex flex-col gap-3 sm:flex-row sm:items-end"
                      >
                        <div className="flex-1 space-y-1.5">
                          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
                            <FileSignature className="h-3.5 w-3.5 text-blue-400" />
                            Type Your Full Legal Name to Execute v{activeDoc.version}
                          </label>
                          <input
                            type="text"
                            required
                            minLength={2}
                            value={signatureInput}
                            onChange={(e) => setSignatureInput(e.target.value)}
                            placeholder={data?.user?.displayName || 'Full Legal Name'}
                            className="console-well w-full rounded-md px-3.5 py-2 text-xs text-white"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={signing || signatureInput.trim().length < 2}
                          className="tactile-btn-primary rounded-md px-5 py-2.5 text-xs font-semibold text-white whitespace-nowrap disabled:opacity-50"
                        >
                          {signing ? 'Recording Signature...' : 'Sign & Record Agreement'}
                        </button>
                      </form>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
                        <span>
                          Sign in to electronically execute this agreement and receive a SHA-256 verified certificate.
                        </span>
                        <button
                          type="button"
                          onClick={() => void signInWithGoogle()}
                          className="tactile-btn-primary rounded-md px-4 py-2 text-xs font-semibold text-white"
                        >
                          Sign In to Execute
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <p className="text-[11px] leading-relaxed text-slate-500">
                  Compliance Note: Polo Energy AI Radio Platform agreement templates are provided as structured operational contracts for artists, producers, and listeners. Network operators should have qualified entertainment and IP counsel review jurisdiction-specific clauses prior to commercial deployment.
                </p>
              </>
            ) : (
              <div className="console-well rounded-md p-6 text-xs text-slate-400">
                Loading network legal repository...
              </div>
            )}
          </div>
        </div>
      </section>

      {/* DMCA COPYRIGHT, VOCAL LIKENESS & OWNERSHIP DISPUTE FILING */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center gap-2 text-xs font-medium text-rose-400">
            <ShieldAlert className="h-4 w-4" />
            Copyright, Sample & Vocal Likeness Enforcement
          </div>
          <h2 className="font-display text-3xl font-bold text-white">
            File a Formal DMCA or Rights Dispute
          </h2>
          <p className="text-sm leading-relaxed text-slate-400">
            If you believe a broadcasting track infringes your master recording, composition, uncleared sample, or unauthorized AI vocal likeness, submit a formal notice below. Every report is logged directly in our compliance database and escalated to the Administrator Rights Desk for immediate review and takedown enforcement.
          </p>
          <div className="console-well rounded-md p-4 text-xs space-y-1.5 text-slate-300">
            <div>• Contested tracks are archived immediately upon verification</div>
            <div>• Repeat rights violators face permanent account suspension</div>
            <div>• Every enforcement decision is permanently recorded in audit logs</div>
          </div>
        </div>

        <form
          onSubmit={handleDisputeSubmit}
          className="console-panel rounded-lg p-6 lg:col-span-7 space-y-4"
        >
          {disputeSubmitted ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-400" />
              <h3 className="mt-3 font-display text-2xl font-bold text-white">
                Rights Dispute Logged
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-400">
                Your DMCA / rights claim has been recorded in our compliance ledger and queued in the Administrator Control Center for immediate investigation.
              </p>
              <button
                type="button"
                onClick={() => setDisputeSubmitted(false)}
                className="tactile-btn mt-4 rounded-md px-4 py-2 text-xs font-semibold text-white"
              >
                File Another Notice
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    Select Broadcasting Track (Optional)
                  </label>
                  <select
                    value={disputeTrackId}
                    onChange={(e) => {
                      setDisputeTrackId(e.target.value);
                      const found = data?.tracks.find((t) => String(t.id) === e.target.value);
                      if (found) setDisputeTrackTitle(`${found.title} — ${found.artistName}`);
                    }}
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-slate-200"
                  >
                    <option value="">Choose track or enter title manually...</option>
                    {(data?.tracks || []).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} — {t.artistName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Track / Release Title *</label>
                  <input
                    type="text"
                    required
                    value={disputeTrackTitle}
                    onChange={(e) => setDisputeTrackTitle(e.target.value)}
                    placeholder="Track title under dispute"
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Claimant Name *</label>
                  <input
                    type="text"
                    required
                    value={claimantName}
                    onChange={(e) => setClaimantName(e.target.value)}
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Claimant Email *</label>
                  <input
                    type="email"
                    required
                    value={claimantEmail}
                    onChange={(e) => setClaimantEmail(e.target.value)}
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Claim Category *</label>
                  <select
                    value={disputeType}
                    onChange={(e) => setDisputeType(e.target.value as typeof disputeType)}
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-slate-200"
                  >
                    <option value="copyright_infringement">Copyright Infringement (DMCA)</option>
                    <option value="unauthorized_sample">Unauthorized Sample / Stem</option>
                    <option value="vocal_likeness">Unauthorized Vocal Likeness</option>
                    <option value="ai_license_violation">AI Commercial License Violation</option>
                    <option value="ownership_dispute">Split / Co-Ownership Dispute</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">
                  Evidence & Ownership Attestation *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={15}
                  value={evidenceSummary}
                  onChange={(e) => setEvidenceSummary(e.target.value)}
                  placeholder="Include copyright registration numbers, ISRC, timestamps, or proof of original master ownership..."
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
              </div>

              <button
                type="submit"
                disabled={submittingDispute}
                className="tactile-btn rounded-md border-rose-500/50 px-6 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-950/40 disabled:opacity-50"
              >
                {submittingDispute ? 'Filing Notice...' : 'Submit Formal DMCA / Rights Notice'}
              </button>
            </>
          )}
        </form>
      </section>

      {/* Partnerships, Rights Inquiries & Contact (Persisted to PostgreSQL) */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-3xl font-bold text-white">
            Partnerships, Press & Rights Desk
          </h2>
          <p className="text-sm leading-relaxed text-slate-400">
            Reach Polo Energy AI Radio Platform Operations for label syndication, brand sponsorships, global broadcast events, or enterprise licensing.
          </p>
          <div className="console-well rounded-md p-4 text-xs space-y-2 text-slate-300">
            <div className="font-semibold text-white">
              Sole Owner &amp; Operator: Polo Energy Publishing Group
            </div>
            <div>Official Operations &amp; Rights Gmail: <span className="font-mono text-blue-300">{POLO_ENERGY_EMAIL}</span></div>
            <div>All platform forms automatically route copies to {POLO_ENERGY_EMAIL} and persist to SQL.</div>
          </div>
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('portals', 'artist')}
              className="tactile-btn-primary rounded-md px-4 py-2 text-xs font-semibold text-white"
            >
              Submit Cleared Track
            </button>
            <button
              type="button"
              onClick={() => onNavigate('charts', 'marketplace')}
              className="tactile-btn rounded-md px-4 py-2 text-xs font-semibold text-slate-200"
            >
              Advertising & Sponsorships
            </button>
          </div>
        </div>

        <form
          onSubmit={handleInquirySubmit}
          className="console-panel rounded-lg p-6 lg:col-span-7 space-y-4"
        >
          {sent ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-400" />
              <h3 className="mt-3 font-display text-2xl font-bold text-white">
                Transmission Recorded
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Our broadcast operations desk has logged your inquiry and will respond within 24 hours.
              </p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="tactile-btn mt-4 rounded-md px-4 py-2 text-xs font-semibold text-white"
              >
                Send Another Inquiry
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Full Name</label>
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Email Address</label>
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Inquiry Category</label>
                <select
                  value={contactTopic}
                  onChange={(e) => setContactTopic(e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-slate-200"
                >
                  <option>Partnerships & Syndication</option>
                  <option>Brand Advertising & Sponsored Channels</option>
                  <option>Commercial Sync & Catalog Licensing</option>
                  <option>Artist Verification & Label Onboarding</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Message</label>
                <textarea
                  rows={4}
                  required
                  minLength={10}
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Provide details, track IDs, or partnership scope..."
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
              </div>

              <button
                type="submit"
                disabled={submittingInquiry}
                className="tactile-btn-primary rounded-md px-6 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {submittingInquiry ? 'Saving Inquiry...' : 'Submit Network Inquiry'}
              </button>
            </>
          )}
        </form>
      </section>
    </div>
  );
};
