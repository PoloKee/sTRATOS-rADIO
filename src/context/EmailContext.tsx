import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, Mail, Send, ShieldCheck, X } from 'lucide-react';
import { useAuth } from './AuthContext';
import {
  formatFormEmailBody,
  POLO_ENERGY_EMAIL,
  type FormEmailPayload,
} from '../services/emailService';

// Form email: the submission is logged to PostgreSQL first, then — only
// after the user confirms — the server sends it over SMTP when SMTP is
// configured. If SMTP is not configured the UI says so plainly; it never
// claims an email was sent when it was not.

interface PendingEmailDispatch {
  dispatchId: number | null;
  smtpConfigured: boolean;
  payload: FormEmailPayload;
  bodyText: string;
}

interface EmailContextValue {
  queueFormEmailToPoloEnergy: (payload: FormEmailPayload) => Promise<void>;
  openDirectEmailComposer: (defaultSubject?: string) => void;
}

const EmailContext = createContext<EmailContextValue | null>(null);

export const EmailProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, getAuthHeaders } = useAuth();
  const [pending, setPending] = useState<PendingEmailDispatch | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sentResult, setSentResult] = useState<{ messageId: string } | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerName, setComposerName] = useState('');
  const [composerSubject, setComposerSubject] = useState('');
  const [composerMessage, setComposerMessage] = useState('');

  const queueFormEmailToPoloEnergy = useCallback(
    async (payload: FormEmailPayload) => {
      const bodyText = formatFormEmailBody(payload);
      let dispatchId: number | null = null;
      let smtpConfigured = false;
      try {
        const authHeaders = await getAuthHeaders();
        const res = await fetch('/api/email-dispatches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({
            formType: payload.formType,
            senderEmail: payload.senderEmail || currentUser?.email || 'guest@poloenergy.radio',
            subject: payload.subject,
            summaryText: bodyText.slice(0, 4000),
            payloadJson: JSON.stringify(payload.fields),
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            dispatch?: { id: number };
            smtpConfigured?: boolean;
          };
          dispatchId = data.dispatch?.id ?? null;
          smtpConfigured = Boolean(data.smtpConfigured);
        }
      } catch {
        // Dispatch log failed; the confirmation dialog will say so.
      }
      setSendError(null);
      setSentResult(null);
      setPending({ dispatchId, smtpConfigured, payload, bodyText });
    },
    [currentUser?.email, getAuthHeaders],
  );

  const openDirectEmailComposer = useCallback(
    (defaultSubject = 'Polo Energy AI Radio Platform Inquiry') => {
      setComposerName(currentUser?.displayName || '');
      setComposerSubject(defaultSubject);
      setComposerMessage('');
      setComposerOpen(true);
    },
    [currentUser?.displayName],
  );

  const handleConfirmSend = async () => {
    if (!pending) return;
    if (!pending.dispatchId) {
      setSendError('This submission could not be logged to the database, so no email was sent.');
      return;
    }
    setSending(true);
    setSendError(null);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`/api/email-dispatches/${pending.dispatchId}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
      });
      const data = (await res.json().catch(() => ({}))) as {
        messageId?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Email send failed.');
      setSentResult({ messageId: data.messageId || 'sent' });
    } catch (err: unknown) {
      setSendError(err instanceof Error ? err.message : 'Unable to send email.');
    } finally {
      setSending(false);
    }
  };

  const handleComposerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerSubject.trim() || !composerMessage.trim()) return;
    setComposerOpen(false);
    await queueFormEmailToPoloEnergy({
      formType: 'Direct Email Message',
      subject: `[Polo Energy Mail] ${composerSubject.trim()}`,
      senderEmail: currentUser?.email || null,
      fields: {
        Sender: composerName.trim() || currentUser?.displayName || 'Polo Energy Member',
        'Sender Email': currentUser?.email || 'Guest',
        Subject: composerSubject.trim(),
        Message: composerMessage.trim(),
      },
    });
  };

  return (
    <EmailContext.Provider value={{ queueFormEmailToPoloEnergy, openDirectEmailComposer }}>
      {children}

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
                  <span>Direct Email Dispatch</span>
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
                  Review &amp; Send
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {pending && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Confirm email delivery to ${POLO_ENERGY_EMAIL}`}
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="console-panel-double w-full max-w-xl rounded-lg p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Confirm Email Transmission</span>
                </div>
                <h3 className="mt-1 font-display text-2xl font-bold text-white">
                  Send Form Submission to {POLO_ENERGY_EMAIL}?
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
                  Sent to {POLO_ENERGY_EMAIL}
                </div>
                <p className="text-xs text-slate-300">
                  Your {pending.payload.formType} has been saved to SQL and emailed (Message ID:{' '}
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
                  {pending.dispatchId
                    ? 'Your submission has been recorded in the Polo Energy SQL database. '
                    : 'Your submission could not be logged to the SQL database. '}
                  {pending.smtpConfigured
                    ? `Confirm below to email a copy to ${POLO_ENERGY_EMAIL}.`
                    : 'Email sending (SMTP) is not configured on this server yet, so no email will be sent — the database record is the copy of record.'}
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
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setPending(null)}
                    className="tactile-btn rounded-md px-4 py-2.5 text-xs font-semibold text-slate-300"
                  >
                    Close (Keep SQL Record Only)
                  </button>
                  {pending.smtpConfigured && (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => void handleConfirmSend()}
                      className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {sending ? 'Sending...' : `Confirm & Send to ${POLO_ENERGY_EMAIL}`}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </EmailContext.Provider>
  );
};

export function useEmail() {
  const ctx = useContext(EmailContext);
  if (!ctx) throw new Error('useEmail must be used inside EmailProvider');
  return ctx;
}
