import React, { useState } from 'react';
import { CheckCircle2, Globe, Radio, Scale, ShieldCheck } from 'lucide-react';
import type { NavSection } from '../types/radio';
import { useRadio } from '../context/RadioContext';

interface AboutRightsViewProps {
  onNavigate: (section: NavSection, subTab?: string) => void;
}

export const AboutRightsView: React.FC<AboutRightsViewProps> = ({ onNavigate }) => {
  const { showToast } = useRadio();
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactTopic, setContactTopic] = useState('Partnerships & Syndication');
  const [contactMessage, setContactMessage] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSent(true);
    setContactName('');
    setContactEmail('');
    setContactMessage('');
    showToast('Inquiry received by STRATOS Network Operations.');
  };

  return (
    <div className="mx-auto max-w-[1380px] space-y-12 px-5 py-10 pb-28 sm:px-8">
      <div className="max-w-3xl">
        <div className="text-xs font-medium text-blue-400">
          Global Broadcast Charter & Music Rights Protection
        </div>
        <h1 className="mt-2 font-display text-4xl font-bold text-white sm:text-5xl">
          Every Artist Deserves a Global Frequency
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-300">
          STRATOS RADIO is an international digital broadcasting network engineered for AI-assisted musicians, independent artists, and studio producers. We pair transparent radio rotation rules with strict rights documentation so emerging creators reach global audiences without opaque gatekeepers.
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
            Every channel publishes its exact established-to-emerging rotation balance (standard 60/40) and repeat-prevention interval. Paid promotions are visibly separated from organic airplay.
          </p>
        </div>

        <div className="console-panel rounded-lg p-6">
          <ShieldCheck className="h-5 w-5 text-violet-400" />
          <h2 className="mt-3 font-display text-2xl font-bold text-white">
            02. Verified Rights Ledger
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            AI-generated and hybrid tracks are never assumed copyright-free. Every upload requires explicit master ownership, sample clearance, vocal likeness consent, and AI tool commercial license declarations.
          </p>
        </div>

        <div className="console-panel rounded-lg p-6">
          <Globe className="h-5 w-5 text-blue-400" />
          <h2 className="mt-3 font-display text-2xl font-bold text-white">
            03. Creator-First Discovery
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Producers receive full on-air credits, direct collaboration requests, and dedicated Producer Showcase airplay alongside 45 genre and specialty channels.
          </p>
        </div>
      </div>

      {/* Comprehensive Rights & Takedown Framework */}
      <div className="console-panel-double rounded-lg p-7 space-y-6">
        <div className="flex items-center gap-2 text-blue-400 text-xs font-medium">
          <Scale className="h-4 w-4" />
          Music Rights, Content Protection & Dispute Governance
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-3 text-sm text-slate-300">
            <h3 className="font-display text-2xl font-bold text-white">
              Mandatory Submission Declarations
            </h3>
            <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
              <li>• Master & Composition Ownership verification by the submitting rights holder.</li>
              <li>• Non-exclusive global digital broadcast & promotional streaming authorization.</li>
              <li>• Third-party sample clearance and vocal/likeness permission attestation.</li>
              <li>• Commercial AI model license disclosure (recording exact tools used).</li>
              <li>• Immutable audit log of submission timestamps, approvals, and edits.</li>
            </ul>
          </div>

          <div className="space-y-3 text-sm text-slate-300">
            <h3 className="font-display text-2xl font-bold text-white">
              Copyright Complaints & Takedowns
            </h3>
            <p className="text-xs leading-relaxed text-slate-400">
              Any rights holder may submit a formal notice of disputed ownership or unauthorized vocal/sample usage. Upon verification, administrators immediately move the track to <code className="font-mono text-slate-200">archived</code> status, suspend repeat offenders, and record the action in the immutable administrative audit trail.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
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
        </div>
      </div>

      {/* Partnerships, Rights Inquiries & Contact */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-3xl font-bold text-white">
            Partnerships, Press & Rights Desk
          </h2>
          <p className="text-sm leading-relaxed text-slate-400">
            Reach STRATOS Network Operations for label syndication, brand sponsorships, global broadcast events, or formal copyright and rights inquiries.
          </p>
          <div className="console-well rounded-md p-4 text-xs space-y-2 text-slate-300">
            <div>Broadcast Compliance Desk: rights@stratos.radio</div>
            <div>Global Partnerships & Ads: partners@stratos.radio</div>
            <div>Artist & Producer Relations: creators@stratos.radio</div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="console-panel rounded-lg p-6 lg:col-span-7 space-y-4">
          {sent ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-400" />
              <h3 className="mt-3 font-display text-2xl font-bold text-white">
                Transmission Received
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
                  <option>Copyright / Rights Takedown Notice</option>
                  <option>Artist Verification & Label Onboarding</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Message</label>
                <textarea
                  rows={4}
                  required
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Provide details, track IDs, or partnership scope..."
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
              </div>

              <button
                type="submit"
                className="tactile-btn-primary rounded-md px-6 py-2.5 text-xs font-semibold text-white"
              >
                Submit Network Inquiry
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
