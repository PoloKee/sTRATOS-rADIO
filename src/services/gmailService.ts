export const POLO_ENERGY_EMAIL = 'POLO1ENERGY@GMAIL.COM';

export interface FormEmailPayload {
  formType: string;
  subject: string;
  senderEmail?: string | null;
  fields: Record<string, string | number | boolean | null | undefined>;
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function formatFormEmailBody(payload: FormEmailPayload): string {
  const lines: string[] = [
    `POLO ENERGY AI RADIO PLATFORM — AUTOMATED FORM DISPATCH`,
    `Owner & Operator: Polo Energy Publishing Group`,
    `Form Type: ${payload.formType}`,
    `Submitted At: ${new Date().toISOString()}`,
    `------------------------------------------------------------`,
  ];

  for (const [key, value] of Object.entries(payload.fields)) {
    if (value === undefined || value === null || value === '') continue;
    lines.push(`${key}: ${String(value)}`);
  }

  lines.push(
    `------------------------------------------------------------`,
    `Routed automatically to ${POLO_ENERGY_EMAIL} via Polo Energy AI Radio Platform.`,
    `© 2026 Polo Energy Publishing Group. Sole Owner & Operator.`,
  );

  return lines.join('\n');
}

export async function sendEmailViaGmailApi(params: {
  accessToken: string;
  to?: string;
  subject: string;
  bodyText: string;
  replyTo?: string | null;
}): Promise<{ id: string; threadId?: string }> {
  const recipient = params.to || POLO_ENERGY_EMAIL;
  const headerLines = [
    `To: ${recipient}`,
    `Subject: ${params.subject.replace(/[\r\n]+/g, ' ')}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
  ];
  if (params.replyTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.replyTo)) {
    headerLines.push(`Reply-To: ${params.replyTo}`);
  }

  const rawMime = `${headerLines.join('\r\n')}\r\n\r\n${params.bodyText}`;
  const raw = encodeBase64Url(rawMime);

  const response = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    },
  );

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    const message =
      errBody?.error?.message ||
      `Gmail API returned HTTP ${response.status}. Please reconnect Google Sign-In with Gmail permission.`;
    throw new Error(message);
  }

  return (await response.json()) as { id: string; threadId?: string };
}
