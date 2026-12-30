export interface EmailSender {
  configured: boolean;
  sendRestoreLink(email: string, restoreUrl: string): Promise<void>;
  discardRestoreLink(): Promise<void>;
}

export const failClosedEmailSender: EmailSender = {
  configured: false,
  async sendRestoreLink() {
    throw new Error('email_sender_not_configured');
  },
  async discardRestoreLink() {
    throw new Error('email_sender_not_configured');
  },
};
