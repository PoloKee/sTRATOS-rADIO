import React, { useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Image as ImageIcon,
  Mail,
  Music,
  Radio,
  Server,
  ShieldCheck,
  Terminal,
  Tv,
} from 'lucide-react';
import { useRadio } from '../context/RadioContext';
import { useAuth } from '../context/AuthContext';
import { useGmail } from '../context/GmailContext';
import { POLO_ENERGY_EMAIL } from '../services/gmailService';
import type { NavSection } from '../types/radio';
import { DEFAULT_SITE_CMS_CONFIG } from '../lib/siteCmsDefaults';

interface HelpHubViewProps {
  initialTab?: string;
  onNavigate: (section: NavSection, subTab?: string) => void;
  onOpenAssistant: () => void;
}

const PICTURE_GUIDES = [
  {
    id: 'hero-studio',
    title: 'Hero Broadcast Mastering Studio Picture',
    location: 'Home Page — Top Banner Backdrop',
    image: '/src/assets/images/hero_broadcast_studio_1795842091073.jpg',
    whatItShows:
      'The flagship Polo Energy AI Radio Platform broadcast control room featuring dual-tier mastering hardware, spectrum analyzers, and global studio acoustics.',
    howToUse:
      'Sits directly behind the main editorial headline and the Live Broadcast Deck. Use the "Tune Live Broadcast" button next to it to start real-time Web Audio streaming, or click "Apply as Artist & Submit Music" to jump into the Creator Portal.',
  },
  {
    id: 'electronic-prism',
    title: 'AI Electronic Radio Prism Artwork',
    location: 'Flagship Channels & AI Electronic / Top 40 / House Stations',
    image: '/src/assets/images/station_electronic_prism_1795842092693.jpg',
    whatItShows:
      'Refracted electric-blue crystalline prism representing kinetic modular synthesis, AI Electronic, AI Top 40, and AI House high-energy broadcast channels.',
    howToUse:
      'Click "Tune Live" on any card showing this artwork to immediately switch the bottom Persistent Radio Player to that station, update the FFT audio visualizer color, and load that genre’s broadcasting queue.',
  },
  {
    id: 'hiphop-monolith',
    title: 'AI Hip-Hop & Trap Monolith Artwork',
    location: 'Flagship Channels, Video Network & AI Hip-Hop / Rap Stations',
    image: '/src/assets/images/station_hiphop_monolith_1795842091503.jpg',
    whatItShows:
      'Brutalist metallic sub-bass monolith lit with deep cobalt studio beacons—visual identity for AI Hip-Hop Radio, AI Rap Radio, and 808 Architecture showcases.',
    howToUse:
      'Select this station to stream boom-bap, trap, and lyrical showcases, view station rotation rules (60% established / 40% emerging), and submit cleared hip-hop masters or beats.',
  },
  {
    id: 'lofi-nocturne',
    title: 'AI Lo-Fi & Nu-Jazz Nocturne Picture',
    location: 'Channels Directory & AI Lo-Fi / Jazz Specialty Streams',
    image: '/src/assets/images/station_lofi_nocturne_1795842093918.jpg',
    whatItShows:
      'Warm nocturnal studio console and reel-to-reel tape aesthetic representing chill, mid-tempo, study, jazz, and ambient focus stations.',
    howToUse:
      'Click to tune relaxed 72–94 BPM streams, inspect live track BPM and musical key telemetry, or favorite the station to save it to your Listener Portal.',
  },
  {
    id: 'artist-spotlight',
    title: 'AI Artist Spotlight & Monthly Honors Portrait',
    location: 'Front Page — AI Artist of the Month (Right) & Polo Energy Editorial Feature',
    image: '/src/assets/images/artist_spotlight_portrait_1795842094108.jpg',
    whatItShows:
      'Editorial portrait highlighting featured independent AI vocalists and composers honored as AI Artist of the Month or featured in the Polo Energy 7-Day Global Rotation spotlight.',
    howToUse:
      'Click "Play Top Track" or "Play Featured Master" to stream the featured artist immediately, or click "View Artist Profile" to explore their full bio, monthly listener stats, and catalog.',
  },
  {
    id: 'producer-console',
    title: 'Producer Modular Console & Live Events Picture',
    location: 'Front Page — Live Events & Takeovers / Producer Showcase',
    image: '/src/assets/images/producer_modular_console_1795842094778.jpg',
    whatItShows:
      'Hardware modular synthesizer patch bay and analog mixing console representing Polo Energy’s Producer Showcase Radio, Beat Battles, and Artist-Producer Collaborations.',
    howToUse:
      'Open the Producer Directory or Producer Portal to browse beatmakers open for 50/50 splits or beat leases, and send collaboration inquiries routed directly to POLO1ENERGY@GMAIL.COM.',
  },
];

const CodeBlock: React.FC<{ title: string; code: string }> = ({ title, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in sandbox
    }
  };

  return (
    <div className="console-well overflow-hidden rounded-md border border-slate-800">
      <div className="flex items-center justify-between border-b border-slate-800 bg-[#0A0F1A] px-3.5 py-2 text-xs">
        <span className="font-mono text-slate-300">{title}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-400 hover:text-blue-300"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[11px] leading-relaxed text-slate-200">
        {code}
      </pre>
    </div>
  );
};

export const HelpHubView: React.FC<HelpHubViewProps> = ({
  initialTab,
  onNavigate,
  onOpenAssistant,
}) => {
  const { data, apiFetch, showToast } = useRadio();
  const { authUser } = useAuth();
  const { queueFormEmailToPoloEnergy, openDirectEmailComposer } = useGmail();

  const [activeTab, setActiveTab] = useState<
    'pictures' | 'broadcast_manual' | 'server' | 'audio' | 'ollama' | 'contact'
  >(
    initialTab === 'broadcast_manual' ||
      initialTab === 'server' ||
      initialTab === 'audio' ||
      initialTab === 'ollama' ||
      initialTab === 'contact'
      ? initialTab
      : 'pictures',
  );

  // HelpHub Support Form state (routed to SQL + POLO1ENERGY@GMAIL.COM)
  const [supportName, setSupportName] = useState(authUser?.displayName || '');
  const [supportEmail, setSupportEmail] = useState(authUser?.email || '');
  const [supportTopic, setSupportTopic] = useState('Platform HelpHub & Feature Question');
  const [supportMessage, setSupportMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportName.trim() || !supportEmail.trim() || supportMessage.trim().length < 10) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/inquiries', {
        method: 'POST',
        body: JSON.stringify({
          fullName: supportName.trim(),
          email: supportEmail.trim(),
          topic: supportTopic,
          message: supportMessage.trim(),
        }),
      });
      setSubmitted(true);
      showToast('Support ticket logged in SQL. Confirm Gmail delivery to POLO1ENERGY@GMAIL.COM.');
      await queueFormEmailToPoloEnergy({
        formType: 'HelpHub Support & Technical Inquiry',
        subject: `[Polo Energy HelpHub] ${supportTopic} — ${supportName.trim()}`,
        senderEmail: supportEmail.trim(),
        fields: {
          'Full Name': supportName.trim(),
          Email: supportEmail.trim(),
          Topic: supportTopic,
          Message: supportMessage.trim(),
        },
      });
      setSupportMessage('');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to submit HelpHub ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  const cms = data?.siteConfig || DEFAULT_SITE_CMS_CONFIG;

  return (
    <div className="mx-auto max-w-[1380px] space-y-10 px-5 py-10 pb-28 sm:px-8">
      {/* Header Banner */}
      <div className="console-panel-double rounded-lg p-7 sm:p-9">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-400">
              <BookOpen className="h-4 w-4" />
              <span>{cms.brandName} · HelpHub</span>
            </div>
            <h1 className="mt-2 font-display text-4xl font-bold text-white sm:text-5xl">
              {cms.helphubPageTitle}
            </h1>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300">
              {cms.helphubPageSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
            <button
              type="button"
              onClick={onOpenAssistant}
              className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-5 py-3 text-xs font-semibold text-white"
            >
              <Bot className="h-4 w-4" />
              Ask Self-Taught Ollama AI
            </button>
            <button
              type="button"
              onClick={() => openDirectEmailComposer('Polo Energy HelpHub Support Request')}
              className="tactile-btn inline-flex items-center gap-2 rounded-md px-4 py-3 text-xs font-semibold text-slate-100"
            >
              <Mail className="h-4 w-4 text-blue-400" />
              Email {POLO_ENERGY_EMAIL}
            </button>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-4">
        {(
          [
            { id: 'pictures', label: 'Picture & Visual Guide', icon: ImageIcon },
            { id: 'broadcast_manual', label: 'TV & Broadcast Studio Manual', icon: Tv },
            { id: 'server', label: 'SQL Server Setup', icon: Server },
            { id: 'audio', label: 'Playing Actual Artist Music', icon: Music },
            { id: 'ollama', label: 'Ollama Broadcast Network Setup', icon: Radio },
            { id: 'contact', label: 'Gmail Support Desk', icon: Mail },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2.5 text-xs font-semibold transition-colors ${
                active
                  ? 'tactile-btn-primary text-white'
                  : 'tactile-btn text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PICTURE & VISUAL GUIDE */}
      {activeTab === 'pictures' && (
        <section className="space-y-8">
          <div>
            <h2 className="font-display text-3xl font-bold text-white">
              Picture-by-Picture Software Walkthrough
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Every photograph, studio artwork panel, and interactive visual box in Polo Energy AI Radio Platform explained in plain language.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {PICTURE_GUIDES.map((guide) => (
              <div
                key={guide.id}
                className="console-panel overflow-hidden rounded-lg flex flex-col"
              >
                <div className="relative h-56 w-full overflow-hidden border-b border-slate-800 bg-[#080C15]">
                  <img
                    src={guide.image}
                    alt={guide.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#06080D]/90 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4">
                    <div className="font-mono text-[11px] text-blue-300">{guide.location}</div>
                    <h3 className="font-display text-2xl font-bold text-white">{guide.title}</h3>
                  </div>
                </div>
                <div className="p-5 space-y-3 text-xs leading-relaxed">
                  <div>
                    <div className="font-semibold uppercase tracking-wider text-slate-200">
                      What This Picture Represents
                    </div>
                    <p className="mt-1 text-slate-300">{guide.whatItShows}</p>
                  </div>
                  <div className="console-well rounded-md p-3.5">
                    <div className="font-semibold uppercase tracking-wider text-blue-300">
                      How to Use This Section
                    </div>
                    <p className="mt-1 text-slate-300">{guide.howToUse}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Interactive Interface Visual Modules Guide */}
          <div className="console-panel-double rounded-lg p-6 space-y-4">
            <h3 className="font-display text-2xl font-bold text-white">
              Interactive Visual Boxes &amp; Controls Reference
            </h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4 text-xs">
              <div className="console-well rounded-md p-4 space-y-1.5">
                <div className="font-semibold text-blue-400">1. Newly Emerged &amp; Artist of the Month</div>
                <p className="text-slate-300 leading-relaxed">
                  Left column highlights Newly Emerged AI Artists pulled directly from PostgreSQL SQL; right column honors the AI Artist of the Month with portrait, stats, and one-click playback.
                </p>
              </div>
              <div className="console-well rounded-md p-4 space-y-1.5">
                <div className="font-semibold text-violet-400">2. Front-Page Visual Box (Picture / YouTube)</div>
                <p className="text-slate-300 leading-relaxed">
                  Switch between "Load Picture" to upload cover art or "YouTube Link" to paste any YouTube URL and embed a playable video right inside the Front-Page Music Uploader.
                </p>
              </div>
              <div className="console-well rounded-md p-4 space-y-1.5">
                <div className="font-semibold text-emerald-400">3. Live FFT Broadcast Visualizer &amp; Dock</div>
                <p className="text-slate-300 leading-relaxed">
                  The persistent bottom player runs real-time Web Audio FFT analysis with Bars, Spectrum, Waveform, and Circular visualizer modes plus queue and volume controls.
                </p>
              </div>
              <div className="console-well rounded-md p-4 space-y-1.5">
                <div className="font-semibold text-amber-400">4. Gmail Form Dispatch Confirmation</div>
                <p className="text-slate-300 leading-relaxed">
                  Every form submitted across the platform is saved to PostgreSQL SQL and opens a confirmation modal to email the submission directly to {POLO_ENERGY_EMAIL} via Gmail.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 1B: BROADCAST STUDIO & LIVE TV OPERATIONS MANUAL */}
      {activeTab === 'broadcast_manual' && (
        <section className="space-y-6">
          <div className="console-panel-double rounded-lg p-6 space-y-5">
            <div className="flex items-center gap-2 text-red-400 text-xs font-semibold uppercase tracking-wider">
              <Tv className="h-4 w-4" />
              <span>Multimedia Television, Radio &amp; OBS Control Room Manual</span>
            </div>
            <h2 className="font-display text-3xl font-bold text-white">
              Polo Energy Live Broadcast Studio &amp; Failover Architecture
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              The Broadcast Studio merges live radio automation, OBS-style dual Preview/Program scene switching, multi-bus Web Audio DSP mixing, WebRTC remote guest green rooms, music countdown production, and public Watch Live / Listen Only theater delivery.
            </p>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
              <div className="console-well rounded-md p-4 space-y-1.5">
                <div className="font-bold text-blue-400">5 Live Broadcast Modes</div>
                <p className="text-slate-300 leading-relaxed">
                  Switch seamlessly between Audio-Only Radio, Live Video Radio, Television Show, Faceless Visual Radio (with optional disclosed AI virtual presenter), and Automated 24/7 Broadcasting without dropping active listeners.
                </p>
              </div>
              <div className="console-well rounded-md p-4 space-y-1.5">
                <div className="font-bold text-emerald-400">Privacy, Consent &amp; Go-Live Gates</div>
                <p className="text-slate-300 leading-relaxed">
                  Cameras and microphones activate only on explicit operator click. Going ON AIR requires Pre-Flight Preview verification, remote guests must sign Broadcast Consent in the Virtual Green Room before stage admission, and VOD replays publish only after Rights Clearance.
                </p>
              </div>
              <div className="console-well rounded-md p-4 space-y-1.5">
                <div className="font-bold text-amber-400">Automatic Failover &amp; Emergency Standby</div>
                <p className="text-slate-300 leading-relaxed">
                  If a host webcam disconnects or hardware denies permission mid-broadcast, the compositor logs an incident and switches audience screens to station artwork and live audio visualizers while keeping live radio audio uninterrupted.
                </p>
              </div>
            </div>

            <CodeBlock
              title="RTMP / SRT / HLS Ingest & FFmpeg Reference Architecture"
              code={`# Example OBS / Hardware Encoder RTMP -> HLS Packaging Pipeline
ffmpeg -re -i rtmp://ingest.poloenergy.tv/live/stream_key \\
  -c:v libx264 -preset veryfast -b:v 4500k -maxrate 4800k -bufsize 9000k \\
  -c:a aac -b:a 192k -ar 48000 \\
  -f hls -hls_time 2 -hls_list_size 6 -hls_flags delete_segments \\
  /var/www/hls/polo-live/master.m3u8

# Broadcast Studio Infrastructure endpoints can be customized under:
# Broadcast Studio -> Analytics, Roles & Infra -> Infrastructure Settings`}
            />

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('studio')}
                className="tactile-btn-primary rounded-md px-4 py-2.5 text-xs font-semibold text-white"
              >
                Open Broadcast Studio
              </button>
              <button
                type="button"
                onClick={() => onNavigate('watch')}
                className="tactile-btn rounded-md px-4 py-2.5 text-xs font-semibold text-slate-200"
              >
                Open Public Watch Live Theater
              </button>
            </div>
          </div>
        </section>
      )}

      {/* TAB 2: SERVER & SQL DATABASE SETUP */}
      {activeTab === 'server' && (
        <section className="space-y-6">
          <div className="console-panel rounded-lg p-6 space-y-5">
            <div className="flex items-center gap-2 text-blue-400 text-xs font-semibold uppercase tracking-wider">
              <Database className="h-4 w-4" />
              <span>Full-Stack Architecture · Express + Vite + PostgreSQL SQL</span>
            </div>
            <h2 className="font-display text-3xl font-bold text-white">
              How to Set Up the Polo Energy Server &amp; SQL Database
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              The frontend (React + Vite) communicates directly with the Express backend (`server.ts`) on port 3000 over `/api/*` endpoints backed by a PostgreSQL SQL database managed via Drizzle ORM (`src/db/schema.ts`).
            </p>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <CodeBlock
                title="1. Configure Environment Variables (.env)"
                code={`# Server Port
PORT=3000
NODE_ENV=production

# PostgreSQL SQL Database Connection
SQL_HOST=127.0.0.1
SQL_USER=postgres
SQL_PASSWORD=your_secure_sql_password
SQL_DB_NAME=polo_energy_radio
SQL_ADMIN_USER=postgres
SQL_ADMIN_PASSWORD=your_secure_sql_password

# Ollama AI Model Configuration
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen3.5
OLLAMA_API_KEY=`}
              />

              <CodeBlock
                title="2. Install Dependencies, Push SQL Schema & Launch"
                code={`# Install Node.js packages (Node 20+ recommended)
npm install

# Create & migrate all 25+ PostgreSQL SQL tables automatically
npx drizzle-kit push --config=src/db/drizzle.config.ts --force

# Build the production React frontend bundle
npm run build

# Start the Express + API + Static Frontend server on port 3000
npm start`}
              />
            </div>

            <div className="console-well rounded-md p-4 space-y-2 text-xs text-slate-300">
              <div className="font-semibold text-white">
                Frontend ↔ Backend SQL API Endpoints Included:
              </div>
              <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 font-mono text-[11px] text-blue-300">
                <li>GET /api/bootstrap — Loads all 46 stations, artists, tracks &amp; front-page uploads</li>
                <li>POST /api/frontpage-uploads — Uploads real audio + picture/YouTube to SQL</li>
                <li>POST /api/artists &amp; POST /api/tracks — Registers artists &amp; rights-cleared masters</li>
                <li>POST /api/email-dispatches — Logs Gmail deliveries to POLO1ENERGY@GMAIL.COM</li>
                <li>POST /api/ai/assistant/chat — Self-taught Ollama qwen3.5 + SQL memory loop</li>
                <li>POST /api/ai/assistant/teach — Saves custom rules to SQL assistant_knowledge</li>
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: PLAYING ACTUAL ARTIST MUSIC */}
      {activeTab === 'audio' && (
        <section className="space-y-6">
          <div className="console-panel rounded-lg p-6 space-y-5">
            <div className="flex items-center gap-2 text-violet-400 text-xs font-semibold uppercase tracking-wider">
              <Music className="h-4 w-4" />
              <span>Real Audio Playback &amp; Live Broadcast Streaming</span>
            </div>
            <h2 className="font-display text-3xl font-bold text-white">
              How to Have Actual Artist Music Playing Live
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              The Polo Energy Audio Engine (`src/audio/RadioAudioEngine.ts`) automatically checks every track for an `audioUrl`. When a real audio file or stream URL is present, it streams genuine MP3/WAV/OGG/AAC audio natively through HTML5 `Audio` connected to the live Web Audio `DynamicsCompressor` and FFT `AnalyserNode` visualizer.
            </p>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3 text-xs">
              <div className="console-well rounded-md p-4 space-y-2">
                <div className="font-display text-xl font-bold text-white">
                  Method 1: Direct Front-Page Upload
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Go to the Home page → <strong>Upload &amp; Play Music on the Front Page</strong>. Select any MP3, WAV, OGG, or M4A file (up to 20MB). The Express backend writes it to `/uploads/` and serves it immediately to all listeners while saving the metadata in PostgreSQL SQL.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="tactile-btn-primary mt-2 rounded-md px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Open Front-Page Uploader
                </button>
              </div>

              <div className="console-well rounded-md p-4 space-y-2">
                <div className="font-display text-xl font-bold text-white">
                  Method 2: Cloud CDN / S3 / R2 Hosting
                </div>
                <p className="text-slate-300 leading-relaxed">
                  For millions of listeners, store mastered MP3 (320kbps) or AAC files in Cloudflare R2, AWS S3, or Google Cloud Storage. Enable CORS (`Access-Control-Allow-Origin: *`) so the Web Audio visualizer can analyze frequencies without browser CORS blocks, then paste the HTTPS URL into the track submission form.
                </p>
              </div>

              <div className="console-well rounded-md p-4 space-y-2">
                <div className="font-display text-xl font-bold text-white">
                  Method 3: 24/7 Icecast2 / Liquidsoap Radio
                </div>
                <p className="text-slate-300 leading-relaxed">
                  For continuous synchronized live FM-style radio streams, run an Icecast2 server fed by Liquidsoap reading your approved PostgreSQL SQL tracks, and point each station’s `audioUrl` to your Icecast HTTPS mountpoint (e.g., `https://stream.poloenergy.radio/hiphop.mp3`).
                </p>
              </div>
            </div>

            <CodeBlock
              title="CORS Header Example (Required for External Audio + Web Audio Visualizer)"
              code={`# Nginx / Cloudflare R2 / S3 CORS rule so browser audio & visualizer work smoothly
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, HEAD, OPTIONS
Access-Control-Allow-Headers: Range
Expose-Headers: Content-Length, Content-Range`}
            />
          </div>
        </section>
      )}

      {/* TAB 4: OLLAMA BROADCASTING NETWORK SETUP */}
      {activeTab === 'ollama' && (
        <section className="space-y-6">
          <div className="console-panel-double rounded-lg p-6 space-y-5">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider">
              <Terminal className="h-4 w-4" />
              <span>Autonomous AI Radio Operations · Ollama qwen3.5</span>
            </div>
            <h2 className="font-display text-3xl font-bold text-white">
              How to Set Up Polo Energy as a Broadcasting Network on Ollama
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Every AI capability on Polo Energy AI Radio Platform—including the Self-Taught AI Assistant, 6-slot AI DJ Programming Scheduler, Track Submission Rights &amp; Genre Vetting, and Listener Mood Discovery—runs on your Ollama `qwen3.5` model server.
            </p>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <CodeBlock
                title="Step 1: Install Ollama & Pull qwen3.5 Model"
                code={`# macOS / Linux installation
curl -fsSL https://ollama.com/install.sh | sh

# Pull the Qwen 3.5 model used by Polo Energy AI Radio Platform
ollama pull qwen3.5

# Verify the model responds cleanly
ollama run qwen3.5 "Confirm Polo Energy AI Radio readiness."`}
              />

              <CodeBlock
                title="Step 2: Run Ollama Broadcast API Server"
                code={`# Allow connections from your Polo Energy Node.js server
export OLLAMA_HOST=0.0.0.0:11434
export OLLAMA_ORIGINS="*"

# Launch the persistent Ollama inference daemon
ollama serve

# Verify API endpoint is reachable
curl http://127.0.0.1:11434/api/tags`}
              />
            </div>

            <CodeBlock
              title="Step 3: Connect Cloud-Hosted Polo Energy App to Your Ollama Node (HTTPS Tunnel)"
              code={`# Option A: Secure Cloudflare Tunnel (No open firewall ports needed)
cloudflared tunnel --url http://127.0.0.1:11434

# Copy the generated https://xxxx.trycloudflare.com URL (or your custom domain)
# Then set these environment variables in Settings > Secrets (or .env):
OLLAMA_BASE_URL="https://ollama.yourdomain.com"
OLLAMA_MODEL="qwen3.5"
OLLAMA_API_KEY="optional_bearer_token_if_protected_by_caddy_or_nginx"`}
            />

            <div className="console-well rounded-md p-4 space-y-2 text-xs text-slate-300">
              <div className="font-semibold text-white">
                Step 4: Automated 24/7 AI Broadcast Workflow
              </div>
              <ol className="list-decimal pl-5 space-y-1.5">
                <li>Artists apply and upload cleared tracks via the Front Page Uploader or Artist Portal (auto-emailed to {POLO_ENERGY_EMAIL}).</li>
                <li>In the Admin Control Center, click <strong>AI Station Programming</strong> to have Ollama `qwen3.5` build balanced 6-slot broadcast blocks enforcing 60% established / 40% emerging rotation and zero back-to-back artist repeats.</li>
                <li>Teach the <strong>Self-Taught Ollama AI Assistant</strong> your custom station rules, DJ script tone, and broadcast schedule guidelines—it stores every learned rule in PostgreSQL `assistant_knowledge` so it gets smarter every day.</li>
              </ol>
            </div>
          </div>
        </section>
      )}

      {/* TAB 5: GMAIL SUPPORT DESK */}
      {activeTab === 'contact' && (
        <section className="grid grid-cols-1 gap-7 lg:grid-cols-12">
          <div className="console-panel rounded-lg p-6 lg:col-span-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
              <Mail className="h-4 w-4" />
              <span>Centralized Gmail Routing</span>
            </div>
            <h2 className="font-display text-3xl font-bold text-white">
              Direct Support to {POLO_ENERGY_EMAIL}
            </h2>
            <p className="text-xs leading-relaxed text-slate-300">
              Every form across Polo Energy AI Radio Platform—including Artist Applications, Music Submissions, Front-Page Music Uploads, Producer Collaborations, Legal Notices, and this HelpHub Support Form—is saved in PostgreSQL SQL and routed via Gmail directly to{' '}
              <strong className="text-white">{POLO_ENERGY_EMAIL}</strong>.
            </p>
            <div className="console-well rounded-md p-4 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                <span>Sole Ownership &amp; Operator Notice</span>
              </div>
              <p className="text-slate-300 leading-relaxed">
                Polo Energy Publishing Group is the sole owner and operator of Polo Energy AI Radio Platform. All rights reserved.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSupportSubmit}
            className="console-panel-double rounded-lg p-6 lg:col-span-7 space-y-4"
          >
            {submitted ? (
              <div className="py-10 text-center space-y-3">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
                <h3 className="font-display text-2xl font-bold text-white">
                  HelpHub Request Logged &amp; Queued for Gmail
                </h3>
                <p className="text-xs text-slate-300">
                  Saved in SQL and addressed to {POLO_ENERGY_EMAIL}.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="tactile-btn rounded-md px-4 py-2 text-xs font-semibold text-white"
                >
                  Send Another HelpHub Message
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={supportName}
                      onChange={(e) => setSupportName(e.target.value)}
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">Your Email *</label>
                    <input
                      type="email"
                      required
                      value={supportEmail}
                      onChange={(e) => setSupportEmail(e.target.value)}
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">HelpHub Topic</label>
                  <select
                    value={supportTopic}
                    onChange={(e) => setSupportTopic(e.target.value)}
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-slate-200"
                  >
                    <option>Platform HelpHub &amp; Feature Question</option>
                    <option>Server &amp; SQL Database Setup Assistance</option>
                    <option>Ollama Broadcasting Network Configuration</option>
                    <option>Artist Music Upload &amp; Streaming Support</option>
                    <option>Polo Energy Publishing Group Rights &amp; Legal</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">Message *</label>
                  <textarea
                    rows={4}
                    required
                    minLength={10}
                    value={supportMessage}
                    onChange={(e) => setSupportMessage(e.target.value)}
                    placeholder="Describe your question or request. Upon submitting, you can send directly to POLO1ENERGY@GMAIL.COM via Gmail..."
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  <Mail className="h-4 w-4" />
                  {submitting ? 'Submitting...' : `Submit & Route to ${POLO_ENERGY_EMAIL}`}
                </button>
              </>
            )}
          </form>
        </section>
      )}
    </div>
  );
};
