import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, Mail, Send, ShieldCheck, X } from 'lucide-react';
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
   * dialog before sending the formatted email via Gmail API to POLO1ENERGY@GMAIL.COM.
   */
  queueFormEmailToPoloEnergy: (payload: FormEmailPayload) => Promise<void>;
  /** Opens a direct Gmail composer addressed to POLO1ENERGY@GMAIL.COM. */
  openDirectEmailComposer: (defaultSubject?: string) => void;
}

const GmailContext = createContext<GmailContextValue | null>(null);

export const GoogleSignInButton: React.FC<{
  onClick: () => void;
  loading?: boolean;
  label?: string;
}> = ({ onClick, loading, label = 'Sign in with Google' }) => (
  <button
    type="button"
    disabled={loading}
    onClick={onClick}
    className="inline-flex items-center justify-center gap-2.5 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 shadow-sm transition-colors hover:bg-slate-100 disabled:opacity-60"
  >
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className="h-4 w-4 shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
    <span>{loading ? 'Connecting Google...' : label}</span>
  </button>
);

export const GmailProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    firebaseUser,
    hasGmailAccess,
    authLoading,
    signInWithGoogle,
    getGmailAccessToken,
    clearGmailAccessToken,
    getAuthHeaders,
  } = useAuth();

  const [pending, setPending] = useState<PendingGmailDispatch | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sentResult, setSentResult] = useState<{ messageId: string } | null>(null);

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
            senderEmail: payload.senderEmail || firebaseUser?.email || 'guest@poloenergy.radio',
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
    [firebaseUser?.email, getAuthHeaders],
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
      setPending({ dispatchId, payload, bodyText });
    },
    [logDispatchToSql],
  );

  const openDirectEmailComposer = useCallback(
    (defaultSubject = 'Polo Energy AI Radio Platform Inquiry') => {
      setComposerName(firebaseUser?.displayName || '');
      setComposerSubject(defaultSubject);
      setComposerMessage('');
      setComposerOpen(true);
    },
    [firebaseUser?.displayName],
  );

  const handleConfirmSend = async () => {
    if (!pending) return;
    setSending(true);
    setSendError(null);
    try {
      let token = getGmailAccessToken();
      if (!token) {
        token = await signInWithGoogle();
      }
      if (!token) {
        setSendError(
          'Google sign-in with Gmail send permission is required to transmit email. Your form is already safely saved in the SQL database.',
        );
        return;
      }

      const result = await sendEmailViaGmailApi({
        accessToken: token,
        to: POLO_ENERGY_EMAIL,
        subject: pending.payload.subject,
        bodyText: pending.bodyText,
        replyTo: pending.payload.senderEmail || firebaseUser?.email || null,
      });

      await updateDispatchSqlStatus(pending.dispatchId, 'sent_gmail', result.id);
      setSentResult({ messageId: result.id });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to send email via Gmail.';
      if (msg.includes('401') || msg.toLowerCase().includes('credential') || msg.toLowerCase().includes('token')) {
        clearGmailAccessToken();
      }
      await updateDispatchSqlStatus(pending.dispatchId, 'failed');
      setSendError(msg);
    } finally {
      setSending(false);
    }
  };

  const handleComposerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerSubject.trim() || !composerMessage.trim()) return;
    setComposerOpen(false);
    await queueFormEmailToPoloEnergy({
      formType: 'Direct Gmail Message',
      subject: `[Polo Energy Mail] ${composerSubject.trim()}`,
      senderEmail: firebaseUser?.email || null,
      fields: {
        Sender: composerName.trim() || firebaseUser?.displayName || 'Polo Energy Member',
        'Sender Email': firebaseUser?.email || 'Signed-in Google Account',
        Subject: composerSubject.trim(),
        Message: composerMessage.trim(),
      },
    });
  };

  return (
    <GmailContext.Provider
      value={{
        queueFormEmailToPoloEnergy,
        openDirectEmailComposer,
      }}
    >
      {children}

      {/* Direct Email Composer Modal -> triggers explicit Gmail confirmation */}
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
                  <span>Direct Gmail Dispatch</span>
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
                  Review &amp; Send via Gmail
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mandatory Explicit User Confirmation Dialog Before Sending Gmail */}
      {pending && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Gmail Delivery to POLO1ENERGY@GMAIL.COM"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="console-panel-double w-full max-w-xl rounded-lg p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Confirm Gmail Transmission</span>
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
                  Sent to {POLO_ENERGY_EMAIL} via Gmail
                </div>
                <p className="text-xs text-slate-300">
                  Your {pending.payload.formType} has been saved to SQL and delivered via your Gmail account (Message ID:{' '}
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
                  Your submission has been recorded in the Polo Energy SQL database. Confirm below to send a copy from your Gmail account directly to{' '}
                  <strong className="text-white">{POLO_ENERGY_EMAIL}</strong>.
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
                    Cancel (Keep SQL Record Only)
                  </button>

                  {hasGmailAccess ? (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => void handleConfirmSend()}
                      className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {sending ? 'Sending via Gmail...' : `Confirm & Send to ${POLO_ENERGY_EMAIL}`}
                    </button>
                  ) : (
                    <GoogleSignInButton
                      loading={authLoading || sending}
                      label="Sign in with Google & Send via Gmail"
                      onClick={() => void handleConfirmSend()}
                    />
                  )}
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
