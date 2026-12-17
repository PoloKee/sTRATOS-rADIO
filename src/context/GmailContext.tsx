import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, Copy, ExternalLink, Mail, Send, ShieldCheck, X } from 'lucide-react';
import { useAuth } from './AuthContext';
import {
  formatFormEmailBody,
  POLO_ENERGY_EMAIL,
  sendEmailViaGmailApi,
  type FormEmailPayload,
} from '../services/gmailService';

interface PendingGmailDispatch {
  dispatchId: number | null;
  payload: FormEmailPayload;
  bodyText: string;
}

interface GmailContextValue {
  /**
   * Logs form data to PostgreSQL SQL and prompts the user with an explicit confirmation
   * dialog before sending the formatted email to POLO1ENERGY@GMAIL.COM.
   */
  queueFormEmailToPoloEnergy: (payload: FormEmailPayload) => Promise<void>;
  /** Opens a direct email composer addressed to POLO1ENERGY@GMAIL.COM. */
  openDirectEmailComposer: (defaultSubject?: string) => void;
}

const GmailContext = createContext<GmailContextValue | null>(null);

export const GmailProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    authUser,
    hasGmailAccess,
    googleOAuthConfigured,
    authLoading,
    requestGmailAccessToken,
    getGmailAccessToken,
    clearGmailAccessToken,
    getAuthHeaders,
  } = useAuth();

  const [pending, setPending] = useState<PendingGmailDispatch | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sentResult, setSentResult] = useState<{ messageId: string } | null>(null);
  const [copiedNotice, setCopiedNotice] = useState(false);

  // Direct email composer modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerName, setComposerName] = useState('');
  const [composerSubject, setComposerSubject] = useState('');
  const [composerMessage, setComposerMessage] = useState('');

  const logDispatchToSql = useCallback(
    async (payload: FormEmailPayload, bodyText: string): Promise<number | null> => {
      try {
        const authHeaders = await getAuthHeaders();
        const res = await fetch('/api/email-dispatches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({
            formType: payload.formType,
            recipientEmail: POLO_ENERGY_EMAIL,
            senderEmail: payload.senderEmail || authUser?.email || 'guest@poloenergy.radio',
            subject: payload.subject,
            summaryText: bodyText.slice(0, 1800),
            payloadJson: JSON.stringify(payload.fields),
            gmailStatus: 'logged_sql',
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { dispatch?: { id: number } };
        return data.dispatch?.id ?? null;
      } catch {
        return null;
      }
    },
    [authUser?.email, getAuthHeaders],
  );

  const updateDispatchSqlStatus = useCallback(
    async (dispatchId: number | null, gmailStatus: 'sent_gmail' | 'failed', gmailMessageId?: string) => {
      if (!dispatchId) return;
      try {
        const authHeaders = await getAuthHeaders();
        await fetch(`/api/email-dispatches/${dispatchId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({ gmailStatus, gmailMessageId: gmailMessageId || null }),
        });
      } catch {
        // Non-blocking audit update
      }
    },
    [getAuthHeaders],
  );

  const queueFormEmailToPoloEnergy = useCallback(
    async (payload: FormEmailPayload) => {
      const bodyText = formatFormEmailBody(payload);
      const dispatchId = await logDispatchToSql(payload, bodyText);
      setSendError(null);
      setSentResult(null);
      setCopiedNotice(false);
      setPending({ dispatchId, payload, bodyText });
    },
    [logDispatchToSql],
  );

  const openDirectEmailComposer = useCallback(
    (defaultSubject = 'Polo Energy AI Radio Platform Inquiry') => {
      setComposerName(authUser?.displayName || '');
      setComposerSubject(defaultSubject);
      setComposerMessage('');
      setComposerOpen(true);
    },
    [authUser?.displayName],
  );

  const handleConfirmSendViaGmailOAuth = async () => {
    if (!pending) return;
    setSending(true);
    setSendError(null);
    try {
      let token = getGmailAccessToken();
      if (!token) {
        token = await requestGmailAccessToken();
      }
      if (!token) {
        setSendError(
          'Google Web OAuth permission was not granted or VITE_GOOGLE_OAUTH_CLIENT_ID is not configured. Use "Open Email Client" below or copy the formatted SQL dispatch.',
        );
        return;
      }

      const result = await sendEmailViaGmailApi({
        accessToken: token,
        to: POLO_ENERGY_EMAIL,
        subject: pending.payload.subject,
        bodyText: pending.bodyText,
        replyTo: pending.payload.senderEmail || authUser?.email || null,
      });

      await updateDispatchSqlStatus(pending.dispatchId, 'sent_gmail', result.id);
      setSentResult({ messageId: result.id });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to send email via Gmail API.';
      if (msg.includes('401') || msg.toLowerCase().includes('credential') || msg.toLowerCase().includes('token')) {
        clearGmailAccessToken();
      }
      await updateDispatchSqlStatus(pending.dispatchId, 'failed');
      setSendError(msg);
    } finally {
      setSending(false);
    }
  };

  const handleCopyDispatch = async () => {
    if (!pending) return;
    try {
      await navigator.clipboard.writeText(
        `To: ${POLO_ENERGY_EMAIL}\nSubject: ${pending.payload.subject}\n\n${pending.bodyText}`,
      );
      setCopiedNotice(true);
    } catch {
      setSendError('Clipboard copy unavailable.');
    }
  };

  const handleComposerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerSubject.trim() || !composerMessage.trim()) return;
    setComposerOpen(false);
    await queueFormEmailToPoloEnergy({
      formType: 'Direct Dispatch Message',
      subject: `[Polo Energy Mail] ${composerSubject.trim()}`,
      senderEmail: authUser?.email || null,
      fields: {
        Sender: composerName.trim() || authUser?.displayName || 'Polo Energy Member',
        'Sender Email': authUser?.email || 'Guest / Unauthenticated',
        Subject: composerSubject.trim(),
        Message: composerMessage.trim(),
      },
    });
  };

  const mailtoHref = pending
    ? `mailto:${POLO_ENERGY_EMAIL}?subject=${encodeURIComponent(pending.payload.subject)}&body=${encodeURIComponent(pending.bodyText.slice(0, 1600))}`
    : '#';

  return (
    <GmailContext.Provider
      value={{
        queueFormEmailToPoloEnergy,
        openDirectEmailComposer,
      }}
    >
      {children}

      {/* Direct Email Composer Modal */}
      {composerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Send Email to Polo Energy"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="console-panel-double w-full max-w-lg rounded-lg p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-400">
                  <Mail className="h-4 w-4" />
                  <span>Direct Dispatch to Polo Energy</span>
                </div>
                <h3 className="mt-1 font-display text-2xl font-bold text-white">
                  Email {POLO_ENERGY_EMAIL}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="rounded-sm p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleComposerSubmit} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Recipient</label>
                <input
                  type="text"
                  readOnly
                  value={POLO_ENERGY_EMAIL}
                  className="console-well w-full rounded-md px-3 py-2 font-mono text-xs text-blue-300"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Your Name</label>
                <input
                  type="text"
                  required
                  value={composerName}
                  onChange={(e) => setComposerName(e.target.value)}
                  placeholder="Artist, Producer, or Listener Name"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Subject</label>
                <input
                  type="text"
                  required
                  value={composerSubject}
                  onChange={(e) => setComposerSubject(e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Message</label>
                <textarea
                  rows={4}
                  required
                  value={composerMessage}
                  onChange={(e) => setComposerMessage(e.target.value)}
                  placeholder="Write your message to Polo Energy Publishing Group..."
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="tactile-btn rounded-md px-4 py-2 text-xs font-semibold text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2 text-xs font-semibold text-white"
                >
                  <Send className="h-3.5 w-3.5" />
                  Review &amp; Dispatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mandatory Explicit User Confirmation Dialog Before Sending Email */}
      {pending && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Email Delivery to POLO1ENERGY@GMAIL.COM"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="console-panel-double w-full max-w-xl rounded-lg p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                  <ShieldCheck className="h-4 w-4" />
                  <span>SQL Logged · Ready to Email</span>
                </div>
                <h3 className="mt-1 font-display text-2xl font-bold text-white">
                  Send Copy to {POLO_ENERGY_EMAIL}?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPending(null)}
                className="rounded-sm p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {sentResult ? (
              <div className="console-well rounded-md border border-emerald-500/40 p-5 text-center space-y-2">
                <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-400" />
                <div className="font-display text-2xl font-bold text-white">
                  Sent to {POLO_ENERGY_EMAIL} via Gmail
                </div>
                <p className="text-xs text-slate-300">
                  Your {pending.payload.formType} has been saved to PostgreSQL SQL and transmitted (Message ID:{' '}
                  <span className="font-mono text-emerald-300">{sentResult.messageId}</span>).
                </p>
                <button
                  type="button"
                  onClick={() => setPending(null)}
                  className="tactile-btn-primary mt-3 rounded-md px-5 py-2 text-xs font-semibold text-white"
                >
                  Done
                </button>
              </div>
            ) : (
              <>
                <p className="text-xs leading-relaxed text-slate-300">
                  Your submission is saved in the PostgreSQL SQL database. Choose how to deliver a copy to{' '}
                  <strong className="text-white">{POLO_ENERGY_EMAIL}</strong>:
                </p>

                <div className="console-well rounded-md p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap justify-between gap-2 border-b border-slate-800 pb-2">
                    <span className="text-slate-400">To:</span>
                    <span className="font-mono font-semibold text-blue-300">{POLO_ENERGY_EMAIL}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 border-b border-slate-800 pb-2">
                    <span className="text-slate-400">Subject:</span>
                    <span className="font-medium text-white">{pending.payload.subject}</span>
                  </div>
                  <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-300 pt-1">
                    {pending.bodyText}
                  </pre>
                </div>

                {sendError && (
                  <div className="rounded-md border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
                    {sendError}
                  </div>
                )}

                {copiedNotice && (
                  <div className="rounded-md border border-emerald-500/40 bg-emerald-950/30 p-2.5 text-xs text-emerald-200">
                    Formatted email summary copied to clipboard.
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setPending(null)}
                    className="tactile-btn rounded-md px-3.5 py-2 text-xs font-semibold text-slate-300"
                  >
                    Keep SQL Record Only
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyDispatch()}
                      className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold text-slate-200"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy Text
                    </button>

                    <a
                      href={mailtoHref}
                      className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold text-blue-300"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open Email Client
                    </a>

                    {googleOAuthConfigured && (
                      <button
                        type="button"
                        disabled={authLoading || sending}
                        onClick={() => void handleConfirmSendViaGmailOAuth()}
                        className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {sending
                          ? 'Sending...'
                          : hasGmailAccess
                            ? `Send via Gmail`
                            : 'Connect Gmail & Send'}
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </GmailContext.Provider>
  );
};

export function useGmail() {
  const ctx = useContext(GmailContext);
  if (!ctx) throw new Error('useGmail must be used inside GmailProvider');
  return ctx;
}
