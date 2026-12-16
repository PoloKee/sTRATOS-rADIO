import nodemailer from 'nodemailer';

// Outgoing form email over plain SMTP (any provider, or a local relay).
// Configured entirely by environment; when SMTP_HOST / SMTP_FROM are not
// set, sending is honestly reported as not configured — the form record
// still stays in PostgreSQL and no fake "sent" success is returned.
//
//   SMTP_HOST, SMTP_PORT (default 587), SMTP_SECURE ("true" for implicit TLS)
//   SMTP_USER, SMTP_PASS (optional, for relays that need auth)
//   SMTP_FROM (the From address the relay is allowed to send as)

export function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_FROM?.trim());
}

export async function sendSmtpEmail(params: {
  to: string;
  subject: string;
  bodyText: string;
  replyTo?: string | null;
}): Promise<{ messageId: string }> {
  if (!smtpConfigured()) {
    throw new Error(
      'SMTP is not configured on this server (set SMTP_HOST and SMTP_FROM). The submission is saved in the database but no email was sent.',
    );
  }
  const user = process.env.SMTP_USER?.trim();
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST!.trim(),
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    ...(user ? { auth: { user, pass: process.env.SMTP_PASS || '' } } : {}),
  });
  const replyTo =
    params.replyTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.replyTo)
      ? params.replyTo
      : undefined;
  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM!.trim(),
    to: params.to,
    subject: params.subject.replace(/[\r\n]+/g, ' '),
    text: params.bodyText,
    ...(replyTo ? { replyTo } : {}),
  });
  return { messageId: info.messageId };
}
