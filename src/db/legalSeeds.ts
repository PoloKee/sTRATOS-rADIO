export interface LegalDocumentSeed {
  slug: string;
  title: string;
  category: string;
  version: string;
  appliesTo: string;
  summary: string;
  requiresSignature: boolean;
  effectiveDate: string;
  fullText: string;
}

export const LEGAL_DOCUMENT_SEEDS: LegalDocumentSeed[] = [
  {
    slug: 'artist-music-upload-contract',
    title: 'Artist Music Upload & Global Radio Broadcast License Agreement',
    category: 'artist_upload',
    version: '2026.2',
    appliesTo: 'Artists & Rights Holders Uploading Masters',
    summary:
      'Governs every musical work uploaded to Polo Energy AI Radio Platform. Artists retain 100% ownership of masters and publishing while granting a non-exclusive worldwide digital radio broadcast license, certifying sample clearance, vocal likeness consent, and commercial AI tool licensing.',
    requiresSignature: true,
    effectiveDate: '2026-01-01',
    fullText: `POLO ENERGY AI RADIO PLATFORM — GLOBAL BROADCASTING NETWORK
ARTIST MUSIC UPLOAD & GLOBAL RADIO BROADCAST LICENSE AGREEMENT (v2026.2)

NOTICE: This is a structured commercial broadcast template prepared for platform operations. Before commercial deployment in specific jurisdictions, have qualified entertainment and IP counsel review these terms for local statutory compliance.

1. PARTIES, SOLE PLATFORM OWNERSHIP & RETENTION OF ARTIST RIGHTS
This Agreement is entered into electronically between the submitting rights holder ("Artist" or "Licensor") and Polo Energy Publishing Group, the sole owner and operator of the Polo Energy AI Radio Platform ("Network" or "Licensee"), upon electronic signature at the time of track submission.
Artist retains one hundred percent (100%) ownership of all copyrights, master recording rights, and underlying musical composition publishing rights in and to the submitted recording ("Master"). Nothing in this Agreement transfers ownership or assigns copyright to Polo Energy Publishing Group. All platform software, broadcast architecture, brand identity, and proprietary website content remain the exclusive copyright of Polo Energy Publishing Group.

2. NON-EXCLUSIVE GLOBAL BROADCAST LICENSE
Artist hereby grants the Network a non-exclusive, worldwide, royalty-free (or revenue-share eligible upon separate monetization addendum), revocable license to:
(a) Encode, transcode, normalize loudness (-14 LUFS broadcast standard), store, and stream the Master across Polo Energy AI Radio Platform genre and specialty channels;
(b) Display cover artwork, artist name, featured artist credits, producer credits, lyrics excerpts, and verified biography alongside live streams, charts, playlists, and premiere listings;
(c) Generate non-downloadable short broadcast excerpts (up to 30 seconds) for channel bumpers, Polo Energy Spotlight & AI Artist of the Month features, and promotional radio previews.
No permanent download rights or third-party sublicensing rights (such as Film/TV/Game sync) are granted under this Agreement without Artist's separate written acceptance of a Sync Licensing Offer.

3. MANDATORY RIGHTS WARRANTIES & THIRD-PARTY CLEARANCES
Artist represents, warrants, and legally certifies under penalty of account termination that:
(a) Master & Composition Control: Artist is the sole owner or authorized representative of all rights holders in the Master and underlying composition;
(b) Sample Clearance: Every interpolated melody, drum loop, sound recording sample, or third-party stem has been fully cleared in writing for worldwide commercial digital broadcasting;
(c) Vocal & Likeness Consent: No vocal performance, voice clone, or synthetic vocal model imitates, clones, or appropriates the voice, name, or likeness of any living or deceased person without documented written authorization;
(d) AI Tool Commercial Licensing: Every artificial intelligence composition, synthesis, vocal, or mastering tool declared in the submission metadata was used under a valid commercial license permitting public digital radio broadcast.

4. COLLABORATOR CREDITS & ROYALTY SPLIT LEDGER
Artist warrants that all featured artists, co-writers, and producers are accurately credited in the submission form and recorded in the Polo Energy Royalty Split Ledger totaling 100%. Artist is solely responsible for accounting to any co-owners or contributors outside the platform unless otherwise agreed in writing.

5. TRANSPARENT PROGRAMMING & NON-GUARANTEE OF ROTATION
Submission does not guarantee broadcast rotation. All tracks undergo automated metadata review and human programming audit against channel rotation rules (including established-to-emerging artist balance and repeat-prevention limits). Paid promotional packages are governed separately and never alter organic chart rankings.

6. TAKEDOWNS, WITHDRAWAL & INDEMNIFICATION
Artist may request removal/archival of any Master at any time via the Artist Portal or Rights Desk; the Network will cease active broadcast rotation within seventy-two (72) hours. The Network reserves the immediate right to suspend or archive any Master subject to a credible DMCA notice, ownership dispute, or unlicensed AI vocal claim. Artist agrees to indemnify and hold harmless the Network against third-party claims arising directly from a material breach of Artist's warranties in Section 3.

7. ELECTRONIC EXECUTION & TAMPER-EVIDENT RECORD
By typing their full legal name and submitting the Master, Artist executes this Agreement electronically under the U.S. ESIGN Act, UETA, and EU eIDAS principles. A SHA-256 cryptographic execution hash, timestamp, signer email, and track metadata are stored immutably in the Polo Energy Legal Ledger.`,
  },
  {
    slug: 'artist-membership-agreement',
    title: 'Artist Network Membership & Verified Profile Agreement',
    category: 'artist_platform',
    version: '2026.1',
    appliesTo: 'Registered AI & Independent Artists',
    summary:
      'Establishes rules for artist applications, public artist profiles, verification badges, premiere scheduling, authentic audience metrics, and prohibition of artificial stream manipulation.',
    requiresSignature: true,
    effectiveDate: '2026-01-01',
    fullText: `POLO ENERGY AI RADIO PLATFORM — ARTIST NETWORK MEMBERSHIP & PROFILE AGREEMENT (v2026.1)

1. ELIGIBILITY & PROFILE INTEGRITY
Artists applying and registering on Polo Energy AI Radio Platform must maintain accurate stage names, legal credentials, biographical disclosures, regional details, and authentic links. Impersonating existing artists, record labels, or curators is strictly prohibited and grounds for immediate suspension.

2. ANTI-MANIPULATION & AUTHENTIC ENGAGEMENT
Artists may not purchase, deploy, or solicit bot streams, automated play scripts, click farms, or coordinated fake voting rings to distort Global AI Charts, trending status, or Annual AI Music Awards rankings. Detected manipulation triggers chart disqualification and permanent account revocation.

3. POLO ENERGY SPOTLIGHTS & AI ARTIST OF THE MONTH
Editorial features, interviews, Newly Emerged AI Artist showcases, and curated playlists are selected strictly on musical quality, audience resonance, and network diversity. Artists granted Polo Energy Spotlight or AI Artist of the Month rotation agree to allow archival publication of their editorial interview in the Polo Energy Newsroom.

4. RELEASE PREMIERES & RADIO TAKEOVERS
Artists approved for scheduled Release Premieres or curated Radio Takeovers must deliver cleared masters at least forty-eight (48) hours prior to broadcast time.`,
  },
  {
    slug: 'producer-collaboration-agreement',
    title: 'Producer Portfolio, Beat Showcase & Collaboration Agreement',
    category: 'producer_collab',
    version: '2026.1',
    appliesTo: 'Music Producers & Beatmakers',
    summary:
      'Governs instrumental uploads to Producer Showcase Radio, clear credit attribution, commercial beat lease/split inquiries, and stem clearance standards.',
    requiresSignature: true,
    effectiveDate: '2026-01-01',
    fullText: `POLO ENERGY AI RADIO PLATFORM — PRODUCER PORTFOLIO & COLLABORATION AGREEMENT (v2026.1)

1. INSTRUMENTAL BROADCAST LICENSE
Producers uploading beats or instrumentals to Producer Showcase Radio or AI Instrumental Radio retain 100% ownership of their instrumental masters while granting Polo Energy AI Radio Platform a non-exclusive promotional broadcast license for discovery and artist matching.

2. MANDATORY PRODUCER CREDIT PROTECTION
Polo Energy AI Radio Platform displays producer credits across the live audio player, track tables, charts, and station queues. Artists submitting vocal recordings built over a Producer's catalog instrumental must accurately credit the Producer and record agreed split percentages in the Royalty Split Ledger.

3. DIRECT COLLABORATION TERMS
Collaboration requests initiated through the Producer Directory constitute direct negotiations between Artist and Producer (e.g., 50/50 Master Split, Non-Exclusive Beat Lease, or Exclusive Buyout). Both parties must confirm final split terms in writing before commercial release. Polo Energy AI Radio Platform does not claim publishing or master percentages from producer-artist collaborations.

4. STEM & SOUND-PACK CLEARANCE
Producers certify that all drum kits, synth presets, loop packs, and AI stem tools used in showcased instrumentals are properly licensed for commercial redistribution and radio broadcast.`,
  },
  {
    slug: 'listener-terms-of-service',
    title: 'Listener Terms of Service & Streaming Access License',
    category: 'listener_terms',
    version: '2026.1',
    appliesTo: 'All Listeners & Account Holders',
    summary:
      'Defines personal non-commercial streaming rights, prohibition of stream ripping or unauthorized redistribution, respectful community standards, and fair Awards voting.',
    requiresSignature: true,
    effectiveDate: '2026-01-01',
    fullText: `POLO ENERGY AI RADIO PLATFORM — LISTENER TERMS OF SERVICE & STREAMING LICENSE (v2026.1)

1. PERSONAL NON-COMMERCIAL STREAMING LICENSE
Polo Energy AI Radio Platform grants registered and guest listeners a limited, revocable, non-transferable license to stream audio broadcasts, view visualizers, create personal playlists, and participate in global listening events solely for personal, non-commercial enjoyment.

2. PROHIBITED TECHNICAL CONDUCT
Listeners expressly agree NOT to:
(a) Rip, record, scrape, capture, or redistribute raw broadcast audio streams or uploaded artist masters;
(b) Bypass technical playback controls, reverse engineer audio delivery endpoints, or deploy automated bots against voting or play-count APIs;
(c) Re-broadcast Polo Energy AI Radio Platform streams in commercial venues without a separate Commercial Syndication License.

3. COMMUNITY REVIEWS, COMMENTS & COLLABORATION BOARDS
Listeners posting track reviews, forum discussions, or event comments must maintain constructive, lawful conduct. Harassment, hate speech, doxxing, spam links, and unauthorized promotional flooding result in content removal and account suspension.

4. ANNUAL AI MUSIC AWARDS VOTING INTEGRITY
Each authenticated member account is limited to one (1) active vote per Award category. Creating multiple accounts to manipulate awards or chart outcomes violates these Terms.

5. ACCOUNT TERMINATION & LIMITATION OF LIABILITY
Listeners may close their accounts at any time. Broadcast streams are provided on an "as-available" basis without warranty of uninterrupted availability.`,
  },
  {
    slug: 'privacy-data-policy',
    title: 'Global Privacy, Audio Telemetry & Data Protection Policy',
    category: 'privacy_data',
    version: '2026.1',
    appliesTo: 'All Users (GDPR, CCPA & Global)',
    summary:
      'Explains how Polo Energy AI Radio Platform handles Firebase Authentication profiles, listening history, playlists, rights records, and user data deletion rights with zero third-party data brokerage.',
    requiresSignature: false,
    effectiveDate: '2026-01-01',
    fullText: `POLO ENERGY AI RADIO PLATFORM — GLOBAL PRIVACY & DATA PROTECTION POLICY (v2026.1)

1. DATA WE COLLECT
(a) Account Identity: Name, email address, profile photo, and unique Firebase UID provided during Google Sign-In;
(b) Listening Activity: Saved tracks, favorite stations, custom playlists, listening history timestamps, and Award votes;
(c) Creator & Legal Records: Artist applications, submitted track metadata, collaborator royalty splits, executed legal signatures, SHA-256 contract hashes, and administrative audit logs.

2. HOW WE USE DATA
We use your data strictly to authenticate sessions, personalize music discovery, calculate fair artist charts, verify copyright clearances, deliver status notifications, and protect platform security. We NEVER sell personal user data to third-party data brokers.

3. AI PROCESSING DISCLOSURE
When you explicitly invoke optional AI Discovery or AI Track Analysis tools, only the prompt or track metadata you enter is processed server-side to generate recommendations. Private account credentials are never sent to AI models.

4. YOUR GLOBAL PRIVACY RIGHTS (GDPR / CCPA)
You have the right to access your stored profile data, export your signed legal receipts, correct inaccurate metadata, or request full account erasure by contacting POLO1ENERGY@GMAIL.COM (noting that executed copyright clearance logs may be retained strictly as required by law for active broadcast records). Polo Energy Publishing Group is the sole owner and operator of Polo Energy AI Radio Platform.`,
  },
  {
    slug: 'dmca-content-protection',
    title: 'DMCA Copyright, Vocal Likeness & Content Protection Policy',
    category: 'dmca_rights',
    version: '2026.1',
    appliesTo: 'All Users & Rights Claimants',
    summary:
      'Establishes formal DMCA takedown procedures, unauthorized AI voice-cloning enforcement, counter-notice processes, and a three-strike repeat-infringer termination rule.',
    requiresSignature: false,
    effectiveDate: '2026-01-01',
    fullText: `POLO ENERGY AI RADIO PLATFORM — DMCA COPYRIGHT, VOCAL LIKENESS & CONTENT PROTECTION POLICY (v2026.1)

1. ZERO ASSUMPTION OF PUBLIC DOMAIN
Polo Energy AI Radio Platform does not assume AI-generated or AI-assisted music is free of copyright, sample, or publicity rights restrictions. Every broadcast master must maintain verifiable clearance records.

2. FILING A FORMAL TAKEDOWN OR LIKENESS DISPUTE
Rights holders, record labels, publishers, or vocalists may file a formal notice through the Polo Energy Rights & Dispute Desk containing:
(a) Identification of the copyrighted work, sample, or protected voice/likeness;
(b) The exact Polo Energy track title or ID;
(c) Contact information and good-faith declaration of unauthorized use.

3. EXPEDITED REVIEW & ENFORCEMENT
Upon receipt of a substantiated notice, Polo Energy administrators log the case in the Copyright Disputes Ledger, immediately transition the contested track to "archived" status removing it from all live radio rotations, and notify the uploader.

4. COUNTER-NOTICES & REPEAT INFRINGER POLICY
Uploaders who believe a removal occurred in error may submit documented license proof or a statutory DMCA counter-notice. Accounts accumulating two (2) substantiated infringement strikes are restricted; three (3) strikes result in permanent termination.`,
  },
  {
    slug: 'ai-disclosure-standard',
    title: 'AI Transparency & Synthetic Media Disclosure Standard',
    category: 'ai_disclosure',
    version: '2026.1',
    appliesTo: 'Artists, Producers & Curators',
    summary:
      'Requires truthful disclosure of generative AI tools used in vocals, composition, stems, or mastering, and prohibits deceptive celebrity voice impersonation.',
    requiresSignature: true,
    effectiveDate: '2026-01-01',
    fullText: `POLO ENERGY AI RADIO PLATFORM — AI TRANSPARENCY & SYNTHETIC MEDIA DISCLOSURE STANDARD (v2026.1)

1. HONEST PRODUCTION STACK DISCLOSURE
Every creator submitting music to Polo Energy AI Radio Platform must accurately declare the role of AI and human performance in the production stack (e.g., original live vocals + AI stem mastering, custom self-trained vocal model, hardware modular synthesis + generative chord arrangement).

2. PROHIBITION ON UNAUTHORIZED VOICE CLONING
Uploading recordings synthesized using cloned voices of recognizable human artists, public figures, or unconsenting private individuals is strictly prohibited—even for parody or non-commercial radio play—unless written consent is verified.

3. LABELING & LISTENER TRANSPARENCY
Production stack declarations are surfaced inside the broadcast player's Track & Rights panel so listeners, curators, and sync buyers always understand how a record was crafted.`,
  },
  {
    slug: 'promotion-sponsorship-agreement',
    title: 'Sponsored Promotion, Advertising & Editorial Firewall Agreement',
    category: 'promotion_sponsorship',
    version: '2026.1',
    appliesTo: 'Artists, Labels & Brand Advertisers',
    summary:
      'Governs paid promotional campaigns on Polo Energy AI Radio Platform, mandating conspicuous "Sponsored Placement" labeling and legally guaranteeing separation from organic charts and Awards.',
    requiresSignature: true,
    effectiveDate: '2026-01-01',
    fullText: `POLO ENERGY AI RADIO PLATFORM — SPONSORED PROMOTION & EDITORIAL FIREWALL AGREEMENT (v2026.1)

1. MANDATORY FTC / GLOBAL SPONSORSHIP DISCLOSURE
All paid Artist Promotion Marketplace campaigns (Featured Artist Placement, Sponsored Station Spotlights, Homepage Marquee Features, and Sponsored Interviews) are clearly and conspicuously labeled "Sponsored Placement" across the website and broadcast feed.

2. STRICT EDITORIAL & CHART FIREWALL
Purchasing promotional inventory NEVER buys organic chart placement, artificial stream counts, editorial Polo Energy Spotlight or AI Artist of the Month honors, or AI Music Awards nominations or votes. Any attempt to circumvent this firewall results in immediate campaign cancellation without refund.

3. COMPLIANCE REVIEW & REFUNDS
All promotional creative undergoes rights and broadcast standards review prior to activation. Campaigns declined during pre-flight compliance review are refunded in full.`,
  },
  {
    slug: 'awards-competition-rules',
    title: 'Annual AI Music Awards & Producer Competitions Official Rules',
    category: 'awards_rules',
    version: '2026.1',
    appliesTo: 'Nominees, Competitors & Voters',
    summary:
      'Defines eligibility for the Annual AI Music Awards and Producer Beat Battles, verified one-vote-per-category auditing, and winner broadcast rotation honors.',
    requiresSignature: false,
    effectiveDate: '2026-01-01',
    fullText: `POLO ENERGY AI RADIO PLATFORM — ANNUAL AI MUSIC AWARDS & COMPETITIONS OFFICIAL RULES (v2026.1)

1. ELIGIBILITY
All verified artists and producers with at least one rights-cleared master broadcasting on Polo Energy AI Radio Platform during the calendar eligibility window are eligible for nomination across genre and craft categories.

2. TRANSPARENT VOTING & AUDITING
Public community voting is restricted to authenticated member accounts (one active vote per category, changeable prior to ballot lock). Server-side audit logs monitor voting velocity to reject automated anomalies.

3. PRODUCER BEAT BATTLES & CHALLENGES
Submissions to Beat Battles and remix challenges must satisfy the Artist Music Upload & Global Radio Broadcast License Agreement and include original cleared stems.`,
  },
];
