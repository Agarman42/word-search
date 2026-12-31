export interface EmailSender {
  configured: boolean;
  sendRestoreLink(email: string, restoreUrl: string): Promise<void>;
  discardRestoreLink(): Promise<void>;
}

export const RESEND_API_URL = 'https://api.resend.com/emails';
export const DEFAULT_RESEND_FROM = 'WordSeek <onboarding@resend.dev>';
export const RESEND_USER_AGENT = 'WordSeek-Plus';
export const RESTORE_EMAIL_SUBJECT = 'WordSeek restore link';

export const failClosedEmailSender: EmailSender = {
  configured: false,
  async sendRestoreLink() {
    throw new Error('email_sender_not_configured');
  },
  async discardRestoreLink() {
    throw new Error('email_sender_not_configured');
  },
};

export interface ResendEmailOptions {
  apiKey: string;
  from?: string;
  fetchImpl?: typeof fetch;
}

export function createResendEmailSender(options: ResendEmailOptions): EmailSender {
  const from = options.from?.trim() || DEFAULT_RESEND_FROM;
  return {
    configured: true,
    async sendRestoreLink(email, restoreUrl) {
      const fetchImpl = options.fetchImpl ?? globalThis.fetch;
      let response: Response;
      try {
        response = await fetchImpl(RESEND_API_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${options.apiKey}`,
            'Content-Type': 'application/json',
            'User-Agent': RESEND_USER_AGENT,
          },
          body: JSON.stringify({
            from,
            to: email,
            subject: RESTORE_EMAIL_SUBJECT,
            text: restoreUrl,
            html: `<p><a href="${escapeHtml(restoreUrl)}">${escapeHtml(restoreUrl)}</a></p>`,
          }),
        });
      } catch {
        throw new Error('email_send_failed');
      }
      await response.arrayBuffer().catch(() => undefined);
      if (!response.ok) {
        throw new Error('email_send_failed');
      }
    },
    async discardRestoreLink() {
      /* configured sender has nothing local to drop */
    },
  };
}

export function emailSenderForDeployedEnv(
  env: { RESEND_API_KEY?: string; RESEND_FROM?: string },
  fetchImpl?: typeof fetch,
): EmailSender {
  const apiKey = env.RESEND_API_KEY?.trim() ?? '';
  if (!apiKey) return failClosedEmailSender;
  return createResendEmailSender({ apiKey, from: env.RESEND_FROM, fetchImpl });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
