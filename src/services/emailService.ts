export const POLO_ENERGY_EMAIL = 'POLO1ENERGY@GMAIL.COM';

export interface FormEmailPayload {
  formType: string;
  subject: string;
  senderEmail?: string | null;
  fields: Record<string, string | number | boolean | null | undefined>;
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

